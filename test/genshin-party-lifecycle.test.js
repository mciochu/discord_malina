import test from 'node:test';
import assert from 'node:assert/strict';
import { MessageFlags } from 'discord.js';
import { openStore } from '../src/store.js';
import { makeParty, changeParty, recruitment, publishPartyReply, handleCommunityComponent, communityAction, closeOwnParties } from '../src/genshin-community.js';
import { handleGenshin, registerGenshin, forgetGenshin } from '../src/genshin.js';
import { genshinCommand } from '../web/command-catalog.js';
import { createNatural } from '../src/natural-live.js';
import { defaults } from '../src/natural-config.js';
import { communityGuild as guildId, rooms, roomFor } from '../web/genshin-channels.js';

const channelId = rooms.find((r) => r.key === 'coop').id;
const hostId = '123456789012345678', guest = '223456789012345678', bot = '323456789012345678';
const fixture = (t) => {
  const s = openStore(':memory:');
  t.after(() => s.close());
  return s;
};
const create = (s, now = Date.now()) => makeParty(s, guildId, hostId, 'coop', 'Bossy', channelId, now, { size: 2 });
const read = (s, id) => s.get(guildId, 'genshin-parties', id);
const bind = (s, id, message = 'm') => s.put(guildId, 'genshin-parties', id, { ...read(s, id), message }, 500);
const status = (p) => p.embeds[0].fields.find((f) => f.name === 'Stan').value;
const disabled = (p) => p.components[0].toJSON().components.map((c) => c.disabled);
const options = (data) => ({
  getString: (k) => data[k] ?? null,
  getInteger: (k) => data[k] ?? null,
  getSubcommand: () => data.action,
});
function interaction(id, patch = {}) {
  const log = { reply: [], follow: [], edits: [], fetches: 0 };
  const i = {
    guildId, channelId, user: { id: guest }, message: { id: 'm' }, client: { user: { id: bot } },
    customId: 'malina-gs:join:' + id,
    isButton: () => true, isStringSelectMenu: () => false, isModalSubmit: () => false,
    deferUpdate: async function () { this.deferred = true; },
    deferReply: async function () { this.deferred = true; },
    reply: async (p) => log.reply.push(p),
    followUp: async (p) => log.follow.push(p),
    editReply: async (p) => { log.edits.push(p); return { id: 'm', guildId, channelId, author: { id: bot } }; },
    fetchReply: async () => { log.fetches++; return { id: 'm' }; },
    ...patch,
  };
  return { i, log };
}

test('recruitment displays deadline on full, distinct expiry and closed states, disables terminal buttons', (t) => {
  const s = fixture(t), id = create(s, 1000), expires = read(s, id).expires;
  assert.match(status(recruitment(s, guildId, id, 1001)), /^Otwarta • do <t:/);
  changeParty(s, guildId, guest, 'join', id, channelId, 1001);
  const full = recruitment(s, guildId, id, 1001);
  assert.match(status(full), /^Komplet • do <t:/);
  assert.deepEqual(disabled(full), [true, false, false]);
  const expired = recruitment(s, guildId, id, expires);
  assert.equal(status(expired), 'Wygasła');
  assert.deepEqual(disabled(expired), [true, true, true]);
  assert.deepEqual(expired.allowedMentions, { parse: [] });
  assert.throws(() => changeParty(s, guildId, guest, 'join', id, channelId, expires), { status: 409 });
  assert.equal(status(changeParty(s, guildId, hostId, 'close', id, channelId, expires - 1)), 'Zamknięta');
});
test('stale and foreign clicks reply privately without changing another card, bound expired refreshes once', async (t) => {
  const s = fixture(t), id = create(s, Date.now() - 21600001);
  bind(s, id);
  for (const patch of [{ channelId: 'other' }, { message: { id: 'other' } }, { guildId: 'other' }]) {
    const { i, log } = interaction(id, patch);
    assert.equal(await handleCommunityComponent(i, s), true);
    assert.equal(log.reply[0].flags, MessageFlags.Ephemeral);
    assert.match(log.reply[0].content, /oryginalnej karcie|nie jest już dostępne/);
    assert.equal(log.edits.length, 0);
  }
  const { i, log } = interaction(id);
  await handleCommunityComponent(i, s);
  assert.equal(status(log.edits[0]), 'Wygasła');
  assert.deepEqual(disabled(log.edits[0]), [true, true, true]);
  assert.equal(log.follow[0].flags, MessageFlags.Ephemeral);
  assert.deepEqual(read(s, id).members, [hostId]);
  create(s); // prune an expired row; a click on the previous card remains private.
  const stale = interaction(id);
  await handleCommunityComponent(stale.i, s);
  assert.match(stale.log.reply[0].content, /nie jest już dostępne/);
  assert.equal(stale.log.edits.length, 0);
});

test('confirmed slash/modal reply binds the returned message without extra fetch; definitive rejection removes only draft', async (t) => {
  const s = fixture(t);
  const id = create(s);
  const { i, log } = interaction(id, { user: { id: hostId } });
  await publishPartyReply(i, s, recruitment(s, guildId, id));
  assert.equal(read(s, id).message, 'm');
  assert.equal(log.fetches, 0);
  await closeOwnParties(s, guildId, hostId);
  const next = create(s);
  const rejected = interaction(next, {
    user: { id: hostId },
    editReply: async () => { throw Object.assign(Error('rejected'), { status: 400, code: 50035 }); }
  });
  await publishPartyReply(rejected.i, s, recruitment(s, guildId, next));
  assert.equal(read(s, next), null);
  assert.equal(rejected.log.fetches, 0);
  assert.equal(rejected.log.follow[0].flags, MessageFlags.Ephemeral);
  assert.doesNotThrow(() => create(s));
});

test('uncertain edit outcome only binds exact original recruitment; no blind retries, no unconfirmed public link', async (t) => {
  const s = fixture(t), id = create(s);
  let edits = 0;
  const { i, log } = interaction(id, {
    user: { id: hostId },
    editReply: async () => { edits++; throw Error('socket unavailable'); },
    fetchReply: async () => { throw Error('uncertain'); },
  });
  await publishPartyReply(i, s, recruitment(s, guildId, id));
  assert.equal(edits, 1);
  assert.equal(read(s, id).message, undefined);
  assert.equal(log.follow.length, 1);
  assert.throws(() => create(s), { status: 409 });
  const list = await communityAction(i, s, 'coop', options({}));
  assert.match(list.embeds[0].description, /Brak otwartych kart/);
  await closeOwnParties(s, guildId, hostId);
  const second = create(s), payload = recruitment(s, guildId, second);
  const recovered = interaction(second, {
    user: { id: hostId },
    editReply: async () => { throw Error('uncertain'); },
    fetchReply: async () => ({ id: 'm2', guildId, channelId, author: { id: bot }, components: payload.components }),
  });
  await publishPartyReply(recovered.i, s, payload);
  assert.equal(read(s, second).message, 'm2');
  assert.equal(recovered.log.follow.length, 0);
  await closeOwnParties(s, guildId, hostId);
  const third = create(s);
  const foreign = interaction(third, {
    user: { id: hostId },
    editReply: async () => { throw Error('uncertain'); },
    fetchReply: async () => ({ id: 'foreign', guildId, channelId, author: { id: bot }, components: payload.components }),
  });
  await publishPartyReply(foreign.i, s, recruitment(s, guildId, third));
  assert.equal(read(s, third).message, undefined);
  assert.equal(foreign.log.follow.length, 1);
});

test('accepted edit followed by failed store bind never removes reservation or overwrites card', async (t) => {
  const s = fixture(t), id = create(s);
  const wrapped = new Proxy(s, { get(target, key) {
    if (key === 'put') return () => { throw Error('write unavailable'); };
    const f = target[key]; return typeof f === 'function' ? f.bind(target) : f;
  } });
  const { i, log } = interaction(id, { user: { id: hostId } });
  await publishPartyReply(i, wrapped, recruitment(s, guildId, id));
  assert.equal(log.edits.length, 1);
  assert.equal(log.follow.length, 1);
  assert.ok(read(s, id));
  assert.equal(read(s, id).message, undefined);
});

test('real slash handler and modal creation use shared safe publication flow', async (t) => {
  const s = fixture(t), app = bot, cmd = { ...genshinCommand, id: 'cmd', guildId, applicationId: app, type: 1 };
  const guild = { id: guildId, client: { user: { id: app } }, available: true, commands: { create: async () => cmd } };
  await registerGenshin(guild, []);
  t.after(() => forgetGenshin(guildId));
  const slash = interaction('', {
    guild, applicationId: app, commandName: 'genshin', commandId: 'cmd', user: { id: hostId },
    options: options({ action: 'coop', opis: 'Bossy' }),
    editReply: async () => { throw Object.assign(Error('rejected'), { status: 403, code: 50013 }); },
  });
  await handleGenshin(slash.i, { preview: false, configured: () => [{ id: 'genshin', enabled: true }] }, s, { roomFor, communityAction, publishPartyReply });
  assert.equal(s.list(guildId, 'genshin-parties').length, 0);
  assert.equal(slash.log.follow.length, 1);
  const modal = interaction('', {
    customId: 'malina-gs:party:coop', user: { id: hostId }, isButton: () => false, isModalSubmit: () => true,
    fields: { getTextInputValue: (key) => key === 'opis' ? 'Bossy' : '' },
    editReply: async () => { throw Error('uncertain'); }, fetchReply: async () => { throw Error('unavailable'); },
  });
  await handleCommunityComponent(modal.i, s);
  assert.equal(s.list(guildId, 'genshin-parties').length, 1);
  assert.equal(s.list(guildId, 'genshin-parties')[0].data.message, undefined);
  assert.equal(modal.log.follow.length, 1);
});

test('natural confirmed offer is bound to the exact card; uncertain publication is not removed or retried', async (t) => {
  const s = fixture(t), config = defaults();
  const channel = { id: config.channels.coop, permitted: true }, sent = [];
  const engine = createNatural({
    store: s, guild: guildId, config: () => config, allowed: (c) => c?.permitted === true,
    lookup: async () => { throw Error('unexpected lookup'); },
  });
  t.after(() => engine.close());
  await engine.message({
    guildId, channelId: channel.id, channel, author: { id: hostId },
    content: 'Szukam dwóch osób na bossy', id: 'source',
    reply: async (p) => { sent.push(p); return { id: 'offer' }; },
  });
  assert.equal(sent.length, 1);
  const customId = sent[0].components[0].toJSON().components[0].custom_id;
  assert.match(customId, /^natural:create:/);
  const foreign = interaction('', { channelId: channel.id, channel, user: { id: hostId }, customId, message: { id: 'foreign' } });
  await engine.component(foreign.i);
  assert.equal(s.list(guildId, 'genshin-parties').length, 0);
  assert.equal(foreign.log.reply[0].flags, MessageFlags.Ephemeral);
  let edits = 0;
  const uncertain = interaction('', {
    channelId: channel.id, channel, user: { id: hostId }, customId, message: { id: 'offer' },
    editReply: async () => { edits++; throw Error('socket unavailable'); },
    fetchReply: async () => { throw Error('socket unavailable'); },
  });
  await engine.component(uncertain.i);
  assert.equal(edits, 1);
  assert.equal(s.list(guildId, 'genshin-parties').length, 1);
  assert.equal(s.list(guildId, 'genshin-parties')[0].data.message, undefined);
  assert.equal(uncertain.log.follow.length, 1);
  await engine.component(uncertain.i);
  assert.equal(edits, 1);
});
