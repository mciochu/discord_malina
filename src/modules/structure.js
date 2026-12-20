import { ChannelType as T, PermissionFlagsBits as P } from 'discord.js';
import { exact, requireThat, snowflake } from '../policy.js';
import { nameOK } from '../management.js';
import { siblings } from '../channel-order.js';

export async function action({ guild, input, access, actor }) {
  const reason = 'Malina • ' + actor;
  if (input.action === 'create') {
    exact(input, ['action', 'name', 'type', 'parentId']);
    requireThat(nameOK(input.name) && ['GuildCategory', 'GuildText', 'GuildVoice'].includes(input.type));
    requireThat(input.type !== 'GuildCategory' || input.parentId === null);
    access.scope(P.ManageChannels);
    await access.parent(input.parentId);
    const created = await guild.channels.create({
      name: input.name,
      type: T[input.type],
      parent: input.parentId,
      reason,
    });
    return {
      label: input.type === 'GuildCategory' ? 'Utworzono kategorię' : 'Utworzono kanał',
      created: created.id,
    };
  }
  if (input.action === 'move') {
    exact(input, ['action', 'channel', 'parentId', 'previousParentId']);
    const channel = await access.get(input.channel);
    requireThat(channel.type !== T.GuildCategory && input.parentId !== input.previousParentId);
    requireThat((channel.parentId ?? null) === input.previousParentId, 409);
    await access.parent(input.parentId);
    // Keep the channel's own overwrites. Never copy destination overwrites on a move.
    await channel.edit({
      parent: input.parentId,
      lockPermissions: false,
      reason,
    });
    return 'Przeniesiono kanał';
  }
  if(input.action==='drag') {
    exact(input,['action','channel','neighbor','position','neighborPosition','parentId']);
    requireThat(snowflake(input.channel)&&snowflake(input.neighbor)&&input.channel!==input.neighbor);
    const channels=await guild.channels.fetch();
    const c=access.check(channels.get(input.channel)),other=access.check(channels.get(input.neighbor));
    const all=[...channels.values()].filter(Boolean).map(x=>({id:x.id,parentId:x.parentId,position:x.rawPosition,type:T[x.type]}));
    const current=all.find(x=>x.id===c.id);
    const group=siblings(all,current);
    requireThat((c.parentId??null)===input.parentId&&group.some(x=>x.id===other.id)&&c.rawPosition===input.position&&other.rawPosition===input.neighborPosition&&c.rawPosition!==other.rawPosition,409);
    await access.parent(input.parentId);
    await c.setPosition(other.rawPosition,{reason});
    return 'Przeciągnięto kanał';
  }
  exact(input, ['action', 'channel', 'neighbor', 'position', 'neighborPosition', 'parentId', 'direction']);
  requireThat(
    input.action === 'reorder' &&
      snowflake(input.channel) &&
      snowflake(input.neighbor) &&
      (input.direction === 1 || input.direction === -1)
  );
  const channels = await guild.channels.fetch();
  const channel = access.check(channels.get(input.channel)),
    other = access.check(channels.get(input.neighbor));
  const all = [...channels.values()].filter(Boolean).map((c) => ({
    id: c.id,
    parentId: c.parentId,
    position: c.rawPosition,
    type: T[c.type],
  }));
  const current = all.find((c) => c.id === channel.id);
  const group = siblings(all, current);
  const adjacent = group[group.indexOf(current) + input.direction];
  requireThat(
    (channel.parentId ?? null) === input.parentId &&
      adjacent?.id === other.id &&
      channel.rawPosition === input.position &&
      other.rawPosition === input.neighborPosition,
    409
  );
  await access.parent(input.parentId);
  requireThat(input.position !== input.neighborPosition, 409);
  await guild.channels.setPositions([
    { channel: channel.id, position: other.rawPosition },
    { channel: other.id, position: channel.rawPosition },
  ]);
  return channel.type === T.GuildCategory ? 'Zmieniono kolejność kategorii' : 'Zmieniono kolejność kanałów';
}
