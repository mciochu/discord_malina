import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createJokeDeck, loadJokes, localJokes, jokeStats } from '../src/brain-jokes.js';
import { jokeRequest, jokeFollow, jokeExamples } from '../web/brain-joke-intent.js';
import { planDialogue, dialogue, chooseReply } from '../web/brain.js';
import { createBrain } from '../src/brain-live.js';
import { defaults } from '../src/natural-config.js';
import { communityGuild as guild } from '../web/genshin-channels.js';
const fixtures = [
  { id: 1, category: 'suchar', text: 'Testowy rekord pierwszy.\n— Druga linia rekordu.' },
  { id: 2, category: 'suchar', text: 'Testowy rekord drugi.' },
  { id: 3, category: 'informatyka', text: 'Testowy rekord trzeci.' },
];
test('joke requests, colloquial variants, categories and context are precise', () => {
  for (const phrase of jokeExamples) assert.equal(planDialogue(phrase).intent, 'joke', phrase);
  for (const [q, category] of [
    ['walnij jakiś żart', 'all'],
    ['znasz jakiś dobry kawał', 'all'],
    ['daj suchara', 'suchar'],
    ['opowiedz żart o programistach', 'informatyka'],
    ['opowiedz dowcip o szkole', 'szkola'],
    ['powiedz kawał o pracy', 'praca'],
  ])
    assert.equal(planDialogue(q).jokeCategory, category, q);
  for (const q of [
    'nie opowiadaj żartu',
    'nie chcę żartu',
    'żart był o szkole',
    'czy to jest żart',
    'jeszcze jeden',
    'następny',
    'ten mnie nie rozbawił',
  ])
    assert.equal(jokeRequest(q), null, q);
  assert.equal(jokeFollow('jeszcze jeden'), true);
  assert.equal(
    planDialogue('jeszcze jeden', { await: 'joke', jokeCategory: 'suchar' }).jokeCategory,
    'suchar'
  );
  assert.equal(
    planDialogue('ten mnie nie rozbawił', { await: 'joke', jokeCategory: 'informatyka' }).jokeCategory,
    'informatyka'
  );
  assert.equal(dialogue.joke.replies.length, 0);
  assert.match(chooseReply('joke'), /osobnej bazy/);
});
test('deck exhausts the relevant pool before repetition, independently per channel', () => {
  const deck = createJokeDeck(fixtures);
  assert.deepEqual(
    Array.from({ length: 3 }, () => deck.take('a', 'all', () => 0).id),
    [1, 2, 3]
  );
  assert.equal(deck.take('a', 'all', () => 0).id, 1);
  assert.equal(deck.take('b', 'all', () => 0).id, 1);
  assert.equal(deck.take('b', 'suchar', () => 0).id, 2);
  assert.equal(deck.take('b', 'suchar', () => 0).id, 1);
  assert.equal(
    deck.take('b', 'missing', () => 0),
    null
  );
  assert.equal(deck.take('c', 'all', () => 0).text, fixtures[0].text);
});
test('reviewed corpus is hash pinned; invalid corpus fails closed', () => {
  assert.ok(jokeStats.count >= 90);
  if (localJokes.length) {
    assert.equal(localJokes.length, jokeStats.count);
    assert.equal(new Set(localJokes.map((x) => x.text)).size, localJokes.length);
    const deck = createJokeDeck(localJokes);
    const all = Array.from({ length: localJokes.length }, () => deck.take('live', 'all', () => 0).id);
    assert.equal(new Set(all).size, jokeStats.count);
    assert.ok(localJokes.every((x) => x.upvotes >= 20 && x.text.length <= 280));
  }
  const dir = mkdtempSync(join(tmpdir(), 'malina-joke-test-'));
  try {
    const p = join(dir, 'bad.json');
    writeFileSync(p, JSON.stringify(fixtures));
    assert.throws(() => loadJokes(p), /checksum/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test('live joke path uses exact database text and no automatic actions or cross-user continuations', async () => {
  const config = defaults(),
    messages = [],
    actions = [];
  let n = 0;
  const brain = createBrain({
    guild,
    config: () => config,
    allowed: (c) => c?.permitted === true,
    jokes: fixtures,
    random: () => 0,
    dispatch: async (m, key, hit) => {
      actions.push(hit);
      return true;
    },
  });
  const msg = (content, extra = {}) => ({
    id: 'm' + ++n,
    guildId: guild,
    channelId: config.channels.genshin,
    author: { id: '123456789012345678' },
    channel: { permitted: true },
    client: { user: { id: '999999999999999999' } },
    content,
    reply: async (p) => {
      messages.push(p);
      return { id: 'r' + messages.length };
    },
    ...extra,
  });
  assert.equal(await brain.message(msg('opowiedz żart')), false);
  assert.equal(await brain.message(msg('Malina, żart', { channelId: config.channels.uid })), false);
  assert.equal(await brain.message(msg('Malina, daj suchara')), true);
  assert.equal(messages[0].content, fixtures[0].text);
  assert.equal(await brain.message(msg('jeszcze jeden', { author: { id: '223456789012345678' } })), false);
  assert.equal(await brain.message(msg('jeszcze jeden')), false);
  assert.equal(await brain.message(msg('jeszcze jeden', { reference: { messageId: 'r1' } })), true);
  assert.equal(messages[1].content, fixtures[1].text);
  assert.equal(await brain.message(msg('Malina, opowiedz żart informatyczny')), true);
  assert.equal(messages[2].content, fixtures[2].text);
  assert.equal(await brain.message(msg('daj spokój')), true);
  assert.equal(await brain.message(msg('jeszcze jeden')), false);
  assert.equal(actions.length, 0);
  assert.ok(messages.every((p) => p.allowedMentions.parse.length === 0));
  brain.clear();
});
test('no local database means no fabricated joke', async () => {
  const config = defaults(),
    messages = [];
  const brain = createBrain({
    guild,
    config: () => config,
    allowed: () => true,
    jokes: [],
    random: () => 0,
    dispatch: async () => false,
  });
  await brain.message({
    id: 'm1',
    guildId: guild,
    channelId: config.channels.genshin,
    author: { id: '123456789012345678' },
    channel: {},
    content: 'Malina, opowiedz żart',
    reply: async (p) => {
      messages.push(p);
      return { id: 'r1' };
    },
  });
  assert.equal(messages.length, 1);
  assert.match(messages[0].content, /Nie mam teraz dostępnego dowcipu/);
  brain.clear();
});
