import test from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../src/live/engine.js';
import { defaults, init, settings } from '../src/live/room.js';
import { store } from '../src/live/store.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const guild = '123456789012345678',
  channel = '234567890123456789';
const owner = { source: 'web', id: 'host', name: 'Host', admin: true };
const web = { source: 'web', id: '345678901234567890', name: 'Viewer' };
const discord = { ...web, source: 'discord' };
const tiktok = { ...web, source: 'tiktok' };
const catalog = () => ({
  lookup: async (q) => ({
    video: q,
    title: 'Song ' + q,
    artist: 'Artist',
    channel: 'Channel',
    duration: 100,
    checked: Date.now(),
  }),
});
const fixture = (t) => {
  let time = Date.now();
  const s = engine({ catalog, now: () => time, provider: () => () => {} });
  const r = s.create(guild, 'Studio');
  const config = (cfg) =>
    s.admin(
      guild,
      { op: 'settings', room: r.id, version: r.version, config: cfg },
      owner,
      [{ id: channel }],
      () => true
    );
  const add = (q, a = owner) => s.act(r, { op: 'request', q }, a);
  t.after(() => s.close());
  return {
    s,
    r,
    config,
    add,
    advance: (n) => {
      time += n;
      s.pulse();
    },
  };
};
test('request metadata, live progress clock, pause and skip event are scoped to overlay', async (t) => {
  const { s, r, config, add, advance } = fixture(t);
  await config({ discord: true, channel, cooldown: 0, duplicates: false });
  const first = await add('first');
  assert.equal(first.position, 0);
  assert.equal(first.waitSeconds, 0);
  advance(25000);
  const second = await add('second', discord);
  assert.equal(second.position, 1);
  assert.equal(second.waitSeconds, 75);
  const third = await add('third', web);
  assert.equal(third.position, 2);
  assert.equal(third.waitSeconds, 175);
  const state = s.state(r, 'alert');
  assert.equal(state.alert.id, 'add:' + third.song.id);
  assert.equal(state.alert.position, 2);
  assert.equal(state.alert.song.source, 'web');
  assert.equal(state.alerts.length, 3);
  assert.ok(state.alerts.every((a) => !('owner' in a.song)));
  assert.equal(s.state(r, 'now').alerts, undefined);
  assert.equal(s.state(r, 'public').alerts, undefined);
  await s.act(r, { op: 'pause', id: first.song.id }, owner);
  advance(20000);
  const fourth = await add('fourth');
  assert.equal(fourth.waitSeconds, 275);
  assert.equal(fourth.waitingPaused, true);
  await s.act(r, { op: 'skip', id: first.song.id }, owner);
  const alert = s.state(r, 'alert').alert;
  assert.equal(alert.type, 'skipped');
  assert.equal(alert.song.id, first.song.id);
  assert.equal(alert.byVote, false);
  assert.equal(r.current.id, second.song.id);
  assert.equal(s.state(r, 'queue').offset, 0);
});
test('same Discord account cannot bypass queue limit, cooldown or vote using website', async (t) => {
  const { s, r, config, add } = fixture(t);
  await config({
    discord: true,
    tiktok: true,
    channel,
    cooldown: 30,
    maxUser: 1,
    voting: true,
    votes: 2,
    duplicates: false,
  });
  const first = await add('first', web);
  await assert.rejects(add('second', discord), /cooldown/);
  await config({ cooldown: 0 });
  await add('second', discord);
  await assert.rejects(add('third', web), /limit/);
  // Unlinked TikTok IDs belong to a different namespace.
  await add('third', tiktok);
  await s.act(r, { op: 'vote', id: first.song.id }, web);
  await assert.rejects(s.act(r, { op: 'vote', id: first.song.id }, discord), /voted/);
  const outcome = await s.act(r, { op: 'vote', id: first.song.id }, tiktok);
  assert.equal(outcome.votePassed, true);
  assert.equal(s.state(r, 'alert').alert.byVote, true);
  assert.equal(r.voters.length, 0);
  await assert.rejects(s.act(r, { op: 'vote', id: first.song.id }, discord), /stale/);
});
test('appearance validation and legacy saved configuration migration', (t) => {
  const r = init(guild, 'Legacy');
  delete r.config.motion;
  delete r.config.showSource;
  delete r.config.compact;
  const cfg = settings(
    r,
    {
      motion: false,
      compact: true,
      showSource: false,
      font: 'mono',
      motionSpeed: 150,
      rounding: 0,
      spacing: 4,
      alertSeconds: 10,
    },
    [],
    []
  );
  assert.equal(cfg.color, r.config.color);
  assert.equal(cfg.font, 'mono');
  assert.equal(cfg.compact, true);
  for (const input of [
    { font: 'url(x)' },
    { motionSpeed: 0 },
    { alertSeconds: 99 },
    { rounding: -1 },
    { showSource: 'yes' },
    { spacing: 13 },
  ])
    assert.throws(() => settings(r, input, [], []));
  const dir = mkdtempSync(join(tmpdir(), 'malina-motion-')),
    path = join(dir, 'live.sqlite');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = store(path);
  db.save(r);
  db.close();
  const service = engine({ path, catalog, provider: () => () => {} });
  t.after(() => service.close());
  const old = service.room(r.id, guild);
  assert.equal(old.config.motion, defaults().motion);
  assert.equal(old.config.showSource, true);
  assert.equal(service.state(old, 'queue').compact, false);
  assert.equal(old.config.maxUser, r.config.maxUser);
});
test('pending requests do not create alerts until explicitly approved', async (t) => {
  const { s, r, config, add } = fixture(t);
  await config({ approval: true, cooldown: 0 });
  const x = await add('first', web);
  assert.equal(x.pending, true);
  assert.equal(x.position, null);
  assert.equal(x.waitSeconds, null);
  assert.equal(s.state(r, 'alert').alert, null);
  await s.act(r, { op: 'approve', id: x.song.id }, owner);
  assert.equal(s.state(r, 'alert').alert.position, 0);
});

test('clear queue is atomic, scoped to approved waiting tracks and invalidates concurrent changes', async (t) => {
  const { s, r, config, add, advance } = fixture(t);
  await config({ approval: true, cooldown: 0, duplicates: false });
  const first = await add('first');
  const second = await add('second');
  const third = await add('third', web);
  advance(12000);
  const controlBefore = {
    current: r.current,
    anchor: r.anchor,
    offset: r.offset,
    playing: r.playing,
    history: [...r.history],
    pending: [...r.pending],
    voters: [...r.voters],
  };
  const ids = r.queue.map((x) => x.id);
  assert.deepEqual(ids, [second.song.id]);
  await assert.rejects(s.act(r, { op: 'clearQueue', ids, admin: true }, web), /denied/);
  await assert.rejects(s.act(r, { op: 'clearQueue', ids }, { ...tiktok, mod: true }), /denied/);
  await add('fourth');
  await assert.rejects(s.act(r, { op: 'clearQueue', ids }, owner), /stale/);
  const version = r.version;
  const result = await s.act(r, { op: 'clearQueue', ids: r.queue.map((x) => x.id) }, { ...web, mod: true });
  assert.equal(result.cleared, 2);
  assert.equal(r.version, version + 1);
  assert.equal(r.queue.length, 0);
  assert.equal(r.current.id, first.song.id);
  assert.deepEqual(
    {
      current: r.current,
      anchor: r.anchor,
      offset: r.offset,
      playing: r.playing,
      history: r.history,
      pending: r.pending,
      voters: r.voters,
    },
    controlBefore
  );
  assert.equal(r.pending[0].id, third.song.id);
  assert.equal(s.state(r, 'queue').queue.length, 0);
  assert.equal(s.state(r, 'public').queue.length, 0);
});
test('Discord administrator status alone is not a music privilege; only owner and selected accounts control', async (t) => {
  const { s, r, config, add } = fixture(t);
  await config({ discord: true, channel, voting: false, cooldown: 0 });
  await add('first');
  await add('second');
  const id = r.current.id,
    user = web.id;
  const b = { room: r.id, channel, user, name: 'Viewer', op: 'pause', id, admin: true };
  await assert.rejects(s.discord(guild, b), /denied/);
  await config({ moderators: [user] });
  await s.discord(guild, { ...b, admin: false });
  assert.equal(r.playing, false);
  await config({ moderators: [] });
  await assert.rejects(s.discord(guild, { ...b, op: 'play' }), /denied/);
  await s.discord(guild, { ...b, op: 'play', owner: true });
  assert.equal(r.playing, true);
});

test('TikTok moderator badge alone or a display name cannot grant skip privileges', async (t) => {
  const { s, r, config, add } = fixture(t);
  await config({ tiktok: true, modSkip: true, voting: false, cooldown: 0 });
  await add('first');
  await add('second');
  const first = r.current.id;
  const chat = (eventId, accountId, mod = true) =>
    s.ingest(r, {
      type: 'chat',
      eventId,
      accountId,
      id: accountId || '123',
      name: '123',
      mod,
      text: '!skip',
      at: Date.now(),
      delay: 0,
    });
  chat('a', '123');
  await new Promise((ok) => setImmediate(ok));
  assert.equal(r.current.id, first);
  await config({ tiktokModerators: ['123'] });
  chat('b', '');
  chat('c', '123', false);
  await new Promise((ok) => setImmediate(ok));
  assert.equal(r.current.id, first);
  chat('d', '123');
  await new Promise((ok) => setImmediate(ok));
  assert.notEqual(r.current.id, first);
});

test('TikTok staff candidates come only from observed moderator IDs and stay scoped to the studio', async (t) => {
  const { s, r, config } = fixture(t);
  await config({ profile: 'example' });
  const chat = (eventId, accountId, mod, name) =>
    s.ingest(r, {
      type: 'chat',
      eventId,
      accountId,
      id: accountId || 'name',
      name,
      mod,
      text: 'hello',
      at: Date.now(),
      delay: 0,
    });
  chat('a', '123', false, 'Viewer');
  chat('b', '', true, 'Display name only');
  assert.deepEqual(s.staffCandidates(guild), []);
  chat('c', '456', true, 'Moderator');
  assert.deepEqual(s.staffCandidates(guild), [{ id: '456', name: 'Moderator' }]);
  assert.equal(s.state(r, 'public').staff, undefined);
  assert.equal(s.state(r, 'chat').staff, undefined);
  assert.equal(s.state(r, 'moderator').staff, undefined);
  assert.deepEqual(r.config.tiktokModerators, []);
  await config({ profile: 'other' });
  assert.deepEqual(s.staffCandidates(guild), []);
});

test('block lists accept YouTube links, match channel IDs, preserve legacy entries, and remove only waiting requests', async (t) => {
  const { s, r, config, add } = fixture(t);
  await config({
    cooldown: 0,
    approval: true,
    duplicates: false,
    blockSongs: ['oldvideo123'],
    discord: true,
    channel,
  });
  const first = await add('current1234');
  const second = await add('AbCdEfGhI01');
  const third = await add('AbCdEfGhI01', web);
  const oldHistory = [...r.history];
  const rule = (kind, action, args = {}, actor = owner) =>
    s.admin(
      guild,
      { op: 'blockRule', room: r.id, kind, action, ...args },
      actor,
      [{ id: channel }],
      () => true
    );
  await assert.rejects(rule('song', 'add', { value: 'https://example.com/watch?v=AbCdEfGhI01' }), /url/);
  await assert.rejects(rule('song', 'add', { value: 'https://youtu.be/AbCdEfGhI01' }, web), /denied/);
  const result = await rule('song', 'add', { value: 'https://youtu.be/AbCdEfGhI01?t=2' });
  assert.equal(result.removed, 2);
  assert.deepEqual(r.config.blockSongs, ['oldvideo123', 'abcdefghi01']);
  assert.equal(r.current.id, first.song.id);
  assert.equal(r.queue.length, 0);
  assert.equal(r.pending.length, 0);
  assert.deepEqual(r.history, oldHistory);
  assert.match(result.entries.song.at(-1).label, /Song AbCdEfGhI01/);
  await assert.rejects(add('AbCdEfGhI01'), /blocked/);
  await rule('song', 'remove', { value: 'abcdefghi01' });
  assert.deepEqual(r.config.blockSongs, ['oldvideo123']);
  await add('AbCdEfGhI01');
  await rule('channel', 'add', { trackId: first.song.id });
  assert.equal(r.queue.length, 0);
  assert.equal(r.current.id, first.song.id);
  await assert.rejects(add('other123456'), /blocked/);
  await rule('channel', 'remove', { value: 'channel' });
  assert.equal(s.state(r, 'public').blocks, undefined);
  assert.equal(s.state(r, 'moderator').blocks, undefined);
  assert.equal(s.state(r, 'queue').blocks, undefined);
});
test('blocking a selected Discord account covers Discord and WWW, but not unrelated TikTok accounts', async (t) => {
  const { s, r, config, add } = fixture(t);
  await config({ cooldown: 0, discord: true, channel, tiktok: true, approval: true, duplicates: false });
  await add('current1234');
  const request = await add('second12345', web);
  const tt = await add('third123456', tiktok);
  const rule = (kind, action, args = {}) =>
    s.admin(
      guild,
      { op: 'blockRule', room: r.id, kind, action, ...args },
      owner,
      [{ id: channel }],
      () => true
    );
  const out = await rule('user', 'add', { trackId: request.song.id });
  assert.equal(out.removed, 1);
  assert.deepEqual(r.config.blockUsers, ['discord:' + web.id]);
  assert.equal(r.pending[0].id, tt.song.id);
  await assert.rejects(add('fourth12345', discord), /blocked/);
  await assert.rejects(add('fifth123456', web), /blocked/);
  await rule('user', 'remove', { value: 'discord:' + web.id });
  const again = await add('fifth123456', discord);
  assert.equal(again.pending, true);
  await rule('user', 'add', { value: 'discord:' + web.id, label: 'Discord viewer' });
  assert.equal(r.pending.length, 1);
  assert.equal(s.state(r, 'admin').blocks.user[0].label, 'Discord viewer');
});

test('public current and queue show saved requester display names but no account identifiers', async (t) => {
  const { s, r, config, add } = fixture(t);
  await config({ tiktok: true, discord: true, channel, cooldown: 0, duplicates: false });
  await add('first', { ...web, name: 'Viewer' });
  await add('second', { ...tiktok, name: 'TikTokFan' });
  await add('third', { ...discord, name: 'DiscordFan' });
  await add('fourth', { ...web, name: web.id });
  const p = s.state(r, 'public');
  assert.equal(p.current.name, 'Viewer');
  assert.deepEqual(
    p.queue.map((x) => x.name),
    ['TikTokFan', 'DiscordFan', '']
  );
  for (const x of [p.current, ...p.queue]) assert.equal(x.owner, undefined);
  assert.ok(!JSON.stringify(p).includes(web.id));
  r.queue.push({
    id: 'playlist',
    video: 'test',
    title: 'Test',
    artist: 'Artist',
    duration: 30,
    source: 'playlist',
    name: 'Private playlist',
  });
  assert.equal(s.state(r, 'public').queue.at(-1).name, '');
});

test('Discord administrator duration exception survives approval, next track and restart without granting controls', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'malina-long-')),
    path = join(dir, 'live.sqlite');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const s = engine({ path, catalog, provider: () => () => {} });
  let closed = false;
  t.after(() => {
    if (!closed) s.close();
  });
  const r = s.create(guild, 'Studio');
  const configure = (cfg) =>
    s.admin(
      guild,
      { op: 'settings', room: r.id, version: r.version, config: cfg },
      owner,
      [{ id: channel }],
      () => true
    );
  await configure({ maxSeconds: 60, discord: true, channel, tiktok: true, cooldown: 0, approval: true });
  await assert.rejects(s.act(r, { op: 'request', q: 'spoof', admin: true, longTracks: true }, web), /long/);
  await assert.rejects(s.act(r, { op: 'request', q: 'tiktok' }, { ...tiktok, mod: true }), /long/);
  const b = { room: r.id, channel, user: web.id, name: 'Viewer', op: 'request', q: 'dc' };
  await assert.rejects(s.discord(guild, b), /long/);
  const host = await s.act(r, { op: 'request', q: 'host' }, owner);
  assert.equal(r.current.id, host.song.id);
  const allowed = await s.discord(guild, { ...b, admin: true });
  assert.equal(allowed.pending, true);
  await s.act(r, { op: 'approve', id: allowed.song.id }, owner);
  assert.equal(r.queue[0].durationExempt, true);
  await assert.rejects(s.discord(guild, { ...b, admin: true, op: 'pause', id: r.current.id }), /denied/);
  assert.equal(s.state(r, 'public').queue[0].durationExempt, undefined);
  assert.equal(s.state(r, 'queue').queue[0].durationExempt, undefined);
  await configure({ blockSongs: ['blocked'] });
  await assert.rejects(s.discord(guild, { ...b, admin: true, q: 'blocked' }), /blocked/);
  s.close();
  closed = true;
  const restarted = engine({ path, catalog, provider: () => () => {} });
  t.after(() => restarted.close());
  const restored = restarted.room(r.id, guild);
  await restarted.act(restored, { op: 'skip', id: restored.current.id }, owner);
  assert.equal(restored.current.id, allowed.song.id);
});
