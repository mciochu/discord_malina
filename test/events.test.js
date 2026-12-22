import test from 'node:test';
import assert from 'node:assert/strict';
import { leaguePlan, election, playlist, attend, caseStep } from '../web/events.js';
test('league pairings never repeat', () => {
  const league = leaguePlan(['a', 'b', 'c', 'd', 'e']);
  assert.equal(league.length, 5);
  assert.equal(new Set(league.flat().map((p) => p.sort().join('-'))).size, 10);
});
test('case appeals require a different reviewer and reopens follow policy', () => {
  const start = caseStep(null, 'open', 'a', false),
    claimed = caseStep(start, 'claim', 'b', true);
  assert.throws(() => caseStep(claimed, 'close', 'c', true));
  const closed = caseStep(claimed, 'close', 'b', true);
  assert.throws(() => caseStep(closed, 'reopen', 'a', false));
  assert.equal(caseStep(closed, 'reopen', 'a', false, true).phase, 'open');
  const appeal = caseStep(closed, 'appeal', 'a', false);
  assert.throws(() => caseStep(appeal, 'reverse', 'b', true));
  assert.equal(caseStep(appeal, 'reverse', 'c', true).phase, 'reversed');
});
test('anonymous rehearsal distinguishes ties and changes, rejects closed votes and duplicate options', () => {
  const p = election({ options: ['A', 'B'], until: 100 });
  p.vote('x', [0], 1);
  p.vote('x', [1], 2);
  assert.equal(p.result(3).participants, 1);
  assert.throws(() => p.vote('z', [0, 0], 4));
  p.vote('y', [0], 5);
  assert.equal(p.result(100).tie, true);
  assert.throws(() => p.vote('x', [0], 100));
  assert.equal(p.result(100).victors.length, 0);
});
test('consent withdrawal promotes waiting user, playlist respects limit', () => {
  let state = { confirmed: [], waiting: [] };
  for (const name of ['a', 'b', 'c']) state = attend(state, name, true, 2);
  assert.deepEqual(state.waiting, ['c']);
  assert.deepEqual(attend(state, 'a', false, 2).confirmed, ['b', 'c']);
  assert.throws(() => playlist(['a', 'b'], 1));
  const play = playlist(['A', 'B'], 2);
  assert.equal(play('toggle').paused, false);
  assert.equal(play('next').current, 'B');
  assert.equal(play('stop').index, 1);
});
