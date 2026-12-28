import { createHash } from 'node:crypto';
import { ChannelType, PermissionFlagsBits as P } from 'discord.js';
import { localCall } from './discord.js';

const number = v=>Number.isSafeInteger(v)&&v>=0?v.toLocaleString('pl-PL'):'—';
const clean = v=>String(v||'').replace(/[\x00-\x1f\x7f]/g,' ').replace(/[*_~`@<>\\]/g,'').trim();
const time = ms=>'<t:'+Math.floor(ms/1000)+':R>';
const stamp = ms=>'<t:'+Math.floor(ms/1000)+':f>';
function duration(ms) {
  const mins=Math.max(0,Math.floor(ms/60000)), hours=Math.floor(mins/60);
  return hours?hours+' godz. '+mins%60+' min':mins?mins+' min':'< 1 min';
}
export function liveCard(job, end=job.phase==='finish') {
  if(!/^[A-Za-z0-9_.]{2,24}$/.test(job.profile))throw Error('profile');
  const profile=job.profile, url='https://www.tiktok.com/@'+profile+'/live', meta=job.metadata||{};
  const start=Number.isSafeInteger(meta.start)?Math.min(meta.start,job.first):job.first;
  const fields=[];
  const field=(name,value,inline=true)=>fields.push({name,value,inline});
  let content='', mentions={parse:[],roles:[],users:[]};
  const embed={color:end?0x586579:0xe8324d,author:{name:profile+' • TikTok LIVE',url},url,
    title:end?profile+' – transmisja zakończona':'🔴 '+(clean(meta.title)||'Transmisja trwa!'),
    description:end?'Dziękujemy za wspólną transmisję!':'**'+profile+' jest teraz na żywo!**\nDołącz do transmisji na TikToku.',
    footer:{text:'Malina LIVE • dane z jednego odbiornika TikToka'}};
  if(meta.category)field('Kategoria',clean(meta.category)||'—');
  field(meta.start?'Rozpoczęcie':'Wykryto LIVE',time(start));
  if(!end){
    if(meta.followers!==null&&meta.followers!==undefined)embed.footer.text+=' • Obserwujący: '+number(meta.followers);
    if(job.mention==='everyone'){content='@everyone 🔴 Live wystartował!';mentions={parse:['everyone'],roles:[],users:[]};}
    else if(job.mention==='role'&&/^[1-9]\d{16,19}$/.test(job.role)){content='<@&'+job.role+'> 🔴 Live wystartował!';mentions={parse:[],roles:[job.role],users:[]};}
    else content='🔴 Live wystartował!';
  }else{
    if(meta.title)embed.description='**'+clean(meta.title)+'**\nDziękujemy za wspólną transmisję!';
    const exact=job.reason==='streamEnd';
    field(exact?'Koniec potwierdzony':job.reason==='superseded'?'Wykryto nową transmisję':'Wykryto koniec LIVE',stamp(job.ended));
    const measured=Math.max(start,exact?job.ended:job.last);
    field(meta.start&&exact?'Czas trwania':'Czas do ostatniego potwierdzenia','≈ '+duration(measured-start));
    if(!exact)field('Ostatni potwierdzony LIVE',stamp(job.last));
    const st=job.stats||{};
    if(Number.isSafeInteger(st.peak))field('Szczyt widzów (obserwowany)',number(st.peak));
    if(Number.isSafeInteger(st.average)&&st.samples>0)field('Średnia widzów ('+st.samples+' próbek)',number(st.average));
    if(Number.isSafeInteger(st.chat))field('Komentarze zarejestrowane',number(st.chat));
    if(Number.isSafeInteger(st.active))field('Aktywne rozpoznane konta',number(st.active));
    if(st.activeNicknames>0)field('Aktywne nicki (bez ID)',number(st.activeNicknames));
    if(Number.isSafeInteger(st.likes))field('Polubienia (zdarzenia)',number(st.likes));
    if(Number.isSafeInteger(st.gifts))field('Prezenty (zdarzenia)',number(st.gifts));
    if(Number.isSafeInteger(st.shares))field('Udostępnienia (zdarzenia)',number(st.shares));
    if(Number.isSafeInteger(st.follows))field('Nowe obserwacje (zdarzenia)',number(st.follows));
    if(Number.isSafeInteger(st.subs))field('Subskrypcje (zdarzenia)',number(st.subs));
    embed.footer.text='Malina LIVE • pomiary zarejestrowane, nie pełne statystyki TikToka';
    if(meta.followers!==null&&meta.followers!==undefined)embed.footer.text+=' • Obserwujący przy wykryciu: '+number(meta.followers);
  }
  if(meta.cover)embed.image={url:meta.cover};
  if(meta.avatar)embed.thumbnail={url:meta.avatar};
  embed.fields=fields;
  return {content,embeds:[embed],allowedMentions:mentions,components:[{type:1,components:[{type:2,style:5,label:end?'Profil TikTok':'Otwórz streama',url:end?'https://www.tiktok.com/@'+profile:url}]}]};
}
async function validated(client,guildId,job) {
  const guild=client.guilds.cache.get(guildId);
  if(!guild?.available)return null;
  const [ch,me]=await Promise.all([guild.channels.fetch(job.channel,{force:true}),guild.members.fetchMe({force:true})]);
  if(!ch||ch.guild?.id!==guildId||![ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(ch.type))return null;
  const perm=ch.permissionsFor(me);
  if(!perm?.has([P.ViewChannel,P.SendMessages,P.EmbedLinks,P.ReadMessageHistory]))return null;
  if(job.phase==='start'){
    if(job.mention==='everyone'&&!perm.has(P.MentionEveryone))return null;
    if(job.mention==='role'){
      const role=await guild.roles.fetch(job.role,{force:true});
      if(!role||role.guild?.id!==guildId||role.id===guildId||role.managed||(!role.mentionable&&!perm.has(P.MentionEveryone)))return null;
    }
  }
  return ch;
}
// Poll only the local socket, and only the explicit guild; no additional TikTok/provider call.
export function liveAnnouncementGateway(client,guild,{call=localCall,interval=15000}={}){
  let timer=null, running=null, closed=false;
  async function run(){
    const send=(b)=>call(guild,{op:'liveAnnouncements',...b});
    const result=await send({action:'next'});
    if(closed||!result?.job)return;
    const job=result.job,args={profile:job.profile,broadcast:job.broadcast,phase:job.phase};
    const claimed=await send({action:'claim',...args});
    if(!claimed?.job||!claimed?.token)return;
    const report=(result,message)=>send({action:'ack',...args,token:claimed.token,result,...(message?{message}:{})});
    let ch;
    try{ch=await validated(client,guild,claimed.job);}
    catch(e){await report(job.phase==='start'?'blocked':'retry');return;}
    if(!ch||closed){await report(job.phase==='start'?'blocked':'retry');return;}
    if(job.phase==='start'){
      let card;
      try{card=liveCard(claimed.job,false);}catch{await report('blocked');return;}
      try{
        const nonce=createHash('sha256').update(guild+'|'+job.profile+'|'+job.broadcast).digest('hex').slice(0,24);
        const message=await ch.send({...card,nonce,enforceNonce:true});
        if(!message?.id)await report('uncertain');
        else await report('sent',message.id);
      }catch{await report('uncertain').catch(()=>{});}
      return;
    }
    try{
      const m=await ch.messages.fetch(claimed.job.message,{force:true});
      if(!m||m.author?.id!==client.user?.id||m.channelId!==ch.id){await report('blocked');return;}
      await m.edit(liveCard(claimed.job,true));
      await report('finished');
    }catch(e){await report([10008,50001,50013].includes(e?.code)?'blocked':'retry').catch(()=>{});}
  }
  function tick(){
    if(closed||running)return running;
    running=run().catch(()=>{}).finally(()=>{running=null;});
    return running;
  }
  return {
    start(){if(closed||timer)return;timer=setInterval(tick,interval);timer.unref();tick();},
    tick,
    async stop(){closed=true;clearInterval(timer);timer=null;await running;},
  };
}
