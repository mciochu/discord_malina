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
  assert.equal(await brain.message(msg('drużynę')), false);
  assert.equal(await brain.message(msg('drużynę', { reference: { messageId: 'r1' } })), true);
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
  assert.equal(await brain.message(msg('hej')), false);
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

test('contextual self-help understands real-world confusion, question aspects and safe account explanations', async () => {
  const { helpPlan, helpAnswer, helpTopics, helpStats } = await import('../web/brain-help.js');
  assert.ok(helpStats.topics >= 20);
  assert.ok(helpStats.replies >= 350);
  const samples = [
    ['Nie rozumiem tego bota', 'uid', null, 'uid', 'how'],
    ['Nie ogarniam tego bota xd', 'flex', null, 'flex', 'how'],
    ['jak to zrobić', 'uid', 'uid', 'uid', 'example'],
    ['a czy mogę sprawdzić cudzy UID', 'uid', 'uid', 'other_uid', 'detail'],
    ['jak zapisać konto', 'uid', 'uid', 'link', 'how'],
    ['jak zmienić UID', 'uid', null, 'change', 'how'],
    ['jak usunąć UID', 'uid', null, 'erase', 'how'],
    ['jak działa quiz', 'genshin', null, 'quiz', 'how'],
    ['jak porównać buildy', 'flex', null, 'compare', 'how'],
    ['czemu nie działa FLEX', 'flex', null, 'flex', 'problem'],
    ['jak dołączyć do drużyny', 'coop', null, 'coop', 'how'],
    ['jak działa kalendarz', 'nowosci', null, 'news', 'how'],
  ];
  for (const [text, room, previous, topic, facet] of samples) {
    const p = helpPlan(text, { room, previous });
    assert.equal(p?.topic, topic, text);
    assert.equal(p?.facet, facet, text);
    assert.ok(helpAnswer(p, { random: () => 0 }).text.length > 25);
  }
  for (const s of [
    'Furina jest fajna',
    'nie rozumiem zadania',
    'jakie są banery',
    'kto chce pograć',
    'mam 45 pity',
    'daj rolę admina',
    'nie rozumiem tego innego bota',
    '> Nie rozumiem tego bota',
    'https://example.com',
    'nie rozumiem tego bota na innym serwerze',
  ])
    assert.equal(helpPlan(s, { room: 'genshin' }), null, s);
  const uid = helpPlan('czy muszę mieć UID', { room: 'uid' });
  assert.equal(uid.faq, 'uid_optional');
  assert.match(helpAnswer(uid, { random: () => 0 }).text, /^Nie\./);
  const auto = helpPlan('czy zapisujesz UID automatycznie', { room: 'uid' });
  assert.equal(auto.faq, 'uid_auto');
  assert.match(helpAnswer(auto, { random: () => 0 }).text, /To moje konto/);
  const texts = Object.values(helpTopics).flatMap((t) =>
    ['how', 'example', 'problem', 'detail'].flatMap((k) => t[k])
  );
  assert.ok(texts.every((x) => x.length <= 400 && !/<@|@everyone|@here/.test(x)));
  assert.ok(new Set(texts).size >= 350);
});
test('help responds on the UID channel without a mention, continues per person and respects configured scope', async () => {
  const { brain, msg, messages, config, other } = setup();
  const channelId = config.channels.uid;
  assert.equal(await brain.message(msg('Nie rozumiem tego bota', { channelId })), true);
  assert.match(messages[0].content, /UID.*To moje konto/);
  assert.equal(await brain.message(msg('jak to zrobić', { channelId, author: { id: other } })), false);
  assert.equal(await brain.message(msg('jak to zrobić', { channelId })), false);
  assert.equal(await brain.message(msg('jak to zrobić', { channelId, reference: { messageId: 'r1' } })), true);
  assert.match(messages[1].content, /UID|numer/);
  assert.equal(await brain.message(msg('a czy mogę sprawdzić cudzy UID', { channelId })), true);
  assert.match(messages[2].content, /kolegi|innych|cudzy/);
  assert.equal(await brain.message(msg('Nie rozumiem tego bota', { channelId: '999' })), false);
  assert.equal(await brain.message(msg('Malina, hej', { channelId })), false);
  assert.equal(await brain.message(msg('jak działa quiz', { channelId })), false);
  assert.equal(await brain.message(msg('Malina, jak działa quiz', { channelId })), true);
  assert.match(messages.at(-1).content, new RegExp(config.channels.genshin));
  config.brain = false;
  assert.equal(await brain.message(msg('Nie rozumiem tego bota', { channelId })), false);
  brain.clear();
});

test('short help questions replying to an existing Malina card check the author, never another bot', async () => {
  const { brain, msg, messages, config } = setup();
  const channelId = config.channels.uid;
  const reference = { messageId: 'old-card', channelId };
  const other = msg('o co chodzi', {
    channelId,
    reference,
    mentions: { repliedUser: { id: '888888888888888888' } },
  });
  assert.equal(await brain.message(other), false);
  const own = msg('o co chodzi', {
    channelId,
    reference,
    mentions: { repliedUser: { id: '999999999999999999' } },
  });
  assert.equal(await brain.message(own), true);
  assert.match(messages[0].content, /UID/);
  assert.equal(await brain.message(msg('daj spokój', { channelId })), true);
  assert.equal(await brain.message(msg('pokaż przykład', { channelId })), false);
  brain.clear();
});

test('multi-turn conversation follows the actual question and respects stop requests', async () => {
  const { brain, msg, messages, actions, config, other } = setup();
  assert.equal(await brain.message(msg('Malina, jak się masz?')), true);
  assert.equal(await brain.message(msg('dobrze', { author: { id: other } })), false);
  assert.equal(await brain.message(msg('dobrze')), false);
  assert.equal(await brain.message(msg('dobrze', { reference: { messageId: 'r1' } })), true);
  assert.match(messages.at(-1).content, /dobrze/i);
  assert.equal(await brain.message(msg('Malina, nie chcę gadać')), true);
  assert.equal(await brain.message(msg('Nie rozumiem tego bota')), false);
  assert.equal(await brain.message(msg('Malina, hej')), true);
  assert.equal(actions.length, 0);
  brain.clear();
});
test('help identifies the exact bot card and ignores confusion replying to someone else', async () => {
  const { brain, msg, messages, config } = setup();
  const channelId = config.channels.genshin;
  const m = msg('o co chodzi', {
    channelId,
    reference: { messageId: 'old-card', channelId },
    fetchReference: async () => ({
      author: { id: '999999999999999999' },
      embeds: [{ title: '✦ Quiz dnia' }],
    }),
  });
  assert.equal(await brain.message(m), true);
  assert.match(messages[0].content, /quiz|pytani/i);
  assert.equal(
    await brain.message(
      msg('Nie rozumiem tego bota', {
        channelId,
        reference: { messageId: 'other-card', channelId },
        mentions: { repliedUser: { id: '888888888888888888' } },
      })
    ),
    false
  );
  brain.clear();
});
test('help can repeat and resolve a pronoun, then close politely without new menus', async () => {
  const { brain, msg, messages, config } = setup();
  const channelId = config.channels.uid;
  assert.equal(await brain.message(msg('co mam tu wpisać', { channelId })), true);
  assert.equal(await brain.message(msg('powtórz', { channelId })), true);
  assert.equal(messages[0].content, messages[1].content);
  assert.equal(await brain.message(msg('gdzie go znajdę', { channelId })), true);
  assert.match(messages.at(-1).content, /dolnym|Paimon/);
  assert.equal(await brain.message(msg('dzięki', { channelId })), true);
  assert.equal(await brain.message(msg('pokaż przykład', { channelId })), false);
  brain.clear();
});
