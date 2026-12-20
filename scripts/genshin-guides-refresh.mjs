import { REST, Routes } from 'discord.js';
import { rooms, communityGuild, categoryId } from '../web/genshin-channels.js';
import { guide } from '../src/genshin-community.js';
const mode = process.argv[2];
if (!['plan', 'apply'].includes(mode)) throw Error('Use plan/apply');
const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN.trim());
const me = await rest.get(Routes.user());
const channels = await rest.get(Routes.guildChannels(communityGuild));
const changes = [
  [
    'genshin',
    '1584222383101841503',
    'Narzędzia, quizy i kalkulatory: /genshin menu, /genshin postac, /genshin resin, /genshin pity.',
  ],
  ['flex', '1584222390089683069', null],
];
for (const [key, message, oldTopic] of changes) {
  const room = rooms.find((r) => r.key === key),
    c = channels.find((c) => c.id === room.id);
  if (!c || c.parent_id !== categoryId || c.type !== 0) throw Error('Channel mismatch');
  const old = await rest.get(Routes.channelMessage(room.id, message));
  if (
    old.author.id !== me.id ||
    !old.embeds?.some((e) => e.footer?.text === 'Malina • Centrum Genshin • przewodnik v1')
  )
    throw Error('Not our guide');
  if (oldTopic && ![oldTopic, room.topic].includes(c.topic)) throw Error('Topic modified independently');
  const { embeds, components } = guide(room);
  if (mode === 'apply') {
    await rest.patch(Routes.channelMessage(room.id, message), {
      body: { embeds, components: components.map((c) => c.toJSON()), allowed_mentions: { parse: [] } },
    });
    if (oldTopic && c.topic !== room.topic)
      await rest.patch(Routes.channel(room.id), {
        body: { topic: room.topic },
        reason: 'Malina: ułatwienie korzystania z quizu',
      });
  }
  console.log(
    key,
    mode === 'apply' ? 'updated' : 'verified',
    message,
    components.map((c) => c.toJSON().components.length)
  );
}
