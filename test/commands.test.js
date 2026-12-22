import test from 'node:test';
import assert from 'node:assert/strict';
import { commandScope, registerEnabled } from '../src/command-scope.js';
import { openStore } from '../src/store.js';
import { finishContests } from '../src/contest.js';
import { handleCommunity, registerCommunity } from '../src/community.js';
import { action as activity } from '../src/modules/activity.js';
const g = '123456789012345678',
  actor = '223456789012345678',
  channel = '323456789012345678';
test('preview never creates or edits commands even on empty guilds, stale descriptions and conflicts', async () => {
  const scope = commandScope(),
    definition = { name: 'malina', description: 'panel' };
  let rows = [],
    writes = 0;
  const guild = {
    id: g,
    available: true,
    commands: { fetch: async () => rows, create: async () => writes++ },
  };
  const item = {
    id: 'a',
    guildId: g,
    applicationId: 'app',
    type: 1,
    ...definition,
    edit: async () => writes++,
  };
  const i = { applicationId: 'app', commandId: 'a', guildId: g, commandName: 'malina' };
  for (const candidate of [
    null,
    { ...item, description: 'Pobierz prywatny kod do panelu tego serwera' },
    { ...item, applicationId: 'foreign' },
    item,
  ]) {
    rows = candidate ? [candidate] : [];
    await scope.sync(guild, 'app', true, definition, async () => writes++);
    assert.equal(scope.accepts(i, 'app'), candidate === item);
  }
  assert.equal(writes, 0);
  assert.equal(scope.accepts({ ...i, commandId: 'foreign' }, 'app'), false);
  scope.forget(g);
  assert.equal(scope.accepts(i, 'app'), false);
});
test('community ignores interactions with unrelated IDs', async () => {
  let replies = 0;
  await registerCommunity({ id: g, commands: { create: async () => ({ id: 'mine' }) } }, []);
  const i = {
    guildId: g,
    user: { id: actor },
    commandId: 'foreign',
    reply: async () => {
      replies++;
    },
  };
  await handleCommunity(i, {}, {});
  assert.equal(replies, 0);
});
function fixture(t) {
  const s = openStore(':memory:');
  t.after(() => s.close());
  const host = { preview: false, configured: () => [{ id: 'activity', enabled: true }] };
  const guild = { id: g, available: true };
  const client = { isReady: () => true, guilds: { cache: new Map([[g, guild]]) } };
  s.put(g, 'activity', 'active', { config: { giveaways: { channel } }, actor });
  const sent = [];
  const c = { id: channel, type: 0, send: async (payload) => sent.push(payload) };
  const input = { action: 'giveaway', prize: 'Example', ends: Date.now() + 100000, winners: 1 };
  const run = () => activity({ guild, input, actor, access: { get: async () => c }, store: s, host });
  const tick = () => finishContests(client, host, s, input.ends, async () => c);
  return { s, host, c, sent, run, tick };
}
test('automatic giveaway never runs in preview and overlapping ticks send only once without pings', async (t) => {
  const f = fixture(t);
  await f.run();
  f.host.preview = true;
  await f.tick();
  assert.equal(f.sent.length, 1);
  f.host.preview = false;
  await Promise.all([f.tick(), f.tick()]);
  await f.tick();
  assert.equal(f.sent.length, 2);
  assert.deepEqual(f.sent[1].allowedMentions.parse, []);
  const data = f.s.list(g, 'activity-giveaways')[0].data;
  assert.equal(data.delivery, 'sent');
  assert.equal(data.state, 'closed');
});
test('unconfirmed contest messages are not retried blindly', async (t) => {
  const f = fixture(t);
  await f.run();
  let attempts = 0;
  f.c.send = async () => {
    attempts++;
    throw Error('timeout');
  };
  await f.tick();
  await f.tick();
  assert.equal(attempts, 1);
  assert.equal(f.s.list(g, 'activity-giveaways')[0].data.delivery, 'uncertain');
  const b = fixture(t);
  b.c.send = async () => {
    throw Error('timeout');
  };
  await assert.rejects(b.run(), { status: 502 });
  await b.tick();
  assert.equal(b.s.list(g, 'activity-giveaways')[0].data.creation, 'uncertain');
});

test('module registration is explicitly enabled, rechecks flags and stops on preview', async () => {
  const rows = [
    { id: 'one', enabled: false },
    { id: 'two', enabled: true },
    { id: 'three', enabled: true },
  ];
  const host = { preview: true, configured: () => rows },
    guild = { available: true, id: g },
    calls = [];
  const entries = rows.map(({ id }) => [
    id,
    async () => {
      calls.push(id);
      if (id === 'two') rows[2].enabled = false;
    },
  ]);
  await registerEnabled(host, guild, [], entries);
  assert.deepEqual(calls, []);
  host.preview = false;
  await registerEnabled(host, guild, [], entries);
  assert.deepEqual(calls, ['two']);
});

test('community command upgrades only the owned legacy menu and removes all game choices', async()=>{
 let updated;
 const guild={id:g,client:{user:{id:actor}}};
 const cmd={id:'mine',guildId:g,type:1,name:'tawerna',description:'Malina • dobrowolna rozrywka w tawernie',edit:async data=>{updated=data;return {...data,id:'mine'}}};
 await registerCommunity(guild,[{...cmd,applicationId:channel}]);
 assert.equal(updated,undefined);
 await registerCommunity(guild,[{...cmd,applicationId:actor}]);
 assert.deepEqual(updated.options[0].choices.map(x=>x.value),['postac','pomoc','ankieta','glos','wyniki','lfg','ekipy','dolacz','zadanie']);
});
