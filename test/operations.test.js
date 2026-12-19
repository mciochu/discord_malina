import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../src/store.js';
import { ModuleHost, loadModules } from '../src/module-host.js';
import { operations } from '../src/operations.js';

const guild = '123456789012345678',
  other = '234567890123456789',
  actor = '345678901234567890',
  channel = '456789012345678901';
async function fixture(t) {
  const store = openStore(':memory:');
  t.after(() => store.close());
  const sent = [],
    member = { user: { bot: false }, permissions: { has: () => true }, isCommunicationDisabled: () => false };
  const c = {
    type: 0,
    topic: 'old',
    guildId: guild,
    rateLimitPerUser: 0,
    name: 'news',
    permissionsFor: () => ({ has: () => true }),
    send: async (x) => sent.push(x),
    edit: async (x) => sent.push(x),
  };
  const g = {
    id: guild,
    available: true,
    roles: { fetch: async () => {} },
    members: { fetch: async () => member, fetchMe: async () => member },
    channels: { fetch: async () => c },
  };
  const client = { isReady: () => true, guilds: { cache: new Map([[guild, g]]) } };
  const h = new ModuleHost(client, store);
  h.modules = await loadModules(process.cwd());
  const run = operations(client, h, store);
  const call = (op, input) => run({ guild, actor, op, input });
  return { store, h, call, sent, c, member };
}
test('guild settings, history and retention are isolated', async (t) => {
  const { store, call } = await fixture(t);
  await call('toggle', { id: 'channels', enabled: true });
  assert.equal(store.settings(guild).channels, true);
  assert.deepEqual(store.settings(other), {});
  assert.deepEqual(store.history(other), []);
  for (let i = 0; i < 270; i++) store.record(other, actor, 'test', String(i));
  assert.equal(store.history(other).length, 50);
  assert.equal(store.history(other)[0].target, '269');
  assert.equal(store.history(guild).length, 1);
});
test('refuse disabled modules, unexpected fields and unknown IDs', async (t) => {
  const { call, sent } = await fixture(t);
  await assert.rejects(call('announcements', { channel, content: 'test' }), { status: 403 });
  for (const v of [
    { id: '__proto__', enabled: true },
    { id: 'inventory', enabled: 1 },
    { id: 'channels', enabled: true, guild: other },
  ])
    await assert.rejects(call('toggle', v), { status: 400 });
  assert.deepEqual(sent, []);
});
test('live membership check blocks revoked administrator', async (t) => {
  const { call, member } = await fixture(t);
  member.permissions.has = () => false;
  await assert.rejects(call('view'), { status: 403 });
  await assert.rejects(call('toggle', { id: 'inventory', enabled: true }), { status: 403 });
});
test('other guild channels and missing permissions are blocked', async (t) => {
  const { call, sent, c } = await fixture(t);
  await call('toggle', { id: 'announcements', enabled: true });
  c.guildId = other;
  await assert.rejects(call('announcements', { channel, content: 'x' }), { status: 403 });
  c.guildId = guild;
  c.permissionsFor = () => null;
  await assert.rejects(call('announcements', { channel, content: 'x' }), { status: 403 });
  assert.deepEqual(sent, []);
});
test('suppress all pings and links, avoid storing message text', async (t) => {
  const { call, sent, store } = await fixture(t);
  await call('toggle', { id: 'announcements', enabled: true });
  await call('announcements', { channel, content: '@everyone secret' });
  assert.deepEqual(sent[0].allowedMentions.parse, []);
  assert.equal(sent[0].flags, 4);
  assert.doesNotMatch(JSON.stringify(store.history(guild)), /secret/);
});
test('channel editing rejects stale data and excessive slowmode', async (t) => {
  const { call, sent } = await fixture(t);
  await call('toggle', { id: 'channels', enabled: true });
  const data = { channel, topic: 'new', previousTopic: 'old', slowmode: 5, previousSlowmode: 0 };
  await assert.rejects(call('channels', { ...data, slowmode: 21601 }), { status: 400 });
  await assert.rejects(call('channels', { ...data, previousTopic: 'stale' }), { status: 409 });
  await call('channels', data);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].topic, 'new');
});
test('events recorded only after enablement on the specific guild', async (t) => {
  const { call, store, h } = await fixture(t);
  const item = { guild: { id: guild }, name: 'test' };
  await h.event('roleCreate', item);
  assert.equal(store.history(guild).length, 0);
  await call('toggle', { id: 'changes', enabled: true });
  await h.event('roleCreate', item);
  assert.equal(store.history(guild)[0].target, 'test');
  assert.equal(store.history(other).length, 0);
});
