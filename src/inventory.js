import { ChannelType, PermissionsBitField } from 'discord.js';

export function chooseGuild(guilds, id) {
  const all = [...guilds];
  if (id) {
    const guild = all.find((g) => g.id === id);
    if (!guild) throw new Error('Configured guild unavailable');
    return guild;
  }
  if (all.length !== 1) throw new Error('Set DISCORD_GUILD_ID to select one server');
  return all[0];
}

export async function inspect(client, id) {
  const g = chooseGuild(client.guilds.cache.values(), id);
  const [channels, roles, me] = await Promise.all([
    g.channels.fetch(),
    g.roles.fetch(),
    g.members.fetchMe({ force: true }),
  ]);
  const snapshot = {
    updatedAt: new Date().toISOString(),
    bot: { id: client.user.id, tag: client.user.tag },
    server: { id: g.id, name: g.name, memberCount: g.memberCount },
    permissions: me.permissions.toArray(),
    channels: [...channels.values()].filter(Boolean).map((c) => {
      const p = c.permissionsFor(me);
      return {
        id: c.id,
        name: c.name,
        type: ChannelType[c.type],
        parentId: c.parentId,
        position: c.rawPosition ?? null,
        topic: c.type === ChannelType.GuildText ? (c.topic ?? '') : null,
        slowmode: c.type === ChannelType.GuildText ? (c.rateLimitPerUser ?? 0) : null,
        manage: !!p?.has(PermissionsBitField.Flags.ManageChannels),
        view: !!p?.has(PermissionsBitField.Flags.ViewChannel),
        history: !!p?.has(PermissionsBitField.Flags.ReadMessageHistory),
        send: !!p?.has(PermissionsBitField.Flags.SendMessages),
      };
    }),
    roles: [...roles.values()].filter(Boolean).map((r) => ({
      id: r.id,
      name: r.name,
      position: r.position,
      permissions: r.permissions.toArray(),
    })),
  };
  return snapshot;
}
