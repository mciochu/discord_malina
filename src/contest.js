import { PermissionFlagsBits as P, ChannelType as T } from 'discord.js';
import { guard } from './management.js';
import { administrator } from './operations.js';
import { active, enabled, drawGiveaway } from './activity.js';
import { requireThat } from './policy.js';
const locked = new Set();
export async function publishResults(s, g, key, c, now = Date.now()) {
  const x = drawGiveaway(s, g, key, now);
  x.delivery = 'claimed';
  s.put(g, 'activity-giveaways', key, x, 100);
  try {
    await c.send({
      content:
        'Wyniki konkursu ' +
        x.prize +
        ' • ' +
        (x.winners.map((u) => '<@' + u + '>').join(', ') || 'brak zgłoszeń'),
      allowedMentions: { parse: [] },
      flags: 4,
    });
    x.delivery = 'sent';
  } catch {
    x.delivery = 'uncertain';
    s.put(g, 'activity-giveaways', key, x, 100);
    requireThat(false, 502);
  }
  s.put(g, 'activity-giveaways', key, x, 100);
}
async function resolve(g, actor, channel) {
  const member = await administrator(g, actor);
  const me = await g.members.fetchMe({ force: true });
  const c = await guard(g, member, me).get(channel, P.SendMessages);
  requireThat([T.GuildText, T.GuildAnnouncement].includes(c.type), 403);
  return c;
}
export async function finishContests(client, host, s, now = Date.now(), lookup = resolve) {
  if (host.preview || !client.isReady()) return;
  for (const g of client.guilds.cache.values()) {
    if (!g.available || locked.has(g.id) || !enabled(host, g.id)) continue;
    const config = active(s, g.id);
    if (!config?.config.giveaways.channel) continue;
    locked.add(g.id);
    try {
      for (const { key, data } of s.list(g.id, 'activity-giveaways', 100)) {
        if (data.state === 'closed' && data.delivery === 'sent' && data.ends + 30 * 86400000 < now) {
          s.remove(g.id, 'activity-giveaways', key);
          continue;
        }
        if (
          data.state !== 'open' ||
          data.ends > now ||
          data.creation !== 'sent' ||
          !data.author ||
          data.channel !== config.config.giveaways.channel ||
          data.review
        )
          continue;
        try {
          const c = await lookup(g, data.author, data.channel);
          const current = active(s, g.id);
          if (
            !enabled(host, g.id) ||
            current?.config.giveaways.channel !== data.channel ||
            s.get(g.id, 'activity-giveaways', key)?.state !== 'open'
          )
            continue;
          await publishResults(s, g.id, key, c, now);
          s.record(g.id, data.author, 'Zamknięto konkurs', key);
        } catch {
          const latest = s.get(g.id, 'activity-giveaways', key);
          if (latest?.state === 'open')
            s.put(g.id, 'activity-giveaways', key, { ...latest, review: true }, 100);
          s.record(g.id, data.author, 'Konkurs wymaga weryfikacji', key);
        }
        break;
      }
    } finally {
      locked.delete(g.id);
    }
  }
}
