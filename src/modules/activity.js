import { publishResults } from '../contest.js';
import { randomUUID } from 'node:crypto';
import { exact, requireThat } from '../policy.js';
import { draft, active, enabled, validate, validateLive } from '../activity.js';
import { PermissionFlagsBits as P, ChannelType as T } from 'discord.js';
export async function action({ guild, input, actor, member, me, access, store, host }) {
  const id = guild.id;
  if (input.action === 'draft') {
    exact(input, ['action', 'section', 'value']);
    validate(input.section, input.value);
    store.put(id, 'activity', 'draft', { ...draft(store, id), [input.section]: input.value });
    return 'Zapisano szkic aktywności';
  }
  requireThat(enabled(host, id), 403);
  if (input.action === 'activate') {
    exact(input, ['action']);
    const config = draft(store, id);
    await validateLive(guild, config, member, me);
    store.put(id, 'activity', 'active', { config, actor });
    return 'Aktywowano aktywność';
  }
  if (input.action === 'deactivate') {
    exact(input, ['action']);
    store.remove(id, 'activity', 'active');
    return 'Wyłączono aktywność';
  }
  const a = active(store, id);
  requireThat(a, 409);
  if (input.action === 'giveaway') {
    exact(input, ['action', 'prize', 'ends', 'winners']);
    requireThat(
      typeof input.prize === 'string' &&
        input.prize.trim() &&
        input.prize.length <= 100 &&
        Number.isSafeInteger(input.ends) &&
        input.ends > Date.now() + 60000 &&
        input.ends < Date.now() + 30 * 86400000 &&
        Number.isInteger(input.winners) &&
        input.winners >= 1 &&
        input.winners <= 10
    );
    requireThat(a.config.giveaways.channel, 409);
    const c = await access.get(a.config.giveaways.channel, P.SendMessages);
    requireThat([T.GuildText, T.GuildAnnouncement].includes(c.type), 403);
    const key = randomUUID().slice(0, 8);
    requireThat(!store.get(id, 'activity-giveaways', key), 409);
    const init = {
      prize: input.prize,
      ends: input.ends,
      winnerCount: input.winners,
      entries: {},
      state: 'pending',
      author: actor,
      channel: c.id,
      creation: 'claimed',
    };
    store.put(id, 'activity-giveaways', key, init, 100);
    try {
      await c.send({
        content:
          '🎉 Konkurs: ' +
          input.prize +
          '\nId: ' +
          key +
          ' • do <t:' +
          Math.floor(input.ends / 1000) +
          ':F>\nDołącz bezpłatnie: /poziomy dolacz tekst:' +
          key,
        allowedMentions: { parse: [] },
        flags: 4,
      });
    } catch {
      store.put(id, 'activity-giveaways', key, { ...init, creation: 'uncertain' }, 100);
      requireThat(false, 502);
    }
    store.put(id, 'activity-giveaways', key, { ...init, creation: 'sent', state: 'open' }, 100);
    return 'Utworzono konkurs';
  }
  exact(input, ['action', 'id']);
  requireThat(input.action === 'draw' && typeof input.id === 'string');
  requireThat(a.config.giveaways.channel, 409);
  const c = await access.get(a.config.giveaways.channel, P.SendMessages);
  requireThat([T.GuildText, T.GuildAnnouncement].includes(c.type), 403);
  const source = store.get(id, 'activity-giveaways', input.id);
  requireThat(source?.channel === c.id, 409);
  await publishResults(store, id, input.id, c);
  return 'Wylosowano zwycięzców';
}
