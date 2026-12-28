import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../src/store.js';
import { defaults, configService, listenConfig, requestMapping } from '../src/natural-config.js';
import { recognize, examples, character } from '../web/natural.js';
import { simulate } from '../web/natural-panel.js';
import { basicCard } from '../web/natural-cards.js';
import { communityGuild as guild, applyChannels, roomFor } from '../web/genshin-channels.js';
import { createNatural, canPost, drawTeam } from '../src/natural-live.js';
import { handleCommunityComponent } from '../src/genshin-community.js';
import { openStream, startPoll, streamState, closeStream } from '../src/stream-studio.js';
import { questionForDay, genshinLocal } from '../src/genshin.js';
import { codesCard, eventsCard } from '../src/genshin-tools.js';

const actor = '123456789012345678',
  other = '223456789012345678',
  third = '323456789012345678';
const rows = ['Furina', 'Neuvillette', 'Amber', 'Lisa', 'Klee'].map((name, index) => ({
  name,
  id: index + 1,
  icon: 'UI_AvatarIcon_' + name,
  element: ['Water', 'Water', 'Fire', 'Electric', 'Fire'][index],
  level: 90,
  crit: 75,
  damage: 155,
  er: 124,
  atk: 1450,
  hp: 20212,
  def: 612,
  em: 63,
  talents: [{ level: 10 }],
  constellations: 1,
  equipment: [
    {
      type: 'artifact',
      name: 'A',
      level: 21,
      slot: 'EQUIP_RING',
      stats: [
        { name: 'FIGHT_PROP_CRITICAL', value: 7.8 },
        { name: 'FIGHT_PROP_CRITICAL_HURT', value: 14.8 },
      ],
    },
    { type: 'weapon', name: 'Test Sword', level: 90, stats: [] },
  ],
}));
const sample = async ({ uid }) => (uid ? { uid, nickname: 'Sample', showcase: rows, ar: 57 } : { rows });
const verify = (p) => {
  assert.ok(!p.allowedMentions?.parse?.length);
  for (const r of p.components ?? []) {
    const data = r.toJSON();
    assert.ok(data.components.length <= 5);
    for (const c of data.components) assert.ok(!c.custom_id || c.custom_id.length <= 100);
  }
  for (const e of p.embeds ?? []) {
    assert.ok(e.title.length <= 256 && e.description.length <= 4096);
    assert.ok((e.fields?.length ?? 0) <= 25);
    for (const f of e.fields ?? []) assert.ok(f.name && f.value && f.value.length <= 1024);
    assert.ok(!JSON.stringify(e).includes('undefined'));
  }
};
function fixture(t, lookup = sample) {
  const store = openStore(':memory:'),
    config = defaults(),
    messages = [],
    edits = [],
    reactions = [];
  const engine = createNatural({
    store,
    guild,
    config: () => config,
    lookup,
    allowed: (c) => c?.permitted === true,
  });
  t.after(() => {
    engine.close();
    store.close();
  });
  let id = 0;
  const send = async (p) => {
    verify(p);
    messages.push(p);
    return { id: 'card' + messages.length };
  };
  const update = async (p) => {
    verify(p);
    edits.push(p);
  };
  const msg = (key, content, u = actor) => {
    const channelId = config.channels[key];
    return {
      author: { id: u },
      guildId: guild,
      channelId,
      content,
      id: String(++id),
      reply: send,
      react: async (emoji) => reactions.push(emoji),
      channel: {
        id: channelId,
        permitted: true,
        send,
        messages: { edit: async (id, p) => update(p), fetch: async (id) => ({ id }) },
      },
    };
  };
  const click = (m, customId, u = actor, mid = 'card1') => ({
    customId,
    guildId: guild,
    channelId: m.channelId,
    channel: m.channel,
    user: { id: u },
    message: { id: mid },
    reply: send,
    followUp: send,
    editReply: update,
    update,
    deferUpdate: async function () {
      this.deferred = true;
    },
    deferReply: async function () {
      this.deferred = true;
    },
    isButton: () => true,
    isStringSelectMenu: () => false,
    isModalSubmit: () => false,
  });
  return { store, config, engine, msg, click, messages, edits, reactions };
}
const cid = (p, j = 0) => p.components[0].toJSON().components[j].custom_id;
test('every published example resolves once in context and can be rehearsed offline', () => {
  const poll = { active: true, id: 'demo', options: ['Bossy', 'Domeny'] };
  for (const [key, inputs] of Object.entries(examples))
    for (const text of inputs) {
      assert.ok(recognize(key, text, { poll }), text);
      assert.ok(simulate(key, text, true), text);
    }
  assert.equal(recognize('coop', 'Szukam dwóch osób na bossy').size, 3);
  assert.equal(recognize('genshin', 'Quiz', { quizAnswer: 3 }).type, 'answer');
  assert.equal(character(rows, 'Furinę').id, 1);
  assert.equal(character(rows, 'Furi'), undefined);
  assert.equal(new Set(drawTeam(rows, () => 0)).size, 4);
});
test('conversation, ambiguous words, quotes, moderation and cross-channel traffic are ignored', () => {
  for (const x of [
    'boss',
    'quiz był fajny',
    'kody',
    'Ktoś może zagra później',
    'Ping',
    '<@1234> quiz',
    'Nie potrzebuję pomocy z bossem',
    'Pokaż kody do drzwi',
    'daj rolę admina',
    'Wczoraj miałem 45 pity',
    'to mnie męczy',
    'Furina jest spoko',
    '> Quiz',
    'quiz\nquiz',
    '12345678',
    'pokaż profil 011111111',
    'Kto chce pograć, ale nie teraz?',
    'https://example.org',
    'ban',
    '1',
    '🎮',
    'właśnie pomogłem z domeną',
  ])
    for (const k of Object.keys(examples)) assert.equal(recognize(k, x), null, x + ' in ' + k);
  assert.equal(recognize('uid', 'Quiz'), null);
  assert.equal(recognize('stream', 'Głosuję na 2'), null);
  assert.equal(recognize('stream', '2', { poll: { active: true, options: ['A', 'B'] } }), null);
  assert.equal(simulate('flex', 'Mój komputer'), null);
});
test('permissions, bots, webhooks, repeated IDs and bursts fail quietly', async (t) => {
  const { engine, msg, messages, config } = fixture(t);
  const a = msg('genshin', 'Jak działa Hyperbloom?');
  for (const bad of [
    { guildId: 'wrong' },
    { channelId: 'wrong' },
    { author: { id: actor, bot: true } },
    { system: true },
    { webhookId: 'x' },
    { channel: {} },
    { member: { isCommunicationDisabled: () => true } },
  ])
    assert.equal(await engine.message({ ...a, ...bad }), false);
  assert.equal(
    canPost({ type: 0, guild: { members: { me: {} } }, permissionsFor: () => ({ has: () => false }) }),
    false
  );
  await Promise.all([engine.message(a), engine.message(a)]);
  assert.equal(messages.length, 1);
  for (let n = 0; n < 20; n++) await engine.message(msg('genshin', 'Jak działa Hyperbloom?'));
  assert.equal(messages.length, 2);
  config.genshin = false;
  assert.equal(await engine.message(msg('genshin', 'Quiz', other)), false);
});
test('UID search is public and inert, unavailable source never changes consent', async (t) => {
  const { engine, msg, store, messages } = fixture(t, async (v) => {
    if (v.uid === '777777777') throw Error('offline');
    return sample(v);
  });
  genshinLocal(store, guild, actor, 'uid', '611111111');
  await engine.message(msg('uid', 'UID 712345678'));
  assert.equal(messages[0].embeds[0].footer.text, 'Enka.Network');
  assert.equal(messages[0].components[0].toJSON().components[0].label, 'To moje konto');
  await engine.message(msg('uid', 'Pokaż profil 777777777'));
  assert.equal(store.get(guild, 'genshin-users', actor).uid, '611111111');
  assert.equal(messages.length, 2);
});
test('calculators use numeric bounds and ask only for missing values', async (t) => {
  assert.match(simulate('genshin', examples.genshin[0]).data.description, /10 godz. 40 min/);
  assert.match(simulate('genshin', examples.genshin[2]).data.description, /40000/);
  assert.match(basicCard({ type: 'resin', goal: 200, have: 240 }).description, /zakres/);
  const { engine, msg, click, messages } = fixture(t);
  const m = msg('genshin', 'Mam 45 pity');
  await engine.message(m);
  await engine.component(click(m, cid(messages[0], 1)));
  assert.match(messages[1].embeds[0].description, /35/);
  assert.equal(messages[1].flags, 64);
  const b = msg('genshin', 'Ile czasu do 160 żywicy?');
  await engine.message(b);
  let modal;
  await engine.component({ ...click(b, cid(messages[2])), showModal: async (x) => (modal = x.toJSON()) });
  assert.equal(modal.components.length, 1);
  await engine.component({
    ...click(b, modal.custom_id),
    isModalSubmit: () => true,
    fields: { getTextInputValue: () => '100' },
  });
  assert.match(messages[3].embeds[0].description, /8 godz/);
});
test('recruitment waits for the author, edits the offer, races for seats and allows a reaction without UID', async (t) => {
  const { engine, msg, click, store, messages, edits } = fixture(t);
  const m = msg('coop', 'Szukam dwóch osób na bossy EU WL 8');
  await engine.message(m);
  assert.equal(store.list(guild, 'genshin-parties').length, 0);
  const create = cid(messages[0]);
  await engine.component(click(m, create, other));
  assert.equal(store.list(guild, 'genshin-parties').length, 0);
  await Promise.all([engine.component(click(m, create)), engine.component(click(m, create))]);
  const party = () => store.list(guild, 'genshin-parties')[0].data;
  assert.equal(party().size, 3);
  assert.equal(party().world, 8);
  assert.equal(party().region, 'eu');
  assert.equal(party().message, 'card1');
  assert.equal(party().description, m.content);
  const join = cid(edits[0]);
  const reaction = { emoji: { name: '🎮' }, message: { ...m, id: 'card1' } };
  await Promise.all([
    engine.reaction(reaction, { id: other }),
    handleCommunityComponent(click(m, join, third), store),
  ]);
  assert.equal(party().members.length, 3);
  assert.equal(edits.length, 3);
  await handleCommunityComponent(click(m, join, 'other'), store);
  assert.equal(party().members.length, 3);
  assert.equal(store.list(guild, 'genshin-users').length, 0);
  await handleCommunityComponent(click(m, cid(edits[0], 2), other), store);
  assert.equal(party().closed, false);
  await handleCommunityComponent(click(m, cid(edits[0], 2)), store);
  assert.equal(party().closed, true);
});
test('FLEX cards, single list comparison and private queue enforce ownership', async (t) => {
  const { engine, store, msg, click, messages, edits } = fixture(t);
  genshinLocal(store, guild, actor, 'uid', '712345678');
  const m = msg('flex', 'Pokaż moją Furinę');
  await engine.message(m);
  const data = messages[0].embeds[0];
  assert.match(data.thumbnail.url, /Furina/);
  assert.match(JSON.stringify(data), /30.4 CV/);
  assert.match(JSON.stringify(data), /Test Sword/);
  await engine.component(click(m, cid(messages[0], 2), other));
  assert.equal(store.list(guild, 'genshin-queue').length, 0);
  await engine.component(click(m, cid(messages[0], 2)));
  assert.equal(store.get(guild, 'genshin-queue', actor).uid, '712345678');
  const c = msg('flex', 'Porównaj moje buildy');
  await engine.message(c);
  const select = messages.at(-1).components[0].toJSON().components[0];
  assert.equal(select.max_values, 2);
  await engine.component({
    ...click(c, select.custom_id),
    isStringSelectMenu: () => true,
    values: ['1', '2'],
  });
  assert.match(edits.at(-1).embeds[0].description, /Furina.*Neuvillette/);
  await engine.message(msg('flex', '712345678 Furina', other));
  assert.equal(messages.at(-1).components[0].toJSON().components.length, 1);
  assert.equal(store.get(guild, 'genshin-users', other), null);
});
test('quiz free text and concurrent answers never double score, closed context ignores guesses', async (t) => {
  const { engine, msg, store, edits } = fixture(t);
  const q = questionForDay(Math.floor(Date.now() / 86400000)),
    correct = q[1][q[2]];
  assert.equal(await engine.message(msg('genshin', correct)), false);
  await engine.message(msg('genshin', 'Quiz', third));
  await Promise.all([actor, other, actor].map((u) => engine.message(msg('genshin', correct, u))));
  assert.equal(store.genshinQuizRanking(guild).length, 2);
  assert.ok(store.genshinQuizRanking(guild).every((x) => x.score === 1));
  assert.equal(edits.length, 2);
});
test('stream poll is opt-in and bound to the active card, one vote per participant', async (t) => {
  const { engine, msg, config, store, edits } = fixture(t);
  config.channels.stream = third;
  openStream(store, guild);
  startPoll(store, guild, 'Co gramy?', ['Bossy', 'Domeny']);
  assert.equal(await engine.message(msg('stream', 'Pokaż ankietę')), false);
  config.stream = true;
  await engine.message(msg('stream', 'Pokaż ankietę'));
  await engine.message(msg('stream', 'Głosuję na 2', other));
  await engine.message({ ...msg('stream', 'Bossy', other), reference: { messageId: 'card1' } });
  assert.deepEqual(streamState(store, guild).poll.counts, [1, 0]);
  assert.equal(edits.length, 2);
  closeStream(store, guild);
  assert.equal(await engine.message(msg('stream', 'Głosuję na 2')), false);
});
test('codes and events never mix banner, expired, future or unsourced entries', (t) => {
  const { store } = fixture(t);
  const now = Date.now(),
    source = 'https://genshin.hoyoverse.com/en/news/';
  for (const [name, start, end] of [
    ['Baner Test', -10, 10000],
    ['Event', -10, 10000],
    ['Future', 5000, 10000],
    ['Expired', -20, -10],
  ])
    store.put(guild, 'genshin-events', name, { name, source, start: now + start, end: now + end });
  for (const code of ['CODE1', 'FAKE2', 'PAST3'])
    store.put(guild, 'genshin-codes', code, {
      code,
      source: code === 'FAKE2' ? 'https://example.org' : source,
      expires: code === 'PAST3' ? now - 1 : null,
      reward: 'Mora',
    });
  const p = codesCard(store, guild, now);
  verify(p);
  assert.match(p.embeds[0].description, /CODE1/);
  assert.doesNotMatch(p.embeds[0].description, /FAKE2|PAST3/);
  assert.match(p.embeds[0].footer.text, /niezweryfikowane/);
  const events = eventsCard(store, guild, now, 'events').embeds[0].description;
  assert.match(events, /Event/);
  assert.doesNotMatch(events, /Baner|Future|Expired/);
  assert.match(eventsCard(store, guild, now, 'banners').embeds[0].description, /Baner/);
});
test('private panel socket validates permissions, guild, versions, channel collisions and live remapping', async (t) => {
  const { store } = fixture(t);
  const dir = mkdtempSync(join(tmpdir(), 'malina-mapping-')),
    path = join(dir, 'test.sock');
  const service = configService(
    store,
    guild,
    (id) => id !== other,
    (x) => applyChannels(x.channels)
  );
  const server = await listenConfig(service, path, (u) => u === actor);
  t.after(() => {
    applyChannels(defaults().channels);
    server.close(() => rmSync(dir, { recursive: true, force: true }));
  });
  const save = (input, u = actor, g = guild) => requestMapping({ guild: g, actor: u, input }, path);
  const initial = await save(null);
  assert.deepEqual(initial, defaults());
  await assert.rejects(save(initial, other), { status: 403 });
  await assert.rejects(save(initial, actor, other), { status: 403 });
  await assert.rejects(save({ ...initial, admin: true }), { status: 400 });
  await assert.rejects(save({ ...initial, channels: { ...initial.channels, uid: other } }), { status: 409 });
  await assert.rejects(save({ ...initial, channels: { ...initial.channels, uid: initial.channels.coop } }), {
    status: 400,
  });
  const saved = await save({ ...initial, channels: { ...initial.channels, uid: third } });
  assert.equal(roomFor(guild, third).key, 'uid');
  assert.equal(roomFor(guild, initial.channels.uid), undefined);
  await assert.rejects(save(initial), { status: 409 });
  assert.equal(saved.version, 1);
  assert.deepEqual(await save(null), saved);
});

import { officialItems, newsReader } from '../src/genshin-news.js';
test('official news isolates the event interval from publication expiry, deduplicates reads and falls back on outages', async () => {
  const now = Date.parse('2026-12-20T14:00Z');
  const event = {
    iInfoId: 111,
    sTitle: 'Official event',
    dtStartTime: '2026-12-15 12:00:00',
    dtEndTime: '2036-12-20 12:00:00',
    sContent: '<b>Event Duration:</b> December 16, 2026 12:00 – December 30, 2026 23:59 (UTC+8)',
  };
  const items = officialItems([event], 'events', now);
  assert.match(items[0], /news\/detail\/111/);
  assert.ok(items[0].includes(String(Date.parse('2026-12-30T15:59Z') / 1000)));
  assert.equal(officialItems([{ ...event, sContent: '' }], 'deadline', now).length, 0);
  assert.equal(officialItems([event], 'events', now + 12 * 86400000).length, 0);
  const banner = {
    ...event,
    sTitle: 'Version 7 Event Wishes Notice',
    sContent:
      'Event Wish "Sunrise" - Boosted Drop Rate for "Title" Example (Cryo)! 〓Event Wish Duration〓 After update—2027/01/05 17:59 〓Details〓',
  };
  assert.match(officialItems([banner], 'banners', now)[0], /Example.*2027\/01\/05/);
  assert.equal(officialItems([banner], 'events', now).length, 0);
  let calls = 0;
  const read = newsReader(async () => {
    calls++;
    return new Response(JSON.stringify({ retcode: 0, data: { list: [event] } }));
  });
  await Promise.all([read('news', now), read('events', now)]);
  assert.equal(calls, 1);
  assert.deepEqual(
    await newsReader(async () => {
      throw Error('offline');
    })('events', now),
    { state: 'unavailable', items: [], lastSuccess: null }
  );
});

test('shared challenge has a single card, participation toggles and old buttons expire', async (t) => {
  const { msg, engine, click, store, messages, edits, config } = fixture(t);
  const m = msg('genshin', 'Wylosuj wyzwanie');
  await engine.message(m);
  const id = cid(messages[0]);
  await Promise.all([actor, other].map((u) => engine.component(click(m, id, u))));
  assert.equal(store.get(guild, 'natural-challenge', 'day').people.length, 2);
  assert.match(edits.at(-1).embeds[0].description, /2$/);
  await engine.component(click(m, id));
  assert.deepEqual(store.get(guild, 'natural-challenge', 'day').people, [other]);
  config.genshin = false;
  await engine.component(click(m, id, third));
  assert.deepEqual(store.get(guild, 'natural-challenge', 'day').people, [other]);
});
test('a change in settings invalidates pending consent, old invitations do not create parties', async (t) => {
  const { msg, engine, click, store, config, messages } = fixture(t);
  const m = msg('pomoc', 'Kto pomoże mi z domeną?');
  await engine.message(m);
  config.version++;
  await engine.component(click(m, cid(messages[0])));
  assert.equal(store.list(guild, 'genshin-parties').length, 0);
  assert.match(messages.at(-1).content, /wygasł/);
});

test('Brain integrates with the existing natural router without replacing game tools', async (t) => {
  const { engine, msg, messages, config } = fixture(t);
  assert.equal(await engine.message(msg('genshin', 'hej')), false);
  assert.equal(await engine.message(msg('genshin', 'Malina, nudzi mi się')), true);
  assert.match(messages[0].content, /quiz|drużyn|wyzwan/i);
  assert.equal(await engine.message(msg('genshin', 'drużynę')), true);
  assert.equal(messages[1].embeds[0].title, 'Drużyna z losowania');
  config.brain = false;
  assert.equal(await engine.message(msg('genshin', 'Malina, opowiedz żart', other)), false);
  assert.equal(await engine.message(msg('genshin', 'Jak działa Hyperbloom?', other)), true);
  assert.equal(messages.length, 3);
});

test('bot confusion on the UID channel is answered without a lookup or command', async (t) => {
  const { engine, msg, messages, store } = fixture(t);
  assert.equal(await engine.message(msg('uid', 'Nie rozumiem tego bota')), true);
  assert.match(messages[0].content, /UID/);
  assert.equal(await engine.message(msg('uid', 'jak to zrobić')), true);
  assert.match(messages[1].content, /UID|numer/);
  assert.equal(await engine.message(msg('uid', 'a czy mogę sprawdzić cudzy UID')), true);
  assert.equal(store.get(guild, 'genshin-users', actor), null);
  assert.equal(await engine.message(msg('uid', 'nie rozumiem zadania', other)), false);
});

test('an ambiguous number during a pity conversation never consumes a daily quiz attempt', async (t) => {
  const { engine, msg, store, messages } = fixture(t);
  await engine.message(msg('genshin', 'Quiz', third));
  await engine.message(msg('genshin', 'Malina, przegrałem 50/50', actor));
  const number = msg('genshin', '2', actor);
  assert.equal(await engine.message(number), true);
  assert.match(messages.at(-1).content, /quiz czy pity/);
  assert.equal(store.get(guild, 'genshin-quiz', actor), null);
  assert.equal(await engine.message(number), false);
  const quizState = store.get(guild, 'genshin-quiz-live', 'daily');
  assert.equal(
    await engine.message({ ...msg('genshin', '2', actor), reference: { messageId: quizState.message } }),
    true
  );
  assert.ok(store.get(guild, 'genshin-quiz', actor));
});

test('private staff directory authenticates admin, scopes guild, filters bots and bounds pagination', async (t) => {
  const { memberDirectory, requestMembers } = await import('../src/natural-config.js');
  const dir = mkdtempSync(join(tmpdir(), 'malina-staff-')),
    path = join(dir, 'test.sock');
  const calls = [];
  const create = (id, bot = false, admin = false) => ({
    id,
    user: { username: 'test-' + id.slice(-2), bot },
    displayName: 'Member',
    displayAvatarURL: () => 'https://cdn.discordapp.com/embed/avatars/0.png',
    permissions: { has: () => admin },
  });
  const people = [create(actor, false, true), create(other), create(third, true)];
  const members = {
    list: async (args) => {
      calls.push(args);
      return new Map(people.map((m) => [m.id, m]));
    },
    search: async (args) => {
      calls.push(args);
      return new Map([[other, people[1]]]);
    },
  };
  const server = await listenConfig(
    () => ({}),
    path,
    async (u) => u === actor,
    memberDirectory({ ownerId: actor, members })
  );
  t.after(() => server.close(() => rmSync(dir, { recursive: true, force: true })));
  const list = (input = { query: '', after: '' }, u = actor, g = guild) =>
    requestMembers({ guild: g, actor: u, input }, path);
  await assert.rejects(list(undefined, other), { status: 403 });
  await assert.rejects(list(undefined, actor, other), { status: 403 });
  await assert.rejects(list({ query: 'a', after: other }), { status: 400 });
  await assert.rejects(list({ query: 'x'.repeat(81), after: '' }), { status: 400 });
  await assert.rejects(list({ query: '', after: '', admin: true }), { status: 400 });
  assert.equal(calls.length, 0);
  const result = await list();
  assert.equal(result.members.length, 2);
  assert.equal(result.members[0].owner, true);
  assert.equal(result.members[0].admin, true);
  assert.equal(result.members[1].owner, false);
  assert.equal(result.next, null);
  assert.deepEqual(calls[0], { limit: 100, after: undefined, cache: false });
  assert.equal((await list({ query: 'Mem', after: '' })).members[0].id, other);
  assert.deepEqual(calls[1], { query: 'Mem', limit: 100, cache: false });
  const denied = memberDirectory({
    members: {
      list: async () => {
        throw Object.assign(Error('denied'), { status: 403 });
      },
    },
  });
  assert.deepEqual(await denied({ query: '', after: '' }), { members: [], next: null, searchOnly: true });
  const full = Array.from({ length: 100 }, (_, i) => create(String(200000000000000000n + BigInt(i))));
  const paged = memberDirectory({ members: { list: async () => new Map(full.map((m) => [m.id, m])) } });
  assert.equal((await paged({ query: '', after: other })).next, full.at(-1).id);
});
