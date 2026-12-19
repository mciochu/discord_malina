import { ChannelType, PermissionFlagsBits as P } from 'discord.js';
import { Failure, Expiring, exact, requireThat, snowflake } from './policy.js';
import { guard, editableRole } from './management.js';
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

export function operations(client, host, store) {
  const limits = new Expiring();
  const locks = new Set();
  return async (request) => {
    requireThat(client.isReady(), 503);
    const { op, guild: id, actor, input } = request;
    if (op === 'guilds') {
      requireThat(Array.isArray(input) && input.length <= 500 && input.every(snowflake));
      return { ids: input.filter((id) => client.guilds.cache.get(id)?.available), clientId: client.user.id };
    }
    requireThat(snowflake(id) && snowflake(actor), 403);
    const guild = client.guilds.cache.get(id);
    requireThat(guild?.available, 403);
    limits.hit(actor, 35);
    const roles = await guild.roles.fetch();
    const member = await administrator(guild, actor);
    if (op === 'view' || op === 'refresh') {
      if (op === 'refresh') {
        limits.hit('refresh:' + id, 8);
        host.invalidate(id);
      }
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
        inventory: inventory
          ? {
              ...inventory,
              roles: inventory.roles.map((r) => ({
                ...r,
                editable: r.editable && editableRole(roles.get(r.id), guild, member),
              })),
            }
          : null,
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
      requireThat(input && typeof input === 'object' && !Array.isArray(input));
      limits.hit('action:' + id, 8);
      const me = await guild.members.fetchMe({ force: true });
      requireThat(!member.isCommunicationDisabled(), 403);
      const access = guard(guild, member, me);
      let channel;
      let target = guild.name ?? id;
      if (op === 'announcements' || op === 'channels') {
        channel = await access.get(input.channel, op === 'announcements' ? P.SendMessages : P.ManageChannels);
        if (op === 'announcements')
          requireThat([ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type), 403);
        target = '#' + channel.name;
      } else if (op === 'roles' || op === 'structure') {
        const subject = input.role ?? input.channel;
        if (snowflake(subject))
          target =
            (op === 'roles' ? roles.get(subject) : guild.channels.cache?.get(subject))?.name ?? subject;
        else if (input.action === 'create' && typeof input.name === 'string')
          target = input.name.slice(0, 100);
      } else requireThat(op === 'settings', 403);
      store.record(id, actor, 'Zlecono • ' + m.name, target);
      try {
        const result = await m.handler({ channel, input, actor, guild, member, me, roles, access });
        store.record(id, actor, typeof result === 'string' ? result : result.label, target);
        return result.created ? { ok: true, created: result.created } : { ok: true };
      } catch (error) {
        store.record(id, actor, 'Nie potwierdzono • ' + m.name, target);
        throw error instanceof Failure ? error : new Failure(502);
      } finally {
        host.invalidate(id);
      }
    } finally {
      locks.delete(id);
    }
  };
}
