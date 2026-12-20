import { ChannelType, PermissionsBitField } from 'discord.js';

import { channelFields, guildFields, roleFields, editableRole } from './management.js';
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
    server: {
      id: g.id,
      name: g.name,
      memberCount: g.memberCount,
      ...guildFields(g),
      maxBitrate: g.maximumBitrate,
    },
    permissions: me.permissions.toArray(),
    emojis:[...(g.emojis?.cache?.values()||[])].filter(e=>e.available!==false).map(e=>({id:e.id,name:e.name,animated:e.animated})),
    channels: [...channels.values()].filter(Boolean).map((c) => {
      const p = c.permissionsFor(me);
      return {
        id: c.id,
        name: c.name,
        type: ChannelType[c.type],
        parentId: c.parentId,
        position: c.rawPosition ?? null,
        ...channelFields(c),
        nsfw: !!c.nsfw,
        synced: c.permissionsLocked ?? null,
        manage: !!p?.has(PermissionsBitField.Flags.ManageChannels),
        view: !!p?.has(PermissionsBitField.Flags.ViewChannel),
        history: !!p?.has(PermissionsBitField.Flags.ReadMessageHistory),
        send: !!p?.has(PermissionsBitField.Flags.SendMessages),
        overwrites: [...(c.permissionOverwrites?.cache?.values() ?? [])].map(o=>({id:o.id,type:o.type,allow:o.allow.bitfield.toString(),deny:o.deny.bitfield.toString()})),
      };
    }),
    roles: [...roles.values()].filter(Boolean).map((r) => ({
      id: r.id,
      ...roleFields(r),
      managed: r.managed,
      editable: editableRole(r, g, me),
      multiColor: r.colors.secondaryColor != null,
      position: r.position,
      permissions: r.permissions.toArray(),
    })),
  };
  return snapshot;
}
