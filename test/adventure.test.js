import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../src/store.js';
import { listItem, exchange, playAdventure, removeProfile } from '../src/market.js';
import { duelPlan, bingoBoard } from '../web/adventure.js';
import { election, playlist, attend, caseStep } from '../web/events.js';
const g = '123456789012345678',
  buyer = '223456789012345678',
  seller = '323456789012345678';
const cfg = { element: 'Woda', reward: 10, duration: 1, title: 'Szlak' };
function fixture(t) {
  const s = openStore(':memory:');
  t.after(() => s.close());
  s.put(g, 'profiles', seller, { coins: 5, xp: 25, inventory: { a: { name: 'A', count: 1 } } });
  s.put(g, 'profiles', buyer, { coins: 100, xp: 25, cards: { old: 3 } });
  return s;
}
test('market uses one wallet, checks guild, expiry and price and commits just once', (t) => {
  const s = fixture(t),
    id = listItem(s, g, seller, 'a', 50, 10, 1);
  for (const args of [
    [seller, id, 50, 2],
    [buyer, id, 40, 2],
    [buyer, id, 50, 900000000],
  ])
    assert.throws(() => exchange(s, g, ...args));
  assert.throws(() => exchange(s, seller, buyer, id, 50, 2));
  assert.deepEqual(exchange(s, g, buyer, id, 50, 2), { charge: 5, price: 50, item: 'a' });
  assert.throws(() => exchange(s, g, buyer, id, 50, 2));
  assert.equal(s.get(g, 'profiles', seller).coins, 50);
  assert.equal(s.get(g, 'profiles', buyer).coins, 50);
  assert.equal(s.get(g, 'profiles', buyer).inventory.a.count, 1);
  assert.equal(s.get(g, 'profiles', seller).inventory.a, undefined);
});
test('failed second profile write rolls back seller and listing, profile deletion cancels offers', (t) => {
  const s = fixture(t),
    id = listItem(s, g, seller, 'a', 50, 10, 1);
  const original = s.put;
  s.put = (guild, ns, u, ...rest) => {
    if (u === buyer) throw Error('test write failure');
    return original(guild, ns, u, ...rest);
  };
  assert.throws(() => exchange(s, g, buyer, id, 50, 2), /write failure/);
  assert.equal(s.get(g, 'profiles', seller).coins, 5);
  assert.equal(s.get(g, 'profiles', seller).inventory.a.count, 1);
  assert.equal(s.get(g, 'market', id).owner, seller);
  removeProfile(s, g, seller);
  assert.ok(!s.get(g, 'market', id));
});
test('adventure opt-in and timed reward keep existing wallet, reject duplicate collect and persist crafting', (t) => {
  const s = fixture(t);
  let now = 100;
  let p;
  const step = (kind, rev = p?.adventure.revision ?? 0) =>
    (p = playAdventure(s, g, buyer, { kind, revision: rev, consent: true }, cfg, now));
  assert.throws(() => playAdventure(s, g, buyer, { kind: 'join', revision: 0 }, cfg, now));
  step('join');
  step('travel');
  assert.throws(() => step('collect'));
  now += 60000;
  step('collect');
  assert.throws(() => step('collect', 2));
  assert.throws(() => step('collect'));
  assert.equal(p.coins, 110);
  assert.equal(p.xp, 45);
  assert.equal(p.cards.old, 3);
  step('card');
  assert.throws(() => step('card'));
  step('travel');
  now += 60000;
  step('collect');
  step('forge');
  assert.equal(p.adventure.weapon, 2);
  step('domain');
  assert.throws(() => step('skill'));
  step('guard');
  step('skill');
  for (let i = 0; i < 10 && p.adventure.fight; i++) step('strike');
  assert.equal(p.adventure.last, 'Wygrana');
  step('title');
  assert.throws(() => step('title'));
  assert.throws(() => step('boss'));
  assert.equal(p.adventure.titles[0], cfg.title);
  assert.ok(p.adventure.badges.length >= 4);
});
test('bingo diagonal and league pairings never repeat', () => {
  const b = bingoBoard(Array.from({ length: 9 }, (_, i) => String(i)));
  b.toggle(0);
  b.toggle(4);
  assert.equal(b.toggle(8).lines, 1);
  assert.equal(b.toggle(4).lines, 0);
  const league = duelPlan(['a', 'b', 'c', 'd', 'e']);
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
