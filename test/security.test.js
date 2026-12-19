import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { mkdtempSync, statSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPanel } from '../src/dashboard.js';
import { discordAuth } from '../src/oauth.js';
import { canAdmin, Expiring, Failure } from '../src/policy.js';
import { serveBot, botCall } from '../src/ipc.js';

const guild = '123456789012345678',
  other = '234567890123456789',
  actor = '345678901234567890',
  clientId = '456789012345678901';
const host = 'malina.test',
  origin = 'https://' + host;
async function fixture(t) {
  const calls = [];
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
    if (req.op === 'guilds') return { ids: [guild], clientId };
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
  async function login() {
    const start = await http('/auth/discord');
    const { cookie } = await http('/auth/callback?code=ok&' + new URL(start.headers.location).searchParams, {
      cookie: start.cookie,
    });
    const { csrf } = (await http('/api/session', { cookie })).json();
    assert.ok(csrf);
    return { cookie, csrf };
  }
  return { http, login, calls, oauth };
}
test('admin requires owner or administrator bit; does not truncate permissions', () => {
  assert.equal(canAdmin({ owner: true }), true);
  assert.equal(canAdmin({ permissions: '32' }), false);
  assert.equal(canAdmin({ permissions: '9007199254741000' }), true);
  assert.equal(canAdmin({ permissions: 'broken' }), false);
});
test('legacy code route stays closed even when OAuth configuration is missing', async (t) => {
  const { http, calls, oauth } = await fixture(t);
  for (const ready of [true, false]) {
    oauth.ready = () => ready;
    const r = await http('/auth/code', { body: { code: 'unused' } });
    assert.equal(r.status, 404);
    assert.equal(r.cookie, undefined);
    assert.equal((await http('/api/session')).json().loggedIn, false);
  }
  assert.deepEqual(calls, []);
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
test('a session cannot access a guild where the bot is missing', async (t) => {
  const { http, login } = await fixture(t);
  const { cookie, csrf } = await login();
  assert.equal((await http('/api/guilds/' + guild, { cookie })).status, 200);
  assert.equal((await http('/api/guilds/' + other, { cookie })).status, 403);
  assert.equal((await http('/api/guilds/' + other + '/toggle', { cookie, csrf, body: {} })).status, 403);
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
test('authenticated sessions cannot edit OAuth credentials or exchange legacy codes', async (t) => {
  const { http, login, calls } = await fixture(t);
  const { cookie, csrf } = await login();
  const count = calls.length;
  for (const path of ['/api/setup', '/auth/code']) {
    assert.equal((await http(path, { cookie, csrf, body: {} })).status, 404);
  }
  assert.equal(calls.length, count);
});
test('existing private OAuth settings survive the migration without a writable setup endpoint', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'malina-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const secretPath = join(dir, 'oauth.secret');
  const disabled = discordAuth({ clientId, origin, secretPath });
  assert.equal(disabled.ready(), false);
  assert.throws(() => disabled.authorize('state'), { status: 503 });
  const value = 'test-private-value';
  writeFileSync(secretPath, value, { mode: 0o600 });
  const auth = discordAuth({ clientId, origin, secretPath });
  assert.equal(auth.ready(), true);
  assert.equal(auth.setup, undefined);
  assert.ok(!auth.authorize('xyz').includes(value));
  assert.equal(readFileSync(secretPath, 'utf8'), value);
});
test('OAuth exchange uses the configured secret and filters non-admin guilds', async () => {
  const secret = 'test-value';
  const auth = discordAuth({
    origin,
    clientId,
    secret,
    request: async (url, opt) => {
      if (url.endsWith('/oauth2/token')) {
        assert.equal(
          opt.headers.Authorization,
          'Basic ' + Buffer.from(clientId + ':' + secret).toString('base64')
        );
        assert.equal(opt.body.get('grant_type'), 'authorization_code');
        assert.equal(opt.body.get('redirect_uri'), origin + '/auth/callback');
        return Response.json({ access_token: 'access', scope: 'guilds identify', expires_in: 7200 });
      }
      assert.equal(opt.headers.Authorization, 'Bearer access');
      return Response.json(
        url.endsWith('/users/@me')
          ? { id: actor, username: 'test' }
          : [
              { id: guild, name: 'visible', permissions: '8' },
              { id: other, name: 'hidden', permissions: '32' },
            ]
      );
    },
  });
  const result = await auth.exchange('test');
  assert.equal(result.ttl, 3600);
  assert.deepEqual(await auth.guilds(result.access), [{ id: guild, name: 'visible' }]);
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

test('new mutation routes require authentication, CSRF and live server authorization', async (t) => {
  const { http, login, calls } = await fixture(t);
  const credentials = await login();
  for (const op of ['structure', 'roles', 'settings']) {
    const path = '/api/guilds/' + guild + '/' + op;
    assert.equal((await http(path, { body: {} })).status, 401);
    assert.equal((await http(path, { cookie: credentials.cookie, body: {} })).status, 403);
    assert.equal((await http('/api/guilds/' + other + '/' + op, { ...credentials, body: {} })).status, 403);
    assert.equal((await http(path, { ...credentials, body: {} })).status, 200);
    assert.equal(calls.at(-1).op, op);
  }
  await http('/api/guilds/' + guild + '?fresh=1', credentials);
  assert.equal(calls.at(-1).op, 'refresh');
});
