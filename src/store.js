import { DatabaseSync, backup } from 'node:sqlite';
import { mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

export function openStore(path = 'data/malina.sqlite') {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > 1) throw Error('Newer database');
  if (version === 0)
    db.exec(`
    BEGIN IMMEDIATE;
    CREATE TABLE modules(guild TEXT, name TEXT, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)), PRIMARY KEY(guild,name)) STRICT;
    CREATE TABLE audit(id INTEGER PRIMARY KEY, guild TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, time INTEGER NOT NULL) STRICT;
    CREATE INDEX recent ON audit(guild,id DESC);
    PRAGMA user_version=1;
    COMMIT;
  `);
  const query = db.prepare('SELECT name,enabled FROM modules WHERE guild=?');
  const set = db.prepare(
    'INSERT INTO modules VALUES (?,?,?) ON CONFLICT(guild,name) DO UPDATE SET enabled=excluded.enabled'
  );
  const log = db.prepare('INSERT INTO audit(guild,actor,action,target,time) VALUES(?,?,?,?,?)');
  const trim = db.prepare(
    'DELETE FROM audit WHERE guild=? AND id <= (SELECT id FROM audit WHERE guild=? ORDER BY id DESC LIMIT 1 OFFSET 250)'
  );
  const recent = db.prepare(
    'SELECT actor,action,target,time FROM audit WHERE guild=? ORDER BY id DESC LIMIT 50'
  );
  function record(guild, actor, action, target) {
    log.run(guild, actor, action, target, Date.now());
    trim.run(guild, guild);
  }
  return {
    settings(guild) {
      return Object.fromEntries(query.all(guild).map((m) => [m.name, !!m.enabled]));
    },
    toggle(guild, actor, name, enabled) {
      db.exec('BEGIN IMMEDIATE');
      try {
        set.run(guild, name, Number(enabled));
        record(guild, actor, enabled ? 'Włączono moduł' : 'Wyłączono moduł', name);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    record,
    history: (guild) => recent.all(guild),
    async snapshot(dir = 'data/backups') {
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const name = new Date().toISOString().slice(0, 10) + '.sqlite';
      await backup(db, join(dir, name));
      for (const f of readdirSync(dir)
        .filter((x) => /^\d{4}-\d\d-\d\d\.sqlite$/.test(x))
        .sort()
        .slice(0, -7))
        unlinkSync(join(dir, f));
    },
    close: () => db.close(),
  };
}
