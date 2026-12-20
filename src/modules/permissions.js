import {PermissionFlagsBits as P} from 'discord.js';
import {exact,requireThat,snowflake} from '../policy.js';
import {editableRole} from '../management.js';
// Deliberately excludes administrative, moderation, webhook and mention-all permissions.
export const safeFlags = ['ViewChannel','SendMessages','ReadMessageHistory','AddReactions','AttachFiles','EmbedLinks','Connect','Speak','UseVAD','Stream','UseApplicationCommands','SendMessagesInThreads'];
const validFlag = k=>safeFlags.includes(k);
export async function action({guild,input,actor,member,me,roles,access}) {
  access.scope(P.ManageRoles);
  if(input.action==='role') {
    exact(input,['action','role','previous','changes']);
    requireThat(snowflake(input.role));
    const r=roles.get(input.role);
    requireThat([member,me].every(m=>editableRole(r,guild,m)),403);
    const keys=Object.keys(input.changes||{});
    requireThat(keys.length&&keys.every(validFlag));
    exact(input.previous,keys);exact(input.changes,keys);
    let next=r.permissions.bitfield;
    for(const k of keys) {
      requireThat(typeof input.changes[k]==='boolean'&&typeof input.previous[k]==='boolean'&&input.changes[k]!==input.previous[k]);
      requireThat(r.permissions.has(P[k],false)===input.previous[k],409);
      requireThat(!input.changes[k]||[member,me].every(m=>m.permissions.has(P[k])),403);
      next=input.changes[k]?next|P[k]:next&~P[k];
    }
    await r.setPermissions(next,'Malina • '+actor);
    return 'Zmieniono zwykłe uprawnienia roli';
  }
  exact(input,['action','role','channel','previous','changes']);
  requireThat(input.action==='channel'&&snowflake(input.role));
  const r=roles.get(input.role);
  requireThat([member,me].every(m=>editableRole(r,guild,m)),403);
  const c=await access.get(input.channel,P.ManageChannels);
  requireThat(c.permissionsFor(me)?.has(P.ManageRoles),403);
  const keys=Object.keys(input.changes||{});
  requireThat(keys.length&&keys.every(validFlag));
  exact(input.previous,keys);exact(input.changes,keys);
  const previous=c.permissionOverwrites.cache.get(r.id);
  const opts={};
  for(const k of keys) {
    const current=previous?.allow.has(P[k],false)?'allow':previous?.deny.has(P[k],false)?'deny':'inherit';
    requireThat(current===input.previous[k],409);
    requireThat(['allow','deny','inherit'].includes(input.changes[k])&&input.changes[k]!==current);
    requireThat(input.changes[k]!=='allow'||[member,me].every(m=>c.permissionsFor(m)?.has(P[k])),403);
    opts[k]=input.changes[k]==='inherit'?null:input.changes[k]==='allow';
  }
  await c.permissionOverwrites.edit(r,opts,{reason:'Malina • '+actor});
  return 'Zmieniono nadpisania uprawnień kanału';
}
