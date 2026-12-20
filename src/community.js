import {removeProfile} from './market.js';
import {social} from './community-social.js';
import { ApplicationCommandOptionType as O, MessageFlags } from 'discord.js';
import { randomInt } from 'node:crypto';
import { Expiring, requireThat } from './policy.js';

const lines = {
  wyrocznia:['Lucifer mówi: odpowiedź brzmi „może”.','Malina: najpierw skończ questa.','Justice: brzmi jak plan, zróbmy to.','Loremaster: potrzebuję jeszcze siedmiu eksperymentów.'],
  chaos:['Zagraj jedną rundę z nietypowym wyposażeniem.','Wymyśl najgorszą możliwą nazwę drużyny.','Opowiedz najlepszy suchar.','Zaproponuj grę, w którą nigdy nie graliście.'],
  kawa:['Pandemonica ma dzisiaj idealną kawę.','Pandemonica: bez kawy nie ma nadgodzin.','Dzisiaj podwójne espresso.'],
  postac:['Lucifer: porządek w piekle musi być.','Cerberus: trzy razy więcej chaosu!','Malina: ktoś chętny na gierkę?','Azazel: notuję wyniki eksperymentu.','Justice: nie ma sprawy.'],
  ruletka:['Piekielny naleśnik 🥞','Tytuł: prawie bohater','Kupon na fikcyjne espresso','Przypinka: król chaosu','Wirtualny uścisk Cerberusa']
};
const actions = ['wyrocznia','chaos','kawa','postac','ruletka','profil','daily','karta','kolekcja','gra','kostka','pomoc','ankieta','glos','wyniki','lfg','ekipy','dolacz','cytat','cytaty','pojedynek','boss','zadanie','ranking','usunprofil'];
const command={name:'tawerna',description:'Malina • dobrowolna rozrywka w tawernie',options:[
  {type:O.String,name:'akcja',description:'Wybierz zabawę',required:true,choices:actions.map(value=>({name:value,value}))},
  {type:O.String,name:'tekst',description:'Parametry zabawy (gry, ankieta, ID lub tekst)',maxLength:200,required:false}
]};
const limiter=new Expiring(10000);
const cards=[['Pandemonica','common'],['Cerberus','common'],['Malina','rare'],['Justice','rare'],['Azazel','common'],['Lucifer','epic'],['Judgement','epic'],['Loremaster','legendary']];
const commandsByGuild=new Map();
export async function registerCommunity(guild,commands) {
  const found=commands.find(c=>c.name===command.name);
  commandsByGuild.delete(guild.id);
  if (!found) {const c=await guild.commands.create(command);commandsByGuild.set(guild.id,c.id);}
  else if (found.description===command.description&&found.applicationId===guild.client.user.id&&found.guildId===guild.id&&found.type===1) {
    const actual=found.options?.[0]?.choices?.map(c=>c.value) || [];
    if(JSON.stringify(actual)!==JSON.stringify(actions))return;
    commandsByGuild.set(guild.id,found.id);
  }
}
export function play(store,guild,user,action,text='',now=Date.now(),pick=randomInt) {
  const config=store.get(guild,'community','settings') || {};
  const pickOne=a=>a[pick(a.length)];
  if (action==='usunprofil') {removeProfile(store,guild,user);return 'Usunięto profil ekonomii i kolekcję.';}
  const extra=social(store,guild,user,action,text,now,pick);
  if(extra!==null)return extra;
  if (action==='pomoc') return 'Dostępne: '+actions.join(', ')+'. Funkcje uruchamia administrator.';
  if(action==='gra') {
    requireThat(config.gaming,403);
    const choices=text.split(',').map(x=>x.trim()).filter(Boolean).slice(0,20);
    return choices.length? 'Malina wybiera: '+pickOne(choices):'Podaj gry rozdzielone przecinkami.';
  }
  if(action==='postac') {requireThat(config.living,403);return pickOne(lines.postac);}
  if(Object.hasOwn(lines,action)) {requireThat(config.fun,403);return pickOne(lines[action]);}
  if(action==='kostka') {requireThat(config.fun,403);return 'Kostka: '+(pick(6)+1);}
  requireThat(config.economy && ['daily','profil','karta','kolekcja','ranking'].includes(action),403);
  const p=store.get(guild,'profiles',user)||{coins:0,xp:0,lastDaily:0,cards:{}};
  const day=Math.floor(now/86400000);
  if(action==='ranking'){
    if(['tak','nie'].includes(text)){
      p.ranking=text==='tak';store.put(guild,'profiles',user,p,10000);
      return p.ranking?'Włączono dobrowolny udział w rankingu.':'Wyłączono udział w rankingu.';
    }
    return store.ranking(guild).map((x,i)=>(i+1)+'. <@'+x.key+'> • '+x.xp+' XP').join('\n')||'Brak uczestników. Dołącz: ranking tekst:tak.';
  }
  if(action==='daily') {
    if(p.lastDaily===day+1) return 'Dzisiejsza nagroda już odebrana.';
    const economy=store.get(guild,'economy','config');const reward=economy?.daily||25;
    p.lastDaily=day+1;p.coins=Math.min(100000000,p.coins+reward);p.xp+=10;
    store.put(guild,'profiles',user,p,10000);
    return 'Pandemonica przyznaje '+reward+' '+(economy?.currency||'monet')+' i 10 XP.';
  }
  if(action==='karta') {
    if(p.coins<20)return 'Paczka kosztuje 20 fikcyjnych monet. Odbierz /tawerna daily.';
    const roll=pick(100);
    const pool=cards.filter(([,r])=>r===(roll<60?'common':roll<90?'rare':roll<99?'epic':'legendary'));
    const [name,rarity]=pickOne(pool);
    p.coins-=20;p.cards[name]=(p.cards[name]||0)+1;
    store.put(guild,'profiles',user,p,10000);
    return 'Wylosowana karta: '+name+' • '+rarity+'. Pozostało '+p.coins+' monet.';
  }
  if(action==='kolekcja') return Object.entries(p.cards).map(([k,v])=>k+' ×'+v).join('\n')||'Kolekcja jest pusta.';
  return 'Profil: poziom '+(1+Math.floor(p.xp/100))+' • '+p.xp+' XP • '+p.coins+' monet • '+Object.keys(p.cards).length+'/'+cards.length+' kart.';
}
export async function handleCommunity(i,host,store) {
  if(host.preview||!i.commandId||commandsByGuild.get(i.guildId)!==i.commandId)return;
  try {
    limiter.hit(i.guildId+':'+i.user.id,8);
    const action=i.options.getString('akcja',true);
    requireThat(action==='usunprofil'||host.configured(i.guildId).some(m=>m.id==='community'&&m.enabled),403);
    const result=play(store,i.guildId,i.user.id,action,i.options.getString('tekst')||'');
    await i.reply({content:result,flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}});
  } catch {
    if(!i.replied)await i.reply({content:'Funkcja wyłączona, nieprawidłowa lub limit prób. Sprawdź ustawienia tawerny.',flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}}).catch(()=>{});
  }
}
