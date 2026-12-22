import { readFile } from 'node:fs/promises';
import { chmodSync, chownSync } from 'node:fs';
import http from 'node:http';
import { readBody, Expiring, random, snowflake, requireThat, Failure } from '../policy.js';
import { arrange } from '../channel-order.js';
import { engine } from './engine.js';
import { check } from './youtube.js';
import { password } from './store.js';
const documents = ['/live', '/listen', '/overlay'];
const resources = ['live.js', 'live-language.js', 'live-player.js', 'live.css'];
export const liveAsset = (path) => documents.includes(path) || resources.includes(path.slice(1));
export async function serve(req, res, path, headers) {
  const file = documents.includes(path) ? 'live.html' : path.slice(1);
  const type = file.endsWith('.html') ? 'text/html' : file.endsWith('.js') ? 'text/javascript' : 'text/css';
  const h = { ...headers, 'Content-Type': type + '; charset=utf-8' };
  if (path === '/live' || path === '/listen') {
    h['Referrer-Policy'] = 'strict-origin-when-cross-origin';
    h['Content-Security-Policy'] =
      "default-src 'none'; script-src 'self' https://www.youtube.com https://s.ytimg.com; style-src 'self'; connect-src 'self'; img-src 'self' https://i.ytimg.com; frame-src https://www.youtube.com https://www.youtube-nocookie.com; font-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'";
  } else if (path === '/overlay')
    h['Content-Security-Policy'] = headers['Content-Security-Policy'].replace(
      "img-src 'self'",
      "img-src 'self' https://i.ytimg.com"
    );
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
      const out = b.op === 'config' ? core.discordConfig(guild) : await core.discord(guild, b);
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
  let hashing = 0;
  async function handle({ req, res, path, ip, headers, send, cookie, readCookie, authenticate }) {
    try {
      if (path === '/api/live/time' && req.method === 'GET') return send(res, 200, { server: Date.now() });
      requireThat(req.method === 'POST', 405);
      const b = await readBody(req, 15000);
      check(b && typeof b.op === 'string');
      let r, kind, valid, recheck;
      if (path === '/api/live/admin') {
        const { user, view, active, refresh } = await authenticate(b.guild);
        valid = active;
        recheck = refresh;
        const channels = arrange(view.inventory.channels).flatMap((g) =>
          g.children
            .filter((x) => x.type === 'GuildText' && x.view && x.send && x.history)
            .map((x) => ({
              id: x.id,
              name: (g.category?.name ? g.category.name + ' / ' : '') + '#' + x.name,
            }))
        );
        const actor = { admin: true, source: 'web', name: user.username, id: user.actor };
        if (b.op !== 'stream') return send(res, 200, await core.admin(b.guild, b, actor, channels, valid));
        r = core.room(b.room, b.guild);
        kind = 'admin';
      } else if (path === '/api/live/guest') {
        if (b.op === 'directory') return send(res, 200, core.list());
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
          let id = readCookie(req, 'listener');
          if (!/^[\w-]{43}$/.test(id || '')) {
            id = random();
            cookie(res, 'listener', id, 86400 * 30);
          }
          const token = random();
          guests.set(
            token,
            {
              room: r.id,
              epoch,
              id,
              name: typeof b.name === 'string' && b.name.trim() ? b.name.trim().slice(0, 32) : 'Guest',
            },
            86400000
          );
          return send(res, 200, { token });
        }
        const guest = guests.get(b.token);
        valid = () =>
          !!guest && guest.room === r.id && guest.epoch === core.epoch(r) && guests.get(b.token) === guest;
        check(valid(), 'join');
        kind = 'guest';
        if (b.op !== 'stream') {
          check(b.op === 'request' || b.op === 'vote', 'denied');
          limits.hit('listener:' + r.id + ':' + ip, 12);
          const result = await core.act(r, b, { source: 'web', name: guest.name, id: guest.id }, valid);
          return send(res, 200, { pending: result.pending, votes: result.votes });
        }
      } else if (path === '/api/live/overlay') {
        r = core.room(b.room);
        kind = b.kind;
        valid = () => r.overlay === b.token;
        check(b.op === 'stream' && valid() && ['chat', 'now', 'queue', 'alert'].includes(kind), 'denied');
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
    close() {
      ipc?.close();
      core.close();
    },
  };
}
