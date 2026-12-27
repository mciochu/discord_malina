import { quotaStore } from './quota.js';
import { analytics } from './analytics.js';
import { liveNoticeStore } from './notices.js';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, createCipheriv, createDecipheriv, scrypt, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { promisify } from 'node:util';
import { check } from './youtube.js';
const derive = promisify(scrypt);
export async function password(code, old) {
  check(typeof code === 'string' && code.length >= 4 && code.length <= 64, 'code');
  const salt = old ? Buffer.from(old.split('.')[0], 'hex') : randomBytes(16);
  const hash = await derive(code, salt, 32);
  if (old) check(timingSafeEqual(hash, Buffer.from(old.split('.')[1], 'hex')), 'code');
  return salt.toString('hex') + '.' + hash.toString('hex');
}
export function store(path = ':memory:', now = Date.now) {
  let key = randomBytes(32);
  if (path !== ':memory:') {
    try {
      writeFileSync(path + '.key', key, { flag: 'wx', mode: 0o600 });
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      key = readFileSync(path + '.key');
    }
    check(key.length === 32);
  }
  const db = new DatabaseSync(path);
  if (path !== ':memory:') chmodSync(path, 0o600);
  db.exec(
    'PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS vault(id TEXT PRIMARY KEY,data BLOB NOT NULL)'
  );
  const save = db.prepare('INSERT OR REPLACE INTO rooms VALUES(?,?)');
  const get = db.prepare('SELECT data FROM vault WHERE id=?');
  const put = db.prepare('INSERT OR REPLACE INTO vault VALUES(?,?)');
  let tracking;
  try { tracking=analytics(db,now); }
  catch {
    console.warn('TikTok analytics initialization unavailable');
    tracking={connect(){},end(){},observe(){},observeProof(){},link:()=>({error:'unavailable'}),ingest(){},maintain(){},close(){},view:(_,__,period)=>({period,ranking:[],sessions:[],available:false})};
  }
  let notices;
  try { notices=liveNoticeStore(db,now); }
  catch {console.warn('TikTok live announcements initialization unavailable');notices={view(){throw Error('unavailable');},configure(){throw Error('unavailable');},managed:()=>false,connected(){},offline(){},ended(){},touch(){},observe(){},work:()=>({error:'unavailable'})};}
  return {
    analytics: tracking,
    notices,
    quota: quotaStore(db, key),
    rooms: db
      .prepare('SELECT body FROM rooms')
      .all()
      .map((row) => JSON.parse(row.body)),
    save: (r) => save.run(r.id, JSON.stringify(r)),
    close: () => db.close(),
    set(id, value) {
      if (!value) return db.prepare('DELETE FROM vault WHERE id=?').run(id);
      const iv = randomBytes(12),
        cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(id));
      const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
      put.run(id, Buffer.concat([iv, cipher.getAuthTag(), body]));
    },
    get(id) {
      const data = get.get(id)?.data;
      if (!data) return '';
      const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
      cipher.setAAD(Buffer.from(id));
      cipher.setAuthTag(data.subarray(12, 28));
      return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString('utf8');
    },
  };
}
