import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  rmSync,
  readdirSync,
  readFileSync,
  statSync,
  utimesSync,
  truncateSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chatArchive } from '../src/live/chat-log.js';
import { normalize } from '../src/live/tiktok.js';
import { engine } from '../src/live/engine.js';
const guild = '123456789012345678';
const directory = (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'malina-chat-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const rows = (dir) =>
  readdirSync(dir).flatMap((f) =>
    readFileSync(join(dir, f), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)
  );
test('all received chat, including ordinary messages and blocked requests, is archived locally by broadcast', async (t) => {
  const dir = directory(t);
  let receive,
    status,
    ms = Date.now();
  const s = engine({
    now: () => ms,
    chatLogDir: dir,
    provider: (o) => {
      receive = o.receive;
      status = o.status;
      status({ state: 'connected', broadcast: 'live-A' });
      return () => {};
    },
  });
  t.after(() => s.close());
  const r = s.create(guild, 'Studio');
  const owner = { source: 'web', id: 'host', name: 'Host', admin: true, owner: true };
  const run = (op, args = {}) => s.admin(guild, { op, room: r.id, ...args }, owner, [], () => true);
  await run('settings', { version: r.version, config: { profile: 'example', tiktok: false } });
  await run('connectChat');
  const text = 'normalna wiadomość\n' + 'ą'.repeat(500);
  const a = normalize('chat', {
    user: { uniqueId: 'Viewer', id: '123' },
    content: text,
    common: { msgId: 'a' },
  });
  receive(a);
  receive(a);
  receive(normalize('chat', { user: { uniqueId: 'Other' }, content: '!sr test', common: { msgId: 'b' } }));
  receive(normalize('gift', { user: { uniqueId: 'Other' }, common: { msgId: 'c' } }));
  await run('disconnectChat');
  ms += 15000;
  await run('connectChat');
  status({ state: 'connected', broadcast: 'live-B' });
  receive(
    normalize('chat', { user: { uniqueId: 'Viewer' }, content: 'kolejny live', common: { msgId: 'd' } })
  );
  ms+=1000;s.pulse();
  assert.equal(rows(dir).length, 4);
  assert.ok(rows(dir).some((x) => x.text === text && x.user === 'Viewer' && x.live === 'live-A'));
  assert.ok(rows(dir).some((x) => x.live === 'live-B'));
  assert.ok(rows(dir).every(x=>x.schema===2&&x.eventId&&x.eventIdSource));
  assert.ok(rows(dir).some(x=>x.accountId==='123'&&x.observedAt&&x.type==='chat'));
  assert.ok(rows(dir).some(x=>x.type==='gift'));
  assert.equal(r.queue.length, 0);
  assert.equal(statSync(dir).mode & 0o777, 0o700);
  for (const f of readdirSync(dir)) assert.equal(statSync(join(dir, f)).mode & 0o777, 0o600);
  assert.ok(!JSON.stringify(s.state(r, 'public')).includes(text));
  assert.ok(!JSON.stringify(s.state(r, 'admin')).includes('logText'));
});
test('archive rotates without ever expiring old files or deleting at an aggregate size limit', (t) => {
  const dir = directory(t);
  let now = Date.now(),
    warnings = 0;
  const a = chatArchive(dir, {
    now: () => now,
    partBytes: 800,
    reserveBytes: 0,
    warn: () => warnings++,
  });
  const write = (i) =>
    a.write({
      profile: '../../evil',
      broadcast: 'test',
      event: { type: 'chat', name: 'u', text: 'msg' + i + 'x'.repeat(80), at: now },
    });
  for (let i = 0; i < 12; i++) {
    assert.equal(write(i), true);
    now += 1;
  }
  assert.ok(readdirSync(dir).every((f) => !f.includes('..')));
  assert.ok(readdirSync(dir).reduce((n, f) => n + statSync(join(dir, f)).size, 0) > 900);
  assert.equal(rows(dir).length, 12);
  assert.ok(rows(dir).some((x) => x.text.startsWith('msg11')));
  for (const f of readdirSync(dir))
    utimesSync(join(dir, f), new Date(now - 365 * 86400000), new Date(now - 365 * 86400000));
  const saved = new Map(readdirSync(dir).map((f) => [f, readFileSync(join(dir, f))]));
  now += 3650 * 86400000;
  a.maintain();
  for (const [f, contents] of saved) assert.deepEqual(readFileSync(join(dir, f)), contents);
  // Sparse synthetic old log crosses the former 256 MiB cap without using that much disk.
  const large = join(dir, '2000-01-01__profile__aaaaaaaaaaaaaaaaaaaa__0000.jsonl');
  writeFileSync(large, 'old archive');
  truncateSync(large, 257 * 1024 * 1024);
  utimesSync(large, new Date(0), new Date(0));
  const resumed = chatArchive(dir, { now: () => now, reserveBytes: 0, partBytes: 800 });
  resumed.maintain();
  assert.equal(write(12), true);
  assert.equal(
    resumed.write({ profile: 'test', event: { type: 'chat', text: 'after restart', at: now } }),
    true
  );
  assert.equal(statSync(large).size, 257 * 1024 * 1024);
  for (const [f, contents] of saved) assert.deepEqual(readFileSync(join(dir, f)), contents);
  const unavailable = chatArchive(join(dir, 'missing'), {
    reserveBytes: Number.MAX_SAFE_INTEGER,
    warn: () => warnings++,
  });
  assert.equal(unavailable.write({ profile: 'x', event: { type: 'chat', text: 'test' } }), false);
  assert.ok(warnings > 0);
  const blocked = chatArchive(dir, { reserveBytes: Number.MAX_SAFE_INTEGER, warn: () => warnings++ });
  blocked.maintain();
  assert.equal(blocked.write({ profile: 'test', event: { type: 'chat', text: 'no space' } }), false);
  assert.equal(statSync(large).size, 257 * 1024 * 1024);
  for (const [f, contents] of saved) assert.deepEqual(readFileSync(join(dir, f)), contents);
});

test('archive is not a public asset or an API route', async (t) => {
  const { liveAsset } = await import('../src/live/http.js');
  assert.equal(liveAsset('/live-chat-logs'), false);
  assert.equal(liveAsset('/live-chat-logs/2026-12-22__profile__aaaaaaaaaaaaaaaaaaaa__0000.jsonl'), false);
  const { createPanel } = await import('../src/dashboard.js');
  const { once } = await import('node:events');
  const { request } = await import('node:http');
  const server = createPanel({
    origin: 'https://test.invalid',
    clientId: guild,
    oauth: { ready: () => true },
    liveOptions: { chatLogDir: directory(t) },
    bot: async () => {
      throw Error('unexpected');
    },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  for (const path of [
    '/live-chat-logs',
    '/live-chat-logs/2026-12-22__profile__aaaaaaaaaaaaaaaaaaaa__0000.jsonl',
    '/api/live/logs',
  ]) {
    const status = await new Promise((ok, fail) =>
      request(
        { host: '127.0.0.1', port: server.address().port, path, headers: { host: 'test.invalid' } },
        (r) => {
          r.resume();
          ok(r.statusCode);
        }
      )
        .on('error', fail)
        .end()
    );
    assert.ok([401, 403, 404, 405].includes(status), path + ' ' + status);
  }
});

test('versioned archive preserves v1 bytes, redacts link proof, bounds metrics and reports old names separately',async t=>{
 const dir=directory(t);let now=Date.now();
 const old=join(dir,'2026-12-01__test__aaaaaaaaaaaaaaaaaaaa__0000.jsonl');
 const v1=JSON.stringify({profile:'test',live:'old-room',user:'Old Nick',text:'historic private message'})+'\n';
 writeFileSync(old,v1);
 const a=chatArchive(dir,{now:()=>now,reserveBytes:0,metricLimit:2,buffered:true});
 const code='abcdefghijklmnopqrstuv';
 for(const [id,type,text] of [['one','chat','!malina-link '+code],['two','chat','legit'],['three','like',''],['four','gift',''],['five','like','']]){
  a.write({profile:'test',broadcast:'new-room',event:{type,eventId:id,eventIdSource:'provider',accountId:'123',name:'New Nick',text,at:now,providerAt:now-50}});
 }
 now+=1100;a.maintain();
 assert.equal(readFileSync(old,'utf8'),v1);
 const newRows=readdirSync(dir).filter(x=>x.includes('__v2__')).flatMap(f=>readFileSync(join(dir,f),'utf8').trim().split('\n').map(JSON.parse));
 assert.equal(newRows.length,4);assert.equal(newRows[0].redacted,true);
 assert.ok(newRows.every(x=>x.schema===2&&x.providerAt&&x.broadcast==='new-room'));
 assert.ok(!JSON.stringify(newRows).includes(code));
 assert.equal(a.status().metricSkipped,1);
 assert.equal(a.legacy('test').state,'scanning');
 let legacy;
 for(let i=0;i<50;i++){await new Promise(r=>setTimeout(r,10));legacy=a.legacy('test');if(legacy.state!=='scanning')break;}
 assert.equal(legacy.records,1);assert.deepEqual(legacy.entries,[{name:'Old Nick',messages:1}]);
 assert.ok(!JSON.stringify(legacy).includes('historic private message'));
 assert.equal(a.legacy('test').records,1);
});

test('historical import is resumable and counts every safe source row without mixing verified identities',async t=>{
 const dir=directory(t);const {createHash}=await import('node:crypto');const {store}=await import('../src/live/store.js');
 const p='test',at=Date.parse('2026-12-27T20:00:00Z'),tracked=at-86400000;
 let clock=at;const path=join(dir,'live.sqlite');
 let db=store(path,()=>clock);
 // Existing stable account and analytical session start must not be changed.
 clock=tracked;db.analytics.connect(guild,p,'123456789');
 db.analytics.ingest(guild,p,'123456789',{type:'chat',eventId:'live1',accountId:'123',name:'Same Nick',at:tracked,text:'recorded'});
 db.analytics.close();clock=at;
 const archive=(live,ts,items,part=0,profile=p)=>{
   const date=new Date(ts).toISOString().slice(0,10),hash=createHash('sha256').update(profile+'\0'+live).digest('hex').slice(0,20);
   const name=join(dir,date+'__'+profile+'__'+hash+'__'+String(part).padStart(4,'0')+'.jsonl');
   const data=items.map(x=>typeof x==='string'?x:JSON.stringify({at:new Date(x.at??ts).toISOString(),profile,live,user:x.name??'Same Nick',text:x.text??'duplicate exact comment'})).join('\n')+'\n';
   writeFileSync(name,data);return [name,data];
 };
 const old=archive('222222222',tracked-86400000,Array.from({length:501},()=>({})));
 const before=archive('123456789',tracked-1000,[{}, {name:''}]);
 const overlap=archive('123456789',tracked,[{}],1);
 const unknownBefore=archive('unknown',tracked-12*3600000,[{}]);
 const unknownOverlap=archive('fallback-session',tracked+1000,[{}]);
 const newNumeric=archive('333333333',tracked+1000,[{name:'Historic only'}]);
 const invalid=archive('444444444',tracked+1000,['{bad-json']);
 const other=archive('555555555',tracked-86400000,[{}],0,'other');
 // First page deliberately stops before all files are complete. Restart the app.
 await db.analytics.importLegacy(dir,guild,p);
 assert.equal(db.analytics.importStatus(guild,p).state,'running');
 assert.equal(db.analytics.importStatus(guild,p).imported,500);
 db.close();clock+=1000;db=store(path,()=>clock);
 for(let i=0;i<30&&db.analytics.importStatus(guild,p).state!=='complete';i++){clock+=1000;await db.analytics.importLegacy(dir,guild,p);}
 const status=db.analytics.importStatus(guild,p);assert.equal(status.state,'complete');
 assert.equal(status.imported,505);assert.equal(status.overlap,1);assert.equal(status.unresolved,1);assert.equal(status.invalid,1);assert.equal(status.files,7);
 const board=db.analytics.board(guild,p,'all','ranked'),history=board.entries.find(x=>x.identity==='historical'&&x.name==='Same Nick');
 const stable=board.entries.find(x=>x.identity==='account'&&x.name==='Same Nick');
 assert.equal(history.messages,503);assert.equal(history.lives,2);assert.equal(history.url,undefined);assert.equal(stable.messages,1);assert.notEqual(history.profileKey,stable.profileKey);
 assert.equal(board.quality.historicalMessages,504);assert.equal(board.quality.stableMessages,1);assert.equal(board.quality.unnamedMessages,1);assert.equal(board.quality.knownRecordedMessages,506);
 assert.equal(db.analytics.view(guild,p).sessions.find(s=>s.started===tracked).messages,3);
 assert.equal(db.analytics.board(guild,'other').entries.length,0);
 assert.ok(!JSON.stringify(board).includes('duplicate exact comment'));
 const list=await db.analytics.audit(dir,guild,p,{action:'catalog',query:'Same Nick'},()=>true);
 assert.equal(list.viewers.length,2);
 assert.equal(list.viewers[0].position,1);
 const historical=await db.analytics.audit(dir,guild,p,{action:'messages',viewer:history.profileKey},()=>true);
 assert.equal(historical.recorded,503);
 assert.equal(historical.viewer.messages,503);
 assert.equal(historical.rows.length,25);
 assert.equal(historical.rows[0].source,'WSS v1');
 assert.equal(historical.more,true);
 assert.equal(historical.partial,true); // invalid archived line is disclosed
 const next=await db.analytics.audit(dir,guild,p,{action:'messages',viewer:history.profileKey,page:1,query:'exact comment'},()=>true);
 assert.equal(next.matched,503);
 assert.notEqual(historical.rows[0].ref,next.rows[0].ref);
 assert.equal((await db.analytics.audit(dir,guild,'other',{action:'messages',viewer:history.profileKey},()=>true)).available,false);

 for(const [name,data] of [old,before,overlap,unknownBefore,unknownOverlap,newNumeric,invalid,other])assert.equal(readFileSync(name,'utf8'),data);
 db.close();clock+=1000;db=store(path,()=>clock);await db.analytics.importLegacy(dir,guild,p);
 assert.deepEqual(db.analytics.importStatus(guild,p),status);assert.equal(db.analytics.board(guild,p).quality.knownRecordedMessages,506);
 db.close();
});

test('private audit checks exact v2 identities, session scope, duplicate ids, redaction and pagination',async t=>{
 const dir=directory(t);const {store}=await import('../src/live/store.js');
 const p='test',at=Date.parse('2026-12-27T20:00:00Z'),other='999999999999999999',live='123456789';
 const db=store(join(dir,'live.sqlite'),()=>at);t.after(()=>db.close());
 db.analytics.connect(guild,p,live);
 const archive=chatArchive(dir,{now:()=>at,reserveBytes:0});
 const record=(e,scope=guild,broadcast=live,track=true)=>{
   if(track)db.analytics.ingest(scope,p,broadcast,e);
   archive.write({guild:scope,profile:p,broadcast,event:e});
 };
 for(let i=0;i<30;i++)record({type:'chat',eventId:'obs:'+i,eventIdSource:'observed',accountId:'123',name:'Same Nick',text:'same message',at});
 const v={type:'chat',eventId:'provider:1',eventIdSource:'provider',accountId:'123',name:'Same Nick',text:'!malina-link abcdef123',at};
 record(v);record(v);
 record({...v,eventId:'other',accountId:'321',text:'other viewer'});
 record({...v,eventId:'other-guild',text:'secret other guild'},other,live,false);
 record({...v,eventId:'other-live',text:'other live'},guild,'987654321',false);
 db.analytics.close();
 const catalog=await db.analytics.audit(dir,guild,p,{action:'catalog'},()=>true);
 assert.equal(catalog.viewers.length,2);assert.equal(catalog.viewers[0].messages,31);
 assert.equal(catalog.viewers[0].position,1);assert.equal(catalog.sessions.length,1);
 const viewer=catalog.viewers[0].key;
 const a=await db.analytics.audit(dir,guild,p,{action:'messages',viewer,session:catalog.sessions[0].key},()=>true);
 assert.equal(a.recorded,31);assert.equal(a.viewer.messages,31);assert.equal(a.rows.length,25);assert.equal(a.duplicates,1);assert.equal(a.more,true);assert.equal(a.partial,false);
 const b=await db.analytics.audit(dir,guild,p,{action:'messages',viewer,session:catalog.sessions[0].key,page:1},()=>true);
 assert.equal(b.rows.length,6);assert.ok(b.rows.some(r=>r.text==='!malina-link [ukryto kod]'));
 assert.ok(!JSON.stringify([a,b]).includes('abcdef123'));
 assert.ok(!JSON.stringify([a,b]).includes('secret other guild'));
 assert.ok(!JSON.stringify([a,b]).includes('other viewer'));
 assert.ok(!JSON.stringify([a,b]).includes('provider:1'));
 assert.ok(!JSON.stringify([a,b]).includes('"accountId"'));
 assert.equal(a.rows[0].source,'WSS v2');assert.notEqual(a.rows[0].ref,b.rows[0].ref);
 const searched=await db.analytics.audit(dir,guild,p,{action:'messages',viewer,query:'same message'},()=>true);
 assert.equal(searched.matched,30);assert.equal(searched.recorded,31);
 assert.equal(searched.unranked,1);
 const filtered=await db.analytics.audit(dir,guild,p,{action:'messages',viewer,since:'2026-12-26',until:'2026-12-26'},()=>true);
 assert.equal(filtered.recorded,0);assert.equal(filtered.viewer.messages,0);
 assert.equal((await db.analytics.audit(dir,other,p,{action:'messages',viewer},()=>true)).available,false);
 assert.equal((await db.analytics.audit(dir,guild,p,{action:'messages',viewer,session:'a'.repeat(32)},()=>true)).invalid,true);
 assert.equal((await db.analytics.audit(dir,guild,p,{action:'messages',viewer,since:'2026-11-31'},()=>true)).invalid,true);
 assert.equal((await db.analytics.audit(dir,guild,p,{action:'messages',viewer},()=>false)).available,false);
});
