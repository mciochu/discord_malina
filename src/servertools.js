import {ChannelType as T,PermissionFlagsBits as P,ApplicationCommandOptionType as O,MessageFlags} from 'discord.js';
import {Expiring,requireThat} from './policy.js';
import {editableRole,guard} from './management.js';
import {safeFlags} from './modules/permissions.js';
import {administrator} from './operations.js';
const enabled=(host,id)=>host.configured(id).some(m=>m.id==='servertools'&&m.enabled);
const limits=new Expiring(10000), locks=new Set(), registered=new Set();
const commands=[
  {name:'rola',description:'Malina • dobrowolny wybór ról',options:[
    {type:O.String,name:'akcja',description:'Lista, nadaj lub odbierz',required:true,choices:['lista','nadaj','odbierz'].map(value=>({name:value,value}))},
    {type:O.Role,name:'rola',description:'Dozwolona rola',required:false}
  ]},
  {name:'zgloszenie',description:'Malina • prywatne zgłoszenia',options:[
    {type:O.String,name:'akcja',description:'Otwórz lub zamknij zgłoszenie',required:true,choices:['otworz','zamknij'].map(value=>({name:value,value}))}
  ]}
];
export async function registerServerTools(g,existing){
  for(const cmd of commands){
    const old=existing.find(c=>c.name===cmd.name);
    if(!old){const created=await g.commands.create(cmd);registered.add(created.id);}
    else if(old.description===cmd.description)registered.add(old.id);
  }
}
async function liveRole(g,rid,me){
  const r=await g.roles.fetch(rid,{force:true});
  requireThat(editableRole(r,g,me)&&r.permissions.toArray().every(p=>safeFlags.includes(p)),403);
  const allowedMask=safeFlags.reduce((acc,k)=>acc|P[k],0n);
  const channels=await g.channels.fetch();
  for(const c of channels.values()){
    const over=c?.permissionOverwrites?.cache?.get(rid);
    requireThat(!over||(over.allow.bitfield&~allowedMask)===0n,403);
  }
  return r;
}
export async function handleServerTools(i,host,store){
  const id=i.guildId,user=i.user.id,key=id+':'+user;
  try {
    if(!registered.has(i.commandId))return;
    limits.hit(key,5);
    requireThat(enabled(host,id),403);
    await i.deferReply({flags:MessageFlags.Ephemeral});
    const g=i.guild,config=store.get(id,'servertools','config')||{};
    const me=await g.members.fetchMe({force:true});
    const member=await g.members.fetch({user,force:true});
    const action=i.options.getString('akcja',true);
    if(i.commandName==='rola'){
      const ids=config.selfroles||[];
      if(action==='lista')return i.editReply({content:ids.length?ids.map(x=>'<@&'+x+'>').join('\n'):'Nie skonfigurowano ról.',allowedMentions:{parse:[]}});
      const rid=i.options.getRole('rola')?.id;
      const verification=store.get(id,'onboarding','active')?.config.verify.role;
      requireThat(ids.includes(rid)&&['nadaj','odbierz'].includes(action)&&rid!==verification&&(!verification||member.roles.cache.has(verification)),403);
      const r=await liveRole(g,rid,me);
      requireThat(member.manageable,403);
      if(action==='nadaj')await member.roles.add(r,'Malina • samodzielny wybór roli');
      else await member.roles.remove(r,'Malina • samodzielny wybór roli');
      return i.editReply('Zapisano wybór roli.');
    }
    requireThat(i.commandName==='zgloszenie'&&config.tickets,403);
    requireThat(!locks.has(key),409);locks.add(key);
    try {
      const entry=store.get(id,'tickets',user);
      if(action==='otworz'){
        requireThat(!entry,409);
        const parent=await g.channels.fetch(config.tickets,{force:true});
        requireThat(parent?.type===T.GuildCategory&&parent.permissionsFor(me)?.has([P.ManageChannels,P.ManageRoles,P.ViewChannel]),403);
        requireThat(store.list(id,'tickets',100).length<100,409);
        const c=await g.channels.create({name:'ticket-'+user.slice(-8),type:T.GuildText,parent:parent.id,
          permissionOverwrites:[
            {id:g.id,deny:[P.ViewChannel]},
            {id:user,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory]},
            {id:me.id,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory,P.ManageChannels,P.ManageRoles]}
          ],reason:'Malina • zgłoszenie'});
        store.put(id,'tickets',user,{channel:c.id,created:Date.now()},100);
        store.record(id,user,'Otwarto zgłoszenie',c.id);
        return i.editReply({content:'Utworzono prywatny kanał <#'+c.id+'>. Administratorzy Discorda mogą go zobaczyć.',allowedMentions:{parse:[]}});
      }
      requireThat(action==='zamknij'&&entry,404);
      const c=await g.channels.fetch(entry.channel,{force:true}).catch(()=>null);
      if(c){
        requireThat(c.type===T.GuildText&&c.guildId===id&&c.permissionsFor(me)?.has(P.ManageRoles),403);
        await c.permissionOverwrites.edit(user,{ViewChannel:false,SendMessages:false},{reason:'Malina • zamknięcie zgłoszenia'});
        await c.setName('zamkniete-'+user.slice(-8),'Malina • archiwum');
      }
      store.remove(id,'tickets',user);store.record(id,user,'Zamknięto zgłoszenie',entry.channel);
      return i.editReply('Zgłoszenie zamknięte. Administrator zachowuje kanał do ręcznej archiwizacji.');
    }finally{locks.delete(key);}
  } catch {
    const content='Operacja niedostępna. Sprawdź konfigurację i uprawnienia Maliny.';
    if(i.deferred)await i.editReply(content).catch(()=>{});
    else if(!i.replied)await i.reply({content,flags:MessageFlags.Ephemeral}).catch(()=>{});
  }
}
export async function voiceRoom(state,host,store){
  const g=state.guild,id=g.id,user=state.id;
  if(!enabled(host,id)||state.member?.user.bot)return;
  const config=store.get(id,'servertools','config')||{};
  if(!config.voice||state.channelId!==config.voice)return;
  const key=id+':voice:'+user;
  if(locks.has(key))return;
  locks.add(key);
  try{
    limits.hit(key,2,60000);
    if(store.list(id,'rooms',100).length>=50)return;
    const me=await g.members.fetchMe({force:true});
    const trigger=await g.channels.fetch(config.voice,{force:true});
    if(trigger?.type!==T.GuildVoice||!trigger.permissionsFor(me)?.has([P.ManageChannels,P.ManageRoles,P.MoveMembers,P.Connect,P.ViewChannel]))return;
    if(g.voiceStates.cache.get(user)?.channelId!==trigger.id)return;
    const name='Pokój '+(state.member?.displayName||'gracza').replace(/[\x00-\x1f\x7f]/g,'').slice(0,70);
    const c=await g.channels.create({name,type:T.GuildVoice,parent:trigger.parentId,
      permissionOverwrites:[...trigger.permissionOverwrites.cache.values()].map(o=>({id:o.id,type:o.type,allow:o.allow.bitfield,deny:o.deny.bitfield})),
      reason:'Malina • pokój tymczasowy'});
    store.put(id,'rooms',c.id,{created:Date.now(),name:c.name,parent:c.parentId},100);
    if(g.voiceStates.cache.get(user)?.channelId===trigger.id)
      await g.members.cache.get(user)?.voice.setChannel(c,'Malina • pokój tymczasowy');
  }finally{locks.delete(key);}
}
export async function cleanupRooms(client,host,store,now=Date.now()){
  for(const g of client.guilds.cache.values()){
    if(!g.available||!enabled(host,g.id))continue;
    for(const x of store.list(g.id,'rooms',100)){
      if(x.data.created+90000>now)continue;
      try{
        const c=await g.channels.fetch(x.key,{force:true});
        if(!c){store.remove(g.id,'rooms',x.key);continue;}
        if(c.type!==T.GuildVoice||c.guildId!==g.id||c.name!==x.data.name||c.parentId!==x.data.parent){store.remove(g.id,'rooms',x.key);continue;}
        if(!c.members.size&&c.deletable){await c.delete('Malina • pusty pokój tymczasowy');store.remove(g.id,'rooms',x.key);}
      }catch{}
    }
  }
}
export async function welcomeMember(member,host,store){
  const g=member.guild,id=g.id;
  if(member.user.bot||!enabled(host,id))return;
  const w=store.get(id,'servertools','config')?.welcome;
  if(!w)return;
  const actor=await administrator(g,w.actor);
  const me=await g.members.fetchMe({force:true});
  const c=await guard(g,actor,me).get(w.channel,P.SendMessages);
  const name=member.displayName.replace(/[\x00-\x1f\x7f]/g,'').slice(0,100);
  await c.send({content:w.content.replaceAll('{user}',name).slice(0,2000),allowedMentions:{parse:[]},flags:4});
}
