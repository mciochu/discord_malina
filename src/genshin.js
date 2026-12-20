import {ApplicationCommandOptionType as O,MessageFlags} from 'discord.js';
import {Expiring,requireThat} from './policy.js';
import {randomInt} from 'node:crypto';
import {validUid,enka} from './enka-profile.js';
export {validUid,enka};
export const quiz=[
  ['Jaki żywioł reprezentuje Venti?',['Anemo','Geo','Hydro'],0],
  ['W którym regionie znajduje się Liyue Harbor?',['Mondstadt','Liyue','Inazuma'],1],
  ['Jaka reakcja powstaje z Hydro i Cryo?',['Freeze','Swirl','Overload'],0],
  ['Który żywioł jest związany z Nahidą?',['Pyro','Electro','Dendro'],2],
  ['Jak nazywa się towarzyszka Podróżnika?',['Paimon','Katheryne','Amber'],0],
  ['Który żywioł wywołuje reakcję Swirl?',['Geo','Anemo','Dendro'],1],
  ['Jaka reakcja łączy Pyro i Cryo?',['Melt','Bloom','Crystallize'],0]
];
const actions=['uid','usun','profil','build','kody','coop','pomoc','quiz','odpowiedz','druzyna','kolejka','anuluj','resin'];
const command={name:'genshin',description:'Malina • narzędzia Genshin Impact',options:[
  {type:O.String,name:'akcja',description:'Wybierz funkcję',required:true,choices:actions.map(value=>({name:value,value}))},
  {type:O.String,name:'tekst',description:'UID, opis, odpowiedź lub lista postaci',maxLength:180,required:false}
]};
const registered=new Set(),limits=new Expiring(10000);
export async function registerGenshin(g,commands){
  const old=commands.find(c=>c.name===command.name);
  if(!old){const c=await g.commands.create(command);registered.add(c.id);}
  else if(old.description===command.description){registered.add(old.id);if(JSON.stringify(old.options?.[0]?.choices?.map(c=>c.value))!==JSON.stringify(actions))await old.edit(command);}
}
export function activeCodes(store,g,now=Date.now()){
  return store.list(g,'genshin-codes',100).map(x=>x.data).filter(x=>!x.expires||x.expires>now);
}
export function genshinLocal(store,g,u,action,arg='',now=Date.now(),pick=randomInt){
  if(action==='usun'){store.remove(g,'genshin-users',u);store.remove(g,'genshin-queue',u);store.remove(g,'genshin-coop',u);store.remove(g,'genshin-quiz',u);return 'Usunięto Twoje dane Genshin z Maliny.';}
  if(action==='uid'){
    requireThat(validUid(arg));store.put(g,'genshin-users',u,{uid:arg},5000);
    return 'Zapisano Twój UID. Profil możesz wyświetlić komendą profil.';
  }
  if(action==='kody')return activeCodes(store,g,now).map(x=>x.code+' • '+x.reward+' • https://genshin.hoyoverse.com/en/gift?code='+encodeURIComponent(x.code)).slice(0,10).join('\n')||'Brak kodów zatwierdzonych przez administrację.';
  if(action==='resin'){
    requireThat(/^\d{1,3}$/.test(arg));const n=Number(arg);requireThat(n>=0&&n<=200);
    const min=(200-n)*8;return 'Do 200 żywicy: około '+Math.floor(min/60)+' h '+min%60+' min (zakładając regenerację 1/8 min).';
  }
  if(action==='druzyna'){
    const a=[...new Set(arg.split(',').map(x=>x.trim()).filter(Boolean))];requireThat(a.length>=4&&a.length<=30&&a.every(x=>x.length<=40));
    const result=[];for(let i=0;i<4;i++)result.push(a.splice(pick(a.length),1)[0]);
    return 'Wylosowana drużyna: '+result.join(' • ');
  }
  if(action==='quiz'||action==='odpowiedz'){
    const day=Math.floor(now/86400000),q=quiz[day%quiz.length],old=store.get(g,'genshin-quiz',u);
    if(action==='quiz')return q[0]+'\n'+q[1].map((x,i)=>(i+1)+'. '+x).join('\n')+'\nOdpowiedz: /genshin akcja:odpowiedz tekst:1';
    requireThat(/^[123]$/.test(arg));
    if(old?.day===day)return 'Dzisiaj już odpowiadałeś.';
    const correct=Number(arg)-1===q[2];
    store.put(g,'genshin-quiz',u,{day,score:(old?.score||0)+Number(correct)},5000);
    return (correct?'Dobrze!':'Nie tym razem.')+' Poprawna odpowiedź: '+q[1][q[2]]+'.';
  }
  if(action==='anuluj'){store.remove(g,'genshin-queue',u);store.remove(g,'genshin-coop',u);return 'Wycofano Twoje zgłoszenia.';}
  if(action==='kolejka'||action==='coop'||action==='pomoc'){
    const ns=action==='kolejka'?'genshin-queue':'genshin-coop',ttl=action==='kolejka'?86400000:21600000;
    for(const x of store.list(g,ns,100))if(x.data.expires<=now)store.remove(g,ns,x.key);
    if(!arg.trim())return store.list(g,ns,100).sort((a,b)=>a.data.created-b.data.created).slice(0,12).map((x,i)=>(i+1)+'. '+(ns==='genshin-coop'?'<@'+x.key+'> • ':'')+x.data.description).join('\n')||'Brak aktywnych zgłoszeń.';
    const uid=store.get(g,'genshin-users',u)?.uid;
    requireThat(uid&&arg.trim().length<=160);
    store.put(g,ns,u,{uid,description:arg.trim(),created:now,expires:now+ttl},100);
    return 'Zapisano zgłoszenie. Opis jest widoczny dla członków serwera; przy coop i pomocy widoczny jest też Twój Discord, aby można było się z Tobą skontaktować. UID jest dostępny w kolejce oceny kont administratora.';
  }
  return null;
}
export async function handleGenshin(i,host,store){
  if(!registered.has(i.commandId))return;
  try{
    limits.hit(i.guildId+':'+i.user.id,8);
    const action=i.options.getString('akcja',true),arg=i.options.getString('tekst')||'';
    requireThat(action==='usun'||host.configured(i.guildId).some(m=>m.id==='genshin'&&m.enabled),403);
    await i.deferReply({flags:MessageFlags.Ephemeral});
    let result=genshinLocal(store,i.guildId,i.user.id,action,arg);
    if(result===null){
      requireThat(['profil','build'].includes(action));
      const uid=arg||store.get(i.guildId,'genshin-users',i.user.id)?.uid;
      const p=await enka(uid);
      result=action==='profil'?p.nickname+' • AR '+(p.ar??'—')+' • WL '+(p.world??'—')+' • osiągnięcia '+(p.achievements??'—')+'\nhttps://enka.network/u/'+uid:
        p.showcase.map(a=>'Postać ID '+a.id+' • lvl '+(a.level??'—')+' • CR '+a.crit+'% • CD '+a.damage+'% • ER '+a.er+'% • ATK '+a.atk+' • EM '+a.em).join('\n')||'Brak publicznych buildów. Włącz szczegóły wizytówki w grze.';
    }
    await i.editReply({content:result.slice(0,1900),allowedMentions:{parse:[]}});
  }catch{const content='Funkcja niedostępna, błędne dane lub limit zapytań. Sprawdź UID, widoczność profilu i konfigurację.';if(i.deferred)await i.editReply(content).catch(()=>{});else await i.reply({content,flags:MessageFlags.Ephemeral}).catch(()=>{});}
}
