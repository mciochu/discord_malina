import test from 'node:test';
import assert from 'node:assert/strict';
import { createNatural } from '../src/natural-live.js';
import { defaults } from '../src/natural-config.js';
import { openStore } from '../src/store.js';
import { communityGuild as guild } from '../web/genshin-channels.js';

const A = '123456789012345678', B = '223456789012345678', bot = '999999999999999999';
function fixture(t) {
  const store = openStore(':memory:');
  const config = defaults(), replies = [];
  const natural = createNatural({ guild, store, config: () => config, allowed: c => !!c?.permitted });
  t.after(() => { natural.close(); store.close(); });
  let n = 0;
  const msg = (content, author = A, extra = {}) => ({
    id: 'm' + ++n, guildId: guild, channelId: config.channels.genshin,
    author: { id: author }, channel: { permitted: true }, client: { user: { id: bot } }, content,
    reply: async p => { replies.push(p); return { id: 'r' + replies.length }; }, ...extra,
  });
  // Model the gateway's synchronous observation and short-circuiting handlers;
  // the actual observer and Brain/natural handler are used, no Discord API.
  const route = (m, sr = async () => false, live = async () => false) => {
    natural.observe(m);
    return sr(m).then(handled => handled || live(m)).then(handled => handled || natural.message(m));
  };
  return { config, natural, msg, route, replies };
}

test('SR/LIVE-consumed human speech closes the shared floor without entering natural.message', async t => {
  const { msg, route, replies } = fixture(t);
  assert.equal(await route(msg('Malina, lubisz anime?')), true);
  assert.equal(await route(msg('!sr tytuł', B), async () => true), true);
  assert.equal(await route(msg('a ty?')), false);
  assert.equal(await route(msg('a ty?', A, { reference: { messageId: 'r1' } })), true);
  assert.equal(await route(msg('!sr inny', B), async () => false, async () => true), true);
  assert.equal(await route(msg('lubisz muzykę?')), false);
  assert.equal(await route(msg('Malina, lubisz muzykę?')), true);
  assert.equal(replies.length, 3);
});

test('gateway observer excludes nonhuman, foreign and forbidden messages; delayed delivery cannot re-observe', async t => {
  const { msg, route, natural, replies, config } = fixture(t);
  assert.equal(await route(msg('Malina, lubisz anime?')), true);
  for (const extra of [
    { author: { id: B, bot: true } }, { author: { id: B, system: true } },
    { webhookId: 'w' }, { system: true }, { guildId: '999' },
    { channelId: '999' }, { channel: { permitted: false } }, { id: '' },
    { member: { isCommunicationDisabled: () => true } },
  ]) assert.equal(await route(msg('x', B, extra), async () => true), true);
  assert.equal(await route(msg('lubisz muzykę?')), true);
  const queued = msg('Rozmowa innych osób', B);
  natural.observe(queued); // B received, but its async SR check has not finished.
  assert.equal(await route(msg('Malina, lubisz anime?')), true);
  assert.equal(await natural.message(queued), false); // delayed natural handler: same ID, no second observe.
  assert.equal(await route(msg('lubisz muzykę?')), true);
  assert.equal(replies.length, 4);
  assert.ok(replies.every(p => p.allowedMentions.parse.length === 0));
});

test('an older implicit turn cannot borrow a new floor opened while its SR check was pending', async t => {
  const { msg, route, natural, replies } = fixture(t);
  assert.equal(await route(msg('Malina, lubisz anime?')), true);
  const older = msg('lubisz muzykę?');
  natural.observe(older);
  assert.equal(await route(msg('zwykła rozmowa', B), async () => true), true);
  assert.equal(await route(msg('Malina, lubisz anime?')), true);
  assert.equal(await natural.message(older), false);
  assert.equal(replies.length, 2);
  assert.equal(await route(msg('lubisz muzykę?')), true);
  assert.equal(replies.length, 3);
});
