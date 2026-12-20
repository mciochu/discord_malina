import {removeProfile} from './market.js';
import {randomInt} from 'node:crypto';
import {ApplicationCommandOptionType as O,MessageFlags} from 'discord.js';
import {exact,requireThat,Expiring} from './policy.js';
const animals=[['Kryształowy lis',1],['Płomienny kot',2],['Duch lasu',2],['Puchaty smok',3],['Piekielny kurczak',1],['Niebiański smok',4]];
const limits=new Expiring(5000),registered=new Set();
export const defaults=()=>({currency:'Mora',daily:25,huntCooldown:60,items:[]});
export function validateEconomy(cfg){
  exact(cfg,['currency','daily','huntCooldown','items']);
  requireThat(typeof cfg.currency==='string'&&cfg.currency.trim()&&cfg.currency.length<=24&&Number.isInteger(cfg.daily)&&cfg.daily>=1&&cfg.daily<=1000&&Number.isInteger(cfg.huntCooldown)&&cfg.huntCooldown>=15&&cfg.huntCooldown<=1440&&Array.isArray(cfg.items)&&cfg.items.length<=40);
  const ids=new Set();
  for(const item of cfg.items){exact(item,['id','name','price']);requireThat(typeof item.id==='string'&&/^[a-z0-9-]{1,24}$/.test(item.id)&&!ids.has(item.id)&&typeof item.name==='string'&&item.name.trim()&&item.name.length<=60&&Number.isSafeInteger(item.price)&&item.price>=1&&item.price<=100000);ids.add(item.id);}
}
export const draft=(s,g)=>s.get(g,'economy','draft')||defaults();
export const config=(s,g)=>s.get(g,'economy','config');
const profile=(s,g,u)=>s.get(g,'profiles',u)||{coins:0,xp:0,lastDaily:0,cards:{}};
const save=(s,g,u,p)=>s.put(g,'profiles',u,p,10000);
export function playEconomy(s,g,u,action,arg='',now=Date.now(),pick=randomInt){
  if(action==='usun'){removeProfile(s,g,u);return 'Usunięto wspólny profil ekonomii, przedmioty i kolekcję kart.';}
  const cfg=config(s,g);requireThat(cfg,403);
  const p=profile(s,g,u),currency=cfg.currency;
  if(action==='saldo')return p.coins+' '+currency+' • poziom kolekcjonera '+(1+Math.floor(p.xp/100));
  if(action==='daily'){
    const day=Math.floor(now/86400000)+1;
    if(p.lastDaily===day)return 'Nagroda dzienna została już odebrana.';
    p.lastDaily=day;p.coins=Math.min(100000000,p.coins+cfg.daily);p.xp+=10;save(s,g,u,p);
    return 'Otrzymujesz '+cfg.daily+' '+currency+'.';
  }
  if(action==='sklep')return cfg.items.map(x=>x.id+' • '+x.name+' • '+x.price+' '+currency).slice(0,20).join('\n')||'Sklep nie ma jeszcze przedmiotów.';
  if(action==='kup'){
    const item=cfg.items.find(x=>x.id===arg);requireThat(item&&p.coins>=item.price,409);
    p.inventory||={};requireThat(Object.hasOwn(p.inventory,item.id)||Object.keys(p.inventory).length<100,409);
    p.coins-=item.price;const prior=p.inventory[item.id];
    p.inventory[item.id]={name:item.name,count:(prior?.count||0)+1};save(s,g,u,p);
    return 'Kupiono '+item.name+'. Saldo: '+p.coins+' '+currency+'.';
  }
  if(action==='ekwipunek')return Object.values(p.inventory||{}).map(x=>x.name+' ×'+x.count).slice(0,20).join('\n')||'Ekwipunek jest pusty.';
  if(action==='polowanie'){
    if(now-(p.lastHunt||0)<cfg.huntCooldown*60000&&p.lastHunt)return 'Polowanie jest jeszcze na odnowieniu.';
    const roll=pick(100),rarity=roll<60?1:roll<90?2:roll<99?3:4,pool=animals.filter(x=>x[1]===rarity),animal=pool[pick(pool.length)];
    p.animals||={};p.animals[animal[0]]=(p.animals[animal[0]]||0)+1;p.lastHunt=now;p.xp+=5;save(s,g,u,p);
    return 'Znaleziono: '+animal[0]+' • rzadkość '+rarity+'/4.';
  }
  if(action==='zoo')return Object.entries(p.animals||{}).map(([name,n])=>name+' ×'+n).join('\n')||'Kolekcja zwierząt jest pusta.';
  if(action==='walka'){
    const pet=animals.find(x=>x[0].toLowerCase()===arg.toLowerCase()&&p.animals?.[x[0]]>0);
    requireThat(pet,404);
    if(p.lastBattle&&now-p.lastBattle<3600000)return 'Kolejna walka za godzinę.';
    let hp=35+pet[1]*10,enemy=50+pick(30),rounds=0;
    while(hp>0&&enemy>0&&rounds<12){enemy-=8+pet[1]*3+pick(8);if(enemy>0)hp-=8+pick(12);rounds++;}
    p.lastBattle=now;const won=enemy<=0;
    if(won){p.coins=Math.min(100000000,p.coins+10);p.xp+=5;}
    save(s,g,u,p);return (won?'Wygrana! +10 '+currency:'Tym razem przeciwnik wygrał.')+' • Rundy: '+rounds+'. Bez zakładów, bez straty zwierząt.';
  }
  requireThat(false);
}
const actions=['saldo','daily','sklep','kup','ekwipunek','polowanie','zoo','walka','usun'];
const command={name:'skarbiec',description:'Malina • sklep, kolekcje i fikcyjna ekonomia',options:[
  {type:O.String,name:'akcja',description:'Wybierz funkcję',required:true,choices:actions.map(value=>({name:value,value}))},
  {type:O.String,name:'tekst',description:'Id przedmiotu lub nazwa zwierzęcia',maxLength:100}
]};
export async function registerEconomy(g,commands){
  const old=commands.find(c=>c.name===command.name);
  if(!old){const c=await g.commands.create(command);registered.add(c.id);}
  else if(old.description===command.description)registered.add(old.id);
}
export async function handleEconomy(i,h,s){
  if(!registered.has(i.commandId))return;
  try{
    limits.hit(i.guildId+':'+i.user.id,8);
    const action=i.options.getString('akcja',true);
    requireThat(action==='usun'||h.configured(i.guildId).some(x=>x.id==='economy'&&x.enabled),403);
    const content=playEconomy(s,i.guildId,i.user.id,action,i.options.getString('tekst')||'');
    await i.reply({content:content.slice(0,1900),flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}});
  }catch{await i.reply({content:'Funkcja niedostępna, błędna akcja lub za mało monet.',flags:MessageFlags.Ephemeral}).catch(()=>{});}
}
