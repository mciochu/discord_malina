import { createHmac } from 'node:crypto';
const minute = 60000,
  hour = 60 * minute,
  day = 24 * hour;
// Count only attempted WebSocket URL requests in this deployment. Provider usage elsewhere is unknown.
export function quotaStore(db, secret) {
  const digest = (...args) => createHmac('sha256', secret).update(JSON.stringify(args)).digest('hex');
  db.exec(
    'CREATE TABLE IF NOT EXISTS euler_attempts(account TEXT PRIMARY KEY, attempts TEXT NOT NULL, blocked INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS yt_queries(hash TEXT PRIMARY KEY, ids TEXT NOT NULL, expiry INTEGER NOT NULL)'
  );
  const read = db.prepare('SELECT attempts,blocked FROM euler_attempts WHERE account=?');
  const write = db.prepare('INSERT OR REPLACE INTO euler_attempts VALUES(?,?,?)');
  const get = db.prepare('SELECT ids FROM yt_queries WHERE hash=? AND expiry>?');
  const set = db.prepare('INSERT OR REPLACE INTO yt_queries VALUES(?,?,?)');
  const clean = db.prepare('DELETE FROM yt_queries WHERE expiry<=?');
  clean.run(Date.now());
  return {
    euler(key, now = Date.now) {
      const account = digest('euler', key || ''),
        caps = key ? [6, 30, 120] : [3, 12, 48];
      function inspect(at) {
        const row = read.get(account);
        const times = row ? JSON.parse(row.attempts).filter((t) => t > at - day) : [];
        const blocked = row?.blocked > at ? row.blocked : 0;
        let next = blocked;
        const usage = [minute, hour, day].map((span, i) => {
          const recent = times.filter((t) => t > at - span);
          if (recent.length >= caps[i]) next = Math.max(next, recent[recent.length - caps[i]] + span);
          return recent.length;
        });
        return { times, info: { usage, caps, next, blocked } };
      }
      return {
        snapshot: () => inspect(now()).info,
        // Synchronous reservation on the panel's single SQLite writer. No await before dispatch.
        reserve() {
          const at = now(),
            { times, info } = inspect(at);
          if (info.next) return false;
          times.push(at);
          write.run(account, JSON.stringify(times), 0);
          return true;
        },
        block(until) {
          const { times, info } = inspect(now());
          write.run(account, JSON.stringify(times), Math.max(until, info.blocked));
        },
      };
    },
    searches(guild, region) {
      const id = (q) => digest('youtube', guild, region, q);
      return {
        get(q) {
          const row = get.get(id(q), Date.now());
          return row && JSON.parse(row.ids);
        },
        set(q, ids) {
          const at = Date.now();
          clean.run(at);
          set.run(id(q), JSON.stringify(ids), at + (ids.length ? day : 15 * minute));
        },
      };
    },
  };
}
