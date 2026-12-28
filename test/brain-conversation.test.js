import test from 'node:test';
import assert from 'node:assert/strict';
import { createBrain } from '../src/brain-live.js';
import { defaults } from '../src/natural-config.js';
import { communityGuild as guild } from '../web/genshin-channels.js';
import { address, classify, planDialogue, brainStats } from '../web/brain.js';
import {
  conversationPacks,
  conversationAliases,
  contextualTurn,
  conversationCue,
} from '../web/brain-conversation.js';
import { helpStats } from '../web/brain-help.js';
const user = '123456789012345678',
  other = '223456789012345678',
  bot = '999999999999999999';
function fixture() {
  const config = defaults(),
    messages = [],
    actions = [],
    reactions = [];
  let n = 0;
  const brain = createBrain({
    guild,
    config: () => config,
    allowed: (c) => c?.permitted === true,
    jokes: [
      { id: 1, category: 'all', text: 'Testowy dowcip z bazy.' },
      { id: 2, category: 'suchar', text: 'Testowy suchar.' },
    ],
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
    author: { id: user },
    channel: { permitted: true },
    client: { user: { id: bot } },
    content,
    reply: async (p) => {
      messages.push(p);
      return { id: 'r' + messages.length };
    },
    react: async (r) => reactions.push(r),
    ...extra,
  });
  return { config, messages, actions, reactions, brain, msg };
}
test('all new conversational topics and phrases are reachable and use curated responses', () => {
  assert.equal(Object.keys(conversationPacks).length, 23);
  assert.ok(brainStats.intents >= 86 && brainStats.examples >= 865);
  for (const [id, p] of Object.entries(conversationPacks)) {
    for (const example of p.examples) assert.equal(classify(example)?.intent, id, example);
    assert.ok(p.replies.length >= 6);
    assert.ok(p.replies.every((x) => x.length <= 240 && !/<@|@everyone|@here/.test(x)));
  }
  for (const [id, list] of Object.entries(conversationAliases))
    for (const e of list) assert.equal(classify(e)?.intent, id, e);
  assert.equal(planDialogue('dobra, opowiedz jakiś kawał').intent, 'joke');
  assert.equal(contextualTurn('a ty?', { lastIntent: 'anime' }).intent, 'anime');
  assert.equal(contextualTurn('a ty?', {}), null);
  assert.match(contextualTurn('a dlaczego?', { lastIntent: 'learning' }).reply, /kodzie/);
  assert.equal(conversationCue('wczoraj grałem do późna'), false);
});
test('mentions work at start, end or alone; unrelated user mentions are not addressed', () => {
  assert.equal(address('<@' + bot + '>', bot).text, 'hej');
  assert.equal(address('Hej <@!' + bot + '>', bot).text, 'Hej');
  assert.equal(address('Lubisz anime, <@' + bot + '>?', bot).text, 'Lubisz anime');
  assert.equal(address('<@' + other + '> hej', bot).direct, false);
  assert.equal(address('<@' + other + '> i <@' + bot + '>', bot).direct, false);
  assert.equal(address('> <@' + bot + '> hej', bot).direct, false);
});
test('one mention opens a coherent conversation, including question, topic change and joke', async () => {
  const { brain, msg, messages, actions } = fixture();
  assert.equal(await brain.message(msg('<@' + bot + '>, co robisz?')), true);
  assert.equal(await brain.message(msg('A co jeszcze potrafisz?')), true);
  assert.match(messages.at(-1).content, /UID|Genshin/);
  assert.equal(await brain.message(msg('A lubisz anime?')), true);
  assert.match(messages.at(-1).content, /anime/i);
  assert.equal(await brain.message(msg('Dobra, opowiedz jakiś kawał')), true);
  assert.equal(messages.at(-1).content, 'Testowy dowcip z bazy.');
  assert.equal(await brain.message(msg('jeszcze jeden')), true);
  assert.equal(messages.at(-1).content, 'Testowy suchar.');
  assert.equal(actions.length, 0);
  assert.ok(messages.every((p) => p.allowedMentions.parse.length === 0));
  brain.clear();
});
test('same-user continuation, reciprocal questions and explicit follow-up use context', async () => {
  const { brain, msg, messages } = fixture();
  assert.equal(await brain.message(msg('Malina, czy uczysz się z rozmów?')), true);
  assert.match(messages.at(-1).content, /aktualizacje/);
  assert.equal(await brain.message(msg('A dlaczego?')), true);
  assert.match(messages.at(-1).content, /kodzie/);
  assert.equal(await brain.message(msg('Lubisz muzykę?')), true);
  assert.equal(await brain.message(msg('a ty?')), true);
  assert.equal(await brain.message(msg('ile kosztuje mieszkanie w radomiu')), false);
  brain.clear();
});
test('unrelated chatter, another author, another channel and reply-to-other do not activate implicit conversation', async () => {
  const { brain, msg, messages, config } = fixture();
  await brain.message(msg('Malina, hej'));
  assert.equal(await brain.message(msg('lubisz anime?', { author: { id: other } })), false);
  assert.equal(await brain.message(msg('lubisz anime?')), false);
  assert.equal(await brain.message(msg('lubisz anime?', { channelId: config.channels.uid })), false);
  assert.equal(
    await brain.message(
      msg('lubisz anime?', {
        reference: { messageId: 'different' },
        mentions: { repliedUser: { id: other } },
      })
    ),
    false
  );
  assert.equal(
    await brain.message(
      msg('lubisz anime?', { reference: { messageId: 'r1' }, mentions: { repliedUser: { id: bot } } })
    ),
    true
  );
  assert.equal(messages.length, 2);
  brain.clear();
});
test('floor expires after 45 seconds; explicit replies remain possible while context exists', async (t) => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const { brain, msg, messages } = fixture();
  await brain.message(msg('Malina, hej'));
  now += 46000;
  assert.equal(await brain.message(msg('lubisz anime?')), false);
  assert.equal(await brain.message(msg('lubisz anime?', { reference: { messageId: 'r1' } })), true);
  now += 121000;
  assert.equal(await brain.message(msg('lubisz anime?')), false);
  assert.equal(messages.length, 2);
  brain.clear();
});
test('an unknown question explicitly addressed in an open conversation does not invent an answer or keep the floor', async () => {
  const { brain, msg, messages } = fixture();
  await brain.message(msg('Malina, hej'));
  assert.equal(await brain.message(msg('Czy wiesz ile kosztuje mieszkanie w Radomiu?')), true);
  assert.equal(await brain.message(msg('lubisz anime?')), false);
  assert.equal(messages.length, 2);
  brain.clear();
});
test('thanks and stop close the conversation; a new mention can reopen it', async () => {
  const { brain, msg, messages, reactions } = fixture();
  await brain.message(msg('Malina, lubisz anime?'));
  assert.equal(await brain.message(msg('dzięki')), true);
  assert.deepEqual(reactions, ['👍']);
  assert.equal(await brain.message(msg('lubisz muzykę?')), false);
  assert.equal(await brain.message(msg('Malina, lubisz muzykę?')), true);
  assert.equal(await brain.message(msg('daj spokój')), true);
  assert.equal(await brain.message(msg('lubisz anime?')), false);
  assert.equal(await brain.message(msg('Malina, lubisz anime?')), true);
  assert.equal(messages.length, 3);
  brain.clear();
});

test('unrelated message by the same author releases the implicit window', async () => {
  const { brain, msg, messages } = fixture();
  await brain.message(msg('Malina, hej'));
  assert.equal(await brain.message(msg('wczoraj grałem do późna')), false);
  assert.equal(await brain.message(msg('lubisz anime?')), false);
  assert.equal(await brain.message(msg('Malina, lubisz anime?')), true);
  assert.equal(messages.length, 2);
  brain.clear();
});

test('regression: actual admin screenshot sequence works with one mention, including greeting and account shorthand', async () => {
  const { brain, msg, messages, actions, config } = fixture();
  config.brainChannel = '1583624566448595176';
  const chat = (text, extra = {}) => msg(text, { channelId: config.brainChannel, ...extra });
  assert.equal(await brain.message(chat('<@' + bot + '>')), true);
  assert.match(messages[0].content, /Jestem/);
  assert.equal(await brain.message(chat('siema')), true);
  assert.equal(await brain.message(chat('opowiedz żart')), true);
  assert.equal(messages[2].content, 'Testowy dowcip z bazy.');
  assert.equal(await brain.message(chat('moje konto')), true);
  assert.match(messages[3].content, /\/genshin paszport/);
  assert.equal(await brain.message(chat('a gdzie znajdę UID?')), true);
  assert.match(messages[4].content, /rogu|Paimon/);
  assert.equal(await brain.message(chat('czy muszę mieć UID?')), true);
  assert.match(messages[5].content, /^Nie\./);
  assert.equal(actions.length, 0);
  assert.equal(messages.length, 6);
  brain.clear();
});
test('dedicated chat retains recognized turns for two minutes and remains isolated', async (t) => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const { brain, msg, messages, config } = fixture();
  config.brainChannel = '1583624566448595176';
  const chat = (text, extra = {}) => msg(text, { channelId: config.brainChannel, ...extra });
  assert.equal(await brain.message(chat('siema')), false);
  assert.equal(await brain.message(chat('moje konto')), false);
  assert.equal(await brain.message(chat('Malina')), true);
  now += 75000;
  assert.equal(await brain.message(chat('siema')), true);
  now += 75000;
  assert.equal(await brain.message(chat('żart')), true);
  now += 121000;
  assert.equal(await brain.message(chat('moje konto')), false);
  assert.equal(await brain.message(msg('Malina, hej')), true);
  assert.equal(messages.length, 4);
  brain.clear();
});
test('quick successive messages are serialized instead of being silently dropped', async () => {
  const { brain, msg, messages, config } = fixture();
  config.brainChannel = '1583624566448595176';
  let release, started;
  const gate = new Promise((r) => (release = r)),
    ready = new Promise((r) => (started = r));
  const initial = msg('<@' + bot + '>', {
    channelId: config.brainChannel,
    reply: async (p) => {
      started();
      await gate;
      messages.push(p);
      return { id: 'r1' };
    },
  });
  const first = brain.message(initial);
  await ready;
  const second = brain.message(msg('siema', { channelId: config.brainChannel }));
  const third = brain.message(msg('opowiedz żart', { channelId: config.brainChannel }));
  release();
  assert.deepEqual(await Promise.all([first, second, third]), [true, true, true]);
  assert.equal(messages.length, 3);
  assert.equal(messages[2].content, 'Testowy dowcip z bazy.');
  brain.clear();
});
test('a different speaker does not cancel an opted-in dedicated conversation', async () => {
  const { brain, msg, messages, config } = fixture();
  config.brainChannel = '1583624566448595176';
  let release, started;
  const gate = new Promise((r) => (release = r)),
    ready = new Promise((r) => (started = r));
  const first = brain.message(
    msg('Malina', {
      channelId: config.brainChannel,
      reply: async (p) => {
        started();
        await gate;
        messages.push(p);
        return { id: 'r1' };
      },
    })
  );
  await ready;
  assert.equal(
    await brain.message(msg('siema', { channelId: config.brainChannel, author: { id: other } })),
    false
  );
  release();
  assert.equal(await first, true);
  assert.equal(await brain.message(msg('opowiedz żart', { channelId: config.brainChannel })), true);
  assert.equal(messages.length, 2);
  brain.clear();
});

test('three regular users maintain independent conversations on the dedicated channel', async () => {
  const { brain, msg, messages, config } = fixture();
  config.brainChannel = '1583624566448595176';
  const third = '323456789012345678';
  const chat = (id, content, extra = {}) =>
    msg(content, {
      channelId: config.brainChannel,
      author: { id },
      member: { permissions: { has: () => false } },
      ...extra,
    });
  assert.equal(await brain.message(chat(other, 'siema')), false);
  for (const id of [user, other, third]) assert.equal(await brain.message(chat(id, '<@' + bot + '>')), true);
  assert.equal(await brain.message(chat(user, 'czy uczysz się z rozmów?')), true);
  assert.equal(await brain.message(chat(other, 'opowiedz żart')), true);
  assert.equal(await brain.message(chat(third, 'moje konto')), true);
  assert.equal(await brain.message(chat(user, 'a dlaczego?')), true);
  assert.match(messages.at(-1).content, /kodzie/);
  assert.equal(await brain.message(chat(other, 'jeszcze jeden')), true);
  assert.equal(messages.at(-1).content, 'Testowy suchar.');
  assert.equal(await brain.message(chat(third, 'a gdzie znajdę UID?')), true);
  assert.match(messages.at(-1).content, /rogu|Paimon/);
  assert.equal(await brain.message(chat(user, 'daj spokój')), true);
  assert.equal(await brain.message(chat(user, 'siema')), false);
  assert.equal(await brain.message(chat(third, 'siema')), true);
  assert.ok(messages.every((p) => p.allowedMentions.parse.length === 0));
  brain.clear();
});
test('a different user can start their own session by replying to a verified Malina reply', async () => {
  const { brain, msg, messages, config } = fixture();
  config.brainChannel = '1583624566448595176';
  await brain.message(msg('Malina, hej', { channelId: config.brainChannel }));
  assert.equal(
    await brain.message(
      msg('siema', {
        channelId: config.brainChannel,
        author: { id: other },
        reference: { messageId: 'r1' },
        fetchReference: async () => ({ author: { id: bot } }),
      })
    ),
    true
  );
  assert.equal(
    await brain.message(msg('opowiedz żart', { channelId: config.brainChannel, author: { id: other } })),
    true
  );
  assert.equal(messages.at(-1).content, 'Testowy dowcip z bazy.');
  assert.equal(
    await brain.message(
      msg('siema', {
        channelId: config.brainChannel,
        author: { id: other },
        reference: { messageId: 'different' },
        fetchReference: async () => ({ author: { id: user } }),
      })
    ),
    false
  );
  brain.clear();
});
test('players without admin room access can mention Malina in existing Genshin channel, but casual chatter stays silent', async () => {
  const { brain, msg, messages, config } = fixture();
  config.brainChannel = '1583624566448595176';
  const normal = { author: { id: other }, member: { permissions: { has: () => false } } };
  assert.equal(await brain.message(msg('lubisz anime?', normal)), false);
  assert.equal(await brain.message(msg('<@' + bot + '> lubisz anime?', normal)), true);
  assert.match(messages[0].content, /anime/i);
  assert.equal(await brain.message(msg('opowiedz żart', normal)), false);
  assert.equal(
    await brain.message(
      msg('siema', {
        ...normal,
        reference: { messageId: 'r1' },
        fetchReference: async () => ({ author: { id: bot } }),
      })
    ),
    true
  );
  assert.equal(
    await brain.message(msg('<@' + bot + '> opowiedz żart', { ...normal, channelId: '999' })),
    false
  );
  assert.equal(
    await brain.message(msg('<@' + bot + '> opowiedz żart', { ...normal, channel: { permitted: false } })),
    false
  );
  assert.equal(messages.length, 2);
  brain.clear();
});

test('actual admin conversation: managed-role mention, questions and slang', async () => {
  const { brain, msg, messages, config } = fixture();
  config.brainChannel = '1583624566448595176';
  const botRole = '333333333333333333';
  const fakeGuild = { roles: { botRoleFor: () => ({ id: botRole, tags: { botId: bot } }) } };
  const chat = (text, extra = {}) =>
    msg(text, { channelId: config.brainChannel, guild: fakeGuild, ...extra });
  assert.equal(await brain.message(chat('<@&444444444444444444> co wiesz o genshinie')), false);
  assert.equal(
    await brain.message(chat('<@&' + botRole + '> a co ty wogóole możesz powiedziec o genshinie?')),
    true
  );
  assert.match(messages.at(-1).content, /Genshin.*RPG/);
  assert.equal(await brain.message(chat('a co twój silnik rozpoznaje')), true);
  assert.match(messages.at(-1).content, /primogemy.*pity/);
  assert.equal(await brain.message(chat('to poznaj odpowiedzi')), true);
  assert.match(messages.at(-1).content, /katalogu postaci/);
  assert.equal(await brain.message(chat('halo malina obudź się')), true);
  assert.match(messages.at(-1).content, /Nie śpię/);
  assert.equal(await brain.message(chat('pojebalo cie')), true);
  assert.match(messages.at(-1).content, /Co chciałeś wiedzieć/);
  assert.equal(await brain.message(chat('gdzie moje primosy')), true);
  assert.match(messages.at(-1).content, /Nie widzę twojego salda/);
  assert.equal(await brain.message(chat('skąd je wziąć')), true);
  assert.match(messages.at(-1).content, /zadań, skrzynek/);
  assert.equal(await brain.message(chat('co dziś dropi')), true);
  assert.match(messages.at(-1).content, /Talenty/);
  assert.equal(await brain.message(chat('talenty')), true);
  assert.match(messages.at(-1).content, /Który region/);
  assert.equal(await brain.message(chat('Liyue')), true);
  assert.match(messages.at(-1).content, /Dzień serwera EU.*Liyue/);
  brain.clear();
});

test('shared conversation: another speaker closes joke and help follow-ups, silent until explicitly reopened', async () => {
  const { brain, msg, messages, reactions } = fixture();
  assert.equal(await brain.message(msg('Malina, opowiedz żart')), true);
  assert.equal(await brain.message(msg('x'.repeat(250), { author: { id: other } })), false);
  assert.equal(await brain.message(msg('jeszcze jeden')), false);
  assert.equal(await brain.message(msg('jeszcze jeden', { reference: { messageId: 'r1' } })), true);
  assert.equal(await brain.message(msg('Malina, gdzie znajdę UID?')), true);
  assert.equal(await brain.message(msg('hej', { author: { id: other } })), false);
  for (const phrase of ['dzięki', 'powtórz', 'daj spokój', 'gdzie go znajdę'])
    assert.equal(await brain.message(msg(phrase)), false, phrase);
  assert.equal(messages.length, 3);
  assert.deepEqual(reactions, []);
  // An unrelated reference, despite the old help, never supplies authority.
  assert.equal(await brain.message(msg('powtórz', { reference: { messageId: 'r1', channelId: 'other' } })), false);
  assert.equal(await brain.message(msg('powtórz', { reference: { messageId: 'x' }, fetchReference: async () => ({ author: { id: other } }) })), false);
  assert.equal(await brain.message(msg('powtórz', { reference: { messageId: 'r3' } })), true);
  assert.equal(messages[2].content, messages[3].content);
  assert.equal(await brain.message(msg('dzięki')), true);
  assert.deepEqual(reactions, ['👍']);
  brain.clear();
});

test('shared floor expiration also applies to help, feature rooms and mute requests', async (t) => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const { brain, msg, messages, reactions, config } = fixture();
  const uid = (text, extra = {}) => msg(text, { channelId: config.channels.uid, ...extra });
  assert.equal(await brain.message(uid('co mam tu wpisać')), true);
  assert.equal(await brain.message(uid('powtórz')), true);
  assert.equal(await brain.message(uid('hej', { author: { id: other } })), false);
  assert.equal(await brain.message(uid('powtórz')), false);
  assert.equal(await brain.message(uid('daj spokój')), false);
  assert.equal(await brain.message(uid('powtórz', { reference: { messageId: 'r2' } })), true);
  now += 46000;
  assert.equal(await brain.message(uid('dzięki')), false);
  // Verified reference to a bot card may explicitly reopen context.
  assert.equal(await brain.message(uid('powtórz', { reference: { messageId: 'another-own-card' }, fetchReference: async () => ({ author: { id: bot } }) })), true);
  assert.equal(await brain.message(uid('daj spokój')), true);
  assert.equal(await brain.message(uid('co mam tu wpisać')), false);
  assert.deepEqual(reactions, []);
  assert.equal(messages.length, 4);
  brain.clear();
});

test('a delayed shared-channel response does not restore an implicit floor after intervening speech', async () => {
  const { brain, msg, messages } = fixture();
  let release, started;
  const gate = new Promise((r) => (release = r));
  const ready = new Promise((r) => (started = r));
  const first = brain.message(msg('Malina, opowiedz żart', { reply: async (p) => {
    started(); await gate; messages.push(p); return { id: 'r1' };
  } }));
  await ready;
  assert.equal(await brain.message(msg('hej', { author: { id: other } })), false);
  assert.equal(await brain.message(msg('jeszcze jeden')), false);
  release();
  assert.equal(await first, true);
  assert.equal(await brain.message(msg('jeszcze jeden')), false);
  assert.equal(await brain.message(msg('jeszcze jeden', { reference: { messageId: 'r1' } })), true);
  assert.equal(messages.length, 2);
  brain.clear();
});
