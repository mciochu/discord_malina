import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../scripts/brain-audit.mjs';
import { faq, matchFaq, faqStats } from '../web/brain-faq.js';
import { helpPlan, helpAnswer, topicFromCard } from '../web/brain-help.js';
import { socialPacks } from '../web/brain-social.js';
import { brainStats, classify } from '../web/brain.js';
import { jokeStats } from '../src/brain-jokes.js';

test('fixed 106-case conversation audit including unrelated chat and precise guidance', () => {
  const r = evaluate();
  assert.equal(r.total, 106);
  assert.equal(r.pass, r.total, JSON.stringify(r.fail));
});
test('all new precise question examples and every variant are valid', () => {
  assert.ok(faqStats.questions >= 38);
  for (const [id, q] of Object.entries(faq)) {
    for (const s of q.examples) assert.equal(matchFaq(s), id, s);
    assert.equal(q.replies.length, 4, id);
    assert.ok(q.replies.every((x) => x.length > 20 && x.length < 400 && !/<@|@everyone|@here/.test(x)));
    for (let i = 0; i < 4; i++)
      assert.equal(
        helpAnswer({ topic: q.topic, facet: 'detail', faq: id }, { random: () => (i + 0.5) / 4 }).text,
        q.replies[i]
      );
  }
  for (const [id, p] of Object.entries(socialPacks))
    for (const s of p.examples) {
      const got = classify(s)?.intent;
      assert.ok(got === id || (id === 'quiet' && got === 'stop'), s + ': ' + got);
    }
  assert.ok(brainStats.intents >= 61);
  // The artificial joke pack has deliberately been replaced by the reviewed local corpus.
  assert.ok(brainStats.replies + jokeStats.count >= 1300);
  assert.ok(brainStats.replies >= 1295);
});
test('pronouns and elliptical questions only use a matching previous topic', () => {
  for (const [q, faq] of [
    ['gdzie go znajdę', 'uid_location'],
    ['czy mogę użyć cudzego', 'uid_other'],
    ['po co to zapisywać', 'uid_purpose'],
    ['czy to się zapisuje', 'uid_auto'],
    ['czy to obowiązkowe', 'uid_optional'],
  ]) {
    assert.equal(helpPlan(q, { room: 'uid', previous: 'uid' })?.faq, faq, q);
    assert.notEqual(helpPlan(q, { room: 'genshin', previous: 'quiz' })?.faq, faq, q);
  }
  assert.equal(topicFromCard([{ title: 'Ranking quizu' }]), 'ranking');
  assert.equal(topicFromCard([{ title: '✦ Quiz dnia' }]), 'quiz');
  assert.equal(topicFromCard([{ title: 'Żywica · 120 → 200' }]), 'resin');
  assert.equal(topicFromCard([{ title: 'Kody i nagrody' }]), 'codes');
});
