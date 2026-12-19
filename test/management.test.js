import test from 'node:test';
import assert from 'node:assert/strict';
import { ChannelType as T, PermissionFlagsBits as P } from 'discord.js';
import { arrange, siblings } from '../src/channel-order.js';
import { guard, editableRole } from '../src/management.js';
import { action as edit } from '../src/modules/channels.js';
import { action as structure } from '../src/modules/structure.js';
import { action as roles } from '../src/modules/roles.js';
import { action as settings } from '../src/modules/settings.js';

const guildId = '123456789012345678',
  actor = '234567890123456789',
  categoryId = '345678901234567890',
  channelId = '456789012345678901',
  otherId = '567890123456789012';
const item = (id, type, position, parentId = null) => ({ id, type, position, parentId });
test('Discord categories, uncategorized channels, text before voice and stable snowflake order', () => {
  const cat = item(categoryId, 'GuildCategory', 2),
    other = item(otherId, 'GuildCategory', 1);
  const a = item('678901234567890123', 'GuildVoice', 0, categoryId),
    b = item(channelId, 'GuildText', 7, categoryId),
    c = item('789012345678901234', 'GuildText', 7, categoryId),
    root = item('890123456789012345', 'GuildText', 0);
  const items = [a, c, cat, root, b, other];
  const groups = arrange(items);
  assert.deepEqual(
    groups.map((g) => g.category?.id),
    [undefined, otherId, categoryId]
  );
  assert.deepEqual(groups[0].children, [root]);
  assert.deepEqual(groups[2].children, [b, c, a]);
  assert.deepEqual(siblings(items, b), [b, c]);
});
test('unknown parents keep their channels visible', () => {
  const c = item(channelId, 'GuildText', 0, categoryId);
  assert.deepEqual(arrange([c])[0].children, [c]);
});
function fixture() {
  const writes = [],
    member = { permissions: { has: () => true } },
    me = { permissions: { has: () => true } };
  const c = {
    id: channelId,
    guildId,
    type: T.GuildText,
    name: 'old',
    topic: 'old topic',
    rateLimitPerUser: 0,
    parentId: null,
    rawPosition: 1,
    permissionsFor: () => ({ has: () => true }),
    edit: async (x) => writes.push(x),
  };
  const cat = {
    id: categoryId,
    guildId,
    type: T.GuildCategory,
    name: 'cat',
    parentId: null,
    rawPosition: 0,
    permissionsFor: () => ({ has: () => true }),
  };
  const other = { ...c, id: otherId, name: 'second', rawPosition: 2 };
  const list = new Map([
    [channelId, c],
    [categoryId, cat],
    [otherId, other],
  ]);
  const guild = {
    id: guildId,
    maximumBitrate: 96000,
    channels: {
      fetch: async (id) => (id ? list.get(id) : list),
      create: async (x) => {
        writes.push(x);
        return { id: otherId };
      },
      setPositions: async (x) => writes.push(x),
    },
  };
  const access = guard(guild, member, me);
  return { writes, guild, c, cat, other, access, member, me };
}
test('channel fields can be edited only with current values and validated changes', async () => {
  const { c, guild, writes } = fixture();
  const call = (input) => edit({ channel: c, guild, actor, input });
  await assert.rejects(call({ channel: channelId, previous: { name: 'wrong' }, changes: { name: 'new' } }), {
    status: 409,
  });
  await assert.rejects(
    call({ channel: channelId, previous: { name: 'old' }, changes: { name: 'bad\nname' } }),
    { status: 400 }
  );
  await assert.rejects(
    call({
      channel: channelId,
      previous: { permissionOverwrites: [] },
      changes: { permissionOverwrites: [] },
    }),
    { status: 400 }
  );
  await call({
    channel: channelId,
    previous: { name: 'old', slowmode: 0 },
    changes: { name: 'new', slowmode: 5 },
  });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].name, 'new');
  assert.equal(writes[0].rateLimitPerUser, 5);
});
test('moving a channel validates parent and preserves permission overwrites', async () => {
  const f = fixture(),
    call = (input) => structure({ ...f, actor, input });
  await assert.rejects(
    call({ action: 'move', channel: channelId, parentId: categoryId, previousParentId: otherId }),
    { status: 409 }
  );
  await assert.rejects(
    call({ action: 'move', channel: channelId, parentId: otherId, previousParentId: null }),
    { status: 403 }
  );
  await call({ action: 'move', channel: channelId, parentId: categoryId, previousParentId: null });
  assert.deepEqual(f.writes, [{ parent: categoryId, lockPermissions: false, reason: 'Malina • ' + actor }]);
});
test('reordering validates adjacency and actual position', async () => {
  const f = fixture(),
    call = (input) => structure({ ...f, actor, input });
  const input = {
    action: 'reorder',
    channel: channelId,
    neighbor: otherId,
    position: 1,
    neighborPosition: 2,
    parentId: null,
    direction: 1,
  };
  await assert.rejects(call({ ...input, position: 9 }), { status: 409 });
  await assert.rejects(call({ ...input, direction: -1 }), { status: 409 });
  await call(input);
  assert.deepEqual(f.writes[0], [
    { channel: channelId, position: 2 },
    { channel: otherId, position: 1 },
  ]);
});
test('creating a channel only accepts known types and authorized destinations', async () => {
  const f = fixture(),
    call = (input) => structure({ ...f, actor, input });
  await assert.rejects(
    call({ action: 'create', name: 'test', type: 'GuildCategory', parentId: categoryId }),
    { status: 400 }
  );
  await assert.rejects(call({ action: 'create', name: 'test', type: 'GuildText', parentId: otherId }), {
    status: 403,
  });
  await call({ action: 'create', name: 'test', type: 'GuildText', parentId: categoryId });
  assert.equal(f.writes[0].parent, categoryId);
});
test('role creation cannot grant permissions and protected roles are not editable', async () => {
  const f = fixture();
  f.guild.roles = {
    create: async (x) => {
      f.writes.push(x);
      return { id: otherId };
    },
  };
  await assert.rejects(
    roles({
      ...f,
      actor,
      input: { action: 'create', name: 'x', color: 0, hoist: false, permissions: ['Administrator'] },
    }),
    { status: 400 }
  );
  await roles({ ...f, actor, input: { action: 'create', name: 'x', color: 0, hoist: false } });
  assert.deepEqual(f.writes[0].permissions, []);
  const r = { id: otherId, guild: f.guild, managed: false, permissions: { any: () => true } };
  assert.equal(editableRole(r, f.guild, f.member), false);
});
test('guild settings use optimistic concurrency and refuse unsafe properties', async () => {
  const f = fixture(),
    current = {
      id: guildId,
      name: 'Before',
      afkChannelId: null,
      afkTimeout: 300,
      systemChannelId: null,
      edit: async (x) => f.writes.push(x),
    };
  f.guild.fetch = async () => current;
  const call = (input) => settings({ ...f, actor, input });
  await assert.rejects(call({ previous: { name: 'Stale' }, changes: { name: 'After' } }), { status: 409 });
  await assert.rejects(call({ previous: { ownerId: actor }, changes: { ownerId: otherId } }), {
    status: 400,
  });
  await call({ previous: { name: 'Before' }, changes: { name: 'After' } });
  assert.equal(f.writes[0].name, 'After');
});
test('guard blocks missing or foreign channels and permissions', async () => {
  const f = fixture();
  f.c.guildId = otherId;
  await assert.rejects(f.access.get(channelId), { status: 403 });
  f.c.guildId = guildId;
  f.member.permissions.has = () => false;
  assert.throws(() => f.access.scope(P.ManageChannels), { status: 403 });
});
