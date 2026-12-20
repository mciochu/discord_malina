import { randomUUID } from 'node:crypto';
import { ChannelType as T, PermissionFlagsBits as P } from 'discord.js';
import { exact, requireThat } from '../policy.js';
export async function action({guild,input,actor,access,store}) {
  if (input.action==='cancel') {
    exact(input,['action','id']);
    requireThat(typeof input.id==='string' && store.cancel(guild.id,input.id),409);
    return 'Anulowano ogłoszenie';
  }
  exact(input,['action','channel','content','due']);
  requireThat(input.action==='schedule' && typeof input.content==='string' && input.content.trim() && input.content.length<=2000);
  requireThat(Number.isSafeInteger(input.due) && input.due>=Date.now()+15000 && input.due<=Date.now()+90*86400000);
  const channel=await access.get(input.channel,P.SendMessages);
  requireThat([T.GuildText,T.GuildAnnouncement].includes(channel.type),403);
  const id=randomUUID();
  store.enqueue(id,guild.id,actor,input.due,{channel:channel.id,content:input.content.trim()});
  return {label:'Zaplanowano ogłoszenie',created:id};
}
