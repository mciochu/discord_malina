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
