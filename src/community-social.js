import {randomUUID} from 'node:crypto';
import {requireThat} from './policy.js';
const hour=3600000, day=24*hour;
const clean=(value,max=200)=>{requireThat(typeof value==='string'&&value.trim()&&value.trim().length<=max);return value.trim();};
const short=()=>randomUUID().replaceAll('-','').slice(0,10);
function prune(store,guild,ns,now){
  for(const x of store.list(guild,ns,100))if(x.data.expires&&x.data.expires<=now)store.remove(guild,ns,x.key);
}
export function social(store,guild,user,action,text,now,pick) {
  const cfg=store.get(guild,'community','settings')||{};
  if(['lfg','ekipy','dolacz'].includes(action)) {
    requireThat(cfg.gaming,403);
    prune(store,guild,'lfg',now);
    if(action==='lfg') {
      const description=clean(text,160);
      const old=store.list(guild,'lfg').find(x=>x.data.owner===user);
      const key=old?.key||short();
      store.put(guild,'lfg',key,{description,owner:user,members:[user],expires:now+6*hour},100);
      return 'Ogłoszenie LFG '+key+': '+description+' (6 godzin).';
    }
    if(action==='ekipy')return store.list(guild,'lfg').slice(0,12).map(x=>x.key+' • '+x.data.description+' • '+x.data.members.length+' osób').join('\n')||'Nie ma aktywnych ekip.';
    const id=clean(text,10),entry=store.get(guild,'lfg',id);requireThat(entry&&entry.expires>now,404);
    if(entry.members.includes(user))return 'Już należysz do ekipy.';
    requireThat(entry.members.length<20,409);
    entry.members.push(user);store.put(guild,'lfg',id,entry,100);
    return 'Dołączono do: '+entry.description+'. Uczestnicy mogą sprawdzić ogłoszenie komendą ekipy.';
  }
  if(['ankieta','glos','wyniki','cytat','cytaty','pojedynek','boss','zadanie'].includes(action)) {
    requireThat(cfg.fun,403);
    if(action==='ankieta'){
      const [question,...options]=text.split('|').map(x=>x.trim());clean(question,100);
      requireThat(options.length>=2&&options.length<=5&&options.every(x=>x&&x.length<=40)&&new Set(options).size===options.length);
      prune(store,guild,'polls',now);const id=short();
      store.put(guild,'polls',id,{question,options,votes:{},expires:now+day},100);
      return 'Ankieta '+id+': '+question+'\n'+options.map((x,i)=>(i+1)+'. '+x).join('\n')+'\nGłos: '+id+' 1';
    }
    if(action==='glos'||action==='wyniki'){
      prune(store,guild,'polls',now);
      if(action==='wyniki'&&!text.trim())return store.list(guild,'polls').slice(0,12).map(x=>x.key+' • '+x.data.question).join('\n')||'Brak aktywnych ankiet.';
      const [id,n]=text.trim().split(/\s+/),p=store.get(guild,'polls',id);requireThat(p&&p.expires>now,404);
      if(action==='glos'){
        const choice=Number(n);requireThat(Number.isInteger(choice)&&choice>=1&&choice<=p.options.length);
        requireThat(Object.hasOwn(p.votes,user)||Object.keys(p.votes).length<5000,409);
        p.votes[user]=choice;store.put(guild,'polls',id,p,100);return 'Głos zapisany.';
      }
      return p.question+'\n'+p.options.map((x,i)=>x+': '+Object.values(p.votes).filter(v=>v===i+1).length).join('\n');
    }
    if(action==='cytat'){
      if(text==='usuń'){for(const x of store.list(guild,'quotes',100))if(x.data.owner===user)store.remove(guild,'quotes',x.key);return 'Usunięto Twoje cytaty.';}
      const quote=clean(text,140);
      store.put(guild,'quotes',short(),{owner:user,quote},100);return 'Dodano Twój cytat. Możesz go usunąć komendą cytat tekst:usuń.';
    }
    if(action==='cytaty')return store.list(guild,'quotes').slice(0,10).map(x=>'„'+x.data.quote+'”').join('\n')||'Brak cytatów.';
    if(action==='pojedynek'){
      const waiting=store.get(guild,'game','duel');
      if(text==='anuluj'){if(waiting?.user===user)store.remove(guild,'game','duel');return 'Anulowano oczekiwanie.';}
      if(!waiting||waiting.expires<=now){store.put(guild,'game','duel',{user,expires:now+hour});return 'Czekasz na drugiego ochotnika. Kolejna osoba uruchamia pojedynek.';}
      if(waiting.user===user)return 'Już czekasz na przeciwnika.';
      store.remove(guild,'game','duel');return pick(2)?'Wygrywasz pojedynek z ochotnikiem!':'Drugi ochotnik wygrał pojedynek!';
    }
    if(action==='boss'){
      const key=String(Math.floor(now/day));
      const b=store.get(guild,'game','boss');
      const boss=b?.day===key?b:{day:key,hp:1000,hit:{}};
      if(boss.hp<=0)return 'Boss został pokonany. Następny pojawi się jutro.';
      if((boss.hit[user]||0)>now-hour)return 'Kolejny atak będzie dostępny za godzinę.';
      if(!Object.hasOwn(boss.hit,user))requireThat(Object.keys(boss.hit).length<10000,409);
      const damage=15+pick(36);boss.hp=Math.max(0,boss.hp-damage);boss.hit[user]=now;
      store.put(guild,'game','boss',boss);return 'Zadajesz '+damage+' obrażeń. Boss: '+boss.hp+'/1000 HP.'+(boss.hp===0?' Tawerna zwyciężyła!':'');
    }
    const challenges=['Zaproś znajomego do wspólnej gry.','Wygraj rundę z nietypową strategią.','Wymyśl nazwę fikcyjnego bossa.','Zrób screenshot wyjątkowej chwili w grze.'];
    return 'Dzisiejsze wyzwanie: '+challenges[Math.floor(now/day)%challenges.length];
  }
  return null;
}
