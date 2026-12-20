import {randomUUID} from 'node:crypto';
import {ActionRowBuilder,ButtonBuilder,ButtonStyle,MessageFlags,PermissionFlagsBits as P,ChannelType as T} from 'discord.js';
import {exact,requireThat,snowflake,Expiring} from './policy.js';
import {editableRole,guard} from './management.js';
import {administrator} from './operations.js';
const ordinary=['CreateInstantInvite','AddReactions','Stream','ViewChannel','SendMessages','EmbedLinks','AttachFiles','ReadMessageHistory','UseExternalEmojis','Connect','Speak','UseVAD','ChangeNickname','UseApplicationCommands','RequestToSpeak','CreatePublicThreads','CreatePrivateThreads','UseExternalStickers','SendMessagesInThreads','UseEmbeddedActivities','UseSoundboard','UseExternalSounds','SendVoiceMessages','SendPolls','UseExternalApps'];
const mask=ordinary.reduce((m,p)=>m|(P[p]||0n),0n);
const limits=new Expiring(5000),locks=new Set();
export const defaults=()=>({greeting:{channel:null,text:'Witaj, {user}! Jesteś naszym {count}. członkiem. ✨',title:'Witaj na serwerze!',color:0xc92848,embed:true,image:null,avatar:true,footer:''},farewell:{channel:null,text:'{user} opuścił(a) serwer.',title:'Do zobaczenia!',color:0xc92848,embed:false,image:null,avatar:false,footer:''},boost:{channel:null,text:'Dziękujemy za wsparcie, {user}!',title:'Nowy boost!',color:0xc92848,embed:true,image:null,avatar:true,footer:''},verify:{channel:null,title:'Weryfikacja',text:'Przeczytaj regulamin i zaakceptuj go, aby uzyskać dostęp.',role:null,remove:null,label:'Akceptuję regulamin',minAge:0,method:'button',emoji:'✅'},roles:{channel:null,title:'Wybierz swoje role',text:'Kliknij, aby nadać lub odebrać rolę.',items:[]},joinRole:null});
const nullable=x=>x===null||snowflake(x);
const text=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
export const emojiOK=x=>snowflake(x)||typeof x==='string'&&['✅','☑️','👍','⭐','💜','✨'].includes(x);
export function imageAllowed(x){if(typeof x!=='string'||x.length>1000)return false;try{const u=new URL(x);return u.protocol==='https:'&&['cdn.discordapp.com','media.discordapp.net'].includes(u.hostname)&&!u.username&&!u.password&&!u.port;}catch{return false;}}
export function validateSection(section,value){
  if(['greeting','farewell','boost'].includes(section)){
    exact(value,['channel','text','title','color','embed','image','avatar','footer']);
    requireThat(nullable(value.channel)&&text(value.text,1500)&&text(value.title,100)&&Number.isInteger(value.color)&&value.color>=0&&value.color<=0xffffff&&typeof value.embed==='boolean'&&typeof value.avatar==='boolean'&&typeof value.footer==='string'&&value.footer.length<=200&&(value.image===null||imageAllowed(value.image)));
  }else if(section==='verify'){
    exact(value,['channel','title','text','role','remove','label','minAge','method','emoji']);
    requireThat(nullable(value.channel)&&nullable(value.role)&&nullable(value.remove)&&(!value.role||value.role!==value.remove)&&text(value.title,100)&&text(value.text,1500)&&text(value.label,80)&&Number.isInteger(value.minAge)&&value.minAge>=0&&value.minAge<=365&&['button','reaction'].includes(value.method)&&emojiOK(value.emoji));
  }else if(section==='roles'){
    exact(value,['channel','title','text','items']);
    requireThat(nullable(value.channel)&&text(value.title,100)&&text(value.text,1500)&&Array.isArray(value.items)&&value.items.length<=20);
    const ids=new Set();
    for(const i of value.items){exact(i,['id','label']);requireThat(snowflake(i.id)&&text(i.label,80)&&!ids.has(i.id));ids.add(i.id);}
  }else if(section==='joinRole')requireThat(nullable(value));
  else requireThat(false);
  return value;
}
export function drafts(store,g){return {...defaults(),...(store.get(g,'onboarding','draft')||{})};}
export function current(store,g){return store.get(g,'onboarding','active');}
export function renderTemplate(value,{user,server,count}){
  return value.replace(/\{(user|server|count)\}/g,(_,k)=>String({user,server,count}[k]??'')).slice(0,2000);
}
export function greetingPayload(cfg,values){
  const content=renderTemplate(cfg.text,values);
  return cfg.embed?{embeds:[{title:renderTemplate(cfg.title,values).slice(0,100),description:content,color:cfg.color,...(cfg.image?{image:{url:cfg.image}}:{}),...(cfg.avatar&&values.avatar?{thumbnail:{url:values.avatar}}:{}),...(cfg.footer?{footer:{text:renderTemplate(cfg.footer,values).slice(0,200)}}:{})}],allowedMentions:{parse:[]}}:{content,allowedMentions:{parse:[]},flags:4};
}
export function checkRole(r,g,who,channels){
  requireThat(editableRole(r,g,who)&&(r.permissions.bitfield&~mask)===0n,403);
  for(const c of channels.values()){
    const over=c?.permissionOverwrites?.cache?.get(r.id);
    requireThat(!over||(over.allow.bitfield&~mask)===0n,403);
  }
  return r;
}
export async function validateLive(g,config,member,me){
  const channels=await g.channels.fetch(),roles=await g.roles.fetch(),access=guard(g,member,me);
  for(const k of ['greeting','farewell','boost','verify','roles']){
    validateSection(k,config[k]);
    if(config[k].channel){
      const c=await access.get(config[k].channel,P.SendMessages);
      requireThat([T.GuildText,T.GuildAnnouncement].includes(c.type),403);
      if(config[k].embed||['verify','roles'].includes(k))await access.get(c.id,P.EmbedLinks);
      if(k==='verify'&&config.verify.method==='reaction'){requireThat(process.env.MALINA_ENABLE_MESSAGE_EVENTS==='1',409);await access.get(c.id,P.AddReactions);await access.get(c.id,P.ReadMessageHistory);if(snowflake(config.verify.emoji)){const emoji=await g.emojis.fetch(config.verify.emoji);requireThat(emoji?.available!==false&&emoji?.guild?.id===g.id,403);}}
    }
  }
  validateSection('joinRole',config.joinRole);
  const ids=[config.joinRole,config.verify.role,config.verify.remove,...config.roles.items.map(x=>x.id)].filter(Boolean);
  if(ids.length)access.scope(P.ManageRoles);
  for(const id of ids){const r=roles.get(id);checkRole(r,g,member,channels);checkRole(r,g,me,channels);}
  requireThat(!config.verify.channel||config.verify.role,400);
  requireThat(!config.roles.channel||config.roles.items.length,400);
  requireThat(!config.verify.role||config.joinRole!==config.verify.role,400);
  requireThat(!config.roles.items.some(x=>x.id===config.verify.role||x.id===config.verify.remove||x.id===config.joinRole),400);
  if(config.joinRole||['greeting','farewell','boost'].some(k=>config[k].channel))requireThat(process.env.MALINA_ENABLE_MEMBER_INTENT==='1',409);
}
export const isEnabled=(host,id)=>host.configured(id).some(x=>x.id==='onboarding'&&x.enabled);
export async function panelPayload(config,kind,nonce){
  const cfg=config[kind],buttons=kind==='verify'?(cfg.method==='reaction'?[]:[{id:'accept',label:cfg.label}]):cfg.items;
  const components=[];
  for(let n=0;n<buttons.length;n+=5)components.push(new ActionRowBuilder().addComponents(buttons.slice(n,n+5).map(x=>new ButtonBuilder().setCustomId('malina-onboard:'+nonce+':'+x.id).setLabel(x.label).setStyle(kind==='verify'?ButtonStyle.Success:ButtonStyle.Secondary))));
  return {embeds:[{title:cfg.title,description:cfg.text,color:0xc92848}],components,allowedMentions:{parse:[]}};
}
export async function memberEvent(kind,member,host,store){
  const g=member.guild,id=g.id;
  if(member.user.bot||!isEnabled(host,id))return;
  const active=current(store,id);if(!active)return;
  const cfg=active.config[kind];
  if(!cfg?.channel&&!(kind==='greeting'&&active.config.joinRole))return;
  const actor=await administrator(g,active.actor),me=await g.members.fetchMe({force:true}),access=guard(g,actor,me);
  if(kind==='greeting'&&active.config.joinRole&&!member.pending&&!member.roles.cache.has(active.config.verify.role)){
    const r=await g.roles.fetch(active.config.joinRole,{force:true}),channels=await g.channels.fetch();
    checkRole(r,g,actor,channels);checkRole(r,g,me,channels);requireThat(member.manageable,403);
    await member.roles.add(r,'Malina • rola startowa');
  }
  if(cfg.channel){
    const c=await access.get(cfg.channel,P.SendMessages);
    if(cfg.embed)await access.get(cfg.channel,P.EmbedLinks);
    requireThat([T.GuildText,T.GuildAnnouncement].includes(c.type),403);
    await c.send(greetingPayload(cfg,{user:member.displayName,server:g.name,count:g.memberCount,avatar:member.displayAvatarURL?.()}));
  }
}
export async function screeningComplete(member,host,store){
  const g=member.guild,id=g.id,a=current(store,id);
  if(!isEnabled(host,id)||!a?.config.joinRole||member.pending||member.user.bot||member.roles.cache.has(a.config.verify.role))return;
  const actor=await administrator(g,a.actor),me=await g.members.fetchMe({force:true}),r=await g.roles.fetch(a.config.joinRole,{force:true}),channels=await g.channels.fetch();
  checkRole(r,g,actor,channels);checkRole(r,g,me,channels);requireThat(member.manageable,403);
  if(!member.roles.cache.has(r.id))await member.roles.add(r,'Malina • rola startowa po regulaminie Discorda');
}
async function verifyMember(g,a,member,actor,me,channels,store){
  const cfg=a.config.verify;
  requireThat(!member.user.bot&&!member.pending&&member.manageable&&Date.now()-member.user.createdTimestamp>=cfg.minAge*86400000,403);
  const role=await g.roles.fetch(cfg.role,{force:true});checkRole(role,g,actor,channels);checkRole(role,g,me,channels);
  let remove=null;
  if(cfg.remove&&member.roles.cache.has(cfg.remove)){
    remove=await g.roles.fetch(cfg.remove,{force:true});checkRole(remove,g,actor,channels);checkRole(remove,g,me,channels);
  }
  if(!member.roles.cache.has(role.id))await member.roles.add(role,'Malina • weryfikacja');
  if(remove)await member.roles.remove(remove,'Malina • weryfikacja');
  store.record(g.id,member.id,'Weryfikacja','Zaakceptowano regulamin');
}
export async function handleVerificationReaction(reaction,user,host,store){
  if(user.bot)return;
  const g=reaction.message.guild,id=g?.id;if(!id||!isEnabled(host,id))return;
  const a=current(store,id),cfg=a?.config.verify,panel=a?.panels?.verify;
  if(!panel||cfg.method!=='reaction'||panel.message!==reaction.message.id||cfg.channel!==reaction.message.channelId)return;
  if((reaction.emoji.id||reaction.emoji.name)!==cfg.emoji)return;
  const key=id+':'+user.id;if(locks.has(key))return;locks.add(key);
  try{
    limits.hit(key,6);
    const actor=await administrator(g,a.actor),me=await g.members.fetchMe({force:true}),member=await g.members.fetch({user:user.id,force:true}),channels=await g.channels.fetch();
    await verifyMember(g,a,member,actor,me,channels,store);
  }finally{locks.delete(key);}
}
export async function handleOnboarding(i,host,store){
  if(!i.isButton()||!i.customId.startsWith('malina-onboard:'))return false;
  const id=i.guildId,u=i.user.id,key=id+':'+u;
  try{
    requireThat(i.inCachedGuild()&&isEnabled(host,id),403);
    limits.hit(key,6);
    await i.deferReply({flags:MessageFlags.Ephemeral});
    const a=current(store,id),[,nonce,choice]=i.customId.split(':');
    requireThat(a&&a.panels,403);
    const kind=choice==='accept'?'verify':'roles',panel=a.panels[kind],cfg=a.config[kind];
    requireThat(panel?.nonce===nonce&&panel.message===i.message.id&&cfg.channel===i.channelId,403);
    requireThat(!locks.has(key),409);locks.add(key);
    try{
      const g=i.guild,actor=await administrator(g,a.actor),me=await g.members.fetchMe({force:true}),member=await g.members.fetch({user:u,force:true});
      requireThat(!member.user.bot&&!member.pending&&member.manageable,403);
      const channels=await g.channels.fetch();
      const roleId=kind==='verify'?cfg.role:cfg.items.find(x=>x.id===choice)?.id;
      requireThat(roleId,403);
      if(kind==='roles'&&a.config.verify.role)requireThat(member.roles.cache.has(a.config.verify.role),403);
      const r=await g.roles.fetch(roleId,{force:true});checkRole(r,g,actor,channels);checkRole(r,g,me,channels);
      if(kind==='verify'){requireThat(cfg.method==='button',403);await verifyMember(g,a,member,actor,me,channels,store);
      }else if(member.roles.cache.has(r.id))await member.roles.remove(r,'Malina • wybór roli');
      else await member.roles.add(r,'Malina • wybór roli');
      await i.editReply(kind==='verify'?'Regulamin zaakceptowany.':'Zaktualizowano rolę.');
    }finally{locks.delete(key);}
  }catch{const content='Operacja niedostępna. Sprawdź weryfikację, hierarchię i uprawnienia.';if(i.deferred)await i.editReply(content).catch(()=>{});else if(!i.replied)await i.reply({content,flags:MessageFlags.Ephemeral}).catch(()=>{});}
  return true;
}
export async function publishPanel(g,kind,store,access){
  const a=current(store,g.id);requireThat(a&&['verify','roles'].includes(kind),409);
  const cfg=a.config[kind];requireThat(cfg.channel,409);
  const c=await access.get(cfg.channel,P.SendMessages);await access.get(cfg.channel,P.EmbedLinks);
  const nonce=randomUUID(),payload=await panelPayload(a.config,kind,nonce);
  requireThat([T.GuildText,T.GuildAnnouncement].includes(c.type),403);
  if(kind==='verify'&&cfg.method==='reaction'){await access.get(cfg.channel,P.AddReactions);await access.get(cfg.channel,P.ReadMessageHistory);}
  const msg=await c.send(payload);
  if(kind==='verify'&&cfg.method==='reaction')await msg.react(cfg.emoji);
  a.panels={...a.panels,[kind]:{nonce,message:msg.id}};store.put(g.id,'onboarding','active',a);
  return msg.id;
}
