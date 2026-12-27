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
