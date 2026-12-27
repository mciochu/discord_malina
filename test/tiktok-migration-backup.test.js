import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync, readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { store } from '../src/live/store.js';

test('legacy live database receives private verified SQLite snapshot before analytics migration, only once', t => {
  const dir=mkdtempSync(join(tmpdir(),'malina-migration-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'live.sqlite');
  const key=randomBytes(32);
  writeFileSync(path+'.key',key,{mode:0o600});
  const old=new DatabaseSync(path);
  old.exec('CREATE TABLE rooms(id TEXT PRIMARY KEY,body TEXT NOT NULL); CREATE TABLE vault(id TEXT PRIMARY KEY,data BLOB NOT NULL); PRAGMA journal_mode=WAL');
  old.prepare('INSERT INTO rooms VALUES(?,?)').run('demo',JSON.stringify({id:'demo',label:'synthetic'}));
  old.prepare('INSERT INTO vault VALUES(?,?)').run('demo',Buffer.from([1,2,3]));
  const db=store(path);
  assert.equal(db.rooms[0].label,'synthetic');
  const named=()=>readdirSync(dir).filter(n=>n.includes('.pre-tiktok-'));
  assert.equal(named().length,1);
  const target=join(dir,named()[0]);
  assert.equal(statSync(target).mode&0o777,0o600);
  const backup=new DatabaseSync(target,{readOnly:true});
  assert.equal(backup.prepare('PRAGMA quick_check').get().quick_check,'ok');
  assert.equal(backup.prepare('SELECT count(*) AS n FROM rooms').get().n,1);
  assert.equal(backup.prepare('SELECT count(*) AS n FROM vault').get().n,1);
  assert.equal(backup.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name='tt_sessions'").get().n,0);
  assert.deepEqual(readFileSync(path+'.key'),key);
  backup.close();old.close();db.close();
  const again=store(path);again.close();
  assert.equal(named().length,1);
});

test('fresh database creates no unnecessary migration copy',t=>{
  const dir=mkdtempSync(join(tmpdir(),'malina-migration-fresh-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const db=store(join(dir,'live.sqlite'));db.close();
  assert.ok(!readdirSync(dir).some(n=>n.includes('.pre-tiktok-')));
});

test('v1 TikTok quality upgrade creates one verified native backup and preserves raw historic counts',t=>{
 const dir=mkdtempSync(join(tmpdir(),'malina-quality-migration-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'live.sqlite'),g='123456789012345678',p='streamer';
 const original=store(path);original.close();
 const v1=new DatabaseSync(path);v1.exec('DROP TABLE tt_quality_daily; PRAGMA journal_mode=WAL');
 v1.prepare('INSERT INTO tt_users VALUES(?,?,?,?,?)').run(g,p,'1','Old',1);
 v1.prepare('INSERT INTO tt_sessions(guild,profile,broadcast,started,last) VALUES(?,?,?,?,?)').run(g,p,'old',1,1);
 v1.prepare('INSERT INTO tt_daily VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(g,p,'old','2026-12-01','1',9,2,0,0,0,0,0);
 const updated=store(path,()=>Date.parse('2026-12-27T20:00:00Z'));
 const backups=()=>readdirSync(dir).filter(n=>n.includes('.pre-tiktok-quality-'));
 assert.equal(backups().length,1);
 const copy=new DatabaseSync(join(dir,backups()[0]),{readOnly:true});
 assert.equal(copy.prepare('PRAGMA quick_check').get().quick_check,'ok');
 assert.equal(copy.prepare('SELECT chat FROM tt_daily').get().chat,9);
 assert.equal(copy.prepare('SELECT ranked FROM tt_daily').get().ranked,2);
 assert.equal(copy.prepare("SELECT count(*) n FROM sqlite_master WHERE name='tt_quality_daily'").get().n,0);
 copy.close();
 const result=updated.analytics.view(g,p,'all');
 assert.equal(result.ranking[0].messages,9);assert.equal(result.ranking[0].ranked,9);
 assert.equal(result.quality.legacyStableMessages,9);
 updated.close();v1.close();const again=store(path);again.close();assert.equal(backups().length,1);
});

test('viewer metadata upgrade backs up current quality database and assigns persistent opaque keys without guessing historical handles',t=>{
 const dir=mkdtempSync(join(tmpdir(),'malina-viewer-migration-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'live.sqlite'),g='123456789012345678',p='streamer';
 const original=store(path);original.close();
 const v2=new DatabaseSync(path);v2.exec('DROP TABLE tt_viewers; PRAGMA journal_mode=WAL');
 v2.prepare('INSERT INTO tt_users VALUES(?,?,?,?,?)').run(g,p,'1','looks_like_handle',1);
 v2.prepare('INSERT INTO tt_daily VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(g,p,'old','2026-12-01','1',9,2,0,0,0,0,0);
 const updated=store(path,()=>Date.parse('2026-12-27T20:00:00Z'));
 const backups=()=>readdirSync(dir).filter(n=>n.includes('.pre-tiktok-viewers-'));
 assert.equal(backups().length,1);assert.equal(statSync(join(dir,backups()[0])).mode&0o777,0o600);
 const copy=new DatabaseSync(join(dir,backups()[0]),{readOnly:true});
 assert.equal(copy.prepare('PRAGMA quick_check').get().quick_check,'ok');
 assert.equal(copy.prepare('SELECT chat FROM tt_daily').get().chat,9);
 assert.equal(copy.prepare("SELECT count(*) n FROM sqlite_master WHERE name='tt_viewers'").get().n,0);
 copy.close();
 const row=updated.analytics.board(g,p).entries[0];
 assert.equal(row.messages,9);assert.equal(row.url,undefined);assert.match(row.profileKey,/^[a-f0-9]{32}$/);
 updated.close();v2.close();const again=store(path);
 assert.equal(again.analytics.board(g,p).entries[0].profileKey,row.profileKey);again.close();assert.equal(backups().length,1);
});

test('legacy import schema migration takes one private verified snapshot of current aggregate data',t=>{
 const dir=mkdtempSync(join(tmpdir(),'malina-import-migration-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'live.sqlite'),g='123456789012345678',p='streamer';
 const original=store(path);original.close();
 const v3=new DatabaseSync(path);v3.exec('DROP TABLE tt_import_scope; DROP TABLE tt_import_bounds; DROP TABLE tt_import_files; PRAGMA journal_mode=WAL');
 v3.prepare('INSERT INTO tt_users VALUES(?,?,?,?,?)').run(g,p,'1','Old',1);
 v3.prepare('INSERT INTO tt_daily VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(g,p,'old','2026-12-01','1',9,2,0,0,0,0,0);
 const updated=store(path,()=>Date.parse('2026-12-27T20:00:00Z'));
 const backups=()=>readdirSync(dir).filter(n=>n.includes('.pre-tiktok-import-'));
 assert.equal(backups().length,1);assert.equal(statSync(join(dir,backups()[0])).mode&0o777,0o600);
 const copy=new DatabaseSync(join(dir,backups()[0]),{readOnly:true});
 assert.equal(copy.prepare('PRAGMA quick_check').get().quick_check,'ok');
 assert.equal(copy.prepare('SELECT chat FROM tt_daily').get().chat,9);
 assert.equal(copy.prepare("SELECT count(*) n FROM sqlite_master WHERE name='tt_import_scope'").get().n,0);
 copy.close();
 assert.equal(updated.analytics.board(g,p).entries[0].messages,9);
 updated.close();v3.close();const again=store(path);again.close();assert.equal(backups().length,1);
});
