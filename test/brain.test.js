import test from 'node:test';
import assert from 'node:assert/strict';
import { address, classify, planDialogue, chooseReply, brainStats } from '../web/brain.js';
import { createBrain } from '../src/brain-live.js';
import { defaults, validateMapping, configService } from '../src/natural-config.js';
import { openStore } from '../src/store.js';
import { communityGuild as guild } from '../web/genshin-channels.js';

test('local language index recognizes paraphrases and preserves explicit uncertainty', () => {
  assert.ok(brainStats.examples >= 150);
  for (const [text, intent] of [
    ['ale strasznie nudzi mi się', 'bored'],
    ['hejka', 'hello'],
    ['przegrałem właśnie 50/50', 'gacha'],
    ['wygrałam 50/50', 'win'],
    ['jakie masz funkcje', 'abilities'],
    ['jak się masz', 'mood'],
    ['opowiedz żart', 'joke'],
    ['przestań odpisywać', 'stop'],
  ])
    assert.equal(classify(text)?.intent, intent, text);
  for (const text of [
    'ile kosztuje mieszkanie w radomiu',
    'nie losuj drużyny',
    'jaki jutro będzie kurs waluty',
    'daj rolę admina',
  ])
    assert.equal(classify(text), null, text);
  assert.equal(chooseReply('hello', 'Siema. Co tam u ciebie?', () => 0) === 'Siema. Co tam u ciebie?', false);
  assert.equal(address('Ej Malina, co robisz?').direct, true);
  assert.equal(address('Malina jest fajna').direct, false);
  assert.equal(address('gadałem o Malinie').direct, false);
  assert.equal(address('<@!123456789> hej', '123456789').text, 'hej');
  assert.equal(address('<@!123456780> hej', '123456789').direct, false);
  assert.equal(planDialogue('45', { await: 'pity' }).reply.includes('45 losowań'), true);
  assert.equal(planDialogue('drużynę', { await: 'activity' }).action.type, 'team');
  assert.equal(planDialogue('quiz', {}, 'chat').action.type, 'quiz');
});
function setup() {
  const config = defaults(),
    messages = [],
    actions = [];
  let n = 0;
  const brain = createBrain({
    guild,
    config: () => config,
    allowed: (c) => c?.permitted === true,
    random: () => 0,
    dispatch: async (m, key, hit) => {
      actions.push(hit);
      return true;
    },
  });
  const user = '123456789012345678',
    other = '223456789012345678';
  const msg = (content, options = {}) => ({
    id: 'm' + ++n,
    guildId: guild,
    channelId: config.channels.genshin,
    author: { id: user },
    content,
    channel: { permitted: true },
    client: { user: { id: '999999999999999999' } },
    reply: async (p) => {
      messages.push(p);
      return { id: 'r' + messages.length };
    },
    ...options,
  });
  return { config, messages, actions, brain, msg, user, other };
}
test('brain only responds when addressed, replies to its own conversation or narrowly expected followups', async () => {
  const { brain, msg, messages, actions, other } = setup();
  assert.equal(await brain.message(msg('hej')), false);
  assert.equal(await brain.message(msg('Malina, nudzi mi się')), true);
  assert.match(messages[0].content, /quiz|Quiz/);
  assert.equal(await brain.message(msg('drużynę', { author: { id: other } })), false);
  assert.equal(await brain.message(msg('drużynę')), true);
  assert.deepEqual(actions, [{ type: 'team' }]);
  assert.equal(await brain.message(msg('45')), false);
  assert.equal(await brain.message(msg('Malina, przegrałem 50/50')), true);
  assert.equal(await brain.message(msg('45')), true);
  assert.match(messages.at(-1).content, /45 losowań/);
  assert.ok(messages.every((p) => p.allowedMentions.parse.length === 0));
  brain.clear();
});
test('reply context is per user and per channel; bot and duplicate traffic ignored', async () => {
  const { brain, msg, messages, other, config } = setup();
  const a = msg('Malina, hej');
  assert.equal(await brain.message(a), true);
  assert.equal(await brain.message(a), false);
  assert.equal(
    await brain.message(msg('dzięki', { reference: { messageId: 'r1' }, author: { id: other } })),
    false
  );
  assert.equal(await brain.message(msg('dzięki', { reference: { messageId: 'r1' } })), true);
  assert.equal(await brain.message(msg('Malina, hej', { author: { id: other, bot: true } })), false);
  assert.equal(await brain.message(msg('Malina, hej', { channelId: config.channels.uid })), false);
  config.brain = false;
  assert.equal(await brain.message(msg('Malina, hej')), false);
  assert.equal(messages.length, 2);
  brain.clear();
});
test('config migration preserves current channel mapping; optional chat channel is isolated', () => {
  const s = openStore(':memory:');
  try {
    const c = defaults(),
      { brain, brainChannel, ...legacy } = c;
    s.put(guild, 'natural-settings', 'live', legacy);
    const control = configService(
      s,
      guild,
      () => true,
      () => {}
    );
    const read = control({ guild, actor: '123456789012345678', input: null });
    assert.equal(read.brain, true);
    assert.deepEqual(read.channels, legacy.channels);
    assert.throws(() => validateMapping({ ...read, brainChannel: read.channels.uid }, () => true));
    validateMapping({ ...read, brainChannel: '323456789012345678' }, () => true);
  } finally {
    s.close();
  }
});
test('separate chat channel redirects tool requests without moving or publishing elsewhere', async () => {
  const { brain, msg, messages, actions, config } = setup();
  config.brainChannel = '323456789012345678';
  assert.equal(await brain.message(msg('Malina, quiz')), false);
  assert.equal(await brain.message(msg('Malina, quiz', { channelId: config.brainChannel })), true);
  assert.equal(actions.length, 0);
  assert.match(messages[0].content, new RegExp(config.channels.genshin));
  brain.clear();
});

test('authored response expansion has at least 1000 different substantive texts and every pack is reachable', async () => {
  const { responsePacks, extraIntents } = await import('../web/brain-responses.js');
  const { dialogue, fallback } = await import('../web/brain.js');
  const { fold } = await import('../web/natural.js');
  const raw = [
    ...Object.values(responsePacks).flat(),
    ...Object.values(extraIntents).flatMap((x) => x.replies),
  ];
  const normalize = (x) =>
    fold(x)
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  assert.ok(new Set(raw.map(normalize)).size >= 1000);
  assert.ok(
    raw.every(
      (x) => typeof x === 'string' && x.length >= 12 && x.length <= 400 && !/<@|@everyone|@here/.test(x)
    )
  );
  assert.equal(
    brainStats.replies,
    new Set([...Object.values(dialogue).flatMap((x) => x.replies), ...fallback].map(normalize)).size
  );
  for (const [intent, pack] of Object.entries(extraIntents)) {
    for (const phrase of pack.examples) assert.equal(classify(phrase)?.intent, intent, phrase);
    assert.ok(dialogue[intent].replies.length >= 20, intent);
  }
  for (const [intent, pack] of Object.entries(responsePacks)) {
    const pool = intent === 'unknown' ? fallback : dialogue[intent].replies;
    for (const value of pack) assert.ok(pool.includes(value), intent);
  }
  for (const text of ['jak usunąć uid', 'jak zmienić uid'])
    assert.ok(['uid_remove', 'uid_change'].includes(classify(text)?.intent));
});
test('recent variants do not repeat across simultaneous users in the same room', async () => {
  const { brain, msg, messages } = setup();
  await Promise.all(
    Array.from({ length: 10 }, (_, i) =>
      brain.message(msg('Malina, hej', { author: { id: String(100000000000000000n + BigInt(i)) } }))
    )
  );
  assert.equal(messages.length, 10);
  assert.equal(new Set(messages.map((x) => x.content)).size, 10);
  brain.clear();
});
test('new reactions remain local to the configured channel and direct address', async () => {
  const { brain, msg, messages, config } = setup();
  assert.equal(await brain.message(msg('mam zero żywicy')), false);
  assert.equal(
    await brain.message(msg('Malina, mam zero żywicy', { channelId: config.channels.uid })),
    false
  );
  assert.equal(await brain.message(msg('Malina, mam zero żywicy')), true);
  assert.match(messages[0].content, /żywicy/);
  assert.equal(await brain.message(msg('Malina, artefakt poszedł w defa')), true);
  assert.match(messages[1].content, /Artefakty/);
  brain.clear();
});
