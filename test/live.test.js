import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter, once } from 'node:events';
import { request } from 'node:http';
import { createRequire } from 'node:module';
const WebSocket = createRequire(new URL('../src/live/provider/package.json', import.meta.url))('ws');
import { engine } from '../src/live/engine.js';
import { youtube, metadata, identify, playlistLink } from '../src/live/youtube.js';
import { position, parse } from '../src/live/room.js';
import { normalize, watch } from '../src/live/tiktok.js';
import { discordLive } from '../src/live/discord.js';
import { discordAuth } from '../src/oauth.js';
import { createPanel } from '../src/dashboard.js';
import { store, password } from '../src/live/store.js';

const guild = '123456789012345678',
  channel = '234567890123456789',
  user = '345678901234567890';
const one = 'M7lc1UVf-VE',
  two = 'dQw4w9WgXcQ',
  three = 'abcdefghijkl'.slice(0, 11);
const actor = { source: 'web', id: user, name: 'Guest' },
  admin = { ...actor, id: 'owner', admin: true };
const song = (video) => ({
  video,
  artist: 'Group',
  channel: 'UCChannel',
  title: 'Title ' + video,
  duration: 90,
  checked: Date.now(),
});
const catalog = () => ({
  lookup: async (q) => song(q),
  playlist: async () => ({ tracks: [song(one), song(two)] }),
});
const valid = () => true;
const opts = { catalog, origin: 'https://test.invalid', provider: () => () => {} };
function fixture(t, overrides = {}) {
  const service = engine({ ...opts, ...overrides }),
    r = service.create(guild, 'Studio');
  const run = (op, args = {}) =>
    service.admin(guild, { op, room: r.id, ...args }, admin, [{ id: channel }], valid);
  const save = (config) => run('settings', { version: r.version, config });
  t.after(() => service.close());
  return { service, r, run, save };
}
const message = (content, id) =>
  normalize('chat', {
    content,
    user: { displayId: 'Viewer', id: '50' },
    common: { msgId: id, createTime: String(Date.now() - 120) },
    userIdentity: { isModeratorOfAnchor: true },
  });
test('YouTube only • direct ID saves search, strict hosts and embed/region checks', async () => {
  const sample = {
    id: one,
    status: { embeddable: true, uploadStatus: 'processed', privacyStatus: 'public' },
    snippet: { title: 'Title', channelTitle: 'Music', channelId: 'a' },
    contentDetails: { duration: 'PT1H2M3S' },
  };
  const calls = [];
  const yt = youtube('secret', 'PL', async (url, o) => {
    assert.ok(!url.includes('secret'));
    assert.equal(o.headers['X-Goog-Api-Key'], 'secret');
    calls.push(url);
    return {
      ok: true,
      json: async () => ({ items: url.includes('/search?') ? [{ id: { videoId: one } }] : [sample] }),
    };
  });
  assert.equal(identify('https://youtu.be/' + one + '?t=50'), one);
  assert.equal(identify('https://music.youtube.com/watch?v=' + one), one);
  for (const x of [
    'http://localhost/watch?v=' + one,
    'https://youtube.com.evil.com/watch?v=' + one,
    'https://youtube.com/watch?v=abc',
    'spotify:track:x',
    'https://youtube.com@evil.com/watch?v=' + one,
  ])
    assert.throws(() => identify(x));
  assert.equal((await yt.lookup(one)).duration, 3723);
  await yt.lookup(one);
  assert.equal(calls.length, 1);
  await Promise.all([yt.lookup('Linkin Park Numb'), yt.lookup('Linkin Park Numb')]);
  assert.equal(calls.length, 2);
  for (const status of [{ madeForKids: true }, { embeddable: false }, { privacyStatus: 'private' }])
    assert.equal(metadata({ ...sample, status: { ...sample.status, ...status } }, 'PL'), undefined);
  for (const rr of [{ allowed: [] }, { blocked: ['PL'] }])
    assert.equal(
      metadata({ ...sample, contentDetails: { ...sample.contentDetails, regionRestriction: rr } }, 'PL'),
      undefined
    );
  await assert.rejects(youtube('').lookup(one), /key/);
  await assert.rejects(
    youtube('k', 'PL', async () => ({ ok: true, json: async () => ({ items: [] }) })).lookup(one),
    /unavailable/
  );
});
test('Discord OFF, chat simulation, Discord adapter and web in one ordered room, no replay', async (t) => {
  const { service, r, run, save } = fixture(t, { publicGuild: guild });
  assert.deepEqual(service.discordConfig(guild), []);
  await assert.rejects(service.discord(guild, { room: r.id, op: 'now', channel }), /disabled/);
  await save({ discord: true, channel, tiktok: true, commands: ['!sr', '!play'] });
  const event = message('!sr ' + one, '1');
  assert.ok(event.mod && event.delay >= 120);
  service.ingest(r, event);
  service.ingest(r, event);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(r.current.video, one);
  assert.equal(r.stats.chat, 1);
  const g = {
    id: guild,
    available: true,
    channels: { cache: new Map() },
    members: { me: {} },
    commands: { fetch: async () => [] },
  };
  const ch = { type: 0, guild: g, permissionsFor: () => ({ has: () => true }) };
  g.channels.cache.set(channel, ch);
  const client = { guilds: { cache: new Map([[guild, g]]) } };
  const bridge = discordLive(client, async (id, b) =>
    b.op === 'config' ? service.discordConfig(id) : service.discord(id, b)
  );
  await bridge.sync();
  let response;
  assert.equal(
    await bridge.message({
      guildId: guild,
      channelId: channel,
      author: { id: user, username: 'Alice' },
      content: two,
      channel: ch,
      reply: async (value) => (response = value),
    }),
    true
  );
  assert.ok(response.content.includes(two) && response.components.length);
  assert.equal(
    response.components[0].components.find((x) => x.label === 'Song Request').url,
    opts.origin + '/song-request'
  );
  assert.equal(parse('Song Request', r.config, true).op, 'room');
  await run('request', { q: three });
  assert.deepEqual(
    r.queue.map((x) => x.source),
    ['discord', 'web']
  );
  assert.equal(parse('!play song', r.config).q, 'song');
  assert.equal(parse('a title', r.config), undefined);
  await save({ discord: false });
  await assert.rejects(service.discord(guild, { room: r.id, op: 'skip', channel }), /disabled/);
  bridge.close();
});
test('Permission isolation, private links, moderator review, voting, cooldown and duplicates', async (t) => {
  const { service, r, save, run } = fixture(t);
  assert.throws(() => service.room(r.id, channel));
  assert.equal(service.list().length, 0);
  const view = service.state(r, 'guest');
  for (const k of ['config', 'invite', 'pending', 'overlay', 'keys', 'pass']) assert.ok(!(k in view));
  await save({ approval: true, voting: true, votes: 2, maxSeconds: 100, blockSongs: [two] });
  const add = (q) => service.act(r, { op: 'request', q }, actor);
  await assert.rejects(add(two), /blocked/);
  await add(one);
  assert.equal(r.pending.length, 1);
  await assert.rejects(add(one), /cooldown/);
  await run('approve', { id: r.pending[0].id });
  const repeat = await run('request', { q: one });
  assert.equal(repeat.position, 1);
  assert.notEqual(repeat.song.id, r.current.id);
  await assert.rejects(service.act(r, { op: 'request', q: one }, { ...actor, id: 'other' }), /duplicate/);
  await run('remove', { id: repeat.song.id });
  const id = r.current.id;
  await assert.rejects(service.act(r, { op: 'skip', id }, actor), /denied/);
  await service.act(r, { op: 'vote', id }, actor);
  await assert.rejects(service.act(r, { op: 'vote', id }, actor), /voted/);
  await service.act(r, { op: 'vote', id }, { ...actor, id: 'guest2' });
  assert.equal(r.current, null);
  await assert.rejects(run('skip', { id }), /stale/);
  await assert.rejects(run('settings', { version: 0, config: { private: false } }), /stale/);
  await save({ private: false });
  assert.equal(service.list().length, 1);
  const hash = await password('3817');
  assert.equal(await password('3817', hash), hash);
  await assert.rejects(password('3818', hash), /code/);
});
test('Concurrent additions recheck limits after async lookup', async (t) => {
  const { service, r, run, save } = fixture(t);
  await save({ maxQueue: 1 });
  await run('request', { q: one });
  const results = await Promise.allSettled(
    [two, three].map((q) => service.act(r, { op: 'request', q }, actor))
  );
  assert.equal(results.filter((x) => x.status === 'fulfilled').length, 1);
  assert.equal(r.queue.length, 1);
});
test('Persistent clock, pause, seek, order, skip, catch-up, encrypted keys and replay after restart', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'live-')),
    path = join(dir, 'live.sqlite');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let ms = Date.now(),
    s = engine({ ...opts, path, now: () => ms }),
    r = s.create(guild, 'One');
  const id = r.id,
    run = (op, args = {}) => s.admin(guild, { op, room: id, ...args }, admin, [], valid);
  await run('keys', { youtube: 'do-not-log-this-key' });
  for (const q of [one, two, three]) await run('request', { q });
  await run('move', { id: r.queue[1].id, index: 0, queueTag: s.state(r, 'admin').queueTag });
  ms += 3200;
  assert.equal(position(r, ms), 3.2);
  await run('pause', { id: r.current.id });
  ms += 5000;
  assert.equal(position(r, ms), 3.2);
  await run('seek', { id: r.current.id, seconds: 80 });
  await run('play', { id: r.current.id });
  s.close();
  ms += 15000;
  assert.ok(!readFileSync(path).includes('do-not-log-this-key'));
  s = engine({ ...opts, path, now: () => ms });
  t.after(() => s.close());
  r = s.room(id);
  assert.equal(r.current.video, three);
  assert.equal(position(r, ms), 5);
  assert.equal(r.history.length, 1);
  assert.ok(s.state(r, 'admin').keys.youtube);
  await run('skip', { id: r.current.id });
  assert.equal(r.current.video, two);
});
test('Playlist import, fallback rotation and queued requests take precedence', async (t) => {
  const { r, run, save } = fixture(t);
  await run('import', { name: 'Set', q: 'list' });
  await save({ fallback: r.lists[0].id });
  assert.equal(r.current.video, one);
  await run('request', { q: three });
  await run('skip', { id: r.current.id });
  assert.equal(r.current.video, three);
  await run('skip', { id: r.current.id });
  assert.equal(r.current.video, two);
  await run('saveList', { name: 'Copy' });
  assert.equal(r.lists[1].tracks[0].video, two);
  await run('deleteList', { id: r.lists[0].id });
  assert.equal(r.config.fallback, '');
});
test('Song Request stays scoped to one server and shows only approved tracks', async (t) => {
  const { service, r, run, save } = fixture(t, { publicGuild: guild });
  const other = service.create(channel, 'Other server');
  await service.act(other, { op: 'request', q: two }, admin);
  assert.equal(service.primary().id, r.id);
  assert.equal(service.state(service.primary(), 'public').current, null);
  await save({ approval: true });
  const result = await service.act(r, { op: 'request', q: one }, actor);
  assert.equal(result.pending, true);
  assert.equal(result.position, null);
  const pending = service.state(r, 'public');
  assert.ok(!JSON.stringify(pending).includes(one));
  assert.equal(pending.queue.length, 0);
  await run('approve', { id: result.song.id });
  assert.equal(service.state(r, 'public').current.video, one);
  assert.equal(other.current.video, two);
  await save({ web: false });
  await assert.rejects(service.act(r, { op: 'request', q: three }, actor), /disabled/);
  assert.equal(service.state(r, 'public').web, false);
});
test('Same video advances twice with distinct IDs, and explicit playlist entries play', async (t) => {
  const { service, r, run } = fixture(t);
  const first = await run('request', { q: one });
  assert.equal(first.position, 0);
  const second = await service.act(r, { op: 'request', q: one }, actor);
  const third = await run('request', { q: one });
  assert.equal(second.position, 1);
  assert.equal(third.position, 2);
  assert.equal(new Set([r.current.id, ...r.queue.map((x) => x.id)]).size, 3);
  await run('skip', { id: first.song.id });
  assert.equal(r.current.id, second.song.id);
  await run('skip', { id: second.song.id });
  assert.equal(r.current.id, third.song.id);
  await run('import', { name: 'Set', q: 'list' });
  await run('enqueueList', { id: r.lists[0].id });
  await run('skip', { id: third.song.id });
  assert.equal(r.current.video, two);
  assert.equal(r.current.source, 'playlist');
});
test('Song Request OAuth can use identify alone and cannot weaken studio validation', async () => {
  const oauth = discordAuth({
    clientId: guild,
    origin: opts.origin,
    secret: 'fixture',
    request: async (url) =>
      Response.json(
        url.endsWith('/oauth2/token')
          ? { access_token: 'a', scope: 'identify', expires_in: 3600 }
          : { id: user, username: 'Test' }
      ),
  });
  assert.equal(new URL(oauth.authorize('s', true)).searchParams.get('scope'), 'identify');
  assert.equal(new URL(oauth.authorize('s')).searchParams.get('scope'), 'identify guilds');
  assert.equal((await oauth.exchange('x', true)).actor, user);
  await assert.rejects(oauth.exchange('x'));
  assert.equal((await oauth.refresh('x', true)).access, 'a');
  await assert.rejects(oauth.refresh('x'));
});
test('Connector lifecycle • stream end, offline and lost connections wait for a new click', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let online = true,
    client,
    events = [],
    states = [];
  const makeConnection = () =>
    (client = Object.assign(new EventEmitter(), {
      fetchIsLive: async () => online,
      connect: async () => ({ roomId: '1' }),
      disconnect: () => {},
    }));
  const wait = () => new Promise((r) => setImmediate(r));
  const start = () =>
    watch({
      profile: 'demo',
      receive: (e) => events.push(e),
      status: (s) => states.push(s.state),
      load: async () => ({ makeConnection }),
    });
  let stop = start();
  await wait();
  assert.equal(states.at(-1), 'connected');
  client.emit('chat', { content: 'hello' });
  assert.equal(events[0].text, 'hello');
  client.emit('disconnected');
  assert.equal(states.at(-1), 'lost');
  const first = client;
  t.mock.timers.tick(3600000);
  await wait();
  assert.equal(client, first);
  stop();
  stop = start();
  await wait();
  assert.equal(states.at(-1), 'connected');
  client.emit('streamEnd');
  online = false;
  t.mock.timers.tick(3600000);
  await wait();
  assert.equal(states.at(-1), 'ended');
  stop();
  stop = start();
  await wait();
  assert.equal(states.at(-1), 'offline');
  stop();
});
test('Automatic chat stays quiet, reconnects only when due, stops explicitly and survives restart', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'auto-chat-'));
  const path = join(dir, 'live.sqlite');
  let ms = Date.now(),
    stops = 0;
  const attempts = [];
  const original = engine({ ...opts, path });
  const old = original.create(guild, 'Studio');
  original.close();
  const db = store(path);
  // Simulate the old configured community room without an automation preference.
  delete old.config.autoChat;
  old.config.monitor = true;
  old.config.profile = 'test123';
  old.config.discord = true;
  old.config.channel = channel;
  old.config.notice = true;
  db.save(old);
  db.close();
  const config = {
    ...opts,
    path,
    publicGuild: guild,
    now: () => ms,
    provider: (options) => {
      attempts.push(options);
      options.status({ state: 'checking' });
      return () => {
        stops++;
      };
    },
  };
  let service = engine(config);
  t.after(() => {
    service.close();
    rmSync(dir, { recursive: true, force: true });
  });
  let r = service.room(old.id);
  const run = (op, args = {}) =>
    service.admin(guild, { op, room: r.id, ...args }, admin, [{ id: channel }], valid);
  const status = () => service.state(r, 'admin').connection;
  const advance = (delta) => {
    ms += delta;
    service.pulse();
  };
  assert.equal(status().automatic, true);
  assert.ok(!('monitor' in r.config));
  assert.equal(attempts.length, 0);
  assert.equal(service.state(r, 'public').connection, undefined);
  await assert.rejects(service.act(r, { op: 'connectChat' }, actor));
  advance(14999);
  assert.equal(attempts.length, 0);
  advance(1);
  assert.equal(attempts.length, 1);
  attempts[0].status({ state: 'offline', live: false });
  assert.equal(status().state, 'offline');
  assert.equal(status().next, ms + 120000);
  assert.deepEqual(status().euler.usage, [0, 0, 0]);
  // One day of offline checks: no signatures, no repeated diagnostic rows.
  for (let i = 0; i < 720; i++) {
    advance(119999);
    assert.equal(attempts.length, i + 1);
    advance(1);
    attempts.at(-1).status({ state: 'offline', live: false });
  }
  assert.equal(attempts.length, 721);
  assert.deepEqual(status().euler.usage, [0, 0, 0]);
  assert.equal(service.state(r, 'admin').diag.length, 0);
  advance(120000);
  const first = attempts.at(-1);
  assert.ok(first.budget.reserve());
  first.status({ state: 'connected', live: true, broadcast: 'live-A' });
  assert.equal(status().state, 'connected');
  assert.equal(service.discordConfig(guild)[0].notice, null);
  const connectedCount = attempts.length;
  advance(600000);
  assert.equal(attempts.length, connectedCount);
  first.status({ state: 'lost' });
  assert.equal(status().next, ms + 15000);
  advance(14999);
  assert.equal(attempts.length, connectedCount);
  advance(1);
  assert.equal(attempts.length, connectedCount + 1);
  attempts.at(-1).status({ state: 'failed' });
  assert.equal(status().next, ms + 30000);
  advance(29999);
  assert.equal(attempts.length, connectedCount + 1);
  advance(1);
  assert.equal(attempts.length, connectedCount + 2);
  const retry = attempts.at(-1);
  const blockedUntil = ms + 600000;
  retry.budget.block(blockedUntil);
  retry.status({ state: 'limited', next: blockedUntil });
  advance(599999);
  await run('connectChat');
  assert.equal(attempts.length, connectedCount + 2);
  advance(1);
  assert.equal(attempts.length, connectedCount + 3);
  attempts.at(-1).status({ state: 'connected', live: true, broadcast: 'live-A' });
  await run('disconnectChat');
  assert.equal(status().automatic, false);
  assert.equal(status().state, 'off');
  attempts.at(-1).status({ state: 'connected', live: true, broadcast: 'stale' });
  advance(3600000);
  assert.equal(attempts.length, connectedCount + 3);
  service.close();
  service = engine(config);
  r = service.room(old.id);
  advance(3600000);
  assert.equal(status().automatic, false);
  assert.equal(attempts.length, connectedCount + 3);
  await run('connectChat');
  assert.equal(status().automatic, true);
  assert.equal(attempts.length, connectedCount + 4);
  service.close();
  service = engine(config);
  r = service.room(old.id);
  assert.equal(status().automatic, true);
  advance(15000);
  assert.equal(attempts.length, connectedCount + 5);
  assert.ok(stops >= connectedCount + 4);
});

test('Automatic chat deduplicates concurrent sessions and cancels stale profile/key callbacks', async (t) => {
  let ms = Date.now(),
    stops = 0;
  const attempts = [];
  const service = engine({
    ...opts,
    now: () => ms,
    provider: (o) => {
      attempts.push(o);
      o.status({ state: 'checking' });
      return () => {
        stops++;
      };
    },
  });
  t.after(() => service.close());
  const r = service.create(guild, 'Studio');
  const second = service.create(guild, 'Other');
  const run = (room, op, args = {}) =>
    service.admin(guild, { op, room: room.id, ...args }, admin, [{ id: channel }], valid);
  for (const room of [r, second])
    await run(room, 'settings', { version: room.version, config: { profile: 'same123' } });
  await Promise.all([run(r, 'connectChat'), run(r, 'connectChat'), run(second, 'connectChat')]);
  assert.equal(attempts.length, 1);
  const first = attempts[0];
  first.status({ state: 'connected', live: true, broadcast: 'A' });
  await run(r, 'settings', { version: r.version, config: { profile: 'new123' } });
  assert.equal(stops, 1);
  first.status({ state: 'connected', broadcast: 'stale' });
  assert.equal(service.state(r, 'admin').connection.state, 'off');
  ms += 15000;
  service.pulse();
  assert.equal(attempts.length, 2);
  assert.equal(attempts[1].profile, 'new123');
  await run(r, 'keys', { euler: 'example-0000000' });
  assert.equal(stops, 2);
  ms += 15000;
  service.pulse();
  assert.equal(attempts.length, 4);
  assert.deepEqual(
    attempts
      .slice(2)
      .map((a) => a.profile)
      .sort(),
    ['new123', 'same123']
  );
  assert.ok(attempts.slice(2).every((a) => a.key === 'example-0000000'));
  await run(r, 'disconnectChat');
  await run(second, 'disconnectChat');
  ms += 3600000;
  service.pulse();
  assert.equal(attempts.length, 4);
});
test('Manual cancellation during the live probe prevents a late connection', async () => {
  let resolveProbe,
    connections = 0;
  const probe = new Promise((resolve) => {
    resolveProbe = resolve;
  });
  const stop = watch({
    profile: 'test',
    receive: () => {},
    status: () => {},
    load: async () => ({
      makeConnection: () =>
        Object.assign(new EventEmitter(), {
          fetchIsLive: () => probe,
          connect: () => {
            connections++;
            return {};
          },
          disconnect: () => {},
        }),
    }),
  });
  await new Promise((resolve) => setImmediate(resolve));
  stop();
  resolveProbe(true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(connections, 0);
});
test('HTTP session, origin, CSRF, private PIN, overlay isolation, scoped guest and revocation', async (t) => {
  const origin = 'https://test.invalid',
    clientId = user;
  let grant = true;
  const server = createPanel({
    origin,
    clientId,
    liveOptions: { ...opts, publicGuild: guild },
    oauth: {
      ready: () => true,
      authorize: (s) => s,
      exchange: async (code, listener) => ({
        actor: listener ? channel : user,
        access: 'a',
        username: listener ? 'Guest' : 'Host',
        ttl: 300,
      }),
      guilds: async () => (grant ? [{ id: guild, owner: true, admin: true }] : []),
    },
    bot: async ({ op }) =>
      op === 'guilds' ? { clientId, ids: [guild] } : { id: guild, inventory: { channels: [] } },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  let cookie = '',
    csrf = '';
  const call = (path, body, headers = {}) =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port: server.address().port,
          path,
          method: body ? 'POST' : 'GET',
          headers: {
            host: 'test.invalid',
            origin,
            cookie,
            'content-type': 'application/json',
            'x-csrf-token': csrf,
            ...headers,
          },
        },
        (res) => {
          let data = '';
          res.on('data', (x) => {
            data += x;
            if (data.includes('"type":"state"')) {
              resolve(JSON.parse(data.split('data: ').at(-1).split('\n')[0]).data);
              res.destroy();
            }
          });
          res.on('end', () =>
            resolve({ status: res.statusCode, headers: res.headers, body: data ? JSON.parse(data) : {} })
          );
        }
      );
      req.on('error', reject);
      req.end(body ? JSON.stringify(body) : undefined);
    });
  const auth = '/api/live/admin',
    guest = '/api/live/guest',
    pub = '/api/live/public';
  const submit = {
    op: 'request',
    q: one,
    admin: true,
    source: 'discord',
    name: 'spoof',
    guild: channel,
    room: 'other',
  };
  assert.equal((await call(pub, submit)).status, 401);
  assert.equal((await call(pub, { op: 'stream', kind: 'admin' })).current, null);
  assert.equal((await call('/api/live/me')).body.loggedIn, false);
  assert.equal((await call(auth, { op: 'init', guild })).status, 401);
  const login = await call('/auth/discord');
  cookie = login.headers['set-cookie'][0].split(';')[0];
  const done = await call('/auth/callback?state=' + login.headers.location + '&code=test');
  cookie = done.headers['set-cookie'].at(-1).split(';')[0];
  assert.equal((await call(auth, { op: 'init', guild })).status, 403);
  csrf = (await call('/api/session')).body.csrf;
  const room = (await call(auth, { op: 'init', guild })).body.id;
  assert.equal((await call(auth, { op: 'new', guild, name: 'Other' })).body.error, 'denied');
  const stream = await call(auth, { op: 'stream', guild, room });
  assert.equal((await call(guest, { op: 'join', room })).status, 400);
  assert.equal(
    (await call(auth, { op: 'settings', room, guild, version: 0, config: {}, code: '1111' })).status,
    200
  );
  const join = { op: 'join', room, invite: stream.invite, code: '1111' };
  assert.equal((await call(guest, { ...join, code: '1112' })).body.error, 'code');
  const { token } = (await call(guest, join)).body;
  assert.ok(token);
  assert.equal((await call(guest, { op: 'request', room, token, q: one }, { cookie: '' })).status, 401);
  assert.equal((await call(guest, { op: 'skip', room, token })).body.error, 'denied');
  assert.equal(
    (await call('/api/live/overlay', { op: 'stream', kind: 'admin', room, token: stream.overlay })).status,
    400
  );
  assert.equal(
    (await call(guest, { op: 'request', room, token, q: one }, { origin: 'https://other.invalid' })).status,
    403
  );
  assert.equal(
    (await call(auth, { op: 'settings', room, guild, version: 1, config: {}, rotate: true })).status,
    200
  );
  assert.equal((await call(guest, { op: 'request', room, token, q: one })).body.error, 'join');
  assert.equal((await call(auth, { op: 'request', room, guild, q: one })).body.position, 0);
  for (const kind of ['now', 'queue', 'alert', 'chat']) {
    const b = { op: 'snapshot', room, kind, token: stream.overlayTokens[kind] };
    assert.equal((await call('/api/live/overlay', b, { cookie: '' })).status, 200);
    assert.equal(
      (await call('/api/live/overlay', { ...b, kind: kind === 'chat' ? 'now' : 'chat' }, { cookie: '' }))
        .status,
      400
    );
  }
  const overlay = { op: 'snapshot', room, kind: 'now', token: stream.overlay };
  const source = '/overlay/tiktok/now/' + room + '/' + stream.overlayTokens.now;
  for (const retired of ['/overlay?test=1', source + '/test', source + '/green-test'])
    assert.equal((await call(retired, undefined, { cookie: '' })).status, 404);
  const page = await new Promise((resolve, reject) => {
    request(
      {
        host: '127.0.0.1',
        port: server.address().port,
        path: source,
        headers: { host: 'test.invalid' },
      },
      (res) => {
        let html = '';
        res.on('data', (x) => (html += x));
        res.on('end', () => resolve({ status: res.statusCode, html, headers: res.headers }));
      }
    )
      .on('error', reject)
      .end();
  });
  assert.equal(page.status, 200);
  assert.match(page.html, /overlay.js/);
  assert.doesNotMatch(page.html, /live-player.js/);
  assert.match(page.headers['content-security-policy'], /wss:\/\/test.invalid/);
  const snapshot = await call('/api/live/overlay', overlay, { cookie: '' });
  assert.equal(snapshot.status, 200);
  const readUrl = '/api/live/overlay?room=' + encodeURIComponent(room) + '&kind=now';
  const fallback = await call(readUrl, undefined, { cookie: '', authorization: 'Bearer ' + stream.overlay });
  assert.equal(fallback.status, 200);
  assert.equal(fallback.body.current.video, one);
  assert.equal((await call(readUrl, undefined, { cookie: '' })).status, 400);
  assert.equal(page.headers['x-frame-options'], undefined);

  assert.equal(snapshot.body.current.video, one);
  assert.ok(!('config' in snapshot.body) && !('overlay' in snapshot.body));
  assert.equal((await call('/api/live/overlay', { ...overlay, token: 'bad' }, { cookie: '' })).status, 400);
  assert.equal((await call('/api/live/overlay', { ...overlay, op: 'skip' }, { cookie: '' })).status, 400);
  const ws = new WebSocket('ws://127.0.0.1:' + server.address().port + '/api/live/overlay-ws', {
    origin,
    headers: { Host: 'test.invalid' },
  });
  await once(ws, 'open');
  const message = once(ws, 'message');
  ws.send(JSON.stringify(overlay));
  const [frame] = await message;
  assert.equal(JSON.parse(frame).data.current.video, one);
  const closed = once(ws, 'close');
  ws.send(JSON.stringify({ ...overlay, op: 'skip' }));
  assert.equal((await closed)[0], 1008);
  const denied = new WebSocket('ws://127.0.0.1:' + server.address().port + '/api/live/overlay-ws', {
    origin: 'https://other.invalid',
    headers: { Host: 'test.invalid' },
  });
  await once(denied, 'error');
  const initial = await call(pub, { op: 'stream', guild: channel, kind: 'admin', room: 'other' });
  assert.equal(initial.current.video, one);
  for (const key of [
    'invite',
    'overlay',
    'config',
    'chat',
    'keys',
    'history',
    'pending',
    'lists',
    'stats',
    'diag',
  ])
    assert.ok(!(key in initial));
  assert.deepEqual(Object.keys(initial.current).sort(), [
    'artist',
    'duration',
    'id',
    'name',
    'source',
    'title',
    'video',
  ]);
  grant = false;
  assert.equal((await call(auth, { op: 'init', guild })).status, 403);
  const login2 = await call('/auth/discord?next=song-request');
  cookie = login2.headers['set-cookie'][0].split(';')[0];
  const callback = await call('/auth/callback?state=' + login2.headers.location + '&code=new');
  assert.equal(callback.headers.location, '/song-request');
  cookie = callback.headers['set-cookie'].at(-1).split(';')[0];
  const me = (await call('/api/live/me')).body;
  assert.equal(me.loggedIn, true);
  assert.equal(me.username, 'Guest');
  assert.equal((await call(pub, submit)).status, 403);
  csrf = me.csrf;
  assert.equal((await call(pub, submit, { origin: 'https://other.invalid' })).status, 403);
  assert.equal((await call(pub, { op: 'settings', config: { web: true } })).body.error, 'denied');
  assert.equal((await call(pub, { op: 'skip', id: initial.current.id })).body.error, 'denied');
  assert.equal((await call(pub, submit)).body.position, 1);
  assert.equal((await call(pub, submit)).body.error, 'cooldown');
  const current = await call(pub, { op: 'stream' });
  assert.equal(current.queue.length, 1);
  assert.equal(current.queue[0].source, 'web');
  assert.notEqual(current.queue[0].id, current.current.id);
  assert.equal(current.queue[0].name, 'Guest');
  assert.ok(!JSON.stringify(current).includes('spoof'));
  assert.ok(!JSON.stringify(current).includes(user));
  assert.equal(current.queue[0].owner, undefined);
  grant = true;
  assert.equal((await call(auth, { op: 'init', guild })).status, 403);
  assert.equal((await call('/api/session')).body.loggedIn, false);
  const bogus = await call('/auth/discord?next=https://other.invalid');
  cookie = bogus.headers['set-cookie'][0].split(';')[0];
  assert.equal(
    (await call('/auth/callback?state=' + bogus.headers.location + '&code=test')).headers.location,
    '/'
  );
});

test('LIVE HTTP grants only owner and selected hosts or moderators, verifies revocation and isolates privileged state', async (t) => {
  const origin = 'https://test.invalid',
    clientId = user;
  const identities = {
    owner: user,
    host: '345678901234567891',
    mod: '345678901234567892',
    admin: '345678901234567893',
    viewer: '345678901234567894',
  };
  let members = true;
  const server = createPanel({
    origin,
    clientId,
    members: async ({ guild: g, actor, input }) => {
      assert.equal(g, guild);
      assert.ok([identities.owner, identities.host].includes(actor), 'directory only for full studio');
      assert.deepEqual(input, { query: '', after: '' });
      return {
        members: [
          {
            id: identities.mod,
            name: 'Selected person',
            username: 'chosen',
            avatar: 'https://cdn.discordapp.com/embed/avatars/0.png',
          },
        ],
        next: null,
        searchOnly: false,
      };
    },
    liveOptions: {
      ...opts,
      publicGuild: guild,
      catalog: () => ({
        lookup: async (q) => ({ ...song(q), duration: q === 'longSong001' ? 3600 : 90 }),
        playlist: async (id) => {
          assert.equal(id, 'PL8hmqMPke_OVQEqiAKhgsW5yYvpqfmYlA');
          return {
            name: 'Renaissance Album fixture',
            skipped: 0,
            tracks: Array.from({ length: 14 }, (_, i) => ({
              ...song('p' + String(i).padStart(10, '0')),
              duration: 3600,
            })),
          };
        },
      }),
    },
    oauth: {
      ready: () => true,
      authorize: (s) => s,
      exchange: async (code, listener) => ({
        actor: identities[code],
        access: code,
        username: code,
        ttl: 300,
      }),
      guilds: async (access, all) =>
        members && (all || ['owner', 'host', 'admin'].includes(access))
          ? [
              {
                id: guild,
                name: 'Test Discord',
                owner: access === 'owner',
                admin: ['owner', 'host', 'admin'].includes(access),
              },
            ]
          : [],
    },
    bot: async ({ op, actor }) => {
      if (op === 'guilds') return { ids: [guild], clientId };
      if (!members || actor === identities.viewer) throw Error('denied');
      assert.ok(
        [identities.owner, identities.host, identities.admin].includes(actor),
        'moderator must not call privileged bot view'
      );
      return { id: guild, inventory: { channels: [] } };
    },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const call = (path, body, credentials = {}) =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port: server.address().port,
          path,
          method: body ? 'POST' : 'GET',
          headers: { host: 'test.invalid', origin, 'content-type': 'application/json', ...credentials },
        },
        (res) => {
          let data = '',
            settled = false;
          res.on('data', (x) => {
            data += x;
            const line = data.split('\n').find((x) => x.startsWith('data: ') && x.includes('"type":"state"'));
            if (line) {
              settled = true;
              resolve({ status: res.statusCode, body: JSON.parse(line.slice(6)).data });
              res.destroy();
            }
          });
          res.on('end', () => {
            if (!settled)
              resolve({ status: res.statusCode, headers: res.headers, body: data ? JSON.parse(data) : {} });
          });
        }
      );
      req.on('error', reject);
      req.end(body ? JSON.stringify(body) : undefined);
    });
  const sign = async (code, listener = false) => {
    const login = await call('/auth/discord?next=' + (listener ? 'song-request' : 'live'));
    const flow = login.headers['set-cookie'][0].split(';')[0];
    const done = await call('/auth/callback?state=' + login.headers.location + '&code=' + code, undefined, {
      cookie: flow,
    });
    const cookie = done.headers['set-cookie'].at(-1).split(';')[0];
    const me = (await call('/api/live/me', undefined, { cookie })).body;
    return { cookie, 'x-csrf-token': me.csrf };
  };
  const path = '/api/live/admin',
    owner = await sign('owner'),
    host = await sign('host'),
    mod = await sign('mod'),
    admin = await sign('admin'),
    viewer = await sign('viewer', true);
  const init = (credentials) => call(path, { op: 'init', guild }, credentials);
  assert.equal((await init(admin)).status, 403);
  assert.equal((await init(mod)).status, 403);
  assert.equal((await init(viewer)).status, 403);
  const first = await init(owner);
  assert.equal(first.body.mode, 'owner');
  const room = first.body.id;
  const integration='/api/guilds/'+guild+'/tiktok-integration';
  const audit='/api/guilds/'+guild+'/tiktok-audit';
  assert.equal((await call(audit,{action:'catalog'})).status,401);
  assert.equal((await call(audit,{action:'catalog'},mod)).status,403);
  assert.equal((await call(audit,{action:'catalog'},viewer)).status,403);
  assert.equal((await call(audit,{action:'catalog'},{...owner,'x-csrf-token':'invalid'})).status,403);
  const auditResponse=await call(audit,{action:'catalog'},owner);
  assert.equal(auditResponse.status,200);
  assert.equal(auditResponse.headers['cache-control'],'no-store');
  assert.equal(auditResponse.body.available,false);

  assert.equal((await call(integration,{action:'view'})).status,401);
  assert.equal((await call(integration,{action:'view'},mod)).status,403);
  assert.equal((await call(integration,{action:'view'},viewer)).status,403);
  assert.equal((await call(integration,{action:'view'},{...owner,'x-csrf-token':'invalid'})).status,403);
  const integrationView=await call(integration,{action:'view'},owner);
  assert.equal(integrationView.status,200);
  assert.equal(integrationView.body.rankDiscord,false);
  assert.equal(integrationView.body.linkDiscord,false);
  assert.ok(Array.isArray(integrationView.body.board.entries));
  assert.equal((await call(integration,{action:'view',metric:'unsafe'},owner)).status,400);
  assert.equal((await call(integration,{action:'board-publish',revision:0,card:{channel:'not-a-channel',period:'week',metric:'ranked'}},owner)).status,400);
  assert.equal((await call(integration,{action:'board-publish',revision:0,card:{}},mod)).status,403);
  assert.ok(!Object.hasOwn(integrationView.body,'key'));
  assert.equal((await call(integration,{action:'settings',version:-1,config:{autoChat:false}},owner)).status,409);
  assert.equal((await call(integration,{action:'settings',version:integrationView.body.version,config:{tiktok:true}},owner)).status,400);

  const run = (creds, op, args = {}) => call(path, { op, guild, room, ...args }, creds);
  const state = (creds) => run(creds, 'stream');
  const config = (await state(owner)).body;
  assert.equal(
    (
      await run(owner, 'settings', {
        version: config.version,
        config: { hosts: [identities.host], moderators: [identities.mod], cooldown: 0 },
      })
    ).status,
    200
  );
  assert.equal((await init(host)).body.mode, 'host');
  assert.equal((await init(mod)).body.mode, 'moderator');
  assert.equal((await init(admin)).status, 403);
  assert.equal((await call('/api/live/access', undefined, mod)).body.guilds.length, 1);
  const directoryArgs = { query: '', after: '' };
  assert.equal((await run(owner, 'blockDirectory')).status, 200);
  assert.equal((await run(mod, 'blockDirectory')).status, 200);
  assert.equal((await run(mod, 'blockRule', { kind: 'song', action: 'add', value: one })).status, 200);
  assert.equal(
    (await run(mod, 'blockRule', { kind: 'song', action: 'remove', value: one.toLowerCase() })).status,
    200
  );
  assert.equal((await run(admin, 'blockDirectory')).status, 403);
  assert.equal((await run(viewer, 'blockDirectory')).status, 403);

  assert.equal((await run(owner, 'staffDirectory', directoryArgs)).body.members[0].name, 'Selected person');
  assert.equal((await run(host, 'staffDirectory', directoryArgs)).body.members[0].id, identities.mod);
  assert.equal((await run(mod, 'staffDirectory', directoryArgs)).body.error, 'denied');
  assert.equal((await run(admin, 'staffDirectory', directoryArgs)).status, 403);
  assert.equal((await run(viewer, 'staffDirectory', directoryArgs)).status, 403);
  assert.equal(
    (await run(owner, 'staffDirectory', { ...directoryArgs, room: 'other' })).body.error,
    'denied'
  );
  assert.equal(
    (await run(owner, 'staffDirectory', { query: 'x'.repeat(81), after: '' })).body.error,
    'invalid'
  );
  const restricted = (await state(mod)).body;
  for (const key of ['overlay', 'invite', 'keys', 'locked']) assert.equal(restricted[key], undefined, key);
  for (const key of ['hosts', 'moderators', 'tiktokModerators', 'channel', 'notice', 'modSkip'])
    assert.equal(restricted.config[key], undefined, key);
  assert.equal(Object.keys(restricted.overlayTokens).length, 4);
  assert.ok(restricted.connection);
  assert.ok(restricted.stats);
  assert.ok(restricted.blocks);
  assert.equal(
    (await run(mod, 'settings', { version: restricted.version, config: { maxSeconds: 120 } })).status,
    200
  );
  for (const config of [
    { hosts: [identities.mod] },
    { private: false },
    { channel: 'bad' },
    { discord: true },
    { modSkip: true },
  ]) {
    assert.equal(
      (await run(mod, 'settings', { version: (await state(mod)).body.version, config })).body.error,
      'denied'
    );
  }
  for (const extra of [{ rotateOverlay: true }, { rotate: true }, { code: 'bad' }, { name: 'Bad' }]) {
    assert.equal(
      (await run(mod, 'settings', { version: (await state(mod)).body.version, config: {}, ...extra })).body
        .error,
      'denied'
    );
  }
  assert.equal((await run(mod, 'createList', { name: 'Moderator set' })).status, 200);
  const library = (await run(mod, 'lists')).body.lists;
  assert.equal(library[0].name, 'Moderator set');
  assert.equal((await run(mod, 'append', { id: library[0].id, q: two })).status, 200);
  assert.equal((await run(mod, 'deleteList', { id: library[0].id })).status, 200);
  const full = (await state(host)).body;
  assert.ok(full.overlayTokens);
  assert.equal(
    (await run(host, 'settings', { version: full.version, config: { hosts: [identities.admin] } })).body
      .error,
    'denied'
  );
  assert.equal(
    (await run(mod, 'settings', { version: full.version, config: { moderators: [identities.admin] } })).body
      .error,
    'denied'
  );
  assert.equal((await run(mod, 'keys', { youtube: 'fake-key' })).body.error, 'denied');
  assert.equal((await run(mod, 'stream', { room: 'wrong' })).body.error, 'denied');
  const initial = await run(host, 'request', { q: one });
  assert.equal(initial.body.position, 0);
  assert.equal((await run(mod, 'request', { q: two })).body.position, 1);
  const queued = (await state(mod)).body;
  const ids = queued.queue.map((x) => x.id);
  assert.equal(
    (await call('/api/live/public', { op: 'clearQueue', ids, admin: true, mod: true }, viewer)).body.error,
    'denied'
  );
  assert.equal((await run(admin, 'clearQueue', { ids, admin: true })).status, 403);
  assert.equal((await run(mod, 'clearQueue', { ids })).body.cleared, 1);
  assert.equal((await state(owner)).body.current.id, queued.current.id);
  assert.equal((await state(owner)).body.queue.length, 0);
  // The viewer API derives the duration privilege from fresh guild authorization,
  // not from supplied actor, guild, admin, or longTracks fields.
  const pub = '/api/live/public',
    q = 'longSong001';
  const attempt = {
    op: 'request',
    q,
    admin: true,
    longTracks: true,
    actor: identities.admin,
    guild: '000000000000000000',
  };
  assert.equal((await call(pub, attempt, viewer)).body.error, 'long');
  assert.equal((await call(pub, { op: 'request', q }, admin)).body.position, 1);
  assert.equal((await run(admin, 'init')).status, 403);
  const longQueued = (await state(owner)).body.queue;
  assert.equal(longQueued.at(-1).duration, 3600);
  assert.equal((await run(owner, 'skip', { id: queued.current.id })).status, 200);
  assert.equal((await state(owner)).body.current.video, q);
  members = false;
  assert.equal((await call(pub, { op: 'request', q }, admin)).body.error, 'long');
  members = true;
  const playlist =
    'https://youtube.com/playlist?list=PL8hmqMPke_OVQEqiAKhgsW5yYvpqfmYlA\\&si=5N_CzJj5GvCmcDTH';
  const modListener = await sign('mod', true);
  assert.equal(
    (await call(pub, { op: 'request', q: playlist, mod: true, actor: identities.mod }, viewer)).body.error,
    'playlistStaff'
  );
  assert.equal((await run(mod, 'request', { q })).body.position, 1);
  assert.equal((await call(pub, { op: 'request', q: playlist }, modListener)).body.added, 14);
  const added = (await state(owner)).body;
  assert.equal(added.queue.length, 15);
  assert.equal(added.queue.at(-1).video, 'p0000000013');
  assert.equal(added.queue.at(-1).duration, 3600);
  assert.equal(added.queue.at(-1).source, 'web');
  assert.equal((await run(mod, 'lists')).status, 200);
  assert.equal((await init(modListener)).status, 403);
  assert.equal((await run(mod, 'clearQueue', { queueTag: added.queueTag })).body.cleared, 15);
  assert.equal((await call(pub, { op: 'request', q }, modListener)).body.position, 1);
  assert.equal(
    (await run(mod, 'clearQueue', { queueTag: (await state(mod)).body.queueTag })).body.cleared,
    1
  );
  assert.equal((await run(mod, 'request', { q: playlist })).body.added, 14);
  assert.equal(
    (await run(mod, 'clearQueue', { queueTag: (await state(mod)).body.queueTag })).body.cleared,
    14
  );
  const current = (await state(owner)).body;
  assert.equal(
    (await run(owner, 'settings', { version: current.version, config: { moderators: [] } })).status,
    200
  );
  assert.equal((await init(mod)).status, 403);
  assert.equal((await run(mod, 'pause', { id: queued.current.id })).status, 403);
  assert.equal((await call(pub, { op: 'request', q: playlist }, modListener)).body.error, 'playlistStaff');
  assert.equal((await call(pub, { op: 'request', q }, modListener)).body.error, 'long');

  members = false;
  assert.equal((await init(host)).status, 403);
});

test('YouTube playlist import reads every page beyond 200, preserves ordering and repeats, counts unavailable and missing items', async () => {
  const ids = Array.from({ length: 257 }, (_, i) => 'p' + String(i).padStart(10, '0'));
  ids[241] = ids[2];
  const unavailable = ids[55];
  const entries = ids.map((videoId) => ({ contentDetails: { videoId } }));
  entries[9] = {};
  const calls = [];
  const yt = youtube('fixture', 'PL', async (url) => {
    const u = new URL(url),
      params = u.searchParams;
    calls.push(u.pathname);
    if (u.pathname.endsWith('/playlistItems')) {
      const start = Number(params.get('pageToken') || 0);
      assert.equal(params.get('playlistId'), 'PLfixture12345');
      assert.equal(params.get('maxResults'), '50');
      return {
        ok: true,
        json: async () => ({
          items: entries.slice(start, start + 50),
          nextPageToken: start + 50 < entries.length ? String(start + 50) : undefined,
        }),
      };
    }
    if (u.pathname.endsWith('/playlists'))
      return { ok: true, json: async () => ({ items: [{ snippet: { title: 'Full set' } }] }) };
    assert.ok(u.pathname.endsWith('/videos'));
    const batch = params.get('id').split(',');
    assert.ok(batch.length <= 50);
    return {
      ok: true,
      json: async () => ({
        items: batch
          .filter((id) => id !== unavailable)
          .reverse()
          .map((id) => ({
            id,
            status: { embeddable: true, uploadStatus: 'processed', privacyStatus: 'public' },
            snippet: { title: 'Track ' + id, channelTitle: 'Artist', channelId: 'UCChannel' },
            contentDetails: { duration: 'PT1H' },
          })),
      }),
    };
  });
  const result = await yt.playlist('https://music.youtube.com/watch?v=' + one + '&list=PLfixture12345');
  assert.equal(result.name, 'Full set');
  assert.equal(result.skipped, 2);
  assert.equal(result.truncated, false);
  assert.equal(calls.filter((s) => s.endsWith('/playlistItems')).length, 6);
  assert.deepEqual(
    result.tracks.map((t) => t.video),
    ids.filter((id, i) => i !== 9 && id !== unavailable)
  );
  assert.equal(result.tracks.filter((t) => t.video === ids[2]).length, 2);
  assert.equal(identify('https://youtu.be/' + one + '?list=PLfixture12345', true), 'PLfixture12345');
  assert.throws(() => identify('https://youtube.com.evil.example/playlist?list=PLfixture12345', true), /url/);
});

test('playlist import rejects oversize, repeated page tokens and mid-import failures instead of silently saving partial lists', async (t) => {
  const listUrl = 'https://www.youtube.com/playlist?list=PLfixture12345';
  const page = Array.from({ length: 50 }, () => ({ contentDetails: { videoId: one } }));
  let n = 0;
  const tooBig = youtube('fixture', 'PL', async (url) => {
    assert.ok(url.includes('/playlistItems?'));
    return { ok: true, json: async () => ({ items: page, nextPageToken: String(++n) }) };
  });
  await assert.rejects(tooBig.playlist(listUrl), /playlistTooLarge/);
  assert.equal(n, 20);
  const cyclic = youtube('fixture', 'PL', async () => ({
    ok: true,
    json: async () => ({ items: page, nextPageToken: 'same' }),
  }));
  await assert.rejects(cyclic.playlist(listUrl), /youtube/);
  let broken = true;
  const { r, run } = fixture(t, {
    catalog: () => ({
      playlist: async () => {
        if (broken) throw Error('youtube');
        return { tracks: [song(one)], truncated: true };
      },
    }),
  });
  await assert.rejects(run('import', { q: listUrl, name: '' }), /youtube/);
  assert.equal(r.lists.length, 0);
  broken = false;
  await assert.rejects(run('import', { q: listUrl, name: '' }), /playlistTooLarge/);
  assert.equal(r.lists.length, 0);
});

test('full-studio playlist enqueue preserves order, long songs and repeats, respects blocklists, retains viewers limits', async (t) => {
  const original = Array.from({ length: 257 }, (_, i) => ({
    ...song('p' + String(i).padStart(10, '0')),
    duration: 3600,
  }));
  original[240] = { ...original[3] };
  const blocked = original[17].video;
  const { r, run, save, service } = fixture(t, {
    catalog: () => ({
      lookup: async (q) => song(q),
      playlist: async () => ({ tracks: original, name: 'Imported set', skipped: 2 }),
    }),
  });
  await save({ maxQueue: 2, maxSeconds: 100, approval: true, blockSongs: [blocked], cooldown: 0 });
  await run('request', { q: one });
  await service.act(r, { op: 'request', q: two }, actor);
  const current = r.current.id,
    pending = r.pending[0].id;
  const imported = await run('import', { q: 'PLfixture12345', name: '' });
  assert.equal(imported.added, 257);
  assert.equal(imported.skipped, 2);
  assert.equal(r.lists[0].name, 'Imported set');
  await assert.rejects(
    service.act(r, { op: 'enqueueList', id: r.lists[0].id, whole: true, admin: true }, actor),
    /denied/
  );
  const result = await run('enqueueList', { id: r.lists[0].id, whole: true });
  assert.deepEqual(result, { added: 256, skipped: 1, blocked: 1, unavailable: 0 });
  assert.deepEqual(
    r.queue.map((t) => t.video),
    original.map((t) => t.video).filter((v) => v !== blocked)
  );
  assert.equal(new Set(r.queue.map((t) => t.id)).size, 256);
  assert.equal(r.current.id, current);
  assert.equal(r.pending[0].id, pending);
  assert.equal(r.config.maxQueue, 2);
  await assert.rejects(service.act(r, { op: 'request', q: three }, actor), /full/);
  assert.equal(service.state(r, 'public').queue.length, 256);
  assert.equal(service.state(r, 'queue').queue.length, 5);
  assert.equal(service.state(r, 'public').queue[0].name, '');
  const first = r.queue[0].id;
  await run('skip', { id: current });
  assert.equal(r.current.id, first);
  assert.equal(r.current.duration, 3600);
});

test('bulk queue admits up to 1000 tracks atomically; compact clear tag rejects stale queue and is admin-only', async (t) => {
  const tracks = Array.from({ length: 1000 }, (_, i) => song('q' + String(i).padStart(10, '0')));
  const { r, run, service } = fixture(t, {
    catalog: () => ({ lookup: async (q) => song(q), playlist: async () => ({ tracks }) }),
  });
  await run('request', { q: one });
  await run('import', { name: 'Large', q: 'PLfixture12345' });
  await run('request', { q: two });
  const snapshot = r.queue.map((t) => t.id);
  await assert.rejects(run('enqueueList', { id: r.lists[0].id, whole: true }), /bulkQueueFull/);
  assert.deepEqual(
    r.queue.map((t) => t.id),
    snapshot
  );
  await run('clearQueue', { ids: snapshot });
  await run('enqueueList', { id: r.lists[0].id, whole: true });
  assert.equal(r.queue.length, 1000);
  assert.equal(r.queue[999].video, tracks[999].video);
  const tag = service.state(r, 'admin').queueTag;
  assert.equal(tag.length, 43);
  assert.equal(service.state(r, 'public').queueTag, undefined);
  await assert.rejects(service.act(r, { op: 'clearQueue', queueTag: tag }, actor), /denied/);
  await run('move', { id: r.queue[0].id, index: 1, queueTag: tag });
  await assert.rejects(run('clearQueue', { queueTag: tag }), /stale/);
  assert.equal(r.queue.length, 1000);
  const current = r.current.id;
  assert.deepEqual(await run('clearQueue', { queueTag: service.state(r, 'admin').queueTag }), {
    cleared: 1000,
  });
  assert.equal(r.current.id, current);
  assert.equal(r.queue.length, 0);
});

test('explicit YouTube playlist URL detection tolerates escaped ampersand without treating watch URLs as bulk', () => {
  const id = 'PL8hmqMPke_OVQEqiAKhgsW5yYvpqfmYlA';
  const url = 'https://youtube.com/playlist?list=' + id;
  assert.equal(playlistLink(url + '&si=5N_CzJj5GvCmcDTH'), id);
  assert.equal(playlistLink(url + '\\&si=5N_CzJj5GvCmcDTH'), id);
  assert.equal(identify(url + '\\&si=5N_CzJj5GvCmcDTH', true), id);
  assert.equal(playlistLink('https://www.youtube.com/watch?v=' + one + '&list=' + id), null);
  assert.equal(playlistLink('https://youtube.com.evil.example/playlist?list=' + id), null);
  assert.throws(() => playlistLink('https://example.com@youtube.com/playlist?list=' + id), /url/);
  assert.equal(playlistLink('Some ordinary song title'), null);
});
test('assigned Discord moderator can request long videos and an entire playlist without studio access', async (t) => {
  const tracks = Array.from({ length: 14 }, (_, i) => ({
    ...song('p' + String(i).padStart(10, '0')),
    duration: 3600,
  }));
  const { r, run, save, service } = fixture(t, {
    catalog: () => ({
      lookup: async (q) => ({ ...song(q), duration: 3600 }),
      playlist: async () => ({ tracks, skipped: 0, name: 'Album' }),
    }),
  });
  await save({ discord: true, channel, maxSeconds: 100, maxQueue: 2, cooldown: 0, moderators: [actor.id] });
  const base = { room: r.id, channel, user: actor.id, name: actor.name, op: 'request' };
  await service.discord(guild, { ...base, q: one });
  assert.equal(r.current.duration, 3600);
  const q = 'https://youtube.com/playlist?list=PL8hmqMPke_OVQEqiAKhgsW5yYvpqfmYlA&si=5N_CzJj5GvCmcDTH';
  await assert.rejects(service.discord(guild, { ...base, user: channel, admin: true, q }), /playlistStaff/);
  assert.equal((await service.discord(guild, { ...base, q })).added, 14);
  assert.deepEqual(
    r.queue.map((t) => t.video),
    tracks.map((t) => t.video)
  );
  assert.equal(r.queue[0].owner, 'discord:' + actor.id);
  assert.equal(r.config.maxQueue, 2);
  assert.equal(r.lists.length, 0);
  await run('clearQueue', { queueTag: service.state(r, 'admin').queueTag });
  await save({ moderators: [] });
  await assert.rejects(service.discord(guild, { ...base, q }), /playlistStaff/);
  await assert.rejects(service.discord(guild, { ...base, q: two }), /long/);
});

test('LIVE routing preserves conversation channels without changing dedicated room shortcuts', async (t) => {
  const { communityGuild } = await import('../web/genshin-channels.js');
  const g = {
    id: communityGuild, available: true, channels: { cache: new Map() },
    members: { me: {} }, commands: { fetch: async () => [] },
  };
  const ch = { type: 0, guild: g, permissionsFor: () => ({ has: () => true }) };
  g.channels.cache.set(channel, ch);
  const client = { user: { id: '765432109876543210' }, guilds: { cache: new Map([[communityGuild, g]]) } };
  let mapping = { genshin: true, brain: false, stream: false, channels: { genshin: 'other', stream: '' } };
  const calls = [], replies = [];
  const bridge = discordLive(client, async (_guild, b) => {
    if (b.op === 'config') return [{ room: 'room', channel, lang: 'pl', commands: ['!sr', '!play'], plain: true, links: true }];
    calls.push(b);
    return { now: null, queue: [], song: song(one), link: 'https://test.invalid/song-request' };
  }, communityGuild, () => mapping);
  t.after(() => bridge.close());
  await bridge.sync();
  const post = content => bridge.message({
    guildId: communityGuild, channelId: channel, author: { id: user, username: 'Alice' },
    content, channel: ch, reply: async (value) => replies.push(value),
  });
  assert.equal(await post('a title'), true);
  assert.equal(await post('https://youtu.be/' + one), true);
  assert.equal(await post('teraz'), true);
  mapping = { ...mapping, channels: { ...mapping.channels, genshin: channel } };
  const old = calls.length;
  for (const msg of ['Quiz', 'Ranking quizu', 'Mam 45 pity', 'Malina, opowiedz żart', 'zwykła rozmowa', 'https://youtu.be/' + one, 'teraz', 'kolejka'])
    assert.equal(await post(msg), false, msg);
  assert.equal(calls.length, old);
  assert.equal(await post('!sr ' + one), true);
  assert.equal(calls.at(-1).op, 'request');
  assert.equal(await post('!queue'), true);
  assert.equal(calls.at(-1).op, 'queue');
  assert.equal(await post('!now'), true);
  assert.equal(calls.at(-1).op, 'now');
  assert.equal(await post('Jak dodać piosenkę do kolejki?'), true);
  assert.equal(calls.at(-1).op, 'now', 'read-only link answer never requests music');
  assert.ok(replies.at(-1).components?.length);
  mapping = { ...mapping, genshin: false, brain: true };
  assert.equal(await post('Quiz'), false, 'Brain fallback shares its configured Genshin channel');
  mapping = { ...mapping, brain: false, stream: true, channels: { genshin: 'other', stream: channel } };
  assert.equal(await post('Głosuję na 2'), false);
  mapping = { ...mapping, stream: false };
  assert.equal(await post('a title'), true);
  assert.equal(calls.at(-1).op, 'request');
});

test('operator move rechecks ordered snapshots and seek validates the track and duration', async (t) => {
  const { service, r, run, save } = fixture(t);
  await save({ cooldown: 0 });
  for (const q of [one, two, three]) await run('request', { q });
  const ids = r.queue.map(x => x.id);
  const tag = service.state(r, 'admin').queueTag;
  const current = r.current.id;
  const intent = { id: ids[1], index: 0, queueTag: tag };
  await assert.rejects(run('move', { id: ids[1], index: 0 }), /stale/);
  await assert.rejects(service.act(r, { ...intent, op: 'move' }, actor), /denied/);
  await run('request', { q: one });
  let before = r.queue.map(x => x.id);
  await assert.rejects(run('move', intent), /stale/);
  await assert.rejects(run('move', { id: ids[1], index: 0, ids }), /stale/);
  assert.deepEqual(r.queue.map(x => x.id), before);
  await run('move', { id: ids[1], index: 0, ids: before });
  assert.equal(r.queue[0].id, ids[1]);
  await assert.rejects(run('move', { id: ids[1], index: 1, ids: before }), /stale/);
  await run('seek', { id: current, duration: r.current.duration, seconds: 12 });
  assert.equal(r.offset, 12);
  await assert.rejects(run('seek', { id: current, duration: 180, seconds: 20 }), /stale/);
  assert.equal(r.offset, 12);
  await run('skip', { id: current });
  assert.notEqual(r.current.id, current);
  await assert.rejects(run('seek', { id: current, duration: 90, seconds: 20 }), /stale/);
  assert.equal(r.offset, 0);
});

test('LIVE admin initialization preflights shared channel mapping and reports unknown on read failure', async t => {
  const { liveService } = await import('../src/live/http.js');
  const { communityGuild } = await import('../web/genshin-channels.js');
  const { Readable } = await import('node:stream');
  const dedicated = '333333333333333333', inaccessible = '444444444444444444';
  let reads = 0, fail = false, active = true;
  const service = liveService({ ...opts, publicGuild: communityGuild, naturalMapping: async input => {
    reads++;
    assert.deepEqual(input, { guild: communityGuild, actor: user, input: null });
    if (fail) throw Error('unavailable');
    return { genshin: true, stream: false, brain: false, channels: { genshin: channel, pomoc: inaccessible } };
  } });
  t.after(() => service.close());
  const chan = id => ({ id, type:'GuildText',name:id,view:true,send:true,history:true });
  const call = (role) => {
    const req = Readable.from([Buffer.from(JSON.stringify({op:'init',guild:communityGuild}))]);
    Object.assign(req, { method:'POST', headers:{'content-type':'application/json'} });
    return service.handle({req,res:{},path:'/api/live/admin',ip:'127.0.0.1',
      send:(_res,status,body)=>({status,body}), authenticate:async()=>({
        user:{actor:user,username:'Admin'}, view:{inventory:{channels:[chan(channel),chan(dedicated),{...chan(inaccessible),view:false}]}},
        active:()=>active, role,
      }),
    });
  };
  const init = await call('owner');
  assert.equal(init.status, 200);
  assert.deepEqual(init.body.sharedChannels, [channel]);
  assert.equal(reads, 1);
  assert.ok(!JSON.stringify(init.body).includes(inaccessible));
  fail = true;
  assert.equal((await call('owner')).body.sharedChannels, null);
  const mod = await call('moderator');
  assert.equal(mod.status,200);
  assert.ok(!Object.hasOwn(mod.body,'sharedChannels'));
  assert.equal(reads,2,'moderator never loads private mapping');
});
