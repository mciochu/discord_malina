import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, readFileSync, statSync, utimesSync } from 'node:fs';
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
  let receive, status;
  const s = engine({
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
  await run('connectChat');
  status({ state: 'connected', broadcast: 'live-B' });
  receive(
    normalize('chat', { user: { uniqueId: 'Viewer' }, content: 'kolejny live', common: { msgId: 'd' } })
  );
  assert.equal(rows(dir).length, 3);
  assert.ok(rows(dir).some((x) => x.text === text && x.user === 'Viewer' && x.live === 'live-A'));
  assert.ok(rows(dir).some((x) => x.live === 'live-B'));
  assert.equal(r.queue.length, 0);
  assert.equal(statSync(dir).mode & 0o777, 0o700);
  for (const f of readdirSync(dir)) assert.equal(statSync(join(dir, f)).mode & 0o777, 0o600);
  assert.ok(!JSON.stringify(s.state(r, 'public')).includes(text));
  assert.ok(!JSON.stringify(s.state(r, 'admin')).includes('logText'));
});
test('archive rotates, retains only bounded owned files, and handles unavailable storage', (t) => {
  const dir = directory(t);
  let now = Date.now(),
    warnings = 0;
  const a = chatArchive(dir, {
    now: () => now,
    maxBytes: 900,
    partBytes: 350,
    days: 2,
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
  assert.ok(readdirSync(dir).reduce((n, f) => n + statSync(join(dir, f)).size, 0) <= 900);
  assert.ok(rows(dir).some((x) => x.text.startsWith('msg11')));
  for (const f of readdirSync(dir))
    utimesSync(join(dir, f), new Date(now - 3 * 86400000), new Date(now - 3 * 86400000));
  now += 61000;
  a.maintain();
  assert.equal(readdirSync(dir).length, 0);
  const unavailable = chatArchive(join(dir, 'missing'), {
    reserveBytes: Number.MAX_SAFE_INTEGER,
    warn: () => warnings++,
  });
  assert.equal(unavailable.write({ profile: 'x', event: { type: 'chat', text: 'test' } }), false);
  assert.ok(warnings > 0);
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
