import {randomUUID} from 'node:crypto';
import {PermissionFlagsBits as P} from 'discord.js';
import {exact,requireThat,snowflake} from '../policy.js';
import {editableRole} from '../management.js';
import {safeFlags} from './permissions.js';
export async function action({guild,input,actor,member,me,roles,access,store}) {
  exact(input,input.action==='temporary'?['action','member','role','minutes']:['action','member','role']);
  requireThat(['add','remove','temporary'].includes(input.action)&&snowflake(input.member)&&snowflake(input.role));
  access.scope(P.ManageRoles);
  const r=roles.get(input.role);
  requireThat([member,me].every(m=>editableRole(r,guild,m))&&r.permissions.toArray().every(p=>safeFlags.includes(p)),403);
  const target=await guild.members.fetch({user:input.member,force:true}).catch(()=>null);
  requireThat(target&&!target.user.bot&&target.id!==actor&&target.id!==guild.ownerId&&target.manageable,403);
  requireThat(member.id===guild.ownerId||member.roles.highest.comparePositionTo(target.roles.highest)>0,403);
  requireThat(target.roles.cache.has(r.id)===(input.action==='remove'),409);
  if(input.action==='temporary'){
    requireThat(Number.isInteger(input.minutes)&&input.minutes>=1&&input.minutes<=43200);
    // Persist expiry before granting; uncertain delivery still receives a removal attempt.
    const id=randomUUID();store.enqueue(id,guild.id,actor,Date.now()+input.minutes*60000,{kind:'temporaryRole',member:target.id,role:r.id});
    await target.roles.add(r,'Malina • rola tymczasowa '+actor);
    return {label:'Nadano rolę tymczasową',created:id};
  }
  await target.roles[input.action](r,'Malina • '+actor);
  return input.action==='add'?'Nadano zwykłą rolę':'Odebrano zwykłą rolę';
}
