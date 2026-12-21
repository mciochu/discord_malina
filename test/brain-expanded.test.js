import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFactTurn, gameFactStats, gameQuestionCases } from '../web/brain-game-facts.js';
import { topicStats, topicQuestionCases } from '../web/brain-topics.js';
import { planDialogue } from '../web/brain.js';
import { fold } from '../web/natural.js';
import { knowledgeTurn, talentDay } from '../web/brain-knowledge.js';
import { createBrain } from '../src/brain-live.js';
import { defaults } from '../src/natural-config.js';
import { communityGuild as guild } from '../web/genshin-channels.js';
const norm = (x) =>
  fold(x)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
test('over ten thousand distinct full questions have factual answers through real dialogue planner', () => {
  const seen = new Set();
  for (const c of [...gameQuestionCases(), ...topicQuestionCases()]) {
    const n = norm(c.q);
    assert.ok(!seen.has(n), c.q);
    seen.add(n);
    const p = planDialogue(c.q, {}, 'chat');
    assert.equal(p.reply, c.response, c.q);
    assert.equal(p.intent, 'knowledge', c.q);
    assert.ok(p.reply.length <= 1900 && !/<@|@everyone|@here/.test(p.reply), c.q);
    assert.ok(!p.action, c.q);
    if (c.group) assert.equal(p.knowledgeEntity.id, c.id, c.q);
  }
  assert.equal(seen.size, gameFactStats.questions + topicStats.questions);
  assert.ok(seen.size >= 10000);
  assert.ok(topicStats.topics >= 80);
});
test('character and weapon costs are actual facts, selected artifact effects and follow-ups work', () => {
  const p = gameFactTurn('jakie materiały potrzebuje Furina');
  assert.match(p.reply, /Lakelight Lily: 168/);
  assert.match(gameFactTurn('a jaki substat', { knowledgeEntity: p.knowledgeEntity }).reply, /CRIT Rate/);
  assert.match(gameFactTurn('koszt talentu Furina').reply, /Crown of Insight: 1/);
  assert.match(gameFactTurn('koszt talentu Furina').reply, /1\s652\s500/);
  assert.match(gameFactTurn('jaki substat ma broń The Catch').reply, /Energy Recharge/);
  assert.match(gameFactTurn('co daje zestaw Golden Troupe').reply, /20%.*25%/);
  assert.match(gameFactTurn('4pc Marechaussee Hunter').reply, /36%/);
  assert.equal(gameFactTurn('jakie materiały potrzebuje nieznana osoba'), null);
});
test('daily domain schedules for eight regions, every weekday, two reward types', () => {
  const regions = ['mondstadt', 'liyue', 'inazuma', 'sumeru', 'fontaine', 'natlan', 'nod-krai', 'snezhnaya'];
  const monday = Date.parse('2026-12-21T03:01:00Z');
  for (const r of regions)
    for (const kind of ['talents', 'weapons']) {
      const days = Array.from({ length: 7 }, (_, i) => talentDay(r, monday + i * 86400000, 'eu', kind));
      assert.equal(days[0].materials.length, 1);
      assert.deepEqual(days[0].materials, days[3].materials);
      assert.deepEqual(days[1].materials, days[4].materials);
      assert.deepEqual(days[2].materials, days[5].materials);
      assert.equal(days[6].materials.length, 3);
      assert.equal(new Set(days[6].materials).size, 3);
    }
  assert.match(knowledgeTurn('jakie talenty dzisiaj w Fontaine', {}, [], monday).reply, /Equity/);
  assert.match(
    knowledgeTurn('materiały broni dzisiaj Natlan', {}, [], monday).reply,
    /Blazing Sacrificial Heart/
  );
  const first = knowledgeTurn('co dziś dropi', {}, [], monday);
  const next = knowledgeTurn('Liyue', { await: first.next }, [], monday);
  assert.equal(next.knowledgeRegion, 'liyue');
  assert.match(
    knowledgeTurn('broni', { await: next.next, knowledgeRegion: next.knowledgeRegion }, [], monday).reply,
    /Guyun/
  );
});
test('live game news, character data, short follow-up and broad vocabulary on independent sessions', async () => {
  const config = defaults();
  config.brainChannel = '1583624566448595176';
  const out = [],
    actions = [];
  let i = 0;
  const brain = createBrain({
    guild,
    config: () => config,
    allowed: (c) => c?.permitted === true,
    random: () => 0,
    dispatch: async (m, key, hit) => {
      actions.push({ key, hit });
      return true;
    },
  });
  const user = '111111111111111111',
    other = '222222222222222222';
  const msg = (id, content, extra = {}) => ({
    id: 'm' + ++i,
    guildId: guild,
    channelId: config.brainChannel,
    author: { id },
    channel: { permitted: true },
    client: { user: { id: '999999999999999999' } },
    content,
    reply: async (p) => {
      out.push(p.content);
      return { id: 'r' + i };
    },
    ...extra,
  });
  assert.equal(await brain.message(msg(other, 'ile gwiazdek ma Furina')), false);
  assert.equal(await brain.message(msg(user, 'Malina, jakie materiały potrzebuje Furina')), true);
  assert.match(out.at(-1), /Lakelight Lily: 168/);
  assert.equal(await brain.message(msg(other, 'Malina, co to API')), true);
  assert.match(out.at(-1), /komunikacji między programami/);
  assert.equal(await brain.message(msg(user, 'a jaki substat')), true);
  assert.match(out.at(-1), /CRIT Rate/);
  assert.equal(await brain.message(msg(other, 'daj przykład')), true);
  assert.match(out.at(-1), /publiczne API/);
  assert.equal(await brain.message(msg(user, 'jakie są aktualne banery')), true);
  assert.deepEqual(actions.at(-1), { key: 'nowosci', hit: { type: 'banners' } });
  assert.equal(await brain.message(msg(other, 'Malina, masz jakieś kody')), true);
  assert.deepEqual(actions.at(-1), { key: 'kody', hit: { type: 'codes' } });
  assert.equal(
    await brain.message(msg(other, 'Malina, co to isekai', { channel: { permitted: false } })),
    false
  );
  brain.clear();
});
