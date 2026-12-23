import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { store } from '../src/live/store.js';
import { watch } from '../src/live/tiktok.js';
import { youtube } from '../src/live/youtube.js';
import { parse, defaults } from '../src/live/room.js';

const next = () => new Promise((resolve) => setImmediate(resolve));
function temporary(t) {
  const dir = mkdtempSync(join(tmpdir(), 'malina-limits-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'test.sqlite');
}
test('Euler caps shared across rooms, survive a restart and expire in sliding windows', (t) => {
  const path = temporary(t);
  let db = store(path),
    ms = Date.now();
  const key = 'fake-room-key-for-test',
    now = () => ms;
  for (let h = 0; h < 4; h++) {
    for (let m = 0; m < 5; m++) {
      for (let n = 0; n < 6; n++) assert.ok(db.quota.euler(key, now).reserve());
      assert.equal(db.quota.euler(key, now).reserve(), false);
      assert.ok(db.quota.euler('other', now).reserve());
      ms += 60000;
    }
    assert.equal(db.quota.euler(key, now).reserve(), false);
    ms += 55 * 60000;
  }
  const budget = db.quota.euler(key, now);
  assert.deepEqual(budget.snapshot().usage, [0, 24, 120]);
  assert.equal(budget.reserve(), false);
  db.close();
  db = store(path);
  assert.equal(db.quota.euler(key, now).reserve(), false);
  ms += 20 * 3600000;
  assert.ok(db.quota.euler(key, now).reserve());
  db.close();
  assert.ok(!readFileSync(path).includes(key));
});
test('One simulated connection for 10000 comments including 1000 song commands', async (t) => {
  const db = store();
  const budget = db.quota.euler('key');
  let conn,
    comments = 0,
    commands = 0;
  const config = defaults();
  const stop = watch({
    profile: 'test',
    budget,
    status: () => {},
    receive: (e) => {
      comments++;
      if (parse(e.text, config)?.op === 'request') commands++;
    },
    load: async () => ({
      makeConnection: (_profile, _key, reserve) =>
        (conn = Object.assign(new EventEmitter(), {
          fetchIsLive: async () => true,
          connect: async () => {
            assert.equal(reserve(), true);
            return { roomId: 'fake' };
          },
          disconnect: () => {},
        })),
    }),
  });
  t.after(() => {
    stop();
    db.close();
  });
  await next();
  for (let n = 0; n < 10000; n++)
    conn.emit('chat', {
      user: { displayId: 'Viewer' },
      content: n % 10 ? 'Hi' : '!sr Linkin Park Numb',
      common: { msgId: String(n + 1) },
    });
  assert.equal(comments, 10000);
  assert.equal(commands, 1000);
  assert.deepEqual(budget.snapshot().usage, [1, 1, 1]);
});
test('429 retry-after and provider reset survive a manual retry and restart', async (t) => {
  const path = temporary(t);
  let db = store(path),
    connections = 0,
    last;
  const start = Date.now(),
    reset = start + 600000;
  const run = () =>
    watch({
      profile: 'test',
      budget: db.quota.euler('key'),
      status: (s) => (last = s),
      receive: () => {},
      load: async () => ({
        makeConnection: (_p, _k, reserve) =>
          Object.assign(new EventEmitter(), {
            fetchIsLive: async () => true,
            connect: async () => {
              connections++;
              assert.ok(reserve());
              throw Object.assign(Error('Rate Limited'), { retryAfter: 120000, resetTime: reset });
            },
            disconnect: () => {},
          }),
      }),
    });
  let stop = run();
  await next();
  assert.equal(last.state, 'limited');
  assert.ok(last.next >= reset);
  stop();
  db.close();
  db = store(path);
  stop = run();
  await next();
  assert.equal(last.state, 'limited');
  assert.equal(connections, 1);
  stop();
  db.close();
});
test('One manual offline check stays idle for a day with no signing requests', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const db = store(),
    budget = db.quota.euler('');
  let checks = 0;
  const stop = watch({
    budget,
    profile: 'test',
    status: () => {},
    receive: () => {},
    load: async () => ({
      makeConnection: () =>
        Object.assign(new EventEmitter(), {
          fetchIsLive: async () => {
            checks++;
            return false;
          },
          disconnect: () => {},
        }),
    }),
  });
  await next();
  for (let n = 1; n < 1440; n++) {
    t.mock.timers.tick(60000);
    await next();
  }
  assert.equal(checks, 1);
  assert.deepEqual(budget.snapshot().usage, [0, 0, 0]);
  stop();
  db.close();
});
test('YouTube title variants reuse searches across restarts, scope by guild/region, expire after 24 h, links bypass search', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const path = temporary(t);
  let db = store(path),
    search = 0,
    videos = 0;
  const id = 'M7lc1UVf-VE';
  const sample = {
    id,
    status: { embeddable: true, uploadStatus: 'processed', privacyStatus: 'public' },
    snippet: { title: 'Title', channelTitle: 'Channel', channelId: 'a' },
    contentDetails: { duration: 'PT3M' },
  };
  const open = (guild = 'demo', region = 'PL') =>
    youtube(
      'fake',
      region,
      async (url) => {
        const lookup = url.includes('/search?');
        if (lookup) search++;
        else videos++;
        return { ok: true, json: async () => ({ items: lookup ? [{ id: { videoId: id } }] : [sample] }) };
      },
      db.quota.searches(guild, region)
    );
  const yt = open();
  await Promise.all([yt.lookup('Linkin   Park Numb'), yt.lookup('linkin park  NUMB')]);
  assert.equal(search, 1);
  db.close();
  assert.ok(!readFileSync(path).includes('linkin park'));
  db = store(path);
  await open().lookup(' LINKIN Park Numb ');
  assert.equal(search, 1);
  assert.equal(videos, 2);
  await open('other').lookup('linkin park numb');
  await open('demo', 'US').lookup('linkin park numb');
  assert.equal(search, 3);
  t.mock.timers.tick(86400001);
  await open().lookup('linkin park numb');
  await open().lookup('https://youtu.be/' + id);
  assert.equal(search, 4);
  db.close();
});

test('Search quota stops repeated calls and keeps direct links usable', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  let count = 0;
  const yt = youtube('fake', 'PL', async (url) => {
    count++;
    if (url.includes('/search?'))
      return {
        ok: false,
        status: 403,
        json: async () => ({ error: { errors: [{ reason: 'quotaExceeded' }] } }),
      };
    return {
      ok: true,
      json: async () => ({
        items: [
          {
            id: 'M7lc1UVf-VE',
            status: { embeddable: true, uploadStatus: 'processed', privacyStatus: 'public' },
            snippet: { title: 'Title', channelTitle: 'Channel', channelId: 'a' },
            contentDetails: { duration: 'PT3M' },
          },
        ],
      }),
    };
  });
  await assert.rejects(yt.lookup('first song'), /quota/);
  await assert.rejects(yt.lookup('second song'), /quota/);
  assert.equal(count, 1);
  assert.equal((await yt.lookup('https://youtu.be/M7lc1UVf-VE')).duration, 180);
  assert.equal(count, 2);
  t.mock.timers.tick(900001);
  await assert.rejects(yt.lookup('third song'), /quota/);
  assert.equal(count, 3);
});

test('Silent socket watchdog uses transport pong, not chat activity, and never signs twice', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: Date.now() });
  const db = store(),
    budget = db.quota.euler('key');
  t.after(() => db.close());
  let state,
    socket,
    conn,
    pings = 0,
    disconnects = 0,
    respond = true;
  const stop = watch({
    profile: 'test',
    budget,
    status: (s) => {
      state = s.state;
    },
    receive: () => {},
    load: async () => ({
      makeConnection: (_p, _k, reserve) => {
        socket = Object.assign(new EventEmitter(), {
          ping: () => {
            pings++;
            if (respond) socket.emit('pong');
          },
        });
        return (conn = Object.assign(new EventEmitter(), {
          fetchIsLive: async () => {
            assert.equal(reserve(), false);
            return true;
          },
          connect: async () => {
            assert.equal(reserve(), true);
            assert.equal(reserve(), false);
            conn.emit('websocketConnected', socket);
            return { roomId: 'fake' };
          },
          disconnect: () => {
            disconnects++;
          },
        }));
      },
    }),
  });
  t.after(stop);
  await next();
  assert.equal(state, 'connected');
  for (let i = 0; i < 8; i++) {
    t.mock.timers.tick(30000);
    await next();
  }
  assert.equal(state, 'connected');
  assert.equal(pings, 2);
  assert.deepEqual(budget.snapshot().usage, [0, 1, 1]);
  respond = false;
  for (let i = 0; i < 5; i++) {
    t.mock.timers.tick(30000);
    await next();
  }
  assert.equal(state, 'lost');
  assert.equal(disconnects, 1);
  assert.deepEqual(budget.snapshot().usage, [0, 1, 1]);
  t.mock.timers.tick(3600000);
  assert.equal(pings, 3);
});
