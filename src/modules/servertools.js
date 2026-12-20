import {ChannelType as T,PermissionFlagsBits as P} from 'discord.js';
import {exact,requireThat,snowflake} from '../policy.js';
import {editableRole} from '../management.js';
import {safeFlags} from './permissions.js';
export async function action({guild,input,actor,member,me,roles,access,store}) {
  const config=store.get(guild.id,'servertools','config')||{};
  if(input.action==='voice') {
    exact(input,['action','trigger']);
    requireThat(input.trigger===null||snowflake(input.trigger));
    if(input.trigger!==null){
      access.scope(P.ManageChannels);const c=await access.get(input.trigger,P.MoveMembers);
      requireThat(c.type===T.GuildVoice&&c.permissionsFor(me)?.has([P.ManageChannels,P.ManageRoles,P.Connect]),403);
      await access.parent(c.parentId??null);
    }
    config.voice=input.trigger;
  } else if(input.action==='selfroles'){
    exact(input,['action','roles']);
    requireThat(Array.isArray(input.roles)&&input.roles.length<=20&&input.roles.every(snowflake)&&new Set(input.roles).size===input.roles.length);
    access.scope(P.ManageRoles);
    for(const id of input.roles){
      const r=roles.get(id);
      requireThat([member,me].every(m=>editableRole(r,guild,m))&&r.permissions.toArray().every(p=>safeFlags.includes(p)),403);
    }
    config.selfroles=input.roles;
  } else if(input.action==='welcome') {
    exact(input,['action','channel','content']);
    requireThat(input.channel===null||snowflake(input.channel));
    requireThat(typeof input.content==='string'&&input.content.length<=1000);
    if(input.channel!==null){
      requireThat(process.env.MALINA_ENABLE_MEMBER_INTENT==='1',409);
      requireThat(input.content.trim());
      const c=await access.get(input.channel,P.SendMessages);requireThat(c.type===T.GuildText,403);
    }
    config.welcome=input.channel===null?null:{channel:input.channel,content:input.content.trim(),actor};
  } else if(input.action==='tickets') {
    exact(input,['action','category']);
    requireThat(input.category===null||snowflake(input.category));
    if(input.category!==null){
      access.scope(P.ManageChannels);await access.parent(input.category);
      const c=await access.get(input.category,P.ManageChannels);
      requireThat(c.permissionsFor(me)?.has(P.ManageRoles),403);
    }
    config.tickets=input.category;
  } else requireThat(false);
  store.put(guild.id,'servertools','config',config);
  return 'Zmieniono narzędzia społeczności';
}
