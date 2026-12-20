import test from 'node:test';
import assert from 'node:assert/strict';
import {
  brainStats,
  compositions,
  dialogue,
  fallback,
  classify,
  chooseReply,
  planDialogue,
} from '../web/brain.js';
import {
  compositionPacks,
  composerIntents,
  composerAliases,
  compileCompositions,
  selectComposition,
} from '../web/brain-composer.js';
import { helpTopics, helpStats } from '../web/brain-help.js';
import { faq } from '../web/brain-faq.js';
import { fold } from '../web/natural.js';
import { createBrain } from '../src/brain-live.js';
import { defaults } from '../src/natural-config.js';
import { communityGuild as guild } from '../web/genshin-channels.js';
const norm = (x) =>
  fold(x)
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const original = [...Object.values(dialogue).flatMap((x) => x.replies), ...fallback];
const help = [
  ...Object.values(helpTopics).flatMap((t) => ['how', 'example', 'problem', 'detail'].flatMap((k) => t[k])),
  ...Object.values(faq).flatMap((x) => x.replies),
];
test('at least 5000 genuinely new normalized complete combinations across existing intents', () => {
  const used = new Set([...original, ...help].map(norm));
  const total = Object.values(compositions.byIntent).flat();
  assert.ok(total.length >= 5000);
  assert.equal(total.length, brainStats.composed);
  assert.equal(brainStats.totalReplies, brainStats.replies + total.length);
  assert.ok(brainStats.totalReplies + helpStats.replies >= 6800);
  assert.equal(Object.keys(compositionPacks).length, 42);
  for (const [id, p] of Object.entries(compositions.byIntent)) {
    assert.ok(Object.hasOwn(dialogue, id), id);
    assert.ok(p.length >= 130, id);
    for (const v of p) {
      assert.equal(v.text, v.open + ' ' + v.finish);
      assert.ok(!used.has(norm(v.text)), v.text);
      used.add(norm(v.text));
      assert.ok(v.text.length <= 240 && v.text.length >= 15, v.text);
      assert.match(v.open, /[.!?]$/);
      assert.match(v.finish, /[.!?]$/);
      assert.doesNotMatch(v.text, /<@|@everyone|@here|https?:|undefined|null|\|/);
    }
  }
  assert.equal(compileCompositions(norm, original).count, brainStats.composed);
});
test('all generated combinations can be selected; existing replies are still reachable', () => {
  for (const [id, pool] of Object.entries(compositions.byIntent)) {
    const selected = new Set();
    for (let i = 0; i < pool.length; i++)
      selected.add(chooseReply(id, [], () => 0.55 + 0.45 * ((i + 0.5) / pool.length)));
    assert.equal(selected.size, pool.length, id);
    assert.ok(
      pool.every((x) => selected.has(x.text)),
      id
    );
    assert.ok(dialogue[id].replies.includes(chooseReply(id, [], () => 0)), id);
  }
});
test('recent fragment avoidance keeps openings and endings varied when possible', () => {
  const pool = compositions.byIntent.banter;
  const history = [];
  for (let i = 0; i < 10; i++) {
    const text = selectComposition(pool, history, 0);
    assert.ok(text);
    history.push(text);
  }
  const entries = history.map((t) => pool.find((x) => x.text === t));
  assert.equal(new Set(entries.map((x) => x.open)).size, 10);
  assert.equal(new Set(entries.map((x) => x.finish)).size, 10);
  assert.equal(
    selectComposition(
      pool,
      pool.map((x) => x.text),
      0
    ),
    null
  );
});
test('new playful intents and examples preserve existing safety, action and context routing', () => {
  for (const [id, p] of Object.entries(composerIntents))
    for (const e of p.examples) {
      assert.equal(classify(e)?.intent, id, e);
      assert.equal(planDialogue(e).intent, id, e);
      assert.equal(planDialogue(e).action, undefined, e);
    }
  for (const [id, p] of Object.entries(composerAliases))
    for (const e of p) assert.equal(classify(e)?.intent, id, e);
  assert.ok(compositions.byIntent.bored.every((x) => /quiz|drużyn|wyzwan/.test(x.finish)));
  assert.ok(compositions.byIntent.gacha.every((x) => /pity|życzeń/.test(x.finish) && /baner/.test(x.finish)));
  for (const s of ['stop', 'unknown', 'quiet', 'annoyed_bot', 'bad_day', 'correction']) {
    assert.ok(!compositions.byIntent[s]?.some((x) => /roast|docinka przyjęta/i.test(x.text)), s);
  }
  assert.equal(planDialogue('nie losuj drużyny').action, undefined);
  assert.equal(planDialogue('45', { await: 'pity' }).intent, 'pity-result');
});
test('playful replies remain addressed, one message, correct channel and non-mutating', async () => {
  const config = defaults(),
    messages = [],
    actions = [];
  let n = 0;
  const brain = createBrain({
    guild,
    config: () => config,
    allowed: (c) => c?.permitted === true,
    random: () => 0.7,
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
  assert.equal(await brain.message(msg('dogryź mi')), false);
  assert.equal(await brain.message(msg('Malina, dogryź mi', { channelId: config.channels.uid })), false);
  assert.equal(await brain.message(msg('Malina, dogryź mi')), true);
  assert.equal(await brain.message(msg('Malina, wyzywam cię na pojedynek')), true);
  assert.ok(compositions.byIntent.banter.some((x) => x.text === messages[0].content));
  assert.ok(compositions.byIntent.rivalry.some((x) => x.text === messages[1].content));
  assert.equal(messages.length, 2);
  assert.equal(actions.length, 0);
  assert.ok(messages.every((p) => p.allowedMentions.parse.length === 0));
  config.brain = false;
  assert.equal(await brain.message(msg('Malina, dogryź mi')), false);
  brain.clear();
});
