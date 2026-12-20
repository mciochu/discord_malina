// One-time, explicitly authorized channel descriptions and guides. No cron or event hook.
import { REST, Routes } from 'discord.js';
import { createHash } from 'node:crypto';
import { rooms, communityGuild, categoryId } from '../web/genshin-channels.js';
import { guide } from '../src/genshin-community.js';
const mode = process.argv[2];
if (!['plan', 'apply'].includes(mode)) throw Error('Use plan or apply');
const token = process.env.DISCORD_TOKEN?.trim();
if (!token) throw Error('Missing local bot credential');
const rest = new REST({ version: '10' }).setToken(token);
const me = await rest.get(Routes.user());
const channels = await rest.get(Routes.guildChannels(communityGuild));
const planned = [];
for (const room of rooms) {
  const c = channels.find((c) => c.id === room.id);
  if (!c || c.parent_id !== categoryId || c.type !== 0)
    throw Error('Channel no longer matches approved category: ' + room.key);
  const messages = await rest.get(Routes.channelMessages(c.id), {
    query: new URLSearchParams({ limit: '100' }),
  });
  const previous = messages.find(
    (m) =>
      m.author.id === me.id &&
      m.embeds?.some((e) => e.footer?.text === 'Malina • Centrum Genshin • przewodnik v1')
  );
  const topic = c.topic ?? '';
  if (topic && topic !== room.topic) throw Error('Existing topic differs; refusing overwrite: ' + room.key);
  planned.push({ room, topic, previous });
  console.log(
    room.key,
    'topic',
    topic === room.topic ? 'unchanged' : 'add',
    'guide',
    previous ? 'already exists' : 'add'
  );
}
if (mode === 'plan') process.exit(0);
for (const { room, topic, previous } of planned) {
  if (topic !== room.topic)
    await rest.patch(Routes.channel(room.id), {
      body: { topic: room.topic },
      reason: 'Malina: instrukcja korzystania z Genshin na prośbę administratora',
    });
  if (!previous) {
    const {embeds,components} = guide(room);
    const nonce = createHash('sha256')
      .update('malina-gs-guide-v1:' + room.id)
      .digest('hex')
      .slice(0, 24);
    const message = await rest.post(Routes.channelMessages(room.id), {
      body: {
        embeds,
        components: components.map((c) => c.toJSON()),
        nonce,
        enforce_nonce: true,
        allowed_mentions: { parse: [] },
      },
    });
    console.log(room.key, 'posted', message.id);
  } else console.log(room.key, 'kept', previous.id);
}
