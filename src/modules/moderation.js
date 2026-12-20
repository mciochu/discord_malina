import { PermissionFlagsBits as P } from 'discord.js';
import { exact, requireThat, snowflake } from '../policy.js';
import {randomUUID} from 'node:crypto';
export async function action({guild,input,actor,member,me,access,store}) {
  exact(input,['action','member','reason','minutes']);
  requireThat(['timeout','untimeout','warn','kick','ban','unban'].includes(input.action) && snowflake(input.member));
  requireThat(typeof input.reason==='string' && input.reason.trim() && input.reason.length<=300);
  requireThat(Number.isInteger(input.minutes) && (input.action==='timeout'?input.minutes>=1&&input.minutes<=40320:input.minutes===0));
  const permission=input.action==='kick'?P.KickMembers:['ban','unban'].includes(input.action)?P.BanMembers:P.ModerateMembers;
  access.scope(permission);
  const reason='Malina • '+actor+' • '+input.reason.trim();
  requireThat(input.member!==actor&&input.member!==me.id&&input.member!==guild.ownerId,403);
  if(input.action==='unban'){
    const ban=await guild.bans.fetch(input.member).catch(()=>null);
    requireThat(ban,404);
    await guild.bans.remove(input.member,reason);return 'Odblokowano użytkownika';
  }
  const target=await guild.members.fetch({user:input.member,force:true}).catch(()=>null);
  requireThat(target && target.id===input.member && !target.user.bot,403);
  requireThat(member.id===guild.ownerId || member.roles.highest.comparePositionTo(target.roles.highest)>0,403);
  if(input.action==='kick'){
    requireThat(target.kickable,403);await target.kick(reason);return 'Wyrzucono użytkownika';
  }
  if(input.action==='ban'){
    requireThat(target.bannable,403);await target.ban({deleteMessageSeconds:0,reason});return 'Zbanowano użytkownika';
  }
  requireThat(target.moderatable,403);
  if(input.action==='warn'){
    const items=store.get(guild.id,'warnings',target.id)||[];
    items.push({id:randomUUID(),actor,reason:input.reason.trim(),time:Date.now()});
    store.put(guild.id,'warnings',target.id,items.slice(-50),5000);
    return 'Zapisano ostrzeżenie';
  }
  await target.timeout(input.action==='untimeout'?null:input.minutes*60000,reason);
  return input.action==='timeout'?'Wyciszono użytkownika':'Zdjęto wyciszenie';
}
