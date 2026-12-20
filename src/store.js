import { DatabaseSync, backup } from 'node:sqlite';
import { mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

export function openStore(path = 'data/malina.sqlite') {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > 2) throw Error('Newer database');
  if (version === 0)
    db.exec(`
    BEGIN IMMEDIATE;
    CREATE TABLE modules(guild TEXT, name TEXT, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)), PRIMARY KEY(guild,name)) STRICT;
    CREATE TABLE audit(id INTEGER PRIMARY KEY, guild TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, time INTEGER NOT NULL) STRICT;
    CREATE INDEX recent ON audit(guild,id DESC);
    PRAGMA user_version=1;
    COMMIT;
  `);
  if (version < 2)
    db.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS suite(guild TEXT NOT NULL, namespace TEXT NOT NULL, key TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(guild,namespace,key)) STRICT;
      CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, guild TEXT NOT NULL, actor TEXT NOT NULL, due INTEGER NOT NULL, state TEXT NOT NULL, data TEXT NOT NULL) STRICT;
      CREATE INDEX IF NOT EXISTS jobs_due ON jobs(state,due);
      PRAGMA user_version=2;
      COMMIT;
    `);
  const query = db.prepare('SELECT name,enabled FROM modules WHERE guild=?');
  const set = db.prepare(
    'INSERT INTO modules VALUES (?,?,?) ON CONFLICT(guild,name) DO UPDATE SET enabled=excluded.enabled'
  );
  const log = db.prepare('INSERT INTO audit(guild,actor,action,target,time) VALUES(?,?,?,?,?)');
  const trim = db.prepare(
    'DELETE FROM audit WHERE guild=? AND id <= (SELECT id FROM audit WHERE guild=? ORDER BY id DESC LIMIT 1 OFFSET 5000)'
  );
  const recent = db.prepare(
    'SELECT actor,action,target,time FROM audit WHERE guild=? ORDER BY id DESC LIMIT 50'
  );
  const item = db.prepare('SELECT data FROM suite WHERE guild=? AND namespace=? AND key=?');
  const items = db.prepare('SELECT key,data,updated FROM suite WHERE guild=? AND namespace=? ORDER BY updated DESC LIMIT ?');
  const put = db.prepare('INSERT INTO suite VALUES (?,?,?,?,?) ON CONFLICT(guild,namespace,key) DO UPDATE SET data=excluded.data,updated=excluded.updated');
  const drop = db.prepare('DELETE FROM suite WHERE guild=? AND namespace=? AND key=?');
  const count = db.prepare('SELECT count(*) AS n FROM suite WHERE guild=? AND namespace=?');
  const auditPage = db.prepare('SELECT id,actor,action,target,time FROM audit WHERE guild=? AND id < ? AND (instr(lower(action),lower(?)) OR instr(lower(target),lower(?)) OR instr(actor,?)) ORDER BY id DESC LIMIT ?');
  // Expiring a role is idempotent; recover interrupted removals, never resend uncertain announcements.
  db.prepare("UPDATE jobs SET state='pending' WHERE state='sending' AND json_extract(data,'$.kind')='temporaryRole'").run();
  db.prepare("UPDATE jobs SET state='uncertain',data='{}' WHERE state='sending'").run();
  const finishJob = db.prepare("UPDATE jobs SET state=? WHERE id=? AND state='sending'");
  function record(guild, actor, action, target) {
    log.run(guild, actor, action, target, Date.now());
    trim.run(guild, guild);
  }
  return {
    atomic(fn){
      db.exec('BEGIN IMMEDIATE');
      try{
        const result=fn();
        if(result?.then)throw Error('Transaction callback must be synchronous');
        db.exec('COMMIT');return result;
      }catch(e){db.exec('ROLLBACK');throw e}
    },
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
    auditPage(guild, before = Number.MAX_SAFE_INTEGER, query = '', limit = 100) {
      return auditPage.all(guild, before, query, query, query, Math.min(500, limit));
    },
    get(guild, ns, key) {
      const row = item.get(guild, ns, key);
      return row ? JSON.parse(row.data) : null;
    },
    list(guild, ns, limit = 100) {
      return items.all(guild, ns, Math.min(500, limit)).map(r => ({ key:r.key, data:JSON.parse(r.data), updated:r.updated }));
    },
    put(guild, ns, key, value, max = 500) {
      if (!item.get(guild, ns, key) && count.get(guild, ns).n >= max) throw Error('Storage limit');
      const data = JSON.stringify(value);
      if (data.length > 2000000) throw Error('Value too large');
      put.run(guild, ns, key, data, Date.now());
      return value;
    },
    genshinQuizRanking(guild){return db.prepare("SELECT key, CAST(json_extract(data,'$.score') AS INTEGER) AS score FROM suite WHERE guild=? AND namespace='genshin-quiz' ORDER BY score DESC,key LIMIT 10").all(guild);},
    activityRanking(guild){return db.prepare("SELECT key, CAST(json_extract(data,'$.xp') AS INTEGER) AS xp FROM suite WHERE guild=? AND namespace='activity-users' AND json_extract(data,'$.ranking')=1 AND json_extract(data,'$.optout')=0 ORDER BY xp DESC,key LIMIT 10").all(guild);},
    ranking(guild) {
      return db.prepare("SELECT key, CAST(json_extract(data,'$.xp') AS INTEGER) AS xp FROM suite WHERE guild=? AND namespace='profiles' AND json_extract(data,'$.ranking')=1 ORDER BY xp DESC,key LIMIT 10").all(guild);
    },
    remove(guild, ns, key) { return drop.run(guild, ns, key).changes > 0; },
    enqueue(id, guild, actor, due, value) {
      const n = db.prepare("SELECT count(*) AS n FROM jobs WHERE guild=? AND state IN ('pending','sending')").get(guild).n;
      if (n >= 100) throw Error('Job limit');
      db.prepare('INSERT INTO jobs VALUES (?,?,?,?,?,?)').run(id,guild,actor,due,'pending',JSON.stringify(value));
    },
    enqueueBatch(guild,actor,jobs) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const n=db.prepare("SELECT count(*) AS n FROM jobs WHERE guild=? AND state IN ('pending','sending')").get(guild).n;
        if(n+jobs.length>100)throw Error('Job limit');
        const q=db.prepare('INSERT INTO jobs VALUES (?,?,?,?,?,?)');
        for(const j of jobs)q.run(j.id,guild,actor,j.due,'pending',JSON.stringify(j.data));
        db.exec('COMMIT');
      }catch(e){db.exec('ROLLBACK');throw e;}
    },
    jobs(guild) {
      return db.prepare("SELECT id,actor,due,state,json_extract(data,'$.kind') AS kind FROM jobs WHERE guild=? ORDER BY CASE WHEN state IN ('pending','sending') THEN 0 ELSE 1 END, CASE WHEN state IN ('pending','sending') THEN due ELSE -due END LIMIT 100").all(guild);
    },
    cancel(guild,id) {
      const result=db.prepare("UPDATE jobs SET state='cancelled',data='{}' WHERE guild=? AND id=? AND state='pending' AND coalesce(json_extract(data,'$.kind'),'')<>'temporaryRole'").run(guild,id).changes === 1;
      db.prepare("DELETE FROM jobs WHERE guild=? AND state NOT IN ('pending','sending') AND id NOT IN (SELECT id FROM jobs WHERE guild=? AND state NOT IN ('pending','sending') ORDER BY due DESC LIMIT 500)").run(guild,guild);
      return result;
    },
    claim(now = Date.now()) {
      const row = db.prepare("UPDATE jobs SET state='sending' WHERE id=(SELECT id FROM jobs WHERE state='pending' AND due<=? ORDER BY due LIMIT 1) RETURNING *").get(now);
      return row ? {...row,data:JSON.parse(row.data)} : null;
    },
    retryRole(id,now=Date.now()){
      const row=db.prepare("SELECT data FROM jobs WHERE id=? AND state='sending'").get(id);
      if(!row)return false;
      const data=JSON.parse(row.data);
      if(data.kind!=='temporaryRole'||(data.attempts||0)>=24)return false;
      data.attempts=(data.attempts||0)+1;
      db.prepare("UPDATE jobs SET state='pending',due=?,data=? WHERE id=? AND state='sending'").run(now+3600000,JSON.stringify(data),id);
      return true;
    },
    finish(id,state) {
      if (!['sent','failed','uncertain'].includes(state)) throw Error('Invalid state');
      finishJob.run(state,id);
      db.prepare("UPDATE jobs SET data='{}' WHERE id=? AND state IN ('sent','failed','uncertain')").run(id);
      db.prepare("DELETE FROM jobs WHERE state NOT IN ('pending','sending') AND due < ?").run(Date.now()-30*86400000);
    },
    async snapshot(dir = 'data/backups') {
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const name = new Date().toISOString().slice(0, 10) + '.sqlite';
      await backup(db, join(dir, name));
      for (const f of readdirSync(dir)
        .filter((x) => /^\d{4}-\d\d-\d\d\.sqlite$/.test(x))
        .sort()
        .slice(0, -7))
        unlinkSync(join(dir, f));
      return join(dir,name);
    },
    close: () => db.close(),
  };
}
