import {readdir,realpath,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {join,dirname,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {ApplicationCommandOptionType as O,MessageFlags,PermissionFlagsBits as P,ChannelType as T} from 'discord.js';
import {AudioPlayerStatus,VoiceConnectionStatus,createAudioPlayer,createAudioResource,demuxProbe,entersState,joinVoiceChannel,StreamType} from '@discordjs/voice';
import {requireThat,Expiring} from './policy.js';
const sessions=new Map(),registered=new Set(),limits=new Expiring(5000),locks=new Set();
export async function library(root=process.env.MALINA_AUDIO_DIR){
  if(!root)return [];
  const dir=await realpath(root),files=await readdir(dir,{withFileTypes:true});
  const result=[];
  for(const f of files.sort((a,b)=>a.name.localeCompare(b.name))){
    if(!f.isFile()||!/\.(ogg|opus)$/i.test(f.name)||f.name.length>200||result.length>=100)continue;
    const path=await realpath(join(dir,f.name));
    if(dirname(path)!==dir)continue;
    const st=await stat(path);if(st.size<1||st.size>100*1024*1024)continue;
    result.push({id:createHash('sha256').update(f.name).digest('hex').slice(0,12),name:basename(f.name),path});
  }
  return result;
}
export async function resource(file){
  const stream=createReadStream(file.path);
  try{
    const probe=await demuxProbe(stream);
    requireThat(probe.type===StreamType.OggOpus,400);
    return createAudioResource(probe.stream,{inputType:probe.type,metadata:{name:file.name,id:file.id}});
  }catch(e){stream.destroy();throw e;}
}
export function audioStatus(g){
  const s=sessions.get(g);
  return s?{channel:s.channel,current:s.player.state.resource?.metadata?.name||null,status:s.player.state.status,queue:s.queue.map(x=>x.name)}:null;
}
function close(g){
  const s=sessions.get(g);if(!s)return;
  sessions.delete(g);clearTimeout(s.timer);s.queue.length=0;s.player.stop(true);
  if(s.connection.state.status!==VoiceConnectionStatus.Destroyed)s.connection.destroy();
}
export function shutdownAudio(){for(const g of sessions.keys())close(g);}
function idle(g,s){
  clearTimeout(s.timer);
  s.timer=setTimeout(()=>{if(sessions.get(g)===s&&!s.queue.length&&s.player.state.status===AudioPlayerStatus.Idle)close(g);},120000);
  s.timer.unref();
}
async function advance(g,s){
  if(sessions.get(g)!==s||s.advancing)return;
  s.advancing=true;
  try{
    while(s.queue.length){
      const f=s.queue.shift();
      try{
        const r=await resource(f);
        if(sessions.get(g)!==s){r.playStream.destroy();return;}
        s.player.play(r);return;
      }catch{console.error('Malina audio: invalid local track');}
    }
    idle(g,s);
  }finally{s.advancing=false;}
}
async function makeSession(g,channel){
  const connection=joinVoiceChannel({channelId:channel.id,guildId:g.id,adapterCreator:g.voiceAdapterCreator,selfDeaf:true,selfMute:false});
  const player=createAudioPlayer(),s={connection,player,channel:channel.id,queue:[],timer:null,advancing:false};
  sessions.set(g.id,s);
  connection.on('error',()=>close(g.id));
  connection.on(VoiceConnectionStatus.Disconnected,()=>close(g.id));
  player.on('error',()=>{if(sessions.get(g.id)===s)advance(g.id,s).catch(()=>close(g.id));});
  player.on(AudioPlayerStatus.Idle,()=>advance(g.id,s).catch(()=>close(g.id)));
  try{await entersState(connection,VoiceConnectionStatus.Ready,15000);requireThat(sessions.get(g.id)===s,409);connection.subscribe(player);return s;}
  catch(e){close(g.id);throw e;}
}
const actions=['biblioteka','graj','kolejka','pauza','wznow','pomin','stop'];
const command={name:'odtwarzacz',description:'Malina • lokalna biblioteka audio',options:[
  {type:O.String,name:'akcja',description:'Odtwarzaj zatwierdzone pliki audio',required:true,choices:actions.map(value=>({name:value,value}))},
  {type:O.String,name:'plik',description:'Id pliku z biblioteki',maxLength:12}
]};
export async function registerAudio(g,commands){
  const old=commands.find(c=>c.name===command.name);
  if(!old){const c=await g.commands.create(command);registered.add(c.id);}
  else if(old.description===command.description)registered.add(old.id);
}
export async function handleAudio(i,h,store){
  if(!registered.has(i.commandId))return;
  const g=i.guild,id=g.id;let locked=false;
  try{
    limits.hit(id+':'+i.user.id,5);
    requireThat(h.configured(id).some(x=>x.id==='music'&&x.enabled),403);
    const cfg=store.get(id,'music','config');requireThat(cfg?.voiceChannel&&process.env.MALINA_AUDIO_DIR,409);
    await i.deferReply({flags:MessageFlags.Ephemeral});
    const action=i.options.getString('akcja',true),member=await g.members.fetch({user:i.user.id,force:true});
    const voice=member.voice.channel;
    requireThat(voice?.id===cfg.voiceChannel&&voice.type===T.GuildVoice&&!member.pending,403);
    if(action==='biblioteka'){
      const items=await library();
      return i.editReply({content:items.slice(0,20).map(x=>x.id+' • '+x.name).join('\n').slice(0,1900)||'Biblioteka jest pusta.',allowedMentions:{parse:[]}});
    }
    if(action==='kolejka'){const s=audioStatus(id);return i.editReply({content:s?'Teraz: '+(s.current||'—')+'\n'+s.queue.map((n,j)=>(j+1)+'. '+n).join('\n').slice(0,1500):'Brak odtwarzania.',allowedMentions:{parse:[]}});}
    requireThat(member.permissions.has(P.ManageGuild)||cfg.djRole&&member.roles.cache.has(cfg.djRole),403);
    const me=await g.members.fetchMe({force:true});
    requireThat(voice.permissionsFor(me)?.has([P.ViewChannel,P.Connect,P.Speak]),403);
    requireThat(!locks.has(id),409);locks.add(id);locked=true;
    let s=sessions.get(id);
    if(action==='graj'){
      const file=(await library()).find(x=>x.id===i.options.getString('plik'));
      requireThat(file,404);
      if(!s)s=await makeSession(g,voice);
      requireThat(s.channel===voice.id&&s.queue.length<20,409);
      clearTimeout(s.timer);s.queue.push(file);
      if(s.player.state.status===AudioPlayerStatus.Idle)await advance(id,s);
      return i.editReply({content:'Dodano: '+file.name,allowedMentions:{parse:[]}});
    }
    requireThat(s&&s.channel===voice.id,409);
    if(action==='pauza')s.player.pause();
    else if(action==='wznow')s.player.unpause();
    else if(action==='pomin')s.player.stop();
    else if(action==='stop')close(id);
    else requireThat(false);
    await i.editReply('Zapisano polecenie odtwarzacza.');
  }catch{const content='Odtwarzacz niedostępny. Sprawdź kanał głosowy, rolę DJ, bibliotekę i uprawnienia.';if(i.deferred)await i.editReply(content).catch(()=>{});else await i.reply({content,flags:MessageFlags.Ephemeral}).catch(()=>{});}
  finally{if(locked)locks.delete(id);}
}
export function audioTick(client,host,store){
  for(const [id,s] of sessions){
    const g=client.guilds.cache.get(id),cfg=store.get(id,'music','config'),c=g?.channels.cache.get(s.channel);
    if(!g||!host.configured(id).some(x=>x.id==='music'&&x.enabled)||cfg?.voiceChannel!==s.channel||!c?.members.some(m=>!m.user.bot))close(id);
  }
}
