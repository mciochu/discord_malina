import {ChannelType as T,PermissionFlagsBits as P} from 'discord.js';
import {exact,requireThat} from '../policy.js';
import {templates} from '../templates.js';
import {randomUUID} from 'node:crypto';
export async function action({guild,input,actor,access,store,host}) {
  exact(input,['action','template']);
  requireThat(['queue','apply'].includes(input.action)&&Object.hasOwn(templates,input.template));
  requireThat(host.configured(guild.id).some(m=>m.id==='structure'&&m.enabled),403);
  access.scope(P.ManageChannels);
  const t=templates[input.template],current=await guild.channels.fetch();
  const names=new Set([...current.values()].filter(c=>c?.type===T.GuildCategory).map(c=>c.name.toLowerCase()));
  requireThat(t.groups.every(g=>!names.has(g.name.toLowerCase())),409);
  if(input.action==='queue'){
    const id=randomUUID();store.enqueue(id,guild.id,actor,Date.now()+15000,{kind:'action',op:'templates',input:{action:'apply',template:input.template}});
    return {label:'Zaplanowano utworzenie szablonu',created:id};
  }
  for(const group of t.groups){
    const c=await guild.channels.create({name:group.name,type:T.GuildCategory,reason:'Malina • szablon '+actor});
    store.record(guild.id,actor,'Szablon • utworzono kategorię',c.id);
    for(const [type,name] of group.channels){
      const ch=await guild.channels.create({name,type:T[type],parent:c.id,reason:'Malina • szablon '+actor});
      store.record(guild.id,actor,'Szablon • utworzono kanał',ch.id);
    }
  }
  return 'Utworzono szablon '+t.name;
}
