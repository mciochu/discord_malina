import test from 'node:test';
import assert from 'node:assert/strict';
import { knowledgeTurn, talentDay } from '../web/brain-knowledge.js';
import { address, planDialogue, chooseReply, fallback } from '../web/brain.js';
import { catalogFor } from '../src/enka-sync.js';
const rows = catalogFor(fetch).current().rows;
test('verified bot role mentions are explicit, not other role or user mentions', () => {
  const bot = '111',
    role = '222';
  assert.deepEqual(address('<@&222> co wiesz o genshinie', bot, role), {
    direct: true,
    text: 'co wiesz o genshinie',
  });
  assert.equal(address('<@&333> co wiesz o genshinie', bot, role).direct, false);
  assert.equal(address('<@&222> <@333> hej', bot, role).direct, false);
  assert.equal(address('> <@&222> hej', bot, role).direct, false);
});
test('question facets, slang and real calculation do not need an exact phrase', () => {
  const cases = [
    ['co to są primosy', 'primogems', /160/],
    ['gdzie zdobyć primogemy', 'primogems', /zadań/],
    ['gdzie moje primosy', 'primogems', /Nie widzę/],
    ['ile wishy za 1601 primosów', 'primogems', /10 pełnych.*1 primogem/],
    ['ile primogemów na 20 pulli', 'primogems', /3200/],
    ['co oznacza ER', 'er', /energi/],
    ['co oznacza EM', 'em', /reakcji/],
    ['co to C6', 'constellations', /sześciu/],
    ['czym jest Mora', 'mora', /waluta/],
    ['jak zdobyć artefakty', 'artifacts', /domenach/],
    ['co to jest refinement', 'refinement', /R1/],
    ['co oznacza Crit Rate', 'crit', /szansę/],
    ['do czego służy żywica', 'resin', /nagród/],
    ['co to jest reset', 'reset', /03:00 UTC/],
    ['co możesz powiedzieć o genshinie', 'genshin', /RPG/],
    ['co ty wogóole możesz powiedziec o genshinie', 'genshin', /RPG/],
    ['a co twój silnik rozpoznaje', 'capabilities', /primogemy/],
  ];
  for (const [q, topic, match] of cases) {
    const r = knowledgeTurn(q, {}, rows);
    assert.equal(r?.knowledgeTopic, topic, q);
    assert.match(r.reply, match, q);
  }
  for (const s of [
    'nie chcę primogemów',
    'primogemy są fajne',
    'ile kosztuje mieszkanie',
    'https://example.com',
    '<@123> co to primogemy',
    'co to hasło',
    'kto chce farmić',
    'nie wiem co robić',
    'co to jest mój token',
  ])
    assert.equal(knowledgeTurn(s, {}, rows), null, s);
});
test('character data comes from synchronized catalog and supports follow-up', () => {
  const p = planDialogue('kim jest Furina', {}, 'chat', rows);
  assert.equal(p.knowledgeTopic, 'character');
  assert.match(p.reply, /Furina.*Hydro/);
  assert.match(p.reply, /Enka.Network/);
  const second = planDialogue(
    'a jaka ma broń?',
    { knowledgeTopic: 'character', knowledgeCharacter: p.knowledgeCharacter },
    'chat',
    rows
  );
  assert.match(second.reply, /Miecz/);
  assert.equal(planDialogue('kim jest zmyślona osoba', {}, 'chat', rows).intent, 'unknown');
});
test('talent schedule respects the server reset and never invents missing regions', () => {
  const monday = Date.parse('2026-12-21T03:01:00Z'),
    before = Date.parse('2026-12-21T02:59:00Z');
  assert.deepEqual(talentDay('liyue', monday).materials, ['Prosperity']);
  assert.deepEqual(talentDay('liyue', before).materials, ['Prosperity', 'Diligence', 'Gold']);
  assert.deepEqual(talentDay('snezhnaya', monday).materials, ['Charity']);
  assert.equal(talentDay('unknown', monday), null);
  assert.equal(knowledgeTurn('co dziś dropi', {}, rows, monday).next, 'drop-kind');
  assert.equal(knowledgeTurn('talenty', { await: 'drop-kind' }, rows, monday).next, 'drop-region');
  assert.match(knowledgeTurn('Liyue', { await: 'drop-region' }, rows, monday).reply, /Prosperity/);
  assert.match(knowledgeTurn('Snezhnaya', { await: 'drop-region' }, rows, monday).reply, /Charity/);
  assert.match(knowledgeTurn('gdzie moje primosy').reply, /Nie widzę/);
});
test('fallback no longer lectures about classifier or intent', () => {
  for (const r of fallback) assert.doesNotMatch(r, /silnik|intencj|dopasowan|repertuar/i);
});
