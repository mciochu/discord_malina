import { randomUUID } from 'node:crypto';
import { exact, requireThat } from '../policy.js';
import { inspect } from '../inventory.js';
export async function action({guild,input,actor,store,client}) {
  if (input.action==='delete') {
    exact(input,['action','id']);
    requireThat(typeof input.id==='string' && store.remove(guild.id,'snapshots',input.id),404);
    return 'Usunięto kopię struktury';
  }
  exact(input,['action','name']);
  requireThat(input.action==='snapshot' && typeof input.name==='string' && input.name.trim() && input.name.length<=100);
  const snapshot=await inspect(client,guild.id);
  const id=randomUUID();
  store.put(guild.id,'snapshots',id,{name:input.name.trim(),actor,snapshot},20);
  return {label:'Zapisano kopię struktury',created:id};
}
