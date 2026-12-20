import {legacy} from './scope.js';
import { readFile, realpath } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function validateManifest(rows) {
  if (!Array.isArray(rows) || rows.length > 100) throw Error('Invalid manifest');
  const ids = new Set();
  for (const m of rows) {
    if (
      !m ||
      typeof m.id !== 'string' ||
      !/^[a-z][a-z0-9-]{0,40}$/.test(m.id) ||
      ids.has(m.id) ||
      typeof m.name !== 'string' ||
      typeof m.description !== 'string' ||
      (m.defaultOn !== undefined && typeof m.defaultOn !== 'boolean') ||
      (m.kind === undefined
        ? !Number.isInteger(m.intervalMs) || m.intervalMs < 10000 || m.intervalMs > 86400000
        : !['event', 'action'].includes(m.kind))
    )
      throw Error('Invalid module');
    ids.add(m.id);
  }
  return rows;
}
export async function json(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return fallback;
    throw e;
  }
}
export const releaseRoot = process.env.MALINA_RELEASE_ROOT || resolve('../discord-bot-runtime');
export async function release() {
  try {
    return await realpath(join(releaseRoot, 'active'));
  } catch (e) {
    if (e.code === 'ENOENT') return resolve('.');
    throw e;
  }
}
export async function loadModules(path) {
  const manifest = validateManifest(await json(join(path, 'src/modules/manifest.json'), null));
  return Promise.all(
    manifest.map(async (m) => {
      const mod = await import(pathToFileURL(join(path, 'src/modules', m.id + '.js')).href);
      const handler = mod[m.kind ?? 'run'];
      if (typeof handler !== 'function') throw Error('Invalid module export: ' + m.id);
      return { ...m, handler };
    })
  );
}

export class ModuleHost {
  constructor(client, store, {preview=true}={}) {
    this.preview=preview;
    this.client = client;
    this.store = store;
    this.modules = [];
    this.results = new Map();
    this.busy = false;
  }
  context(guildId) {
    return { client: this.client, store: this.store, guildId };
  }
  configured(id) {
    const settings = this.store.settings(id);
    return this.modules.map((m) => ({
      ...m,
      enabled: (!this.preview || legacy.includes(m.id)) && (Object.hasOwn(settings, m.id) ? settings[m.id] : m.defaultOn === true),
    }));
  }
  list(id) {
    return this.configured(id).map(({ handler, ...m }) => ({
      ...m,
      state: !m.enabled ? 'off' : m.kind ? 'ok' : (this.results.get(id + ':' + m.id)?.state ?? 'pending'),
    }));
  }
  invalidate(id) {
    for (const key of this.results.keys()) if (key.startsWith(id + ':')) this.results.delete(key);
  }
  async event(type, item) {
    const id = item.guild?.id;
    if (!id) return;
    for (const m of this.configured(id).filter((m) => m.kind === 'event' && m.enabled)) {
      try {
        await m.handler(this.context(id), type, item);
      } catch {
        console.error('Event module failed', m.id);
      }
    }
  }
  async tick() {
    if (this.busy) return;
    this.busy = true;
    try {
      try {
        const path = await release();
        if (path !== this.path) {
          this.modules = await loadModules(path);
          this.path = path;
          this.results.clear();
        }
      } catch {
        console.error('Cannot load release, retaining existing modules');
      }
      for (const [id, guild] of this.client.guilds.cache) {
        if (!guild.available) continue;
        for (const m of this.configured(id)) {
          if (m.kind || !m.enabled) continue;
          const key = id + ':' + m.id;
          const last = this.results.get(key);
          if (last && Date.now() - last.time < m.intervalMs) continue;
          try {
            const value = await m.handler(this.context(id));
            if (this.client.guilds.cache.has(id))
              this.results.set(key, { time: Date.now(), state: 'ok', value });
          } catch {
            this.results.set(key, { time: Date.now(), state: 'error' });
            console.error('Periodic module failed', m.id);
          }
        }
      }
    } catch {
      console.error('Module refresh failed');
    } finally {
      this.busy = false;
    }
  }
}
