import {randomUUID} from 'node:crypto';
import {PermissionFlagsBits as P,ChannelType as T} from 'discord.js';
import {exact,requireThat,snowflake} from '../policy.js';
export const triggers=['weekly','role-risk','member-join','backup-ok','backup-failed'];
export async function action({guild,input,actor,access,store}){
  if(input.action==='delete'){
    exact(input,['action','id']);
    requireThat(typeof input.id==='string'&&store.remove(guild.id,'rules',input.id),404);
    return 'Usunięto regułę';
  }
  exact(input,['action','name','trigger','day','hour','minute','timezone','channel','content']);
  requireThat(input.action==='create'&&typeof input.name==='string'&&input.name.trim()&&input.name.length<=60&&triggers.includes(input.trigger));
  requireThat(Number.isInteger(input.day)&&input.day>=0&&input.day<=6&&Number.isInteger(input.hour)&&input.hour>=0&&input.hour<=23&&Number.isInteger(input.minute)&&input.minute>=0&&input.minute<=59&&['UTC','Europe/Warsaw'].includes(input.timezone));
  requireThat(input.channel===null||snowflake(input.channel));
  requireThat(typeof input.content==='string'&&input.content.trim()&&input.content.length<=1000);
  if(input.trigger==='member-join')requireThat(process.env.MALINA_ENABLE_MEMBER_INTENT==='1',409);
  if(input.channel!==null){const c=await access.get(input.channel,P.SendMessages);requireThat(c.type===T.GuildText||c.type===T.GuildAnnouncement,403);}
  const id=randomUUID();store.put(guild.id,'rules',id,{...input,actor,last:null,lastAt:0},20);
  return {label:'Utworzono regułę',created:id};
}
