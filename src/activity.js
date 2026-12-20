import {ApplicationCommandOptionType as O,MessageFlags,PermissionFlagsBits as P,ChannelType as T} from 'discord.js';
import {exact,requireThat,snowflake,Expiring} from './policy.js';
import {administrator} from './operations.js';
import {guard} from './management.js';
import {checkRole} from './onboarding.js';
import {randomInt,randomUUID} from 'node:crypto';
const limits=new Expiring(10000),registered=new Set(),joinBursts=new Expiring(2000),starLocks=new Set();
export const defaults=()=>({
  xp:{enabled:false,channel:null,amount:10,cooldown:60,ignore:[],rewards:[]},
  logs:{channel:null,messageChannel:null,voiceChannel:null,memberChannel:null,events:['join','leave','role','channel','ban','unban','raid','message-edit','message-delete','voice','member-role'],raidCount:5,raidSeconds:60},
  responses:{enabled:false,items:[]},
  star:{channel:null,sources:[],threshold:3},
  giveaways:{channel:null}
});
export const draft=(s,g)=>({...defaults(),...(s.get(g,'activity','draft')||{})});
export const active=(s,g)=>s.get(g,'activity','active');
export const enabled=(h,g)=>h.configured(g).some(m=>m.id==='activity'&&m.enabled);
const nullable=x=>x===null||snowflake(x),n=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max,txt=(x,max)=>typeof x==='string'&&x.trim()&&x.length<=max;
export function validate(section,v){
  if(section==='xp'){
    exact(v,['enabled','channel','amount','cooldown','ignore','rewards']);
    requireThat(typeof v.enabled==='boolean'&&nullable(v.channel)&&n(v.amount,1,100)&&n(v.cooldown,30,3600)&&Array.isArray(v.ignore)&&v.ignore.length<=100&&v.ignore.every(snowflake)&&Array.isArray(v.rewards)&&v.rewards.length<=20);
    const levels=new Set(),roles=new Set();
    for(const r of v.rewards){exact(r,['level','role']);requireThat(n(r.level,1,100)&&snowflake(r.role)&&!levels.has(r.level)&&!roles.has(r.role));levels.add(r.level);roles.add(r.role);}
  }else if(section==='logs'){
    exact(v,['channel','messageChannel','voiceChannel','memberChannel','events','raidCount','raidSeconds']);requireThat([v.channel,v.messageChannel,v.voiceChannel,v.memberChannel].every(nullable)&&Array.isArray(v.events)&&v.events.length<=11&&v.events.every(e=>['join','leave','role','channel','ban','unban','raid','message-edit','message-delete','voice','member-role'].includes(e))&&n(v.raidCount,3,100)&&n(v.raidSeconds,15,300));
  }else if(section==='responses'){
    exact(v,['enabled','items']);requireThat(typeof v.enabled==='boolean'&&Array.isArray(v.items)&&v.items.length<=40);
    const seen=new Set();for(const x of v.items){exact(x,['trigger','reply','channel']);requireThat(txt(x.trigger,80)&&txt(x.reply,1500)&&nullable(x.channel)&&!seen.has(x.trigger.trim().toLowerCase()));seen.add(x.trigger.trim().toLowerCase());}
  }else if(section==='star'){
    exact(v,['channel','sources','threshold']);requireThat(nullable(v.channel)&&Array.isArray(v.sources)&&v.sources.length<=50&&v.sources.every(snowflake)&&n(v.threshold,2,20)&&!v.sources.includes(v.channel));
  }else if(section==='giveaways'){
    exact(v,['channel']);requireThat(nullable(v.channel));
  }else requireThat(false);
}
export function level(xp){return Math.floor(Math.sqrt(Math.max(0,xp)/100));}
export function award(s,g,u,c,cfg,now=Date.now()){
  if(!cfg.enabled||cfg.ignore.includes(c))return null;
  const old=s.get(g,'activity-users',u)||{xp:0,last:0,ranking:false,optout:false};
  if(old.optout||now-old.last<cfg.cooldown*1000)return null;
  const next={...old,xp:Math.min(10000000,old.xp+cfg.amount),last:now};
  s.put(g,'activity-users',u,next,10000);
  return {before:level(old.xp),after:level(next.xp),xp:next.xp};
}
export function userSettings(s,g,u,setting){
  const old=s.get(g,'activity-users',u)||{xp:0,last:0,ranking:false,optout:false};
  if(setting==='usun'){s.put(g,'activity-users',u,{xp:0,last:0,ranking:false,optout:true},10000);return 'Usunięto XP i wyłączono dalsze naliczanie.';}
  if(setting==='wlacz'){s.put(g,'activity-users',u,{...old,optout:false},10000);return 'Włączono naliczanie XP.';}
  if(setting==='ranking-tak'||setting==='ranking-nie'){s.put(g,'activity-users',u,{...old,ranking:setting==='ranking-tak'},10000);return 'Zmieniono widoczność w rankingu.';}
  return 'Poziom '+level(old.xp)+' • '+old.xp+' XP'+(old.optout?' • naliczanie wyłączone':'');
}
async function auth(g,a){const actor=await administrator(g,a.actor),me=await g.members.fetchMe({force:true});return {actor,me,access:guard(g,actor,me)};}
async function dest(g,id,a,priv=false){
  const {me,access}=await auth(g,a),c=await access.get(id,P.SendMessages);
  requireThat([T.GuildText,T.GuildAnnouncement].includes(c.type),403);
  if(priv)requireThat(!c.permissionsFor(g.roles.everyone)?.has(P.ViewChannel),403);
  return {c,me,access};
}
export async function validateLive(g,c,member,me){
  for(const [k,v] of Object.entries(c))validate(k,v);
  const a=guard(g,member,me),channels=await g.channels.fetch(),roles=await g.roles.fetch();
  for(const k of ['xp','logs','star','giveaways']){
    if(!c[k].channel)continue;
    const ch=await a.get(c[k].channel,P.SendMessages);requireThat([T.GuildText,T.GuildAnnouncement].includes(ch.type),403);
    if(k==='logs')requireThat(!ch.permissionsFor(g.roles.everyone)?.has(P.ViewChannel),403);
  }
  for(const id of [c.logs.messageChannel,c.logs.voiceChannel,c.logs.memberChannel].filter(Boolean)){const ch=await a.get(id,P.SendMessages);requireThat(ch.type===T.GuildText&&!ch.permissionsFor(g.roles.everyone)?.has(P.ViewChannel),403);}
  for(const id of c.star.sources){const ch=await a.get(id,P.ViewChannel);requireThat(ch.permissionsFor(g.roles.everyone)?.has(P.ViewChannel),403);}
  for(const r of c.xp.rewards){const role=roles.get(r.role);checkRole(role,g,member,channels);checkRole(role,g,me,channels);}
  if(c.xp.rewards.length)a.scope(P.ManageRoles);
  if(c.xp.enabled||c.responses.enabled||c.star.channel||c.logs.messageChannel)requireThat(process.env.MALINA_ENABLE_MESSAGE_EVENTS==='1',409);
  if(c.responses.enabled)requireThat(process.env.MALINA_ENABLE_MESSAGE_CONTENT==='1',409);
  for(const r of c.responses.items)if(r.channel)await a.get(r.channel,P.SendMessages);
}
export async function onMessage(m,h,s){
  if(!m.guild||m.author.bot||m.webhookId||!enabled(h,m.guild.id)||m.system||m.member?.pending)return;
  const g=m.guild,id=g.id,a=active(s,id);if(!a)return;
  const cfg=a.config,now=Date.now(),result=award(s,id,m.author.id,m.channelId,cfg.xp,now);
  if(result&&result.after>result.before){
    if(cfg.xp.channel){const {c}=await dest(g,cfg.xp.channel,a);await c.send({content:'✨ '+m.author.displayName+' osiąga poziom '+result.after+'!',allowedMentions:{parse:[]},flags:4}).catch(()=>{});}
    if(cfg.xp.rewards.length){
      const {actor,me}=await auth(g,a),channels=await g.channels.fetch(),member=await g.members.fetch({user:m.author.id,force:true});
      const verify=s.get(id,'onboarding','active')?.config.verify.role;
      if(member.manageable&&!member.pending&&(!verify||member.roles.cache.has(verify)))for(const reward of cfg.xp.rewards.filter(r=>r.level<=result.after&&r.role!==verify)){
        const role=await g.roles.fetch(reward.role,{force:true});checkRole(role,g,actor,channels);checkRole(role,g,me,channels);
        if(!member.roles.cache.has(role.id))await member.roles.add(role,'Malina • nagroda poziomu');
      }
    }
  }
  if(cfg.responses.enabled&&typeof m.content==='string'&&m.content.length<=80){
    const r=cfg.responses.items.find(x=>(!x.channel||x.channel===m.channelId)&&m.content.trim().toLowerCase()===x.trigger.trim().toLowerCase());
    if(r){limits.hit('response:'+id+':'+m.author.id,3);const {access}=await auth(g,a);const c=await access.get(m.channelId,P.SendMessages);await c.send({content:r.reply,allowedMentions:{parse:[]},flags:4});}
  }
}
export async function logEvent(g,h,s,event,now=Date.now(),meta={}){
  if(!g?.available||!enabled(h,g.id))return;
  const a=active(s,g.id),cfg=a?.config.logs;if(!cfg)return;
  const target=event.startsWith('message-')?cfg.messageChannel||cfg.channel:event==='voice'?cfg.voiceChannel||cfg.channel:['join','leave','member-role','ban','unban'].includes(event)?cfg.memberChannel||cfg.channel:cfg.channel;
  if(!target)return;
  let raid=false;
  if(event==='join'){
    let x=joinBursts.get(g.id);if(!x)joinBursts.set(g.id,x={n:0,alert:false},cfg.raidSeconds*1000);
    x.n++;if(x.n>=cfg.raidCount&&!x.alert){x.alert=true;raid=true;}
  }
  if(!cfg.events.includes(event)&&!(raid&&cfg.events.includes('raid')))return;
  // Metadata only; no message content or private channel names. IDs are sent only to a private moderator channel.
  limits.hit('log:'+g.id,20);
  const {c}=await dest(g,target,a,true);
  const names={join:'Nowy członek dołączył',leave:'Członek opuścił serwer',role:'Zmiana roli',channel:'Zmiana kanału',ban:'Nałożono ban',unban:'Zdjęto ban','message-edit':'Edytowano wiadomość','message-delete':'Usunięto wiadomość',voice:'Zmiana połączenia głosowego','member-role':'Zmieniono role członka'};
  const parts=[];if(cfg.events.includes(event))parts.push(names[event]||event);
  if(raid&&cfg.events.includes('raid'))parts.push('⚠️ Możliwy raid: co najmniej '+cfg.raidCount+' dołączeń w '+cfg.raidSeconds+' s. Sprawdź sytuację ręcznie.');
  const fields=[['member','Użytkownik'],['channel','Kanał'],['message','Wiadomość'],['role','Rola'],['from','Z kanału'],['to','Do kanału']].filter(([k])=>snowflake(meta[k])).map(([k,label])=>label+': '+meta[k]);
  await c.send({content:[...parts,...fields].join('\n'),allowedMentions:{parse:[]},flags:4});
}
export async function onStar(reaction,user,h,s){
  if(user.bot||reaction.emoji.name!=='⭐')return;
  const guild=reaction.message.guild,initial=guild&&active(s,guild.id)?.config.star;
  if(!guild||!enabled(h,guild.id)||!initial?.channel||!initial.sources.includes(reaction.message.channelId))return;
  if(reaction.partial)await reaction.fetch();
  const m=reaction.message;if(m.partial)await m.fetch();
  const g=m.guild,id=g?.id;if(!id||!enabled(h,id)||reaction.emoji.name!=='⭐')return;
  const a=active(s,id),cfg=a?.config.star;
  if(!cfg?.channel||!cfg.sources.includes(m.channelId)||m.author?.bot||reaction.count<cfg.threshold)return;
  const key=id+':'+m.id;if(starLocks.has(key)||s.get(id,'activity-star',m.id))return;starLocks.add(key);
  try{
    const {c}=await dest(g,cfg.channel,a);
    const source=await g.channels.fetch(m.channelId,{force:true});
    requireThat(source?.permissionsFor(g.roles.everyone)?.has(P.ViewChannel)&&c.permissionsFor(g.roles.everyone)?.has(P.ViewChannel),403);
    const users=await reaction.users.fetch({limit:Math.min(100,cfg.threshold+10)});
    if(users.filter(u=>!u.bot&&u.id!==m.author.id).size<cfg.threshold)return;
    const sent=await c.send({content:'⭐ Wyróżniona wiadomość: https://discord.com/channels/'+id+'/'+m.channelId+'/'+m.id,allowedMentions:{parse:[]},flags:4});
    s.put(id,'activity-star',m.id,{message:sent.id},5000);
  }finally{starLocks.delete(key);}
}
const command={name:'poziomy',description:'Malina • poziomy, ranking i prywatność',options:[{type:O.String,name:'akcja',description:'Wybierz działanie',required:true,choices:['poziom','ranking','ranking-tak','ranking-nie','usun','wlacz','konkursy','dolacz','wycofaj'].map(value=>({name:value,value}))},{type:O.String,name:'tekst',description:'Id konkursu',maxLength:40}]};
export async function registerActivity(g,commands){
  const old=commands.find(c=>c.name===command.name);
  if(!old){const c=await g.commands.create(command);registered.add(c.id);}
  else if(old.description===command.description)registered.add(old.id);
}
export function joinGiveaway(s,g,u,id,join,now=Date.now()){
  const x=s.get(g,'activity-giveaways',id);requireThat(x&&x.state==='open'&&x.ends>now,409);
  if(join){requireThat(Object.hasOwn(x.entries,u)||Object.keys(x.entries).length<5000,409);x.entries[u]=true;}
  else delete x.entries[u];
  s.put(g,'activity-giveaways',id,x,100);return join?'Zapisano udział.':'Wycofano udział.';
}
export function drawGiveaway(s,g,id,now=Date.now(),pick=randomInt){
  const x=s.get(g,'activity-giveaways',id);requireThat(x&&x.state==='open'&&x.ends<=now,409);
  const pool=Object.keys(x.entries),winners=[];
  while(pool.length&&winners.length<x.winnerCount)winners.push(pool.splice(pick(pool.length),1)[0]);
  x.state='closed';x.winners=winners;x.participants=Object.keys(x.entries).length;delete x.entries;
  s.put(g,'activity-giveaways',id,x,100);return x;
}
export async function handleActivity(i,h,s){
  if(!registered.has(i.commandId))return;
  try{
    limits.hit(i.guildId+':'+i.user.id,8);
    const g=i.guildId,u=i.user.id,action=i.options.getString('akcja',true),arg=i.options.getString('tekst')||'';
    requireThat(action==='usun'||enabled(h,g)&&active(s,g),403);
    let result;
    if(action==='ranking')result=s.activityRanking(g).map((x,n)=>(n+1)+'. <@'+x.key+'> • lvl '+level(x.xp)).join('\n')||'Ranking dobrowolny. Włącz: ranking-tak.';
    else if(action==='konkursy')result=s.list(g,'activity-giveaways',100).filter(x=>x.data.state==='open'&&x.data.ends>Date.now()).slice(0,10).map(x=>x.key+' • '+x.data.prize).join('\n')||'Brak konkursów.';
    else if(['dolacz','wycofaj'].includes(action))result=joinGiveaway(s,g,u,arg,action==='dolacz');
    else result=userSettings(s,g,u,action);
    await i.reply({content:result.slice(0,1900),flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}});
  }catch{await i.reply({content:'Funkcja niedostępna lub błędna akcja.',flags:MessageFlags.Ephemeral}).catch(()=>{});}
}
