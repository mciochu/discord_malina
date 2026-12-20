import {drafts as onboardingDraft} from './onboarding.js';
import {draft as activityDraft} from './activity.js';
const bots=[
  ['Martine','Rola o nazwie integracji. Konfiguracja wymaga potwierdzenia.','studio, aktywność','Kod alertu po pierwszym zdarzeniu LIVE i poziomy; test TikFinity oraz automatyczne nowe filmy pozostają do wykonania.'],
  ['carl-bot','Rola o nazwie integracji. Konfiguracja wymaga potwierdzenia.','powitania, AutoMod','Przycisk i reakcja, własne panele; stan weryfikacji i role trzeba przetestować.'],
  ['Dyno','Rola o nazwie integracji. Konfiguracja wymaga potwierdzenia.','moderacja, aktywność, AutoMod','Rozdzielne logi i moderacja, własne reguły; zachowujemy istniejący natywny AutoMod.'],
  ['Mimu','Rola o nazwie integracji. Konfiguracja wymaga potwierdzenia.','powitania, tawerna, skarbiec','Powitania z grafiką, własne wiadomości i ekonomia; starych sald nie znamy.'],
  ['OwO','Rola o nazwie integracji. Konfiguracja wymaga potwierdzenia.','tawerna, skarbiec','Kolekcje i minigry własne; bez kopiowania obcej bazy.'],
  ['.fmbot','Rola o nazwie integracji. Konfiguracja wymaga potwierdzenia.','muzyka','Last.fm: publiczne statystyki. Klucz API i test wymagane.'],
  ['Musico','Rola o nazwie integracji. Konfiguracja wymaga potwierdzenia.','muzyka','Odtwarzacz lokalnej biblioteki Ogg Opus; brak odtwarzania z platform streamingowych.']
];
const find=(channels,term)=>channels.find(c=>['GuildText','GuildAnnouncement','GuildNews'].includes(c.type)&&c.name.toLowerCase().includes(term));
export function migrationPlan(inv){
  if(!inv)return null;
  const roles=inv.roles||[],channels=inv.channels||[];
  const byName=n=>roles.find(r=>r.name===n);
  const verify=byName('Zweryfikowany'),start=byName('Nowy członek'),me=roles.find(r=>r.name==='Malina');
  const targets=Object.fromEntries(['lobby','boosts','weryfikacja','auto-role','level-up','logi-ogólne','logi-wiadomości','logi-głosowe','logi-użytkownicy','muzyka','streamy','kody','nowości','pomoc','wspólne-granie','komendy'].map(term=>[term,find(channels,term)?.id||null]));
  const blockers=[];
  for(const r of [start,verify].filter(Boolean)){
    if(!r.editable)blockers.push(r.name+': rola poza hierarchią Maliny lub chroniona.');
    if(r.permissions?.includes('MentionEveryone'))blockers.push(r.name+': uprawnienie MentionEveryone — wymaga przeglądu przed automatycznym nadawaniem.');
    if(r.permissions?.some(p=>['CreateGuildExpressions','CreateEvents'].includes(p)))blockers.push(r.name+': dodatkowe uprawnienia do tworzenia zasobów; wymagają przeglądu.');
  }
  if(me?.permissions?.includes('Administrator'))blockers.push('Malina ma Administrator; docelowo potrzebne są tylko wymagane uprawnienia. Administrator nie omija hierarchii ról.');
  return {bots:bots.filter(b=>roles.some(r=>r.name.toLowerCase()===b[0].toLowerCase())).map(([bot,evidence,modules,remaining])=>({bot,evidence:evidence,modules,remaining})),targets,blockers,suggested:{verified:verify?.id||null,starter:start?.id||null,emoji:'✅'}};
}
export function seedDrafts(store,g,inv){
  const plan=migrationPlan(inv);
  if(!plan)return false;
  const p=plan.targets,o=onboardingDraft(store,g),a=activityDraft(store,g),music=store.get(g,'music','draft')||{};
  // Fill missing channel assignments only; preserve existing drafts and never activate them.
  o.greeting.channel||=p.lobby;o.farewell.channel||=p.lobby;o.boost.channel||=p.boosts;o.verify.channel||=p.weryfikacja;o.roles.channel||=p['auto-role'];
  if(!o.verify.role)o.verify.role=plan.suggested.verified;
  if(!o.verify.remove)o.verify.remove=plan.suggested.starter;
  if(!o.joinRole)o.joinRole=plan.suggested.starter;
  if(!store.get(g,'onboarding','draft')?.verify){o.verify.method='reaction';o.verify.emoji=plan.suggested.emoji;}
  a.xp.channel||=p['level-up'];a.logs.channel||=p['logi-ogólne'];a.logs.messageChannel||=p['logi-wiadomości'];a.logs.voiceChannel||=p['logi-głosowe'];a.logs.memberChannel||=p['logi-użytkownicy'];
  music.requestChannel||=p.muzyka;
  store.put(g,'onboarding','draft',o);store.put(g,'activity','draft',a);store.put(g,'music','draft',music);
  return true;
}
