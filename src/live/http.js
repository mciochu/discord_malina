import { readFile } from 'node:fs/promises';
import { chmodSync, chownSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
const { WebSocketServer } = createRequire(new URL('./provider/package.json', import.meta.url))('ws');
const overlayKinds = ['chat', 'now', 'queue', 'alert'];
import { readBody, Expiring, random, snowflake, requireThat, Failure } from '../policy.js';
import { arrange } from '../channel-order.js';
import { engine, overlayToken } from './engine.js';
import { check } from './youtube.js';
import { password } from './store.js';
import { sharedConversationChannel } from './room.js';
import { communityGuild } from '../../web/genshin-channels.js';
const documents = ['/live', '/listen', '/overlay', '/song-request'];
const resources = ['live.js', 'live-language.js', 'live-player.js', 'live.css', 'overlay.js', 'overlay.css'];
const sourcePath = /^\/overlay\/(tiktok|obs)\/(now|queue|chat|alert)\/[\w-]{36}\/[\w-]{43}(?:\/green)?\/?$/;
export const liveAsset = (path) =>
  sourcePath.test(path) || documents.includes(path) || resources.includes(path.slice(1));
export async function serve(req, res, path, headers) {
  if (sourcePath.test(path)) path = '/overlay';
  const file = path === '/overlay' ? 'overlay.html' : documents.includes(path) ? 'live.html' : path.slice(1);
  const type = file.endsWith('.html') ? 'text/html' : file.endsWith('.js') ? 'text/javascript' : 'text/css';
  const h = { ...headers, 'Content-Type': type + '; charset=utf-8' };
  if (path === '/live' || path === '/listen' || path === '/song-request') {
    h['Referrer-Policy'] = 'strict-origin-when-cross-origin';
    h['Content-Security-Policy'] =
      "default-src 'none'; script-src 'self' https://www.youtube.com https://s.ytimg.com; style-src 'self'; connect-src 'self'; img-src 'self' https://i.ytimg.com; frame-src https://www.youtube.com https://www.youtube-nocookie.com; font-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'";
    if (path === '/live')
      h['Content-Security-Policy'] = h['Content-Security-Policy'].replace(
        "img-src 'self' https://i.ytimg.com",
        "img-src 'self' https://i.ytimg.com https://cdn.discordapp.com"
      );
  } else if (path === '/overlay') {
    // This document contains no login or privileged controls and can be embedded.
    delete h['X-Frame-Options'];
    delete h['Cross-Origin-Opener-Policy'];
    delete h['Cross-Origin-Resource-Policy'];
    h['Content-Security-Policy'] = headers['Content-Security-Policy']
      .replace("img-src 'self'", "img-src 'self' https://i.ytimg.com")
      .replace("connect-src 'self'", "connect-src 'self' wss://" + req.headers.host)
      .replace("frame-ancestors 'none'", 'frame-ancestors *');
  }
  const data = await readFile(new URL('../../web/' + file, import.meta.url));
  res.writeHead(200, h);
  res.end(req.method === 'HEAD' ? undefined : data);
}
function bridge(core, path, gid) {
  const srv = http.createServer({ requestTimeout: 5000, maxHeaderSize: 2048 }, async (req, res) => {
    try {
      check(req.method === 'POST' && req.url === '/discord');
      const { guild, b } = await readBody(req, 4096);
      check(snowflake(guild));
      const out = b.op === 'config' ? core.discordConfig(guild) : b.op === 'ranking' ? core.discordRanking(guild,b.period) : b.op === 'ranking-card' ? core.discordRankingCard(guild,b) : b.op === 'ranking-profile' ? core.discordRankingRead(guild,b,'profile') : b.op === 'ranking-view' ? core.discordRankingRead(guild,b,'view') : b.op === 'account-link' ? core.discordAccountLink(guild,b) : b.op === 'liveAnnouncements' ? core.discordLiveAnnouncements(guild,b) : await core.discord(guild, b);
      res.end(JSON.stringify(out));
    } catch (e) {
      res.end(JSON.stringify({ error: e.live || 'busy' }));
    }
  });
  srv.on('error', () => console.error('Malina LIVE IPC unavailable'));
  srv.listen(path, () => {
    chownSync(path, process.getuid(), Number(gid));
    chmodSync(path, 0o660);
  });
  return srv;
}
export function liveService(options) {
  const core = engine(options),
    limits = new Expiring(5000),
    guests = new Expiring(4000);
  const ipc = options.gid ? bridge(core, '/run/malina-live/panel.sock', options.gid) : null;
  let hashing = 0, closed=false;
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false });
  const permitted = (r, b) => r.overlay === b.token || overlayToken(r, b.kind) === b.token;
  function overlayAccess(b) {
    check(
      b && typeof b.room === 'string' && typeof b.token === 'string' && overlayKinds.includes(b.kind),
      'denied'
    );
    const r = core.room(b.room);
    check(permitted(r, b), 'denied');
    return r;
  }
  function attach(server) {
    const host = new URL(options.origin).host;
    server.on('upgrade', (req, socket, head) => {
      try {
        requireThat(
          !closed && req.url === '/api/live/overlay-ws' &&
            req.headers.host === host &&
            req.headers.origin === options.origin &&
            sockets.clients.size < 128,
          403
        );
        limits.hit('overlay-ws:' + (req.headers['x-real-ip'] || req.socket.remoteAddress), 30);
        sockets.handleUpgrade(req, socket, head, (ws) => {
          let off,
            interval,
            authorized = false,
            alive = true;
          const deadline = setTimeout(() => ws.terminate(), 5000);
          deadline.unref();
          ws.on('error', () => ws.terminate());
          ws.once('close', () => {
            clearTimeout(deadline);
            clearInterval(interval);
            off?.();
          });
          ws.on('pong', () => {
            alive = true;
          });
          ws.on('message', (raw, binary) => {
            if (authorized || binary) return ws.close(1008, 'read only');
            try {
              const b = JSON.parse(raw.toString()),
                r = overlayAccess(b);
              check(!b.op || ['snapshot', 'stream'].includes(b.op), 'denied');
              const valid = () => permitted(r, b);
              authorized = true;
              clearTimeout(deadline);
              off = core.subscribe(r, {
                kind: b.kind,
                valid,
                write(frame) {
                  if (ws.readyState !== 1 || ws.bufferedAmount > 128000) return ws.terminate();
                  if (frame.startsWith('data: ')) ws.send(frame.slice(6).trim());
                },
                stop: () => ws.close(1008, 'revoked'),
              });
              interval = setInterval(() => {
                if (!valid()) return ws.close(1008, 'revoked');
                if (!alive) return ws.terminate();
                alive = false;
                ws.ping();
                // Native pings are invisible to browser JS. Let it detect half-open streams too.
                if (ws.bufferedAmount < 128000) ws.send('{"type":"heartbeat"}');
              }, 15000);
              interval.unref();
            } catch {
              ws.close(1008, 'denied');
            }
          });
        });
      } catch {
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      }
    });
  }
  async function handle({ req, res, path, ip, headers, send, authenticate, listener }) {
    try {
      requireThat(!closed,503);
      if (path === '/api/live/time' && req.method === 'GET') return send(res, 200, { server: Date.now() });
      if (path === '/api/live/overlay' && req.method === 'GET') {
        const q = new URL(req.url, options.origin).searchParams;
        const auth = req.headers.authorization || '';
        const b = {
          room: q.get('room'),
          kind: q.get('kind'),
          token: auth.startsWith('Bearer ') ? auth.slice(7) : '',
        };
        const r = overlayAccess(b);
        return send(res, 200, core.state(r, b.kind));
      }
      requireThat(req.method === 'POST', 405);
      const b = await readBody(req, 15000);
      check(b && typeof b.op === 'string');
      let r, kind, valid, recheck;
      async function submit() {
        check(b.op === 'request' || b.op === 'vote', 'denied');
        const { actor, active } = await listener();
        limits.hit('listener:' + r.id + ':' + ip, 12);
        const {
          pending,
          votes,
          position,
          waitSeconds,
          waitingPaused,
          threshold,
          votePassed,
          added,
          skipped,
          blocked,
        } = await core.act(r, b, actor, () => active() && valid());
        return send(res, 200, {
          pending,
          votes,
          position,
          waitSeconds,
          waitingPaused,
          threshold,
          votePassed,
          added,
          skipped,
          blocked,
        });
      }
      if (path === '/api/live/public') {
        r = core.primary();
        kind = 'public';
        valid = () => true;
        if (b.op !== 'stream') return await submit();
      } else if (path === '/api/live/admin') {
        const { user, view, active, refresh, role } = await authenticate(b.guild);
        valid = active;
        recheck = refresh;
        if (role === 'moderator') {
          const actor = { mod: true, source: 'web', name: user.username, id: user.actor };
          if (b.op !== 'stream') return send(res, 200, await core.operator(b.guild, b, actor, valid));
          r = core.primary(b.guild);
          check(b.room === r.id, 'denied');
          kind = 'moderator';
        } else {
          if (role === 'host' && b.op !== 'init') check(b.room === core.primary(b.guild).id, 'denied');
          const channels = arrange(view.inventory?.channels ?? []).flatMap((g) =>
            g.children
              .filter((x) => x.type === 'GuildText' && x.view && x.send && x.history)
              .map((x) => ({
                id: x.id,
                name: (g.category?.name ? g.category.name + ' / ' : '') + '#' + x.name,
              }))
          );
          const actor = {
            admin: true,
            owner: role === 'owner',
            source: 'web',
            name: user.username,
            id: user.actor,
          };
          if (b.op === 'staffDirectory') {
            check(b.room === core.primary(b.guild).id, 'denied');
            check(
              typeof b.query === 'string' &&
                b.query.length <= 80 &&
                (b.after === '' || snowflake(b.after)) &&
                (!b.query || !b.after)
            );
            limits.hit('staff:' + user.actor, 20);
            const directory = await options.members({
              guild: b.guild,
              actor: user.actor,
              input: { query: b.query, after: b.after },
            });
            check(valid(), 'denied');
            return send(res, 200, { ...directory, tiktok: core.staffCandidates(b.guild) });
          }
          if (b.op !== 'stream') {
            const result = await core.admin(b.guild, b, actor, channels, valid);
            if (b.op !== 'init') return send(res, 200, result);
            // Only already authorized admins see their available mapped
            // channels; a failed check must not look like a conflict-free setup.
            let sharedChannels = [];
            if (b.guild === communityGuild) {
              sharedChannels = null;
              try {
                const mapping = await options.naturalMapping?.({ guild: b.guild, actor: user.actor, input: null });
                if (mapping?.channels)
                  sharedChannels = channels.filter(c => sharedConversationChannel(mapping, c.id)).map(c => c.id);
              } catch {}
            }
            check(valid(), 'denied');
            return send(res, 200, { ...result, mode: role, sharedChannels });
          }
          r = core.room(b.room, b.guild);
          kind = 'admin';
        }
      } else if (path === '/api/live/guest') {
        r = core.room(b.room);
        if (b.op === 'join') {
          limits.hit('join:' + ip, 15);
          check(!r.config.private || b.invite === r.invite, 'private');
          const epoch = core.epoch(r);
          if (r.pass) {
            limits.hit('pin:' + ip + ':' + r.id, 6);
            check(hashing < 2, 'busy');
            hashing++;
            try {
              await password(b.code, r.pass);
            } finally {
              hashing--;
            }
          }
          check(epoch === core.epoch(r), 'stale');
          const token = random();
          guests.set(token, { room: r.id, epoch }, 86400000);
          return send(res, 200, { token });
        }
        const guest = guests.get(b.token);
        valid = () =>
          !!guest && guest.room === r.id && guest.epoch === core.epoch(r) && guests.get(b.token) === guest;
        check(valid(), 'join');
        kind = 'guest';
        if (b.op !== 'stream') return await submit();
      } else if (path === '/api/live/overlay') {
        r = overlayAccess(b);
        kind = b.kind;
        valid = () => permitted(r, b);
        if (b.op === 'snapshot') return send(res, 200, core.state(r, kind));
        check(b.op === 'stream' && valid(), 'denied');
      } else throw new Failure(404);
      requireThat(valid(), 403);
      let off,
        timer,
        checking = false,
        last = Date.now();
      const stop = () => {
        clearInterval(timer);
        off?.();
        res.end();
      };
      const write = (value) => {
        if (res.destroyed || res.writableLength > 512000) return stop();
        if (!res.headersSent)
          res.writeHead(200, {
            ...headers,
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-store, no-transform',
            'X-Accel-Buffering': 'no',
          });
        res.write(value);
      };
      off = core.subscribe(r, { kind, valid, write, stop });
      res.once('close', () => {
        clearInterval(timer);
        off();
      });
      timer = setInterval(async () => {
        if (!valid()) return stop();
        write(': ping\n\n');
        if (recheck && !checking && Date.now() - last >= 120000) {
          checking = true;
          try {
            await recheck();
            last = Date.now();
          } catch {
            stop();
          } finally {
            checking = false;
          }
        }
      }, 15000);
      timer.unref();
    } catch (e) {
      if (res.headersSent) return res.end();
      if (e instanceof Failure) throw e;
      send(res, e.live ? 400 : 503, { error: e.live || 'busy' });
    }
  }
  return {
    handle,
    core,
    attach,
    close() {
      if(closed)return;
      closed=true;
      ipc?.close();
      ipc?.closeAllConnections();
      try{core.close();}finally{
        for (const ws of sockets.clients) ws.terminate();
        sockets.close();
      }
    },
  };
}
