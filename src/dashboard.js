import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { realpathSync } from 'node:fs';
import { release } from './module-host.js';
import { botCall } from './ipc.js';
import { discordAuth } from './oauth.js';
import { Failure, Expiring, random, requireThat, exact, readBody, snowflake } from './policy.js';

const headers = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'",
};
const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/malina.svg', ['malina.svg', 'image/svg+xml']],
]);
function send(res, status, value, type = 'application/json') {
  res.writeHead(status, { ...headers, 'Content-Type': type + '; charset=utf-8' });
  res.end(type === 'application/json' ? JSON.stringify(value) : value);
}
function cookie(res, name, value, ttl) {
  res.appendHeader(
    'Set-Cookie',
    '__Host-' + name + '=' + value + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + ttl
  );
}
function readCookie(req, name) {
  return req.headers.cookie
    ?.split(/;\s*/)
    .find((s) => s.startsWith('__Host-' + name + '='))
    ?.split('=')[1];
}
function redirect(res, url) {
  res.writeHead(303, { ...headers, Location: url });
  res.end();
}
export function createPanel({ origin, clientId, oauth, bot = botCall }) {
  requireThat(new URL(origin).origin === origin && origin.startsWith('https://') && snowflake(clientId));
  const host = new URL(origin).host;
  const sessions = new Expiring(),
    flows = new Expiring(),
    limits = new Expiring(10000);
  const cleanup = setInterval(() => {
    sessions.prune();
    flows.prune();
    limits.prune();
  }, 30000);
  cleanup.unref();
  const server = http.createServer(
    { maxHeaderSize: 12288, requestTimeout: 12000, headersTimeout: 8000 },
    async (req, res) => {
      try {
        requireThat(req.headers.host === host && req.url.startsWith('/') && !req.url.startsWith('//'), 403);
        const ip = req.headers['x-real-ip'] || req.socket.remoteAddress;
        limits.hit('ip:' + ip, 140);
        const url = new URL(req.url, origin);
        const path = url.pathname;
        const get = req.method === 'GET';
        const post = req.method === 'POST';
        requireThat(get || post, 405);
        if (get && assets.has(path)) {
          const [file, type] = assets.get(path);
          return send(res, 200, await readFile(join(await release(), 'web', file)), type);
        }
        const sid = readCookie(req, 'malina');
        function login(identity, ttl) {
          const key = random();
          sessions.take(sid);
          sessions.set(key, { ...identity, csrf: random(), created: Date.now() }, ttl * 1000);
          cookie(res, 'malina', key, ttl);
        }
        if (get && path === '/auth/discord') {
          limits.hit('login:' + ip, 10);
          const state = random(),
            nonce = random();
          const location = oauth.authorize(state);
          flows.set(nonce, state, 300000);
          cookie(res, 'oauth', nonce, 300);
          return redirect(res, location);
        }
        if (get && path === '/auth/callback') {
          const state = flows.take(readCookie(req, 'oauth'));
          cookie(res, 'oauth', '', 0);
          if (!state || url.searchParams.get('state') !== state || url.searchParams.has('error'))
            return redirect(res, '/?login=failed');
          try {
            const identity = await oauth.exchange(url.searchParams.get('code'));
            login(identity, identity.ttl);
            return redirect(res, '/');
          } catch {
            return redirect(res, '/?login=failed');
          }
        }
        if (post) {
          requireThat(
            req.headers.origin === origin &&
              (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin'),
            403
          );
          if (path === '/auth/code') {
            limits.hit('code:' + ip, 8);
            const input = await readBody(req, 256);
            exact(input, ['code']);
            const identity = await bot({ op: 'redeem', code: input.code });
            requireThat(
              identity.clientId === clientId && snowflake(identity.actor) && snowflake(identity.guild),
              403
            );
            login(identity, 1200);
            return send(res, 200, { ok: true });
          }
        }
        const user = sessions.get(sid);
        if (get && path === '/api/session' && !user)
          return send(res, 200, { loggedIn: false, oauth: oauth.ready() });
        requireThat(user, 401);
        if (post)
          requireThat(
            req.headers['x-csrf-token'] === user.csrf && req.headers['content-type'] === 'application/json',
            403
          );
        if (post && path === '/auth/logout') {
          sessions.take(sid);
          cookie(res, 'malina', '', 0);
          oauth.revoke(user.access).catch(() => {});
          return send(res, 200, { ok: true });
        }
        const { actor } = user;
        if (post && path === '/api/setup') {
          requireThat(user.owner && user.guild && !oauth.ready() && Date.now() - user.created < 300000, 403);
          limits.hit('setup:' + actor, 4);
          const input = await readBody(req, 512);
          exact(input, ['secret']);
          await bot({ op: 'owner', actor, guild: user.guild });
          await oauth.setup(input.secret);
          return send(res, 200, { ok: true });
        }
        if (get && path === '/api/session') {
          const candidates = user.guild
            ? [{ id: user.guild, name: user.name }]
            : await oauth.guilds(user.access);
          const { ids, clientId: app } = await bot({ op: 'guilds', input: candidates.map((g) => g.id) });
          requireThat(app === clientId, 403);
          const guilds = candidates.filter((g) => ids.includes(g.id));
          return send(res, 200, {
            loggedIn: true,
            username: user.username,
            csrf: user.csrf,
            guilds,
            oauth: oauth.ready(),
            single: !!user.guild,
            setup: !!(user.owner && !oauth.ready() && Date.now() - user.created < 300000),
          });
        }
        const match = /^\/api\/guilds\/([1-9]\d{16,19})(?:\/(toggle|announcements|channels))?$/.exec(path);
        requireThat(match, 404);
        const [, guild, op] = match;
        requireThat(op ? post : get, 405);
        const input = post ? await readBody(req, 14000) : undefined;
        const allowed = user.guild
          ? user.guild === guild
          : (await oauth.guilds(user.access)).some((g) => g.id === guild);
        requireThat(allowed && sessions.get(sid) === user, 403);
        return send(res, 200, await bot({ op: op || 'view', guild, actor, input }));
      } catch (e) {
        if (!res.headersSent) {
          if (e instanceof Failure && e.status === 401 && req.url.startsWith('/api/')) {
            sessions.take(readCookie(req, 'malina'));
            cookie(res, 'malina', '', 0);
          }
          send(res, e instanceof Failure ? e.status : 503, { ok: false });
        } else res.end();
      }
    }
  );
  server.keepAliveTimeout = 5000;
  server.maxConnections = 256;
  server.on('close', () => clearInterval(cleanup));
  return server;
}
if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  const { PUBLIC_ORIGIN: origin, DISCORD_CLIENT_ID: clientId, DISCORD_CLIENT_SECRET: secret } = process.env;
  const oauth = discordAuth({ origin, clientId, secret });
  const server = createPanel({ origin, clientId, oauth });
  server.listen(Number(process.env.MALINA_PORT ?? 8787), '127.0.0.1', () =>
    console.log('Malina panel ready', server.address().port)
  );
}
