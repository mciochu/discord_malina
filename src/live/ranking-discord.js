import { randomBytes } from 'node:crypto';
import { MessageFlags, PermissionFlagsBits as P } from 'discord.js';
import { Expiring } from '../policy.js';

const V2=MessageFlags.IsComponentsV2, PRIVATE=MessageFlags.Ephemeral;
const rankTitle='Malina • Ranking widzów TikTok', rankMarker='Malina LIVE · TOP 10';
const nativeMarker='-# Malina LIVE · TOP 10';
const rankPeriod={day:'Dzisiaj',week:'Ostatnie 7 dni',month:'Ostatnie 30 dni',all:'Cały okres'};
const metricInfo={
  ranked:{name:'Rozmowni',unit:'wiadomości',note:'Każda zarejestrowana wiadomość to jeden punkt.'},
  lives:{name:'Stali bywalcy',unit:'aktywne LIVE',note:'Każdy LIVE z co najmniej jedną wiadomością.'},
  likes:{name:'Polubienia',unit:'zdarzenia polubień',note:'Zarejestrowane zdarzenia, nie suma kliknięć.'},
  gifts:{name:'Prezenty',unit:'zdarzenia prezentów',note:'Zarejestrowane zdarzenia, nie wartość pieniężna.'},
  shares:{name:'Udostępnienia',unit:'zdarzenia udostępnień',note:'Zarejestrowane zdarzenia, nie estymacja zasięgu.'},
};
const shortPeriods={day:'Dzisiaj',week:'7 dni',month:'30 dni',all:'Całość'};
const burgundy=0xb52a46;
const text=content=>({type:10,content});
const container=(accent_color,...components)=>({type:17,accent_color,components:components.filter(Boolean)});
const section=(content,accessory)=>({type:9,components:[text(content)],accessory});
const separator=()=>({type:14,divider:true,spacing:1});
const actions=(...components)=>({type:1,components:components.filter(Boolean)});
const btn=(label,custom_id,style=2)=>({type:2,style,label,custom_id});
const linkBtn=(label,url)=>({type:2,style:5,label,url});
const select=(custom_id,placeholder,options)=>({type:3,custom_id,placeholder,min_values:1,max_values:1,options});
const validPeriod=p=>Object.hasOwn(rankPeriod,p);
const validMetric=m=>Object.hasOwn(metricInfo,m);
const validSnowflake=s=>typeof s==='string'&&/^\d{17,20}$/.test(s);
const validKey=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
const fmt=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString('pl-PL'):'—';
const safeName=v=>Array.from(String(v||'Widz TikToka').replace(/[\p{Cc}\p{Cf}*_~`@<>\\[\]#|:/]/gu,' ').replace(/\s+/gu,' ').trim()).slice(0,64).join('')||'Widz TikToka';
const safeDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v.split('-').reverse().join('.'):'—';
const score=(u,m)=>m==='ranked'?(u.messages??u.ranked):u[m];
const trend=u=>Number.isSafeInteger(u.trend)&&u.trend!==0?(u.trend>0?' · ↑ '+u.trend:' · ↓ '+Math.abs(u.trend)):'';
function verifiedUrl(u){
  if(u.identity!=='account'||typeof u.handle!=='string'||!/^[A-Za-z0-9._]{2,24}$/.test(u.handle))return null;
  const url='https://www.tiktok.com/@'+u.handle;
  return u.url===url?url:null;
}
function avatar(u){
  if(u.identity!=='account'||typeof u.avatarUrl!=='string'||u.avatarUrl.length>1800||/[\s\p{Cc}]/u.test(u.avatarUrl))return null;
  try{
    const url=new URL(u.avatarUrl);
    if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash||url.pathname==='/'||!/(^|\.)tiktokcdn(?:-[a-z]{2})?\.com$/i.test(url.hostname))return null;
    return {type:11,media:{url:u.avatarUrl},description:'Awatar TikTok widza '+safeName(u.name),spoiler:false};
  }catch{return null;}
}
function viewerName(u){
  const name=safeName(u.name), url=verifiedUrl(u);
  return url?'['+name+']('+url+')':name;
}
const nickname=u=>u.identity==='historical'?' · nick historyczny':u.identity==='nickname'?' · niezweryfikowany nick':'';
// Recording state describes our aggregates, never full provider coverage.
// Use categorical states only, so advancing lastCommit cannot trigger a public edit.
const dataUnavailable=b=>b?.available===false||b?.recordingHealth?.state==='unavailable';
function recordingNotice(data){
  const h=data?.recordingHealth;
  if(dataUnavailable(data))return 'Dane rankingu niedostępne';
  if(h?.observedGap===true||h?.state==='incomplete')return 'Zapis rankingu niepełny';
  if(h?.state!=='recording')return 'Stan zapisu rankingu nieznany';
  return null;
}
const payload=components=>({flags:V2,components,allowedMentions:{parse:[]}});
function periodActions(prefix,period,metric,mode='view'){
  return actions(...Object.keys(rankPeriod).map(p=>btn(shortPeriods[p],prefix+':'+mode+':'+p+(mode==='view'?':'+metric:''),p===period?1:2)));
}
function rankControls(board,prefix){
  const seen=new Set();
  const options=board.entries.slice(0,10).flatMap((u,i)=>{if(!validKey(u.profileKey)||seen.has(u.profileKey))return [];seen.add(u.profileKey);return [{label:(i+1)+'. '+safeName(u.name),description:fmt(score(u,board.metric))+' '+metricInfo[board.metric].unit,value:u.profileKey}];});
  return [
    periodActions(prefix,board.period,board.metric),
    actions(select(prefix+':metric:'+board.period,'Wybierz kryterium rankingu',Object.entries(metricInfo).map(([value,m])=>({label:m.name,value,description:m.unit,default:value===board.metric})))),
    options.length?actions(select(prefix+':viewer:'+board.period+':'+board.metric,'Wybierz widza — profil prywatny',options)):null];
}
export function rankingCardPayload(board,{session=null}={}){
  if(!validMetric(board?.metric)||!validPeriod(board?.period)||!Array.isArray(board?.entries))throw Error('invalid board');
  const label=metricInfo[board.metric], period=rankPeriod[board.period], prefix=session?'mlrank:p:'+session:'mlrank:u';
  const unavailable=dataUnavailable(board),top=unavailable?[]:board.entries.slice(0,10);
  if(top.some(u=>!Number.isSafeInteger(score(u,board.metric))||score(u,board.metric)<0))throw Error('invalid score');
  const rows=top.map((u,i)=>{
    const place=['🥇','🥈','🥉'][i]||String(i+1).padStart(2,'0')+'.';
    const mark=u.identity==='historical'?' †':u.identity==='nickname'?' ‡':'';
    return place+'  **'+fmt(score(u,board.metric))+'** · '+viewerName(u)+mark+trend(u);
  });
  const legend=[label.note,
    top.some(u=>u.identity==='historical')?'† nick historyczny':null,
    top.some(u=>u.identity==='nickname')?'‡ niezweryfikowany nick':null,
    !unavailable&&board.comparable?'↑↓ zmiana w zapisie':null,recordingNotice(board)].filter(Boolean).join(' · ');
  const heading=nativeMarker+'\n**Ranking widzów TikTok** · '+period+'\n**'+label.unit[0].toLocaleUpperCase('pl-PL')+label.unit.slice(1)+'**';
  return payload([container(burgundy,text(heading),
    text(unavailable?'**Nie udało się odczytać rankingu.**':rows.length?rows.join('\n'):recordingNotice(board)?'Brak wyników w dostępnym zapisie.':'Brak zarejestrowanej aktywności w tym okresie.'),
    text('-# '+legend),separator(),...rankControls(unavailable?{...board,entries:[]}:board,prefix))]);
}
export function rankingProfilePayload(profile,{session,metric='ranked'}){
  if(!profile||!validPeriod(profile.period)||!validKey(profile.profileKey)||!session)throw Error('invalid profile');
  if(dataUnavailable(profile))return errorPayload('Dane rankingu są chwilowo niedostępne. Spróbuj ponownie później.');
  const prefix='mlrank:p:'+session, name=viewerName(profile), link=verifiedUrl(profile);
  const title='-# Malina LIVE · PROFIL WIDZA\n**'+name+'** · '+rankPeriod[profile.period]+nickname(profile);
  const thumb=avatar(profile), heading=thumb?section(title,thumb):text(title);
  const position=Number.isSafeInteger(profile.position)&&profile.position>0?'#'+fmt(profile.position):'—';
  const daily=Array.isArray(profile.daily)?profile.daily.slice(-7):[];
  return payload([container(burgundy,heading,
    text('**'+fmt(profile.messages)+'** wiadomości · **'+fmt(profile.lives)+'** aktywne LIVE · pozycja '+position+'\n**'+fmt(profile.likes)+'** zd. polubień · **'+fmt(profile.gifts)+'** zd. prezentów · **'+fmt(profile.shares)+'** zd. udostępnień\n-# Pierwszy zapis: '+safeDate(profile.first)+' · ostatni: '+safeDate(profile.last)),
    text('**Ostatnie dni**\n'+(daily.length?daily.map(d=>safeDate(d.day)+' · **'+fmt(d.messages??d.ranked)+'**').join('\n'):'Brak zarejestrowanej aktywności w tym okresie.')+(recordingNotice(profile)?'\n-# '+recordingNotice(profile):'')),
    separator(),periodActions(prefix,profile.period,metric,'profile'),
    actions(btn('Wróć do rankingu',prefix+':back:'+profile.period+':'+(validMetric(metric)?metric:'ranked')),link?linkBtn('Otwórz TikTok',link):null))]);
}
const plain=c=>typeof c?.toJSON==='function'?c.toJSON():c;
function normal(c){
  c=plain(c);if(!c)return null;
  const type=c.type;
  switch(type){
    case 17:return {type,accent_color:c.accent_color??c.accentColor??null,spoiler:!!c.spoiler,components:(c.components||[]).map(normal)};
    case 9:return {type,components:(c.components||[]).map(normal),accessory:normal(c.accessory)};
    case 10:return {type,content:c.content||''};
    case 14:return {type,divider:c.divider??true,spacing:c.spacing??1};
    case 11:return {type,media:{url:c.media?.url||''},description:c.description||'',spoiler:!!c.spoiler};
    case 1:return {type,components:(c.components||[]).map(normal)};
    case 2:return {type,style:c.style,label:c.label||'',custom_id:c.custom_id??c.customId??'',url:c.url||'',disabled:!!c.disabled,emoji:c.emoji?.name||''};
    case 3:return {type,custom_id:c.custom_id??c.customId??'',placeholder:c.placeholder||'',min_values:c.min_values??1,max_values:c.max_values??1,disabled:!!c.disabled,options:(c.options||[]).map(x=>({label:x.label,value:x.value,description:x.description||'',default:!!x.default,emoji:x.emoji?.name||''}))};
    default:return {type,unexpected:true};
  }
}
function interactiveIn(message,id){
  const walk=c=>c?.custom_id===id?c:(c?.components||[]).map(walk).find(Boolean)||walkAccessory(c?.accessory);
  function walkAccessory(c){return c?walk(c):null;}
  for(const component of message?.components||[]){const result=walk(normal(component));if(result)return result;}
  return null;
}
function flagsOf(message){return Number(message?.flags?.bitfield??message?.flags??0);}
function isNative(message){
  const first=normal(message?.components?.[0]);
  return !!(flagsOf(message)&V2)&&first?.type===17&&first.components?.[0]?.type===10&&(first.components[0].content.startsWith(nativeMarker+'\n# Ranking widzów TikTok\n')||first.components[0].content.startsWith(nativeMarker+'\n**Ranking widzów TikTok** · '));
}
function isOwnedRank(message,client,channel,id){
  if(message?.author?.id!==client.user?.id||message.channelId!==channel||message.id!==id)return false;
  const old=message?.embeds?.[0];
  return isNative(message)||(!(flagsOf(message)&V2)&&old?.title===rankTitle&&old?.footer?.text?.startsWith(rankMarker));
}
function sameNative(current,wanted){
  return isNative(current)&&!(current.embeds?.length)&&!current.content&&!(current.attachments?.size||current.attachments?.length)&&
    JSON.stringify((current.components||[]).map(normal))===JSON.stringify(wanted.components.map(normal));
}
export async function syncRankingCard(guild,client,call){
  const job=await call(guild.id,{op:'ranking-card',action:'poll'});
  // The backend must claim a real, readable board before touching Discord. If a stale
  // or mixed-version bridge supplies an unavailable board, fail closed even for an existing card.
  if(!job||job.idle||job.error||!job.token||job.board?.available!==true||dataUnavailable(job.board))return;
  const ack=(action,extra={})=>call(guild.id,{op:'ranking-card',action,token:job.token,...extra});
  try{
    if(!validSnowflake(job.channel))throw Error('invalid job');
    const ch=await guild.channels.fetch(job.channel,{force:true});
    if(!ch||ch.guild?.id!==guild.id||ch.type!==0||!ch.permissionsFor(guild.members.me)?.has([P.ViewChannel,P.SendMessages,P.ReadMessageHistory]))throw Error('channel unavailable');
    const wanted=rankingCardPayload(job.board);
    let id=job.message;
    if(id){
      if(!validSnowflake(id))throw Error('invalid message');
      const current=await ch.messages.fetch(id);
      if(!isOwnedRank(current,client,ch.id,id))throw Error('not our ranking card');
      // V2 is irreversible. Empty legacy content and embeds on the same message; do not send another.
      if(!sameNative(current,wanted)){
        const wasNative=(flagsOf(current)&V2)!==0, wasExpanded=(current.components||[]).length>1;
        await current.edit({...wanted,flags:flagsOf(current)|V2,content:null,embeds:[],attachments:[]});
        if(!wasNative)console.info('TikTok ranking card converted to Components V2');
        else if(wasExpanded)console.info('TikTok ranking card compact layout applied');
      }
    }else{
      const sent=await ch.send(wanted);
      id=sent?.id;
      if(!validSnowflake(id))throw Error('uncertain send');
    }
    await ack('ack',{message:id});
  }catch{console.warn('TikTok ranking card update unavailable');await ack('fail').catch(()=>{});}
}
const expiredMessage='Ten widok już wygasł albo ranking został zatrzymany. Otwórz aktualną kartę na kanale.';
const errorPayload=message=>payload([container(burgundy,text('**Ranking Maliny**\n'+message))]);
export function rankingInteractions(client,call,rankGuild,{now=Date.now}={}){
  const sessions=new Map(), pendingSessions=new Set(), limit=new Expiring(1000);
  function clean(){
    for(const [key,s] of sessions)if(s.expires<=now())sessions.delete(key);
    while(sessions.size>=500)sessions.delete(sessions.keys().next().value);
  }
  async function respondError(i,message=expiredMessage){
    if(i.deferred||i.replied)await i.editReply({...errorPayload(message),content:null,embeds:[],attachments:[]}).catch(()=>{});
    else await i.reply({...errorPayload(message),flags:V2|PRIVATE}).catch(()=>{});
  }
  return {
    close(){sessions.clear();pendingSessions.clear();},
    async interaction(i){
      if(typeof i.customId!=='string'||!i.customId.startsWith('mlrank:'))return false;
      if(i.applicationId!==client.user?.id||i.guildId!==rankGuild||!i.inCachedGuild()||!i.user?.id||i.user.bot||i.member?.isCommunicationDisabled?.())return false;
      if(i.message?.author?.id!==client.user.id||i.message?.channelId!==i.channelId||!interactiveIn(i.message,i.customId)){await respondError(i);return true;}
      try{limit.hit('rank:'+i.user.id,8,30000);}catch{await respondError(i,'Zbyt wiele zapytań. Spróbuj za chwilę.');return true;}
      clean();
      const parts=i.customId.split(':'), privateView=parts[1]==='p';
      let id,s,command,args;
      if(privateView){
        id=parts[2];s=sessions.get(id);command=parts[3];args=parts.slice(4);
        if(!s||s.actor!==i.user.id||s.guild!==i.guildId||s.channel!==i.channelId){await respondError(i);return true;}
        if(pendingSessions.has(id)){await respondError(i,'Poczekaj na aktualizację tego widoku.');return true;}
        s={...s};
      }else if(parts[1]==='u'&&isOwnedRank(i.message,client,i.channelId,i.message.id)&&isNative(i.message)){
        id=randomBytes(12).toString('base64url');s={actor:i.user.id,guild:i.guildId,channel:i.channelId,message:i.message.id,metric:'ranked',expires:now()+10*60000};
        command=parts[2];args=parts.slice(3);
      }else{await respondError(i);return true;}
      let query,mode;
      const isSelect=typeof i.isStringSelectMenu==='function'&&i.isStringSelectMenu();
      const isButton=typeof i.isButton==='function'&&i.isButton();
      if((command==='view'||command==='back')&&isButton&&validPeriod(args[0])&&validMetric(args[1])){
        query={op:'ranking-view',period:args[0],metric:args[1]};s.metric=args[1];mode='board';
      }else if(command==='metric'&&isSelect&&validPeriod(args[0])&&i.values?.length===1&&validMetric(i.values[0])){
        query={op:'ranking-view',period:args[0],metric:i.values[0]};s.metric=i.values[0];mode='board';
      }else if(command==='viewer'&&isSelect&&validPeriod(args[0])&&validMetric(args[1])&&i.values?.length===1&&validKey(i.values[0])){
        // A profile may only be selected from a rendered menu; the server rechecks guild/profile/card scope.
        const actual=interactiveIn(i.message,i.customId);
        if(!actual?.options?.some(x=>x.value===i.values[0])){await respondError(i);return true;}
        s.key=i.values[0];s.metric=args[1];query={op:'ranking-profile',period:args[0],key:s.key};mode='profile';
      }else if(command==='profile'&&isButton&&validPeriod(args[0])&&(validKey(args[1])||privateView&&validKey(s.key))){
        // Public podium profile button explicitly carries the opaque row key. Private period buttons reuse the session key.
        if(args[1]){s.key=args[1];if(validMetric(args[2]))s.metric=args[2];}
        query={op:'ranking-profile',period:args[0],key:s.key};mode='profile';
      }else{await respondError(i);return true;}
      if(privateView)pendingSessions.add(id);
      try{
        if(privateView)await i.deferUpdate();else await i.deferReply({flags:PRIVATE});
        const data=await call(i.guildId,{...query,message:s.message,channel:s.channel});
        if(data?.error||!(mode==='board'?data?.board:data?.profile)){
          await respondError(i,['data-unavailable','busy'].includes(data?.error)?'Dane rankingu są chwilowo niedostępne. Spróbuj ponownie później.':expiredMessage);return true;
        }
        const response=mode==='board'?rankingCardPayload(data.board,{session:id}):rankingProfilePayload(data.profile,{session:id,metric:s.metric});
        s.expires=now()+10*60000;sessions.set(id,s);
        await i.editReply({...response,content:null,embeds:[],attachments:[]});
      }catch{await respondError(i,'Nie udało się odczytać danych. Spróbuj ponownie.');}finally{pendingSessions.delete(id);}
      return true;
    }
  };
}

