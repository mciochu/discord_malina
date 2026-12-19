import { ChannelType, PermissionFlagsBits as P } from 'discord.js';
import { Failure, Expiring, exact, requireThat, snowflake } from './policy.js';
import { inspect } from './inventory.js';

export async function administrator(guild, actor) {
  requireThat(guild?.available && snowflake(actor), 403);
  const member = await guild.members.fetch({ user: actor, force: true }).catch(() => null);
  requireThat(
    member && !member.user.bot && (guild.ownerId === actor || member.permissions.has(P.Administrator)),
    403
  );
  return member;
}

export function operations(client, host, store, codes) {
  const limits = new Expiring();
  const locks = new Set();
  return async (request) => {
    requireThat(client.isReady(), 503);
    const { op, guild: id, actor, input } = request;
    if (op === 'redeem') {
      const identity = codes.redeem(request.code);
      const guild = client.guilds.cache.get(identity.guild);
      await administrator(guild, identity.actor);
      return { ...identity, name: guild.name, clientId: client.user.id };
    }
    if (op === 'guilds') {
      requireThat(Array.isArray(input) && input.length <= 500 && input.every(snowflake));
      return { ids: input.filter((id) => client.guilds.cache.get(id)?.available), clientId: client.user.id };
    }
    requireThat(snowflake(id) && snowflake(actor), 403);
    const guild = client.guilds.cache.get(id);
    requireThat(guild?.available, 403);
    limits.hit(actor, 35);
    await guild.roles.fetch();
    const member = await administrator(guild, actor);
    if (op === 'owner') {
      const app = await client.application.fetch();
      requireThat((app.owner?.ownerId ?? app.owner?.id) === actor, 403);
      return { ok: true };
    }
    if (op === 'view') {
      const modules = host.list(id);
      const inv = modules.find((m) => m.id === 'inventory');
      let inventory = null;
      if (inv?.enabled) {
        inventory = host.results.get(id + ':inventory')?.value;
        if (!inventory) {
          inventory = await inspect(client, id);
          host.results.set(id + ':inventory', { time: Date.now(), state: 'ok', value: inventory });
        }
      }
      return {
        id,
        name: guild.name,
        memberCount: guild.memberCount,
        modules,
        inventory,
        history: store.history(id),
        administrator: guild.members.me?.permissions.has(P.Administrator) ?? false,
      };
    }
    requireThat(!locks.has(id), 409);
    locks.add(id);
    try {
      if (op === 'toggle') {
        exact(input, ['id', 'enabled']);
        requireThat(typeof input.enabled === 'boolean' && host.modules.some((m) => m.id === input.id));
        store.toggle(id, actor, input.id, input.enabled);
        if (input.id === 'inventory') host.invalidate(id);
        return { ok: true };
      }
      const m = host.configured(id).find((m) => m.kind === 'action' && m.id === op && m.enabled);
      requireThat(m && host.configured(id).some((x) => x.id === 'inventory' && x.enabled), 403);
      requireThat(snowflake(input?.channel));
      limits.hit('action:' + id, 8);
      const channel = await guild.channels.fetch(input.channel, { force: true }).catch(() => null);
      requireThat(channel?.guildId === id && channel.type === ChannelType.GuildText, 403);
      const permission = op === 'announcements' ? P.SendMessages : P.ManageChannels;
      const me = await guild.members.fetchMe({ force: true });
      for (const who of [member, me])
        requireThat(channel.permissionsFor(who)?.has([P.ViewChannel, permission]), 403);
      requireThat(!member.isCommunicationDisabled(), 403);
      const target = '#' + channel.name;
      store.record(id, actor, 'Zlecono • ' + m.name, target);
      try {
        const label = await m.handler({ channel, input, actor });
        store.record(id, actor, label, target);
        host.invalidate(id);
        return { ok: true };
      } catch (error) {
        store.record(id, actor, 'Nie potwierdzono • ' + m.name, target);
        host.invalidate(id);
        throw error instanceof Failure ? error : new Failure(502);
      }
    } finally {
      locks.delete(id);
    }
  };
}
