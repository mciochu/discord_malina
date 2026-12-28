import { quotaStore } from './quota.js';
import { analytics } from './analytics.js';
import { liveNoticeStore } from './notices.js';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, createCipheriv, createDecipheriv, scrypt, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, chmodSync, statfsSync, openSync, closeSync, unlinkSync, fsyncSync } from 'node:fs';
import { dirname } from 'node:path';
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
// A consistent, private pre-migration snapshot is created by Malina itself, with
// its existing database permissions. Never copy a live SQLite file or expose it.
function backupBeforeTikTok(db, path) {
  if (path === ':memory:') return;
  const table = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?");
  const qualityUpgrade=!!table.get('tt_sessions')&&!table.get('tt_quality_daily');
  const viewerUpgrade=!!table.get('tt_sessions')&&!table.get('tt_viewers');
  const importUpgrade=!!table.get('tt_sessions')&&!table.get('tt_import_scope');
  const healthUpgrade=!!table.get('tt_sessions')&&!table.get('tt_recording_health');
  if (!table.get('rooms') || table.get('tt_sessions')&&!qualityUpgrade&&!viewerUpgrade&&!importUpgrade&&!healthUpgrade) return;
  const disk = statfsSync(dirname(path));
  const size = db.prepare('PRAGMA page_count').get().page_count * db.prepare('PRAGMA page_size').get().page_size;
  if (disk.bavail * disk.bsize < size * 2 + 512 * 1024 * 1024) throw Error('Insufficient disk space for TikTok migration backup');
  const target = path + (qualityUpgrade?'.pre-tiktok-quality-':viewerUpgrade?'.pre-tiktok-viewers-':importUpgrade?'.pre-tiktok-import-':healthUpgrade?'.pre-tiktok-health-':'.pre-tiktok-') + Date.now() + '-' + randomBytes(6).toString('hex') + '.sqlite';
  const fd = openSync(target, 'wx', 0o600);
  closeSync(fd);
  let snapshot;
  try {
    db.prepare('VACUUM INTO ?').run(target);
    chmodSync(target, 0o600);
    snapshot = new DatabaseSync(target, { readOnly: true });
    if (snapshot.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw Error('Backup integrity check failed');
    for (const name of ['rooms','vault','tt_sessions','tt_daily','tt_users','tt_seen','tt_session_totals','tt_links','tt_rank_cards','tt_quality_daily','tt_viewers','tt_import_scope','tt_import_bounds','tt_import_files','tt_recording_health']) {
      if (!table.get(name)) continue;
      const count = 'SELECT count(*) AS n FROM ' + name;
      if (snapshot.prepare(count).get().n !== db.prepare(count).get().n) throw Error('Backup verification failed');
    }
    snapshot.close();
    snapshot = null;
    const saved = openSync(target, 'r');
    try { fsyncSync(saved); } finally { closeSync(saved); }
    const parent = openSync(dirname(target), 'r');
    try { fsyncSync(parent); } finally { closeSync(parent); }
    console.log('TikTok migration backup verified');
  } catch {
    try { snapshot?.close(); } catch {}
    try { unlinkSync(target); } catch {}
    throw Error('TikTok migration backup failed');
  }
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
  try { backupBeforeTikTok(db, path); } catch (e) { db.close(); throw e; }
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
    const health={state:'unavailable',lastCommit:null,pending:0,interrupted:true,observedGap:false};
    tracking={recordingReady:false,connect(){},end(){},observe(){},observeProof(){},link:()=>({error:'unavailable'}),ingest(){},duplicate(){},maintain(){},close(){},board:(_,__,period,metric)=>({period,metric,entries:[],available:false,recordingHealth:health}),cardView:()=>({revision:0,channel:'',message:'',profile:'',period:'week',metric:'ranked',status:'off',error:'Niedostępny zapis statystyk'}),cardAction(){throw Error('unavailable')},cardWork:()=>({idle:true}),cardRead:()=>({error:'unavailable'}),importLegacy:async()=>{},audit:async()=>({available:false}),importStatus:()=>({state:'unavailable'}),view:(_,__,period)=>({period,ranking:[],sessions:[],available:false,recordingHealth:health})};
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
