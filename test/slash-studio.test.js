import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../src/store.js';
import { genshinCommand, streamCommand, viewerStreamActions } from '../web/command-catalog.js';
import { runGenshin, genshinLocal, handleGenshin, registerGenshin } from '../src/genshin.js';
import { runStream, streamerAccess, handleStream, registerStream } from '../src/stream-studio.js';
import { slashRegistry } from '../src/slash-registry.js';
import { action as studioAdmin } from '../src/modules/stream-studio.js';
const g = '123456789012345678',
  u = '223456789012345678',
  r = '323456789012345678',
  other = '423456789012345678';
const store = (t) => {
  const s = openStore(':memory:');
  t.after(() => s.close());
  return s;
};
const options = (data) => ({
  getString: (k) => data[k] ?? null,
  getInteger: (k) => data[k] ?? null,
  getBoolean: (k) => data[k] ?? null,
  getUser: (k) => data[k] ?? null,
  getSubcommand: () => data.action,
});
test('native subcommands have unique names, typed options and required options first', () => {
  for (const def of [genshinCommand, streamCommand]) {
    assert.ok(def.options.length <= 25);
    assert.equal(new Set(def.options.map((c) => c.name)).size, def.options.length);
    for (const c of def.options) {
      assert.equal(c.type, 1);
      assert.match(c.name, /^[a-z0-9-]+$/);
      assert.ok(c.description.length <= 100);
      let optional = false;
      for (const o of c.options) {
        if (!o.required) optional = true;
        else assert.equal(optional, false);
      }
    }
  }
  assert.equal(genshinCommand.options.length, 23);
  assert.deepEqual(viewerStreamActions, ['ankieta', 'glos', 'ranking', 'konto-tiktok']);
});
test('registry refuses foreign commands and binds correct guild/application', async () => {
  const reg = slashRegistry(genshinCommand, 'old'),
    app = 'app';
  const guild = { id: g, available: true, client: { user: { id: app } } };
  const good = { ...genshinCommand, id: 'new', guildId: g, applicationId: app, type: 1 };
  let writes = 0;
  guild.commands = {
    create: async () => {
      writes++;
      return good;
    },
  };
  await reg.register(guild, [{ ...good, applicationId: 'foreign' }]);
  assert.equal(writes, 0);
  await reg.register(guild, []);
  assert.equal(writes, 1);
  const interaction = { guild, guildId: g, applicationId: app, commandId: 'new', commandName: 'genshin' };
  assert.equal(reg.accepts(interaction), true);
  assert.equal(reg.accepts({ ...interaction, guildId: other }), false);
  assert.equal(reg.accepts({ ...interaction, applicationId: 'foreign' }), false);
  reg.forget(g);
  assert.equal(reg.accepts(interaction), false);
});
test('ordinary members can use typed calculators, no role or external lookup required', async (t) => {
  const s = store(t);
  const run = (action, data) =>
    runGenshin({ guildId: g, user: { id: u }, options: options(data) }, s, action, () => {
      throw Error('Unexpected request');
    });
  assert.match(await run('resin', { aktualna: 120 }), /10 h 40 min/);
  assert.match(await run('pity', { losowania: 40, prog: 90, gwarancja: true }), /50/);
  assert.match(await run('materialy', { nazwa: 'Mora', masz: 10000, potrzebujesz: 25000 }), /15000/);
  assert.match(await run('komendy', {}), /\/genshin build/);
  await assert.rejects(run('resin', { aktualna: 201 }));
  await assert.rejects(run('pity', { losowania: 90, prog: 90 }));
});
test('profile comparison uses the same public character and explicit UID', async (t) => {
  const s = store(t),
    lookup = async ({ uid }) => ({
      nickname: uid,
      showcase: [
        {
          id: 1,
          name: 'Venti',
          crit: uid === '612345678' ? 50 : 60,
          damage: 120,
          er: 140,
          atk: 1500,
          em: 100,
          equipment: [],
        },
      ],
    });
  const result = await runGenshin(
    {
      guildId: g,
      user: { id: u },
      options: options({ 'uid-a': '612345678', 'uid-b': '623456789', postac: 'Venti' }),
    },
    s,
    'porownaj',
    lookup
  );
  assert.match(result, /CR.*50 → 60/);
});
test('streamer role is shared; ordinary viewers cannot manage sessions; role revocation takes effect', async (t) => {
  const s = store(t);
  let role = false,
    admin = false;
  const guild = {
    id: g,
    ownerId: other,
    members: {
      fetch: async () => ({
        user: { bot: false },
        isCommunicationDisabled: () => false,
        permissions: { has: () => admin },
        roles: { cache: { has: (id) => role && id === r } },
      }),
    },
    roles: { fetch: async (id) => ({ id, guild: { id: g }, managed: false }) },
  };
  assert.equal(await streamerAccess(guild, u, s), false);
  await assert.rejects(studioAdmin({ guild, store: s, input: { action: 'access', role: g } }));
  await studioAdmin({ guild, store: s, input: { action: 'access', role: r } });
  role = true;
  assert.equal(await streamerAccess(guild, u, s), true);
  role = false;
  assert.equal(await streamerAccess(guild, u, s), false);
  admin = true;
  assert.equal(await streamerAccess(guild, u, s), true);
});
test('stream queue preserves UID privacy, next is non-destructive, finish selects one member', (t) => {
  const s = store(t);
  genshinLocal(s, g, u, 'uid', '612345678');
  genshinLocal(s, g, u, 'kolejka', 'Ocena');
  assert.doesNotMatch(genshinLocal(s, g, other, 'kolejka'), /612345678/);
  assert.match(runStream(s, g, other, 'nastepny', options({})), /612345678/);
  assert.equal(s.list(g, 'genshin-queue').length, 1);
  runStream(s, g, other, 'zakoncz-ocene', options({ gracz: { id: u } }));
  assert.match(runStream(s, g, other, 'kolejka', options({})), /Brak/);
});
test('preview and disabled modules cannot execute actual Discord commands', async (t) => {
  const s = store(t),
    guild = { id: g, available: true, client: { user: { id: 'app' } } };
  let replies = 0;
  guild.commands = {
    create: async (def) => ({ ...def, id: def.name, guildId: g, applicationId: 'app', type: 1 }),
  };
  await registerGenshin(guild, []);
  await registerStream(guild, []);
  for (const [name, handler, action] of [
    ['genshin', handleGenshin, 'uid'],
    ['stream', handleStream, 'start'],
  ]) {
    const i = {
      guild,
      guildId: g,
      user: { id: u },
      applicationId: 'app',
      commandId: name,
      commandName: name,
      options: options({ action, uid: '612345678' }),
      reply: async () => replies++,
    };
    await handler(i, { preview: true }, s);
    assert.equal(replies, 0);
    await handler(i, { preview: false, configured: () => [] }, s);
    assert.equal(replies, 1);
    replies = 0;
  }
  assert.equal(s.get(g, 'genshin-users', u), null);
  assert.equal(s.get(g, 'stream-studio', 'session'), null);
});

test('community guides have stable unique channels and valid components', async () => {
  const { rooms, communityGuild, roomFor } = await import('../web/genshin-channels.js');
  const { guide } = await import('../src/genshin-community.js');
  assert.equal(rooms.length, 7);
  assert.equal(new Set(rooms.map((x) => x.id)).size, 7);
  for (const room of rooms) {
    assert.equal(roomFor(communityGuild, room.id), room);
    assert.equal(roomFor('another', room.id), undefined);
    assert.ok(room.topic.length <= 1024);
    assert.ok(guide(room).components[0].toJSON().components.length <= 5);
  }
});
test('party membership is bounded, isolated, expires and only owner can close', async (t) => {
  const { makeParty, changeParty, recruitment } = await import('../src/genshin-community.js');
  const s = store(t);
  genshinLocal(s, g, u, 'uid', '612345678');
  const id = makeParty(s, g, u, 'coop', 'Farmienie', r, 1000);
  assert.throws(() => makeParty(s, g, u, 'pomoc', 'Duplikat', r, 1001), { status: 409 });
  assert.throws(() => changeParty(s, g, other, 'join', id, g, 1001), { status: 409 });
  for (const member of ['a', 'b', 'c']) changeParty(s, g, member, 'join', id, r, 1001);
  assert.throws(() => changeParty(s, g, 'd', 'join', id, r, 1001), { status: 409 });
  assert.throws(() => changeParty(s, g, other, 'close', id, r, 1001), { status: 403 });
  assert.throws(() => changeParty(s, g, u, 'leave', id, r, 1001), { status: 403 });
  assert.match(
    recruitment(s, g, id, 1001).embeds[0].fields.find((f) => f.name.startsWith('Uczestnicy')).name,
    /4\/4/
  );
  changeParty(s, g, 'a', 'leave', id, r, 1001);
  changeParty(s, g, u, 'close', id, r, 1001);
  assert.throws(() => changeParty(s, g, other, 'join', id, r, 1002), { status: 409 });
});

test('live quiz accepts only exact answers in the designated channel and current round', async () => {
  const { parseQuizText } = await import('../src/genshin-quiz-live.js');
  const { communityGuild, rooms } = await import('../web/genshin-channels.js');
  const channelId = rooms.find((x) => x.key === 'genshin').id;
  const now = 1700000000000;
  const state = {
    day: Math.floor(now / 86400000),
    channel: channelId,
    message: 'quiz',
    created: now,
    participants: [],
  };
  const m = { guildId: communityGuild, channelId, author: { id: u, bot: false }, content: 'B' };
  assert.equal(parseQuizText(m, state, now), 2);
  assert.equal(parseQuizText({ ...m, content: '3' }, state, now), 3);
  assert.equal(parseQuizText({ ...m, content: '3.' }, state, now), null);
  assert.equal(parseQuizText({ ...m, content: 'I have 3' }, state, now), null);
  assert.equal(parseQuizText({ ...m, channelId: r }, state, now), null);
  assert.equal(parseQuizText({ ...m, author: { bot: true } }, state, now), null);
  assert.equal(parseQuizText({ ...m, reference: { messageId: 'other' } }, state, now), null);
  assert.equal(parseQuizText(m, state, now + 16 * 60000), null);
  assert.equal(parseQuizText({ ...m, reference: { messageId: 'quiz' } }, state, now + 16 * 60000), 2);
});
test('public quiz posts once, then updates participation while answers and ranking persist', async (t) => {
  const { openQuiz, handleQuizText, handleQuizComponent, quizCard } =
    await import('../src/genshin-quiz-live.js');
  const { communityGuild, rooms } = await import('../web/genshin-channels.js');
  const { questionForDay } = await import('../src/genshin.js');
  const s = store(t),
    now = Date.now(),
    day = Math.floor(now / 86400000),
    channelId = rooms.find((x) => x.key === 'genshin').id;
  let sends = 0,
    edits = 0,
    reactions = 0,
    last;
  const channel = {
    send: async (payload) => {
      sends++;
      last = payload;
      return { id: 'quiz' };
    },
    messages: {
      fetch: async (id) => ({ id }),
      edit: async (id, p) => {
        edits++;
        last = p;
      },
    },
  };
  const i = { guildId: communityGuild, channelId, channel, user: { id: u } };
  await Promise.all([openQuiz(i, s), openQuiz(i, s)]);
  assert.equal(sends, 1);
  assert.equal(last.components.length, 2);
  const answer = questionForDay(day)[2] + 1;
  const m = {
    guildId: communityGuild,
    channelId,
    channel,
    author: { id: u, bot: false },
    content: String(answer),
    react: async () => reactions++,
  };
  assert.equal(await handleQuizText(m, s), true);
  assert.equal(await handleQuizText(m, s), true);
  assert.equal(reactions, 1);
  assert.equal(s.get(communityGuild, 'genshin-quiz', u).score, 1);
  assert.equal(s.get(communityGuild, 'genshin-quiz', u).lastCorrect, true);
  let response;
  const click = {
    ...i,
    user: { id: other },
    customId: 'malina-gs:quiz-answer:' + day + ':' + answer,
    message: { id: 'quiz' },
    deferReply: async () => {},
    editReply: async (p) => {
      response = p;
    },
  };
  assert.equal(await handleQuizComponent(click, s), true);
  assert.match(response.content, /Dobrze/);
  assert.equal(edits, 2);
  assert.equal(sends, 1);
  assert.match(last.embeds[0].fields[0].name, /2/);
  assert.match(last.embeds[0].fields[0].value, new RegExp(other));
  assert.equal(s.genshinQuizRanking(communityGuild).length, 2);
  const state = s.get(communityGuild, 'genshin-quiz-live', 'daily');
  assert.equal(
    quizCard(state, now + 86400000)
      .components[0].toJSON()
      .components.every((c) => c.disabled),
    true
  );
});

test('passport and typed UID confirmation remain scoped and voluntary', async (t) => {
  const { parseUidMessage, offerUid, handleTools, savePassport, passport } =
    await import('../src/genshin-tools.js');
  const { communityGuild, rooms } = await import('../web/genshin-channels.js');
  const s = store(t),
    channelId = rooms.find((x) => x.key === 'uid').id;
  let payload;
  const m = {
    guildId: communityGuild,
    channelId,
    author: { id: u, bot: false },
    content: '612345678',
    reply: async (p) => {
      payload = p;
    },
  };
  assert.equal(parseUidMessage({ ...m, channelId: r }), null);
  assert.equal(parseUidMessage({ ...m, content: 'UID 612345678' }), '612345678');
  const lookup = async ({ uid }) => ({
    uid,
    nickname: 'Podróżnik testowy',
    ar: 60,
    world: 9,
    achievements: 1000,
    showcase: [{ name: 'Amber', level: 90 }],
  });
  assert.equal(await offerUid(m, s, lookup), true);
  assert.match(payload.embeds[0].title, /Podróżnik testowy/);
  assert.match(payload.embeds[0].fields.at(-1).value, /Amber/);
  assert.equal(payload.components[0].toJSON().components[0].label, 'To moje konto');
  assert.equal(s.get(communityGuild, 'genshin-users', u), null);
  const customId = payload.components[0].toJSON().components[0].custom_id;
  let reply;
  const i = {
    guildId: communityGuild,
    channelId,
    customId,
    user: { id: other },
    reply: async (p) => {
      reply = p;
    },
  };
  await handleTools(i, s);
  assert.equal(s.get(communityGuild, 'genshin-users', other), null);
  await handleTools({ ...i, user: { id: u } }, s);
  assert.equal(s.get(communityGuild, 'genshin-users', u).uid, '612345678');
  await offerUid({ ...m, content: '699999999' }, s, lookup);
  assert.equal(s.get(communityGuild, 'genshin-users', u).uid, '612345678');
  assert.match(payload.embeds[0].description, /699999999/);
  savePassport(s, communityGuild, u, 'eu', 8);
  genshinLocal(s, communityGuild, u, 'uid', '623456789');
  assert.equal(s.get(communityGuild, 'genshin-users', u).region, 'eu');
  assert.match(passport(s, communityGuild, u).embeds[0].description, /623456789/);
  assert.throws(() => savePassport(s, communityGuild, u, 'invalid', 9));
});
test('structured parties enforce known region and capacity without blocking unregistered players', async (t) => {
  const { makeParty, changeParty } = await import('../src/genshin-community.js');
  const { savePassport } = await import('../src/genshin-tools.js');
  const s = store(t);
  genshinLocal(s, g, u, 'uid', '612345678');
  genshinLocal(s, g, other, 'uid', '623456789');
  savePassport(s, g, u, 'eu', 8);
  savePassport(s, g, other, 'na', 9);
  const id = makeParty(s, g, u, 'coop', 'boss', r, 1000, { size: 2 });
  assert.throws(() => changeParty(s, g, other, 'join', id, r, 1001));
  savePassport(s, g, other, 'eu', 7);
  changeParty(s, g, other, 'join', id, r, 1001);
  assert.equal(s.get(g, 'genshin-parties', id).members.length, 2);
});
test('curated calendar and codes validate official sources and explicit offsets', async (t) => {
  const { saveEvent, eventList, approvedSource, parseDeadline, eventsCard, codesCard } =
    await import('../src/genshin-tools.js');
  const s = store(t),
    now = Date.parse('2026-12-20T12:00Z');
  assert.throws(() => approvedSource('https://genshin.hoyoverse.com.evil.example/a'));
  assert.throws(() => parseDeadline('2026-12-22T12:00', false, now));
  const input = {
    name: 'Test',
    source: 'https://genshin.hoyoverse.com/en/news/',
    start: '2026-12-22T12:00+01:00',
    end: '2026-12-24T12:00+01:00',
  };
  saveEvent(s, g, input, now);
  assert.equal(eventList(s, g, now).length, 1);
  assert.equal(eventList(s, other, now).length, 0);
  assert.match(eventsCard(s, g, now).embeds[0].description, /Test/);
  assert.equal(eventList(s, g, Date.parse('2026-12-25T00:00Z')).length, 0);
  assert.match(codesCard(s, g, now).embeds[0].description, /Brak zatwierdzonych/);
});

test('content editor is administrator-only, and malformed dates are rejected', async (t) => {
  const { handleTools, parseDeadline } = await import('../src/genshin-tools.js');
  const s = store(t);
  let response,
    opened = 0;
  const i = {
    guildId: g,
    user: { id: u },
    customId: 'malina-gs:content-admin',
    guild: { ownerId: other },
    memberPermissions: { has: () => false },
    reply: async (p) => {
      response = p;
    },
    showModal: async () => opened++,
  };
  assert.equal(await handleTools(i, s), true);
  assert.match(response.content, /Brak uprawnień/);
  await handleTools({ ...i, customId: 'malina-gs:event-add', isButton: () => true }, s);
  assert.equal(opened, 0);
  assert.throws(() => parseDeadline('2027-02-30T12:00Z', false, Date.parse('2026-12-20T00:00Z')));
  assert.equal(s.list(g, 'genshin-events').length, 0);
});

test('first-time players create and join a party without saving UID or settings', async (t) => {
  const { makeParty, changeParty } = await import('../src/genshin-community.js');
  const s = store(t);
  const id = makeParty(s, g, u, 'coop', 'Farmienie', r, 1000, { region: 'eu', world: 8, size: 4 });
  changeParty(s, g, other, 'join', id, r, 1001);
  assert.equal(s.get(g, 'genshin-parties', id).members.length, 2);
  assert.equal(s.get(g, 'genshin-users', u), null);
  assert.equal(s.get(g, 'genshin-users', other), null);
});
test('public guides hide admin controls; admins see them only in private results', async (t) => {
  const { rooms } = await import('../web/genshin-channels.js');
  const { codesCard, withContentAdmin } = await import('../src/genshin-tools.js');
  const s = store(t);
  assert.ok(rooms.every((r) => !r.buttons.some((b) => b[0] === 'content-admin')));
  assert.equal(withContentAdmin({ user: { id: u } }, codesCard(s, g)).components.length, 1);
  assert.equal(
    withContentAdmin({ user: { id: u }, guild: { ownerId: u } }, codesCard(s, g)).components.length,
    2
  );
});

test('recruitment opens one form for a new player, requiring only the goal', async (t) => {
  const { handleCommunityComponent } = await import('../src/genshin-community.js');
  const { communityGuild, rooms } = await import('../web/genshin-channels.js');
  const s = store(t),
    channelId = rooms.find((x) => x.key === 'coop').id;
  let modal;
  await handleCommunityComponent(
    {
      guildId: communityGuild,
      channelId,
      user: { id: u },
      customId: 'malina-gs:coop',
      isButton: () => true,
      isModalSubmit: () => false,
      showModal: async (m) => {
        modal = m.toJSON();
      },
    },
    s
  );
  assert.ok(modal);
  assert.deepEqual(
    modal.components.map((x) => x.components[0].required),
    [true, false, false, false]
  );
  let result;
  await handleCommunityComponent(
    {
      guildId: communityGuild,
      channelId,
      user: { id: u },
      customId: 'malina-gs:party:coop',
      isButton: () => false,
      isModalSubmit: () => true,
      fields: { getTextInputValue: (k) => (k === 'opis' ? 'Boss' : '') },
      deferReply: async (p) => {
        assert.equal(p.flags, undefined);
      },
      editReply: async (p) => {
        result = p;
      },
      fetchReply: async () => ({ id: 'm1' }),
    },
    s
  );
  assert.ok(result?.embeds);
  assert.match(result.embeds[0].description, /Boss/);
  assert.equal(s.list(communityGuild, 'genshin-parties').length, 1);
  assert.equal(s.get(communityGuild, 'genshin-users', u), null);
});
