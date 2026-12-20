import { DatabaseSync } from 'node:sqlite';
import { createHash, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { requireThat } from './policy.js';

export const SESSION_SECONDS = 30 * 24 * 60 * 60;
const digest = (key) =>
  typeof key === 'string' && /^[A-Za-z0-9_-]{43}$/.test(key)
    ? createHash('sha256').update(key).digest('hex')
    : null;

function loadKey(path) {
  if (!path) return randomBytes(32);
  try {
    writeFileSync(path, randomBytes(32), { flag: 'wx', mode: 0o600 });
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
  const key = readFileSync(path);
  requireThat(key.length === 32, 503);
  return key;
}

export class Sessions {
  constructor(path = ':memory:') {
    this.key = loadKey(path === ':memory:' ? null : path + '.key');
    this.db = new DatabaseSync(path);
    if (path !== ':memory:') chmodSync(path, 0o600);
    this.db.exec(
      'PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, until INTEGER NOT NULL, data BLOB NOT NULL);'
    );
    this.read = this.db.prepare('SELECT until, data FROM sessions WHERE id=?');
    this.write = this.db.prepare('INSERT OR REPLACE INTO sessions(id,until,data) VALUES(?,?,?)');
    this.remove = this.db.prepare('DELETE FROM sessions WHERE id=?');
    this.expire = this.db.prepare('DELETE FROM sessions WHERE until<=?');
    this.count = this.db.prepare('SELECT count(*) AS n FROM sessions');
    this.prune();
  }
  get(key) {
    const id = digest(key);
    if (!id) return;
    const row = this.read.get(id);
    if (!row) return;
    if (row.until <= Date.now()) {
      this.remove.run(id);
      return;
    }
    try {
      const buf = Buffer.from(row.data);
      const decipher = createDecipheriv('aes-256-gcm', this.key, buf.subarray(0, 12));
      decipher.setAAD(Buffer.from(id + ':' + row.until));
      decipher.setAuthTag(buf.subarray(12, 28));
      return JSON.parse(Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]));
    } catch {
      this.remove.run(id);
    }
  }
  set(key, value, ttl) {
    const id = digest(key);
    requireThat(id && Number.isFinite(ttl) && ttl > 0, 503);
    this.prune();
    requireThat(this.read.get(id) || this.count.get().n < 2000, 429);
    const until = Math.min(Date.now() + ttl, value.sessionUntil ?? Infinity);
    requireThat(until > Date.now(), 401);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from(id + ':' + until));
    const data = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
    this.write.run(id, until, Buffer.concat([iv, cipher.getAuthTag(), data]));
  }
  take(key) {
    const value = this.get(key),
      id = digest(key);
    if (id) this.remove.run(id);
    return value;
  }
  prune() {
    this.expire.run(Date.now());
  }
  close() {
    this.db.close();
  }
}
