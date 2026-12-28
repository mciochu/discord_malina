import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,readdirSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {analytics} from '../src/live/analytics.js';
import {engine} from '../src/live/engine.js';
import {store} from '../src/live/store.js';

const g='123456789012345678', other='999999999999999999', p='fixture', b='123456789';
const start=Date.parse('2026-12-27T20:00:00Z');
const fixture=t=>{const dir=mkdtempSync(join(tmpdir(),'malina-health-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir;};
const event=(id,at=start)=>({type:'chat',eventId:'observed:'+id,eventIdSource:'observed',accountId:'123',name:'Synthetic',text:'identical',at,delay:0,mod:false});

test('failed analytics batch and backoff stay scoped, visible and durable after recovery',t=>{
  const file=join(fixture(t),'tracking.sqlite');
  let at=start, warnings=0;
  let db=new DatabaseSync(file);
  let a=analytics(db,()=>at,()=>warnings++);
  a.connect(g,p,b);
  assert.equal(a.board(g,p).recordingHealth.state,'unknown');
  a.ingest(g,p,b,event(1,at));
  assert.equal(a.board(g,p).recordingHealth.state,'recording');
  db.exec("CREATE TRIGGER fixture_fail BEFORE INSERT ON tt_daily BEGIN SELECT RAISE(ABORT,'fixture'); END");
  a.ingest(g,p,b,event(2,at));a.ingest(g,p,b,event(3,at));
  const failed=a.board(g,p);
  assert.equal(failed.available,false);assert.equal(failed.recordingHealth.state,'unavailable');
  assert.equal(failed.recordingHealth.observedGap,true);
  assert.equal(warnings,1);
  a.ingest(g,p,b,event(4,at));
  db.exec('DROP TRIGGER fixture_fail');at+=61000;
  a.ingest(g,p,b,event(5,at));
  const resumed=a.board(g,p);
  assert.equal(resumed.available,true);assert.equal(resumed.entries[0].messages,2);
  assert.equal(resumed.recordingHealth.state,'incomplete');assert.equal(resumed.recordingHealth.lastCommit,at);
  assert.equal(a.view(other,p).recordingHealth.observedGap,false);
  a.close();db.close();
  db=new DatabaseSync(file);a=analytics(db,()=>at);t.after(()=>db.close());
  assert.equal(a.board(g,p).recordingHealth.state,'incomplete');
  assert.equal(a.board(g,p).entries[0].messages,2);
  assert.equal(a.board(g,'other').recordingHealth.state,'unknown');
});

test('unclean reopen preserves unknown coverage; clean close does not invent a gap',t=>{
  const file=join(fixture(t),'tracking.sqlite');
  let db=new DatabaseSync(file), a=analytics(db,()=>start);
  a.connect(g,p,b);a.ingest(g,p,b,event(1));a.board(g,p);
  a.ingest(g,p,b,event(2)); // deliberately unsaved: simulate interrupted process without close()
  db.close();
  db=new DatabaseSync(file);a=analytics(db,()=>start);t.after(()=>db.close());
  assert.equal(a.board(g,p).recordingHealth.state,'unknown');assert.equal(a.board(g,p).recordingHealth.interrupted,true);
  a.connect(g,p,b);a.ingest(g,p,b,event(3));
  assert.equal(a.board(g,p).entries[0].messages,2);assert.equal(a.board(g,p).recordingHealth.state,'unknown');
  assert.equal(a.board(g,p).recordingHealth.observedGap,false);
  a.connect(other,p,b);a.ingest(other,p,b,event(4));a.close();
  const clean=a.board(other,p).recordingHealth;
  assert.equal(clean.interrupted,true);assert.equal(clean.observedGap,false); // conservative global crash uncertainty
});

test('engine audit flushes both queues and marks concurrent writes as non-comparable',async t=>{
  const dir=fixture(t);let receive;
  const s=engine({publicGuild:g,chatLogDir:dir,now:()=>start,provider:o=>{receive=o.receive;o.status({state:'connected',broadcast:b});return ()=>{};}});
  t.after(()=>s.close());
  const r=s.create(g,'Studio');const owner={source:'web',id:'host',name:'Host',admin:true,owner:true};
  const run=(op,args={})=>s.admin(g,{op,room:r.id,...args},owner,[],()=>true);
  await run('settings',{version:r.version,config:{profile:p,tiktok:false}});await run('connectChat');
  receive(event(1));receive(event(2));
  const audit=(b)=>s.auditTikTok(g,b,owner,()=>true);
  const catalog=await audit({action:'catalog'});assert.equal(catalog.viewers[0].messages,2);
  const params={action:'messages',viewer:catalog.viewers[0].key};
  const same=await audit(params);
  assert.equal(same.viewer.messages,2);assert.equal(same.recorded,2);
  assert.equal(same.partial,false);assert.equal(same.consistency,'stable');
  const pending=audit(params);
  receive(event(3));
  const changed=await pending;
  assert.equal(changed.consistency,'recording');assert.equal(changed.partial,true);
  const settled=await audit(params);
  assert.equal(settled.consistency,'stable');assert.equal(settled.viewer.messages,3);assert.equal(settled.recorded,3);
  assert.equal(settled.recordingHealth.state,'recording');
});

test('additive migration verifies private backup and preserves recorded totals',t=>{
  const dir=fixture(t),path=join(dir,'live.sqlite');
  let s=store(path,()=>start);s.analytics.connect(g,p,b);s.analytics.ingest(g,p,b,event(1));s.analytics.close();s.close();
  const old=new DatabaseSync(path);old.exec('DROP TABLE tt_recording_health');old.close();
  s=store(path,()=>start);t.after(()=>s.close());
  const backup=readdirSync(dir).find(x=>x.startsWith('live.sqlite.pre-tiktok-health-'));
  assert.ok(backup);assert.equal(statSync(join(dir,backup)).mode&0o777,0o600);
  const copy=new DatabaseSync(join(dir,backup),{readOnly:true});
  try{assert.equal(copy.prepare('SELECT SUM(chat) n FROM tt_daily').get().n,1);}finally{copy.close();}
  assert.equal(s.analytics.board(g,p).entries[0].messages,1);
  assert.equal(s.analytics.board(g,p).recordingHealth.state,'unknown');
});


test('legacy aggregate writes remain schema-compatible; no fresh commit means unknown on new startup',t=>{
  const dir=fixture(t),path=join(dir,'live.sqlite');
  let s=store(path,()=>start);s.analytics.connect(g,p,b);s.analytics.ingest(g,p,b,event(1));s.analytics.close();s.close();
  // Same old aggregate insert/upsert schema, with no reference to the new table.
  const legacy=new DatabaseSync(path);
  legacy.prepare('UPDATE tt_daily SET chat=chat+1,ranked=ranked+1 WHERE guild=? AND profile=?').run(g,p);
  legacy.prepare('UPDATE tt_session_totals SET chat=chat+1 WHERE guild=? AND profile=?').run(g,p);
  legacy.close();
  s=store(path,()=>start+1);t.after(()=>s.close());
  assert.equal(s.analytics.board(g,p).entries[0].messages,2);
  assert.equal(s.analytics.board(g,p).recordingHealth.state,'unknown');
  s.analytics.connect(g,p,b);
  assert.equal(s.analytics.board(g,p).recordingHealth.state,'unknown');
  s.analytics.ingest(g,p,b,event(2,start+1));
  assert.equal(s.analytics.board(g,p).entries[0].messages,3);
  assert.equal(s.analytics.board(g,p).recordingHealth.state,'recording');
});

test('process checkpoint preserves uncertainty even when a scope could not open before crash',t=>{
  const file=join(fixture(t),'tracking.sqlite');
  let db=new DatabaseSync(file);let a=analytics(db,()=>start);
  a.connect(g,p,b);a.ingest(g,p,b,event(1));a.close();db.close();
  db=new DatabaseSync(file);a=analytics(db,()=>start,()=>{});
  db.exec("CREATE TRIGGER reject_scope BEFORE UPDATE OF active ON tt_recording_health WHEN NEW.guild<>'' AND NEW.active=1 BEGIN SELECT RAISE(ABORT,'fixture'); END");
  a.connect(g,p,b);a.ingest(g,p,b,event(2));
  assert.equal(a.board(g,p).recordingHealth.state,'unavailable');
  assert.equal(a.board(g,p).recordingHealth.observedGap,true);
  db.exec('DROP TRIGGER reject_scope');
  db.close(); // fails before any scoped dirty/gap checkpoint could be persisted
  db=new DatabaseSync(file);a=analytics(db,()=>start);t.after(()=>db.close());
  a.connect(g,p,b);a.ingest(g,p,b,event(3));
  const recovered=a.board(g,p);
  assert.equal(recovered.entries[0].messages,2);
  assert.equal(recovered.recordingHealth.state,'unknown');
  assert.equal(recovered.recordingHealth.interrupted,true);
});

test('if process checkpoint cannot open, existing panel does not accept TikTok events',async t=>{
  const file=join(fixture(t),'tracking.sqlite');
  let s=store(file,()=>start);s.analytics.close();s.close();
  const db=new DatabaseSync(file);
  db.exec("CREATE TRIGGER reject_process BEFORE UPDATE OF active ON tt_recording_health WHEN NEW.guild='' AND NEW.active=1 BEGIN SELECT RAISE(ABORT,'fixture'); END");
  db.close();
  const fallback=store(file,()=>start);assert.equal(fallback.analytics.recordingReady,false);fallback.close();
  let called=0;
  let clock=start;
  const e=engine({path:file,publicGuild:g,now:()=>clock,provider:()=>{called++;return ()=>{};}});
  t.after(()=>e.close());
  const r=e.create(g,'Studio');const owner={source:'web',id:'host',name:'Host',admin:true,owner:true};
  const run=(op,args={})=>e.admin(g,{op,room:r.id,...args},owner,[],()=>true);
  await run('settings',{version:r.version,config:{profile:p,tiktok:false,autoChat:true}});
  clock+=16000;await run('connectChat');e.pulse();
  assert.equal(called,0);
});
