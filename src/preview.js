import { DatabaseSync } from 'node:sqlite';
import { chmodSync, readFileSync } from 'node:fs';
import { catalog, accepts } from '../web/blueprints.js';
import { snowflake, requireThat, exact } from './policy.js';
import { legacy } from './scope.js';

const manifest = JSON.parse(readFileSync(new URL('./modules/manifest.json', import.meta.url), 'utf8'));
export function validateDraft(input, inventory) {
  exact(input, ['module', 'version', 'values']);
  const { module: key, version, values } = input;
  requireThat(
    typeof key === 'string' && Object.hasOwn(catalog, key) && Number.isSafeInteger(version) && version >= 0
  );
  const fields = catalog[key].fields;
  exact(
    values,
    fields.map((f) => f.key)
  );
  for (const f of fields) {
    const value = values[f.key];
    switch (f.type) {
      case 'check':
        requireThat(typeof value === 'boolean');
        break;
      case 'choice':
        requireThat(f.options.includes(value));
        break;
      case 'number':
        requireThat(Number.isSafeInteger(value) && value >= f.min && value <= f.max);
        break;
      case 'area':
      case 'string':
        requireThat(
          typeof value === 'string' &&
            value.length <= f.max &&
            !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/u.test(value)
        );
        if (f.key === 'handle' && value) requireThat(/^[a-zA-Z0-9._]{2,24}$/.test(value));
        if (f.key === 'start' && value)
          requireThat(
            /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(value) &&
              Number.isFinite(Date.parse(value.replace(' ', 'T') + ':00Z')) &&
              new Date(value.replace(' ', 'T') + ':00Z').toISOString().slice(0, 16) ===
                value.replace(' ', 'T')
          );
        if (f.key === 'color') requireThat(/^#[a-fA-F0-9]{6}$/.test(value));
        break;
      default: {
        const ids = f.many ? value : value === '' ? [] : [value];
        requireThat(Array.isArray(ids) && ids.length <= 20 && new Set(ids).size === ids.length);
        for (const id of ids) {
          requireThat(snowflake(id));
          requireThat(
            f.type === 'role'
              ? inventory?.roles.some((r) => r.id === id)
              : inventory?.channels.some((c) => c.id === id && accepts(f.type, c)),
            409
          );
        }
      }
    }
  }
  requireThat(!values.starter || values.starter !== values.verified);
  if (key === 'genshin' && values.spoilers)
    requireThat(![values.codes, values.news, values.events].includes(values.spoilers));
  requireThat(Buffer.byteLength(JSON.stringify(values)) <= 12000, 413);
}
export function drafts(path = ':memory:') {
  const db = new DatabaseSync(path);
  if (path !== ':memory:') chmodSync(path, 0o600);
  db.exec(
    'PRAGMA secure_delete=ON;PRAGMA busy_timeout=2000;CREATE TABLE IF NOT EXISTS drafts(guild TEXT NOT NULL,module TEXT NOT NULL,version INTEGER NOT NULL,body TEXT NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(guild,module)) STRICT;'
  );
  const list = db.prepare('SELECT * FROM drafts WHERE guild=?');
  const update = db.prepare(
    'UPDATE drafts SET version=version+1,body=?,updated=? WHERE guild=? AND module=? AND version=?'
  );
  const add = db.prepare('INSERT OR IGNORE INTO drafts(body,updated,guild,module,version) VALUES(?,?,?,?,1)');
  return {
    close: () => db.close(),
    read(guild) {
      return Object.fromEntries(
        list
          .all(guild)
          .map((r) => [r.module, { version: r.version, updated: r.updated, values: JSON.parse(r.body) }])
      );
    },
    save(guild, input, inventory) {
      requireThat(snowflake(guild), 403);
      validateDraft(input, inventory);
      const { module, version, values } = input,
        updated = Date.now();
      const args = [JSON.stringify(values), updated, guild, module];
      requireThat((version === 0 ? add.run(...args) : update.run(...args, version)).changes === 1, 409);
      return { version: version + 1, updated, values };
    },
  };
}
export function previewData(data, storage) {
  const saved = storage.read(data.id);
  const modules = manifest.map((m) =>
    legacy.includes(m.id)
      ? (data.modules.find((row) => row.id === m.id) ?? { ...m, enabled: false, state: 'off' })
      : { ...m, enabled: false, state: 'off', preview: true }
  );
  return { ...data, modules, preview: true, drafts: saved };
}
