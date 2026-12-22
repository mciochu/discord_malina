import test from 'node:test';
import assert from 'node:assert/strict';
import { songRequestGateway, songRequestCommand, songRequestPanel } from '../src/song-request.js';
import { songRequestQuestion, songRequestUrl } from '../web/natural.js';
import { communityGuild as guild } from '../web/genshin-channels.js';
import { planDialogue } from '../web/brain.js';
import { createBrain } from '../src/brain-live.js';
import { defaults } from '../src/natural-config.js';
import { discordLive } from '../src/live/discord.js';
const bot = '999999999999999999',
  user = '123456789012345678',
  other = '223456789012345678';
const channel = '333333333333333333';
const url = 'https://vps-e9b94035.vps.ovh.net/song-request';
const assertPanel = (p) => {
  assert.equal(p.embeds.length, 1);
  assert.match(p.embeds[0].title, /Song Request/);
  assert.equal(
    p.embeds[0].footer.text,
    'Na czacie LIVE lub kanale muzycznym: np. !sr tytuł lub link (jeśli włączone).'
  );
  assert.ok(!p.embeds[0].description.includes('!sr'));
  assert.match(p.embeds[0].description, /YouTube.*Discord/);
  assert.equal(p.components.length, 1);
  assert.deepEqual(
    p.components[0].components.map((c) => [c.style, c.url]),
    [[5, url]]
  );
  assert.deepEqual(p.allowedMentions, { parse: [], repliedUser: false });
  assert.ok(!JSON.stringify(p).includes('/overlay'));
};
test('explicit viewer questions and contextual follow-ups are distinct from music requests', () => {
  for (const q of [
    'songrequest',
    'Song Request',
    '!songrequest',
    '!sr',
    'co to jest song request?',
    'jak dodać piosenkę na streama',
    'gdzie mogę dodać piosenkę?',
    'daj link do songrequesta',
    'podaj stronę do song requesta',
    'chcę zamówić utwór',
    'jak działa songrequest',
    'gdzie jest kolejka piosenek',
    'czy mogę zamówić utwór?',
  ]) {
    assert.ok(songRequestQuestion(q), q);
    assert.equal(planDialogue(q).intent, 'song-request', q);
  }
  for (const q of [
    '!sr Numb',
    '!play https://youtu.be/example',
    'piosenka',
    'piosenka jest fajna',
    'song request Linkin Park',
    'nie chcę dodać piosenki',
    'pomiń piosenkę',
    'jak dodać piosenkę do Spotify',
    '> songrequest',
    '<@123> songrequest',
    'https://example.com/song-request',
    'daj link',
  ])
    assert.equal(songRequestQuestion(q), false, q);
  assert.equal(songRequestQuestion('daj link', true), true);
  assert.equal(songRequestUrl, url);
  assertPanel(songRequestPanel());
});
test('guild slash and exact text command send a public link panel without submitting music', async () => {
  const outputs = [],
    commands = [];
  const client = { user: { id: bot } };
  const g = {
    id: guild,
    available: true,
    client,
    commands: {
      create: async (def) => {
        commands.push(def);
        return { ...def, id: 'cmd', applicationId: bot, guildId: guild };
      },
    },
  };
  const service = songRequestGateway({ guild, allowed: (c) => c?.permitted === true });
  await service.register(g, []);
  assert.deepEqual(commands, [songRequestCommand]);
  const base = {
    guildId: guild,
    guild: g,
    channelId: channel,
    channel: { permitted: true },
    applicationId: bot,
    commandName: 'songrequest',
    commandId: 'cmd',
    inCachedGuild: () => true,
    isChatInputCommand: () => true,
    user: { id: user },
    reply: async (p) => outputs.push(p),
  };
  assert.equal(await service.interaction({ ...base, commandId: 'unknown' }), true);
  assert.match(outputs.pop().content, /Odśwież/);
  assert.equal(await service.interaction({ ...base, guildId: other }), false);
  assert.equal(await service.interaction({ ...base, channel: { permitted: false } }), true);
  const fallback = outputs.pop();
  assert.equal(fallback.flags, 64);
  assert.match(fallback.content, /song-request/);
  assert.equal(await service.interaction(base), true);
  assertPanel(outputs[0]);
  const msg = { ...base, id: 'm1', author: { id: other }, content: '!songrequest' };
  assert.equal(await service.message({ ...msg, content: '!songrequest Numb' }), false);
  assert.equal(await service.message({ ...msg, author: { id: bot, bot: true } }), false);
  assert.equal(await service.message(msg), true);
  assert.equal(await service.message(msg), true);
  assert.equal(outputs.length, 2);
  assertPanel(outputs[1]);
  service.forget();
  assert.equal(await service.interaction(base), true);
  assert.match(outputs.at(-1).content, /Odśwież/);
});
test('Brain returns the same link panel for everyone on its configured channel, with contextual continuity', async () => {
  const config = defaults();
  config.brainChannel = channel;
  const outputs = [];
  let id = 0;
  const brain = createBrain({
    guild,
    config: () => config,
    allowed: (c) => c?.permitted,
    dispatch: () => {
      throw Error('must not dispatch');
    },
    jokes: [],
  });
  const msg = (content, extra = {}) => ({
    id: 'm' + ++id,
    guildId: guild,
    channelId: channel,
    channel: { permitted: true },
    author: { id: user },
    client: { user: { id: bot } },
    content,
    reply: async (p) => {
      outputs.push(p);
      return { id: 'r' + id };
    },
    ...extra,
  });
  assert.equal(await brain.message(msg('gdzie mogę dodać piosenkę?')), true);
  assertPanel(outputs.at(-1));
  assert.equal(await brain.message(msg('daj link')), true);
  assertPanel(outputs.at(-1));
  assert.equal(await brain.message(msg('Malina, co to songrequest?', { author: { id: other } })), true);
  assertPanel(outputs.at(-1));
  const offChannel = '444444444444444444';
  assert.equal(await brain.message(msg('gdzie mogę dodać piosenkę?', { channelId: offChannel })), false);
  assert.equal(
    await brain.message(msg('<@' + bot + '> gdzie mogę dodać piosenkę?', { channelId: offChannel })),
    true
  );
  assertPanel(outputs.at(-1));
  assert.equal(await brain.message(msg('Malina, gdzie mogę dodać piosenkę?', { guildId: other })), false);
  assert.equal(
    await brain.message(msg('Malina, gdzie mogę dodać piosenkę?', { channel: { permitted: false } })),
    false
  );
  assert.equal(
    await brain.message(msg('Malina, gdzie mogę dodać piosenkę?', { author: { id: bot, bot: true } })),
    false
  );
  config.brain = false;
  assert.equal(await brain.message(msg('Malina, gdzie mogę dodać piosenkę?')), false);
  brain.clear();
});
test('Song Request channel intercepts a viewer question before plain-title search', async () => {
  const outputs = [],
    calls = [];
  const g = {
    id: guild,
    available: true,
    client: { user: { id: bot } },
    members: { me: {} },
    channels: { cache: new Map() },
    commands: { fetch: async () => [] },
  };
  g.commands.create = async (def) => ({ ...def, id: 'legacy', guildId: guild, applicationId: bot, type: 1 });
  const ch = { type: 0, guild: g, permissionsFor: () => ({ has: () => true }) };
  g.channels.cache.set(channel, ch);
  const bridge = discordLive(
    { user: { id: bot }, guilds: { cache: new Map([[guild, g]]) } },
    async (id, b) => {
      calls.push(b);
      if (b.op === 'config')
        return [{ channel, room: 'test', lang: 'pl', commands: ['!sr', '!play'], plain: true, links: true }];
      throw Error('Must not search or modify queue');
    }
  );
  await bridge.sync();
  const m = {
    guildId: guild,
    channelId: channel,
    channel: ch,
    author: { id: user },
    content: 'gdzie mogę dodać piosenkę?',
    reply: async (p) => outputs.push(p),
  };
  assert.equal(await bridge.message(m), true);
  assert.equal(calls.length, 1);
  assertPanel(outputs[0]);
  bridge.close();
});

test('slash is acknowledged even without a cached channel; a rejected embed falls back privately', async () => {
  const { replySongRequest } = await import('../src/song-request.js');
  const sent = [];
  const i = {
    reply: async (p) => {
      sent.push(p);
    },
  };
  await replySongRequest(i, () => {
    throw Error('cache miss');
  });
  assert.equal(sent[0].flags, 64);
  assert.match(sent[0].content, /song-request/);
  assert.equal(sent[0].embeds, undefined);
  let attempts = 0;
  const rejected = {
    reply: async (p) => {
      if (++attempts === 1) throw Object.assign(Error('Missing permissions'), { code: 50013 });
      sent.push(p);
    },
  };
  await replySongRequest(rejected, () => true);
  assert.equal(attempts, 2);
  assert.equal(sent.at(-1).flags, 64);
  await assert.rejects(
    replySongRequest(
      {
        reply: async () => {
          throw Object.assign(Error('expired'), { code: 10062 });
        },
      },
      () => true
    ),
    /expired/
  );
});
test('legacy viewer slash responds privately outside the configured channel without contacting queue', async () => {
  const sent = [];
  const bridge = discordLive({ user: { id: bot }, guilds: { cache: new Map() } }, async () => {
    throw Error('no IPC expected');
  });
  assert.equal(
    await bridge.interaction({
      guildId: guild,
      applicationId: bot,
      channelId: channel,
      user: { id: user },
      isChatInputCommand: () => true,
      commandName: 'malina-live',
      options: { getSubcommand: () => 'song-request' },
      reply: async (p) => sent.push(p),
    }),
    true
  );
  assert.equal(sent[0].flags, 64);
  assert.match(sent[0].content, /song-request/);
  bridge.close();
});
test('real discord.js message serialization produces valid link button and embed', async () => {
  const { Client, MessagePayload, ChatInputCommandInteraction } = await import('discord.js');
  const client = new Client({ intents: [] });
  // Serialize through the library itself; no login, REST or gateway traffic.
  const target = { client };
  const payload = MessagePayload.create(target, songRequestPanel()).resolveBody().body;
  assert.equal(payload.components[0].components[0].style, 5);
  assert.equal(payload.components[0].components[0].url, url);
  assert.equal(payload.embeds[0].title, '🎵 Malina LIVE • Song Request');
  await client.destroy();
});

test('any member can publicly share the viewer panel on announcements and other writable channels', async () => {
  const { ChannelType, PermissionFlagsBits: P, PermissionsBitField } = await import('discord.js');
  const { canPostSongRequest, canShareSongRequest } = await import('../src/song-request.js');
  const me = { id: bot },
    sent = [];
  const g = {
    id: guild,
    available: true,
    client: { user: { id: bot } },
    members: { me },
    commands: { create: async (def) => ({ ...def, id: 'cmd', applicationId: bot, guildId: guild }) },
  };
  const sr = songRequestGateway({ guild });
  await sr.register(g, []);
  const normal = new PermissionsBitField([P.ViewChannel, P.EmbedLinks, P.SendMessages, P.ReadMessageHistory]);
  const thread = new PermissionsBitField([
    P.ViewChannel,
    P.EmbedLinks,
    P.SendMessagesInThreads,
    P.ReadMessageHistory,
  ]);
  const base = {
    guildId: guild,
    guild: g,
    applicationId: bot,
    commandName: 'songrequest',
    commandId: 'cmd',
    inCachedGuild: () => true,
    isChatInputCommand: () => true,
    reply: async (p) => sent.push(p),
  };
  for (const [index, type] of [
    ChannelType.GuildText,
    ChannelType.GuildAnnouncement,
    ChannelType.GuildVoice,
    ChannelType.GuildStageVoice,
    ChannelType.PublicThread,
    ChannelType.PrivateThread,
    ChannelType.AnnouncementThread,
  ].entries()) {
    const perms = index < 4 ? normal : thread;
    const ch = { type, guild: g, permissionsFor: () => perms };
    assert.equal(canPostSongRequest(ch), true);
    const i = {
      ...base,
      channel: ch,
      channelId: 'ch' + index,
      user: { id: 'viewer' + index },
      appPermissions: perms,
      memberPermissions: new PermissionsBitField(0n),
    };
    assert.equal(canShareSongRequest(i), true);
    assert.equal(await sr.interaction(i), true);
    assert.equal(sent.at(-1).flags, undefined);
    assertPanel(sent.at(-1));
  }
  const ch = { type: ChannelType.GuildAnnouncement, guild: g, permissionsFor: () => normal };
  // Stale cached permissions must not override current Discord permissions.
  assert.equal(
    await sr.interaction({
      ...base,
      channel: ch,
      channelId: 'denied',
      user: { id: user },
      appPermissions: new PermissionsBitField([P.ViewChannel]),
    }),
    true
  );
  assert.equal(sent.at(-1).flags, 64);
  assert.equal(
    await sr.interaction({
      ...base,
      channel: { ...ch, permissionsFor: () => new PermissionsBitField(0n) },
      channelId: 'cached',
      user: { id: other },
      appPermissions: normal,
    }),
    true
  );
  assertPanel(sent.at(-1));
  assert.equal(canPostSongRequest({ ...ch, type: ChannelType.GuildForum }), false);
  assert.equal(
    canPostSongRequest({
      ...ch,
      type: ChannelType.PublicThread,
      archived: true,
      permissionsFor: () => thread,
    }),
    false
  );
  const m = {
    id: 'announce-msg',
    guildId: guild,
    channelId: 'ann',
    channel: ch,
    author: { id: user },
    content: '!songrequest',
    reply: async (p) => sent.push(p),
  };
  assert.equal(await sr.message(m), true);
  assertPanel(sent.at(-1));
});
