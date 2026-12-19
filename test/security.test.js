import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { mkdtempSync, statSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPanel } from '../src/dashboard.js';
import { discordAuth } from '../src/oauth.js';
import { canAdmin, LoginCodes, Expiring, Failure } from '../src/policy.js';
import { serveBot, botCall } from '../src/ipc.js';

const guild = '123456789012345678',
  other = '234567890123456789',
  actor = '345678901234567890',
  clientId = '456789012345678901';
const host = 'malina.test',
  origin = 'https://' + host;
async function fixture(t) {
  const calls = [],
    codes = new LoginCodes();
  const oauth = {
    ready: () => true,
    authorize: (s) => 'https://discord.com/?state=' + s,
    exchange: async () => ({ actor, access: 'private-access', username: 'tester', ttl: 300 }),
    guilds: async () => [
      { id: guild, name: 'visible' },
      { id: other, name: 'hidden' },
    ],
    revoke: async () => {},
  };
  const bot = async (req) => {
    calls.push(req);
    if (req.op === 'redeem') return { ...codes.redeem(req.code), clientId };
    if (req.op === 'guilds') return { ids: [guild], clientId };
    if (req.op === 'owner') throw new Failure(403);
    if (req.guild !== guild) throw new Failure(403);
    return { ok: true };
  };
  const server = createPanel({ origin, clientId, oauth, bot });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  function http(path, { cookie = '', body, csrf = '', headers = {} } = {}) {
    return new Promise((resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port: server.address().port,
          path,
          method: body ? 'POST' : 'GET',
          headers: {
            host,
            origin,
            cookie,
            'content-type': 'application/json',
            'x-csrf-token': csrf,
            ...headers,
          },
        },
        (res) => {
          let text = '';
          res.on('data', (x) => (text += x));
          res.on('end', () =>
            resolve({
              status: res.statusCode,
              text,
              headers: res.headers,
              cookie: res.headers['set-cookie']?.at(-1).split(';')[0],
              json: () => JSON.parse(text),
            })
          );
        }
      );
      req.on('error', reject);
      req.end(body ? JSON.stringify(body) : undefined);
    });
  }
  async function login(owner = false) {
    const code = codes.issue({ actor, username: 'test', guild, name: 'visible', owner });
    const { cookie } = await http('/auth/code', { body: { code } });
    const { csrf } = (await http('/api/session', { cookie })).json();
    assert.ok(csrf);
    return { cookie, csrf, code };
  }
  return { http, login, calls, oauth };
}
test('admin requires owner or administrator bit; does not truncate permissions', () => {
  assert.equal(canAdmin({ owner: true }), true);
  assert.equal(canAdmin({ permissions: '32' }), false);
  assert.equal(canAdmin({ permissions: '9007199254741000' }), true);
  assert.equal(canAdmin({ permissions: 'broken' }), false);
});
test('one-use codes expire, and issuing a new code invalidates the previous one', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const codes = new LoginCodes(),
    a = codes.issue({ actor, guild }),
    b = codes.issue({ actor, guild });
  assert.throws(() => codes.redeem(a));
  t.mock.timers.tick(90001);
  assert.throws(() => codes.redeem(b));
});
test('rejects unknown hosts, anonymous data and old global endpoints', async (t) => {
  const { http, calls } = await fixture(t);
  for (const path of ['/api/status', '/api/guilds/' + guild, '/.env', '/api/modules', '/constructor'])
    assert.equal((await http(path)).status, 401);
  assert.equal((await http('/', { headers: { host: 'other.test' } })).status, 403);
  const s = await http('/api/session');
  assert.deepEqual(s.json(), { loggedIn: false, oauth: true });
  assert.match(s.headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(calls.length, 0);
});
test('Discord code login cannot be replayed or used for another guild', async (t) => {
  const { http, login, calls } = await fixture(t);
  const { cookie, csrf, code } = await login();
  assert.equal((await http('/auth/code', { body: { code } })).status, 401);
  assert.equal((await http('/api/guilds/' + guild, { cookie })).status, 200);
  assert.equal((await http('/api/guilds/' + other, { cookie })).status, 403);
  assert.equal((await http('/api/guilds/' + other + '/toggle', { cookie, csrf, body: {} })).status, 403);
  assert.ok(!calls.some((x) => x.guild === other));
});
test('mutations require exact origin, csrf, json and live session', async (t) => {
  const { http, login } = await fixture(t);
  const { cookie, csrf } = await login();
  const path = '/api/guilds/' + guild + '/toggle';
  const options = { cookie, csrf, body: { id: 'channels', enabled: true } };
  assert.equal((await http(path, { ...options, csrf: 'no' })).status, 403);
  for (const headers of [
    { origin: 'https://other.test' },
    { 'sec-fetch-site': 'cross-site' },
    { 'content-type': 'text/plain' },
  ])
    assert.equal((await http(path, { ...options, headers })).status, 403);
  assert.equal((await http(path, options)).status, 200);
  assert.equal((await http('/auth/logout', options)).status, 200);
  assert.equal((await http(path, options)).status, 401);
});
test('oauth state is bound to the browser and consumed on first use', async (t) => {
  const { http } = await fixture(t);
  const r = await http('/auth/discord');
  const state = new URL(r.headers.location).searchParams.get('state');
  const path = '/auth/callback?code=ok&state=' + state;
  assert.equal((await http(path)).headers.location, '/?login=failed');
  const cb = await http(path, { cookie: r.cookie });
  assert.equal(cb.headers.location, '/');
  assert.match(cb.headers['set-cookie'].at(-1), /__Host-malina=.*HttpOnly; Secure; SameSite=Lax/);
  assert.equal((await http(path, { cookie: r.cookie })).headers.location, '/?login=failed');
  const list = await http('/api/session', { cookie: cb.cookie });
  assert.equal(list.json().guilds.length, 1);
  assert.doesNotMatch(list.text, /private-access|hidden/);
});
test('revoked OAuth rights deny reads and writes immediately', async (t) => {
  const { http, oauth } = await fixture(t);
  const r = await http('/auth/discord');
  const { cookie } = await http('/auth/callback?code=ok&' + new URL(r.headers.location).searchParams, {
    cookie: r.cookie,
  });
  const { csrf } = (await http('/api/session', { cookie })).json();
  oauth.guilds = async () => [];
  assert.equal((await http('/api/guilds/' + guild, { cookie })).status, 403);
  assert.equal((await http('/api/guilds/' + guild + '/channels', { cookie, csrf, body: {} })).status, 403);
});
test('secret setup requires a fresh verified application owner, never a regular admin', async (t) => {
  const { http, login, oauth } = await fixture(t);
  oauth.ready = () => false;
  for (const owner of [false, true]) {
    const { cookie, csrf } = await login(owner);
    assert.equal((await http('/api/setup', { cookie, csrf, body: { secret: 'no' } })).status, 403);
  }
});
test('OAuth credentials checked before exclusive private save and never returned', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'malina-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const secretPath = join(dir, 'key');
  const value = 'x'.repeat(32);
  let ok = false;
  const auth = discordAuth({
    clientId,
    origin,
    secretPath,
    request: async (url, opt) => {
      assert.match(url, /discord.com\/api\/v10\/oauth2\/token$/);
      assert.equal(opt.redirect, 'error');
      return Response.json({ access_token: 'yes' }, { status: ok ? 200 : 401 });
    },
  });
  await assert.rejects(auth.setup(value));
  assert.equal(auth.ready(), false);
  ok = true;
  await auth.setup(value);
  assert.equal(statSync(secretPath).mode & 0o777, 0o600);
  await assert.rejects(auth.setup(value));
  assert.ok(!auth.authorize('xyz').includes(value));
});
test('bounded rate limits and expiry', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const limits = new Expiring(2);
  limits.hit('a', 1, 10);
  limits.hit('b', 1, 10);
  assert.throws(() => limits.hit('a', 1));
  assert.throws(() => limits.hit('c', 1));
  t.mock.timers.tick(11);
  limits.hit('c', 1);
});
test(
  'private socket preserves error status without leaking exceptions',
  { skip: process.platform === 'win32' },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'malina-')),
      path = join(dir, 'sock');
    const s = serveBot(async (m) => {
      if (!m.ok) throw new Failure(403);
      return m;
    }, path);
    await once(s, 'listening');
    t.after(() => {
      s.close();
      rmSync(dir, { recursive: true });
    });
    assert.equal(statSync(path).mode & 0o777, 0o660);
    assert.deepEqual(await botCall({ ok: true }, path), { ok: true });
    await assert.rejects(botCall({}, path), { status: 403 });
  }
);
