import {ApplicationCommandOptionType as O,MessageFlags} from 'discord.js';
import {exact,requireThat,Expiring} from './policy.js';
import {randomUUID} from 'node:crypto';
const registered=new Set(),limits=new Expiring(5000),cache=new Map();
export const usernameOK=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{2,30}$/.test(s);
export function linkAllowed(value){
  if(typeof value!=='string'||value.length>500)return false;
  try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['www.youtube.com','youtube.com','youtu.be','open.spotify.com','www.last.fm','soundcloud.com','www.soundcloud.com','music.apple.com','www.deezer.com','tidal.com'].includes(u.hostname);}catch{return false;}
}
const methodMap={recent:'user.getRecentTracks',artists:'user.getTopArtists',tracks:'user.getTopTracks',albums:'user.getTopAlbums'};
export async function lastfm(user,kind,{key=process.env.MALINA_LASTFM_KEY,fetcher=fetch,now=Date.now()}={}){
  requireThat(usernameOK(user)&&Object.hasOwn(methodMap,kind)&&typeof key==='string'&&key.length>=16,409);
  const ckey=kind+':'+user.toLowerCase(),old=cache.get(ckey);
  if(old&&old.until>now)return old.data;
  const url=new URL('https://ws.audioscrobbler.com/2.0/');
  for(const [k,v] of Object.entries({method:methodMap[kind],user,api_key:key,format:'json',limit:kind==='recent'?'5':'10',...(kind==='recent'?{}:{period:'7day'})}))url.searchParams.set(k,v);
  const response=await fetcher(url,{signal:AbortSignal.timeout(6000),redirect:'error'});
  requireThat(response.ok,502);
  const x=await response.json();requireThat(!x.error,404);
  const clean=s=>String(s??'').replace(/[\x00-\x1f\x7f]/g,'').slice(0,100);
  const rows=kind==='recent'?x.recenttracks?.track:kind==='artists'?x.topartists?.artist:kind==='tracks'?x.toptracks?.track:x.topalbums?.album;
  requireThat(Array.isArray(rows),502);
  const data=rows.slice(0,10).map(r=>({name:clean(r.name),artist:clean(r.artist?.name??r.artist?.['#text']),plays:Number(r.playcount)||null,playing:r['@attr']?.nowplaying==='true'}));
  if(cache.size>=200)cache.delete(cache.keys().next().value);
  cache.set(ckey,{data,until:now+60000});return data;
}
export function queue(s,g,u,kind,arg=''){
  const q=s.get(g,'music','queue')||[];
  if(kind==='lista')return q.slice(0,10).map((x,i)=>(i+1)+'. '+x.label+' • '+x.id).join('\n')||'Kolejka propozycji jest pusta.';
  if(kind==='dodaj'){
    const [url,...parts]=arg.split('|'),label=parts.join('|').trim()||url.trim();
    requireThat(linkAllowed(url.trim())&&label.length<=160&&q.length<100&&q.filter(x=>x.user===u).length<10);
    const id=randomUUID().slice(0,8);q.push({id,user:u,url:url.trim(),label,created:Date.now()});s.put(g,'music','queue',q);
    return 'Dodano propozycję: '+id+'. Malina nie pobiera ani nie odtwarza automatycznie muzyki z tych linków.';
  }
  requireThat(kind==='wycofaj');const idx=q.findIndex(x=>x.id===arg&&x.user===u);requireThat(idx>=0,404);
  q.splice(idx,1);s.put(g,'music','queue',q);return 'Usunięto propozycję.';
}
const actions=['konto','usun','teraz','ostatnie','artysci','utwory','albumy','dodaj','lista','wycofaj'];
const command={name:'muzyka',description:'Malina • Last.fm i propozycje muzyczne',options:[
  {type:O.String,name:'akcja',description:'Wybierz funkcję',required:true,choices:actions.map(value=>({name:value,value}))},
  {type:O.String,name:'tekst',description:'Nazwa Last.fm, link | tytuł lub ID',maxLength:500}
]};
export async function registerMusic(g,commands){
  const old=commands.find(c=>c.name===command.name);
  if(!old){const c=await g.commands.create(command);registered.add(c.id);}
  else if(old.description===command.description)registered.add(old.id);
}
export async function handleMusic(i,h,s){
  if(!registered.has(i.commandId))return;
  try{
    limits.hit(i.guildId+':'+i.user.id,6);
    const g=i.guildId,u=i.user.id,action=i.options.getString('akcja',true),arg=i.options.getString('tekst')||'';
    const cfg=s.get(g,'music','config')||{};
    requireThat(action==='usun'||h.configured(g).some(x=>x.id==='music'&&x.enabled),403);
    await i.deferReply({flags:MessageFlags.Ephemeral});
    let result;
    if(action==='usun'){s.remove(g,'music-users',u);const q=(s.get(g,'music','queue')||[]).filter(x=>x.user!==u);s.put(g,'music','queue',q);result='Usunięto nazwę Last.fm i Twoje propozycje.';}
    else if(action==='konto'){requireThat(usernameOK(arg));s.put(g,'music-users',u,{name:arg},5000);result='Zapisano nazwę publicznego profilu Last.fm. Nie zapisujemy hasła.';}
    else if(['dodaj','lista','wycofaj'].includes(action)){
      requireThat(cfg.requestChannel&&i.channelId===cfg.requestChannel,403);
      result=queue(s,g,u,action,arg);
    }else{
      const name=s.get(g,'music-users',u)?.name;
      requireThat(name,409);
      const kind=({teraz:'recent',ostatnie:'recent',artysci:'artists',utwory:'tracks',albumy:'albums'})[action];
      const data=await lastfm(name,kind);
      const rows=action==='teraz'?data.slice(0,1):data;
      result=rows.map((r,j)=>(j+1)+'. '+(r.artist?r.artist+' — ':'')+r.name+(r.playing?' • teraz gra':'')+(r.plays?' • '+r.plays+' odsłuchań':'')).join('\n')||'Brak publicznych danych.';
    }
    await i.editReply({content:result.slice(0,1900),allowedMentions:{parse:[]}});
  }catch{const content='Funkcja niedostępna. Sprawdź konto Last.fm, konfigurację i kanał muzyki.';if(i.deferred)await i.editReply(content).catch(()=>{});else await i.reply({content,flags:MessageFlags.Ephemeral}).catch(()=>{});}
}
