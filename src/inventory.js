import { mkdir, writeFile, rename } from 'node:fs/promises';
import { ChannelType, PermissionsBitField } from 'discord.js';

export function chooseGuild(guilds, id) {
  const all = [...guilds];
  if (id) {
    const guild = all.find(g => g.id === id);
    if (!guild) throw new Error('Configured guild unavailable');
    return guild;
  }
  if (all.length !== 1) throw new Error('Set DISCORD_GUILD_ID to select one server');
  return all[0];
}

export async function inspect(client, id) {
  const g = chooseGuild(client.guilds.cache.values(), id);
  const [channels, roles, me] = await Promise.all([
    g.channels.fetch(), g.roles.fetch(), g.members.fetchMe()
  ]);
  const snapshot = {
    updatedAt: new Date().toISOString(),
    bot: { id: client.user.id, tag: client.user.tag },
    server: { id: g.id, name: g.name, memberCount: g.memberCount },
    permissions: me.permissions.toArray(),
    channels: [...channels.values()].filter(Boolean).map(c => {
      const p = c.permissionsFor(me);
      return { id:c.id, name:c.name, type:ChannelType[c.type], parentId:c.parentId,
        position:c.rawPosition ?? null,
        view:!!p?.has(PermissionsBitField.Flags.ViewChannel),
        history:!!p?.has(PermissionsBitField.Flags.ReadMessageHistory),
        send:!!p?.has(PermissionsBitField.Flags.SendMessages) };
    }),
    roles: [...roles.values()].filter(Boolean).map(r => ({
      id:r.id, name:r.name, position:r.position, permissions:r.permissions.toArray()
    }))
  };
  await mkdir('data', {recursive:true, mode:0o700});
  await writeFile('data/server-inventory.json.tmp', JSON.stringify(snapshot,null,2), {mode:0o600});
  await rename('data/server-inventory.json.tmp', 'data/server-inventory.json');
  return snapshot;
}
