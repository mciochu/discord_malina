import {PermissionFlagsBits as P,ChannelType as T} from 'discord.js';
import {administrator} from './operations.js';
import {guard} from './management.js';
const days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const dangerous=[P.Administrator,P.ManageRoles,P.ManageGuild,P.ManageChannels,P.ManageWebhooks];
const running=new Set();
export function weeklyKey(rule,now){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:rule.timezone,weekday:'short',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(now)).map(p=>[p.type,p.value]));
  return days.indexOf(parts.weekday)===rule.day&&+parts.hour===rule.hour&&+parts.minute===rule.minute?parts.year+'-'+parts.month+'-'+parts.day:null;
}
export function riskIncreased(before,after){
  return dangerous.some(p=>!before.permissions.has(p,false)&&after.permissions.has(p,false));
}
export async function runRules(client,host,store,guildId,event,detail='',now=Date.now()){
  const g=client.guilds.cache.get(guildId);
  if(!g?.available||!host.configured(guildId).some(m=>m.id==='rules'&&m.enabled))return;
  for(const entry of store.list(guildId,'rules',20)){
    const r=entry.data;if(r.trigger!==event)continue;
    const key=guildId+':'+entry.key;
    if(running.has(key))continue;
    const occurrence=event==='weekly'?weeklyKey(r,now):String(Math.floor(now/60000));
    if(!occurrence||r.last===occurrence||(event!=='weekly'&&now-r.lastAt<60000))continue;
    running.add(key);
    try{
      // Claim before external send: at most once per occurrence; no duplicate alerts after a crash.
      store.put(guildId,'rules',entry.key,{...r,last:occurrence,lastAt:now},20);
      const admin=await administrator(g,r.actor);
      if(r.channel){
        const me=await g.members.fetchMe({force:true});
        const c=await guard(g,admin,me).get(r.channel,P.SendMessages);
        if(![T.GuildText,T.GuildAnnouncement].includes(c.type))throw Error('Channel type');
        await c.send({content:r.content.replaceAll('{detail}',detail).slice(0,2000),allowedMentions:{parse:[]},flags:4});
      }
      store.record(guildId,r.actor,'Reguła • wykonano',r.name);
    }catch{store.record(guildId,r.actor,'Reguła • odrzucono lub nie potwierdzono',r.name);}
    finally{running.delete(key);}
  }
}
