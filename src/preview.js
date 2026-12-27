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
              ? inventory?.roles.some((r) => r.id === id && (f.key!=='streamerRole'||(id!==inventory.server.id&&!r.managed)))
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
  db.exec(`
   CREATE TABLE IF NOT EXISTS draft_history(guild TEXT NOT NULL,module TEXT NOT NULL,version INTEGER NOT NULL,body TEXT NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(guild,module,version)) STRICT;
   CREATE TRIGGER IF NOT EXISTS remember_draft AFTER UPDATE ON drafts BEGIN
    INSERT INTO draft_history VALUES(OLD.guild,OLD.module,OLD.version,OLD.body,OLD.updated);
    DELETE FROM draft_history WHERE guild=NEW.guild AND module=NEW.module AND version<NEW.version-3;
   END;
  `);
  const history = db.prepare(
    'SELECT version,body,updated FROM draft_history WHERE guild=? AND module=? ORDER BY version DESC'
  );
  // Read only the fields supported by this release. Keep version numbers for optimistic updates.
  function visibleValues(module,body) {
    const raw=JSON.parse(body);
    return Object.fromEntries(catalog[module].fields.map(f=>{
      const v=raw[f.key];
      return [f.key, !Object.hasOwn(raw,f.key)||(f.type==='choice'&&!f.options.includes(v)) ? f.value : v];
    }));
  }
  function revisions(guild, module) {
    return history
      .all(guild, module)
      .map((row) => ({ version: row.version, updated: row.updated, values: visibleValues(module,row.body) }));
  }
  const list = db.prepare('SELECT * FROM drafts WHERE guild=?');
  const existing = db.prepare('SELECT body FROM drafts WHERE guild=? AND module=?');
  const update = db.prepare(
    'UPDATE drafts SET version=version+1,body=?,updated=? WHERE guild=? AND module=? AND version=?'
  );
  const add = db.prepare('INSERT OR IGNORE INTO drafts(body,updated,guild,module,version) VALUES(?,?,?,?,1)');
  return {
    close: () => db.close(),
    read(guild) {
      const stored=list.all(guild);
      const result=Object.fromEntries(stored.filter(r=>Object.hasOwn(catalog,r.module)).map(r=>[r.module,{version:r.version,updated:r.updated,values:visibleValues(r.module,r.body),history:revisions(guild,r.module)}]));
      const activity=stored.find(r=>r.module==='activity');
      if(activity){
        const raw=JSON.parse(activity.body);
        for(const module of ['activity-logs','activity-responses']){
          if(!result[module]&&catalog[module].fields.some(f=>Object.hasOwn(raw,f.key)))result[module]={version:0,updated:activity.updated,values:visibleValues(module,activity.body),history:[]};
        }
      }
      return result;
    },
    save(guild, input, inventory) {
      requireThat(snowflake(guild), 403);
      validateDraft(input, inventory);
      const { module, version, values } = input,
        updated = Date.now();
      const previous=existing.get(guild,module);
      const args = [JSON.stringify({...(previous?JSON.parse(previous.body):{}),...values}), updated, guild, module];
      requireThat((version === 0 ? add.run(...args) : update.run(...args, version)).changes === 1, 409);
      return { version: version + 1, updated, values, history: revisions(guild, module) };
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
  const { id, name, memberCount, inventory, history, administrator } = data;
  return { id, name, memberCount, inventory, history, administrator, modules, preview: true, drafts: saved };
}
