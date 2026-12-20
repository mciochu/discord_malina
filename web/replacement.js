import {input,select} from './common.js';
const textKinds=['GuildText','GuildAnnouncement','GuildNews'];
export function onboardingView(ctx){
  const {el,box,block,row,title,note,field,button,pill,server,active,save,navigate}=ctx;
  const data=server.suite?.onboarding;
  if(!data||!server.inventory)return box(note('Włącz przegląd serwera.'));
  const d=data.draft,channels=server.inventory.channels.filter(c=>c.view&&c.send&&textKinds.includes(c.type)),roles=server.inventory.roles.filter(r=>r.id!==server.id&&!r.managed);
  const channel=(current,term)=>select([['','Nie wybrano'],...channels.map(c=>[c.id,c.name])],current||'');
  const role=(current)=>select([['','Nie wybrano'],...roles.map(r=>[r.id,r.name+(r.editable?'':' (chroniona / poza hierarchią)')])],current||'');
  const suggest=(x,term)=>{const c=channels.find(c=>c.name.toLowerCase().includes(term));return c?button('Użyj: '+c.name,()=>{x.value=c.id;x.dispatchEvent(new Event('change'));},'ghost'):null;};
  const saveDraft=(section,value)=>save('onboarding',{action:'draft',section,value},'Zapisano szkic. Discord bez zmian.');
  const sample=s=>s.replaceAll('{user}','Podróżnik').replaceAll('{server}',server.name).replaceAll('{count}',String(server.memberCount||46));
  function greet(kind,label,term){
    const cfg=d[kind],ch=channel(cfg.channel),t=input(cfg.title,'text',{maxLength:100}),msg=el('textarea');msg.value=cfg.text;msg.maxLength=1500;msg.rows=3;
    const color=input('#'+cfg.color.toString(16).padStart(6,'0'),'color'),embed=input(cfg.embed,'checkbox'),image=input(cfg.image||'','url',{maxLength:1000}),avatar=input(cfg.avatar,'checkbox'),footer=input(cfg.footer||'','text',{maxLength:200}),preview=el('div','preview');
    function render(){preview.replaceChildren(...[embed.checked?el('strong','',sample(t.value)):null,el('p','',sample(msg.value)),embed.checked&&avatar.checked?note('Miniatura: awatar członka'):null,embed.checked&&image.value?note('Grafika: '+image.value):null,embed.checked&&footer.value?note(sample(footer.value)):null].filter(Boolean));}
    t.oninput=msg.oninput=image.oninput=footer.oninput=embed.onchange=avatar.onchange=render;render();
    return box(title(label),field('Kanał',ch),suggest(ch,term),field('Tytuł',t),field('Treść',msg),field('Embed',embed),field('Kolor embeda',color),field('Miniatura awatara',avatar),field('Grafika (adres Discord CDN)',image),field('Stopka',footer),note('Zmienne: {user}, {server}, {count}. Podgląd nie wysyła wiadomości.'),title('Podgląd'),preview,
      button('Zapisz szkic',()=>saveDraft(kind,{channel:ch.value||null,text:msg.value,title:t.value,color:parseInt(color.value.slice(1),16),embed:embed.checked,image:image.value.trim()||null,avatar:avatar.checked,footer:footer.value}),'primary'));
  }
  const v=d.verify,vc=channel(v.channel),vr=role(v.role),remove=role(v.remove),vt=input(v.title,'text',{maxLength:100}),vm=el('textarea'),label=input(v.label,'text',{maxLength:80}),age=input(v.minAge,'number',{min:0,max:365});
  vm.value=v.text;vm.maxLength=1500;
  const method=select([['button','Przycisk'],['reaction','Reakcja emoji (jak Carl-bot)']],v.method||'button');
  const emoji=select([...['✅','☑️','👍','⭐','💜','✨'].map(x=>[x,x]),...(server.inventory.emojis||[]).map(x=>[x.id,':'+x.name+':'])],v.emoji||'✅');
  const r=d.roles,rc=channel(r.channel),rt=input(r.title,'text',{maxLength:100}),rm=el('textarea');rm.value=r.text;rm.maxLength=1500;
  const roleChecks=roles.map(x=>[x,input(r.items.some(i=>i.id===x.id),'checkbox'),input(r.items.find(i=>i.id===x.id)?.label||x.name.slice(0,80),'text',{maxLength:80})]);
  const jr=role(d.joinRole),verPreview=el('div','preview'),rolePreview=el('div','preview');
  const update=()=>{verPreview.replaceChildren(el('strong','',vt.value),el('p','',vm.value),el('span','pill',method.value==='reaction'?(emoji.selectedOptions[0]?.text||'✅'):label.value));rolePreview.replaceChildren(el('strong','',rt.value),el('p','',rm.value),...roleChecks.filter(([,x])=>x.checked).map(([, ,t])=>el('span','pill',t.value)));};
  vt.oninput=vm.oninput=label.oninput=rt.oninput=rm.oninput=method.onchange=emoji.onchange=update;
  for(const [,x,t] of roleChecks){x.onchange=t.oninput=update;}update();
  const live=active('onboarding');
  return block(
    box(title('Centrum powitań i weryfikacji'),pill(data.active?'Konfiguracja aktywna':'Tryb szkicu',!!data.active),note('Zapis szkicu nigdy nie wysyła wiadomości ani nie zmienia ról. Aktywacja i publikacja są osobnymi operacjami.'),
      note(data.memberIntent?'Intencja członków jest skonfigurowana.':'Powitania, pożegnania, boosty i role startowe wymagają Guild Members Intent. Możesz przygotować szkice już teraz.'),
      !live?button('Moduły',()=>navigate('Moduły')):row(button('Aktywuj szkic',()=>{if(confirm('Aktywować konfigurację? Od tej chwili będzie reagować na nowe zdarzenia.'))return save('onboarding',{action:'activate'},'Aktywowano.');}),data.active?button('Wyłącz konfigurację',()=>save('onboarding',{action:'deactivate'},'Wyłączono.')):null)),
    greet('greeting','Powitania','lobby'),greet('farewell','Pożegnania','lobby'),greet('boost','Podziękowania za boost','boosts'),
    box(title('Rola startowa'),field('Rola nowego członka',jr),note('Rola musi być poniżej Maliny i nie mieć ryzykownych uprawnień.'),button('Zapisz szkic',()=>saveDraft('joinRole',jr.value||null),'primary')),
    box(title('Weryfikacja regulaminu'),field('Kanał',vc),suggest(vc,'weryfikacja'),field('Rola po akceptacji',vr),field('Rola do odebrania (opcjonalna)',remove),field('Minimalny wiek konta w dniach',age),field('Tytuł',vt),field('Treść',vm),field('Metoda weryfikacji',method),field('Emoji reakcji',emoji),field('Etykieta przycisku',label),title('Podgląd'),verPreview,
      button('Zapisz szkic',()=>saveDraft('verify',{channel:vc.value||null,title:vt.value,text:vm.value,role:vr.value||null,remove:remove.value||null,label:label.value,minAge:Number(age.value),method:method.value,emoji:emoji.value}),'primary'),
      live&&data.active?button('Opublikuj aktywny panel',()=>{if(confirm('Wysłać panel weryfikacji na Discord?'))return save('onboarding',{action:'publish',kind:'verify'},'Opublikowano.');}):null),
    box(title('Auto-role — przyciski'),field('Kanał',rc),suggest(rc,'auto-role'),field('Tytuł',rt),field('Treść',rm),note('Maksymalnie 20 ról. Nie dodawaj ról administracyjnych ani ról weryfikacji.'),
      ...roleChecks.map(([r,x,t])=>row(field(r.name,x),field('Etykieta',t))),title('Podgląd'),rolePreview,
      button('Zapisz szkic',()=>saveDraft('roles',{channel:rc.value||null,title:rt.value,text:rm.value,items:roleChecks.filter(([,x])=>x.checked).map(([r,,t])=>({id:r.id,label:t.value}))}),'primary'),
      live&&data.active?button('Opublikuj aktywny panel',()=>{if(confirm('Wysłać panel wyboru ról na Discord?'))return save('onboarding',{action:'publish',kind:'roles'},'Opublikowano.');}):null)
  );
}
export function activityView(ctx){
  const {el,box,block,row,title,note,field,button,pill,server,active,save,navigate}=ctx;
  const data=server.suite?.activity;
  if(!data||!server.inventory)return box(note('Włącz przegląd serwera.'));
  const d=data.draft,channels=server.inventory.channels.filter(c=>c.view&&textKinds.includes(c.type)),roles=server.inventory.roles.filter(r=>r.id!==server.id&&!r.managed);
  const channel=(current)=>select([['','Nie wybrano'],...channels.filter(c=>c.send).map(c=>[c.id,c.name])],current||'');
  const suggest=(x,term)=>{const c=channels.find(c=>c.send&&c.name.toLowerCase().includes(term));return c?button('Użyj: '+c.name,()=>{x.value=c.id;},'ghost'):null;};
  const saveDraft=(section,value)=>save('activity',{action:'draft',section,value},'Zapisano szkic bez zmian Discorda.');
  const xp=d.xp,xc=channel(xp.channel),xe=input(xp.enabled,'checkbox'),amount=input(xp.amount,'number',{min:1,max:100}),cool=input(xp.cooldown,'number',{min:30,max:3600});
  const ignore=channels.map(c=>[c,input(xp.ignore.includes(c.id),'checkbox')]);
  const rewards=roles.map(r=>[r,input(xp.rewards.find(x=>x.role===r.id)?.level||0,'number',{min:0,max:100})]);
  const l=d.logs,lc=channel(l.channel),lmsg=channel(l.messageChannel),lvoice=channel(l.voiceChannel),lmember=channel(l.memberChannel),events=l.events,checkEvents=['join','leave','role','channel','ban','unban','raid','message-edit','message-delete','voice','member-role'].map((k,i)=>[k,['Dołączenie','Odejście','Zmiana roli','Zmiana kanału','Ban','Odbanowanie','Alert raid','Edycja wiadomości','Usunięcie wiadomości','Połączenia głosowe','Role członków'][i],input(events.includes(k),'checkbox')]);
  const count=input(l.raidCount,'number',{min:3,max:100}),seconds=input(l.raidSeconds,'number',{min:15,max:300});
  const re=input(d.responses.enabled,'checkbox'),responseRows=el('div',''),res=[];
  function addResponse(v={trigger:'',reply:'',channel:null}){
    if(res.length>=40)return;
    const t=input(v.trigger,'text',{maxLength:80}),reply=input(v.reply,'text',{maxLength:1500}),c=channel(v.channel);
    const item={t,reply,c};res.push(item);
    const entry=box(field('Dokładna fraza',t),field('Odpowiedź',reply),field('Kanał (brak = wszystkie)',c),button('Usuń wiersz',()=>{res.splice(res.indexOf(item),1);entry.remove();},'ghost'));
    responseRows.append(entry);
  }
  for(const x of d.responses.items)addResponse(x);
  const st=d.star,sc=channel(st.channel),threshold=input(st.threshold,'number',{min:2,max:20}),sources=channels.map(c=>[c,input(st.sources.includes(c.id),'checkbox')]);
  const gc=channel(d.giveaways.channel),prize=input('','text',{maxLength:100}),ends=input('','datetime-local'),winners=input(1,'number',{min:1,max:10});
  const live=active('activity');
  const details=(label,content)=>{const e=el('details','create-panel',el('summary','',label),content);return e;};
  return block(box(title('Poziomy i aktywność'),pill(data.active?'Aktywne':'Tryb szkicu',!!data.active),note('Naliczanie XP używa wyłącznie ID, czasu i kanału — bez archiwizowania treści wiadomości. Użytkownik może usunąć XP i wyłączyć naliczanie.'),
    note(data.messageEvents?'Zdarzenia wiadomości dostępne.':'Zdarzenia wiadomości wymagają MALINA_ENABLE_MESSAGE_EVENTS=1. Autoresponder wymaga również Message Content Intent.'),
    live?row(button('Aktywuj szkic',()=>{if(confirm('Aktywować funkcje aktywności?'))return save('activity',{action:'activate'},'Aktywowano.');}),data.active?button('Wyłącz konfigurację',()=>save('activity',{action:'deactivate'},'Wyłączono.')):null):button('Moduły',()=>navigate('Moduły'))),
    box(title('Poziomy i XP'),field('Naliczaj XP',xe),field('Kanał level-up',xc),suggest(xc,'level-up'),field('XP za aktywność',amount),field('Cooldown (sekundy)',cool),
      details('Wykluczone kanały',block(...ignore.map(([c,x])=>field(c.name,x)))),details('Nagrody za poziomy (0 = brak)',block(...rewards.map(([r,x])=>field(r.name,x)))),
      button('Zapisz szkic',()=>saveDraft('xp',{enabled:xe.checked,channel:xc.value||null,amount:Number(amount.value),cooldown:Number(cool.value),ignore:ignore.filter(([,x])=>x.checked).map(([c])=>c.id),rewards:rewards.filter(([,x])=>Number(x.value)>0).map(([r,x])=>({role:r.id,level:Number(x.value)}))}),'primary')),
    box(title('Logi i wykrywanie raidów'),field('Logi ogólne',lc),suggest(lc,'logi-ogólne'),field('Logi wiadomości',lmsg),suggest(lmsg,'logi-wiadomości'),field('Logi głosowe',lvoice),suggest(lvoice,'logi-głosowe'),field('Logi użytkowników',lmember),suggest(lmember,'logi-użytkownicy'),note('Kanał musi być niewidoczny dla @everyone. Rejestrujemy rodzaj zdarzenia i niezbędne identyfikatory, bez treści rozmów i nazw prywatnych kanałów.'),...checkEvents.map(([,label,x])=>field(label,x)),field('Próg dołączeń',count),field('Okno czasu (s)',seconds),
      button('Zapisz szkic',()=>saveDraft('logs',{channel:lc.value||null,messageChannel:lmsg.value||null,voiceChannel:lvoice.value||null,memberChannel:lmember.value||null,events:checkEvents.filter(([, ,x])=>x.checked).map(([k])=>k),raidCount:Number(count.value),raidSeconds:Number(seconds.value)}),'primary')),
    box(title('Autoresponder i tagi'),field('Włącz odpowiedzi',re),note('Tylko dokładna fraza, bez skryptów i bez pingowania. Nie zapisujemy treści odebranych wiadomości.'),responseRows,button('Dodaj odpowiedź',()=>addResponse()),
      button('Zapisz szkic',()=>saveDraft('responses',{enabled:re.checked,items:res.map(x=>({trigger:x.t.value,reply:x.reply.value,channel:x.c.value||null}))}),'primary')),
    box(title('Starboard'),field('Kanał wyróżnień',sc),field('Liczba gwiazdek ⭐',threshold),note('Tylko wybrane publiczne kanały; publikowany jest link, nie kopia rozmowy.'),
      details('Kanały źródłowe',block(...sources.map(([c,x])=>field(c.name,x)))),button('Zapisz szkic',()=>saveDraft('star',{channel:sc.value||null,sources:sources.filter(([,x])=>x.checked).map(([c])=>c.id),threshold:Number(threshold.value)}),'primary')),
    box(title('Konkursy'),field('Kanał konkursów',gc),button('Zapisz szkic',()=>saveDraft('giveaways',{channel:gc.value||null}),'primary'),
      live&&data.active?block(field('Nagroda (bez opłat za udział)',prize),field('Termin',ends),field('Liczba zwycięzców',winners),button('Ogłoś konkurs',()=>{if(confirm('Opublikować konkurs?'))return save('activity',{action:'giveaway',prize:prize.value,ends:new Date(ends.value).getTime(),winners:Number(winners.value)},'Ogłoszono.');}),
      ...data.giveaways.map(x=>row(block(el('strong','',x.prize),note(x.key+' • '+x.participants+' uczestników • '+new Date(x.ends).toLocaleString('pl-PL'))),x.state==='open'&&x.ends<=Date.now()?button('Losuj',()=>{if(confirm('Wylosować zwycięzców?'))return save('activity',{action:'draw',id:x.key},'Zakończono konkurs.');}):pill(x.state==='open'?'Otwarty':'Zamknięty',x.state==='closed')))):null),
    box(title('Komendy'),note('/poziomy poziom, ranking, ranking-tak, ranking-nie, usun, wlacz, konkursy, dolacz, wycofaj.'))
  );
}
export function automodView(ctx){
  const {el,box,block,row,title,note,field,button,server,active,save,call}=ctx;
  if(!server.inventory||!server.suite?.automod)return box(note('Włącz przegląd serwera.'));
  const data=server.suite.automod,d=data.draft;
  const keywords=el('textarea');keywords.value=d.keywords.join('\n');keywords.rows=5;
  const limit=input(d.mentionLimit,'number',{min:1,max:50}),b=input(d.block,'checkbox');
  const channels=server.inventory.channels.filter(c=>c.view&&textKinds.includes(c.type)),roles=server.inventory.roles.filter(r=>r.id!==server.id&&!r.managed);
  const ch=select([['','Brak alertów'],...channels.filter(c=>c.send).map(c=>[c.id,c.name])],d.alertChannel||'');
  const roleChecks=roles.map(r=>[r,input(d.exemptRoles.includes(r.id),'checkbox')]),channelChecks=channels.map(c=>[c,input(d.exemptChannels.includes(c.id),'checkbox')]);
  const details=(label,items)=>el('details','create-panel',el('summary','',label),block(...items));
  const actual=el('div','');
  return box(title('Natywny AutoMod Discorda'),button('Odczytaj istniejące reguły',async()=>{const r=await call('automod-list',{});actual.replaceChildren(...r.rules.map(x=>note(x.name+' • '+(x.enabled?'aktywna':'wyłączona')+' • '+(x.owned?'Malina':'reguła serwera / inna aplikacja'))));}),actual,note('Szkic niczego nie zmienia. Malina może później przygotować własne WYŁĄCZONE reguły. Aktywacja wymaga osobnego potwierdzenia. Istniejące reguły innych botów pozostają nienaruszone.'),
    field('Filtr słów (jedno na linię)',keywords),field('Limit wzmianek',limit),field('Blokuj wiadomości',b),field('Prywatny kanał alertów',ch),
    details('Wyjątki: role',roleChecks.map(([r,x])=>field(r.name,x))),details('Wyjątki: kanały',channelChecks.map(([c,x])=>field(c.name,x))),
    button('Zapisz szkic',()=>save('automod',{action:'draft',value:{keywords:keywords.value.split('\n').map(s=>s.trim()).filter(Boolean),mentionLimit:Number(limit.value),block:b.checked,alertChannel:ch.value||null,exemptRoles:roleChecks.filter(([,x])=>x.checked).map(([r])=>r.id),exemptChannels:channelChecks.filter(([,x])=>x.checked).map(([c])=>c.id)}},'Zapisano szkic.'),'primary'),
    active('automod')?block(...[['keywords','Słowa kluczowe'],['mentions','Spam wzmianek']].map(([kind,label])=>box(title(label),note(data.rules[kind]?'Reguła przygotowana: '+data.rules[kind]:'Brak przygotowanej reguły.'),
      row(button('Przygotuj wyłączoną',()=>{if(confirm('Utworzyć lub zaktualizować wyłączoną regułę?'))return save('automod',{action:'prepare',kind},'Przygotowano.');}),data.rules[kind]?button('Włącz',()=>{if(confirm('Włączyć regułę blokowania/alertów?'))return save('automod',{action:'enable',kind},'Włączono.');}):null,data.rules[kind]?button('Wyłącz',()=>{if(confirm('Wyłączyć regułę Discorda?'))return save('automod',{action:'disable',kind},'Wyłączono.');}):null)))):note('Włącz moduł AutoMod dopiero podczas migracji.')
  );
}
export function musicView(ctx){
  const {el,box,block,row,title,note,field,button,server,active,save}=ctx;
  if(!server.inventory||!server.suite?.music)return box(note('Włącz przegląd.'));
  const d=server.suite.music,channels=server.inventory.channels.filter(c=>c.view&&textKinds.includes(c.type));
  const ch=select([['','Nie wybrano'],...channels.map(c=>[c.id,c.name])],d.draft.requestChannel||'');
  const voice=select([['','Wyłączony'],...server.inventory.channels.filter(c=>c.type==='GuildVoice'&&c.view).map(c=>[c.id,c.name])],d.draft.voiceChannel||'');
  const dj=select([['','Tylko administratorzy'],...server.inventory.roles.filter(r=>r.id!==server.id&&!r.managed).map(r=>[r.id,r.name])],d.draft.djRole||'');
  const suggested=channels.find(c=>c.name.toLowerCase().includes('muzyka'));
  return block(box(title('Last.fm i muzyka'),note(d.lastfm?'Klucz Last.fm skonfigurowany.':'Wymaga klucza API Last.fm w prywatnej konfiguracji bota. Klucz nie jest widoczny w panelu.'),
    note('Publiczne statystyki ostatnich odsłuchań, najczęściej słuchanych artystów, utworów i albumów. Bez haseł i bez synchronizacji prywatnej historii.'),
    note('/muzyka konto, teraz, ostatnie, artysci, utwory, albumy, usun.')),
    box(title('Kolejka propozycji'),field('Kanał muzyki',ch),suggested?button('Użyj: '+suggested.name,()=>{ch.value=suggested.id;},'ghost'):null,
    field('Kanał głosowy odtwarzacza',voice),field('Rola DJ',dj),button('Zapisz szkic',()=>save('music',{action:'draft',channel:ch.value||null,voiceChannel:voice.value||null,djRole:dj.value||null},'Zapisano szkic.'),'primary'),
    active('music')?button('Aktywuj szkic',()=>{if(confirm('Aktywować konfigurację?'))return save('music',{action:'activate'},'Zapisano.');}):null,
    note('Gracze dodają linki komendą /muzyka dodaj. Linki są propozycjami, nie źródłami audio.'),
    ...d.queue.map(x=>row(block(el('strong','',x.label),note(x.url)),active('music')?button('Usuń',()=>save('music',{action:'remove',id:x.id},'Usunięto.')):null)),
    !d.queue.length?note('Brak propozycji.'):null),
    box(title('Odtwarzacz głosowy'),note(d.audioConfigured?'Biblioteka audio skonfigurowana.':'Wymaga katalogu MALINA_AUDIO_DIR z legalnie udostępnionymi plikami Ogg Opus.'),note('/odtwarzacz biblioteka, graj, kolejka, pauza, wznow, pomin, stop. Bez nagrywania głosu.'),note(d.audio?'Stan: '+d.audio.status+' • '+(d.audio.current||'—')+' • '+d.audio.queue.length+' w kolejce':'Odtwarzacz nieaktywny.')));
}

export function migrationView(ctx){
  const {el,box,block,row,title,note,button,server,save,navigate}=ctx;
  const m=server.suite?.migration;if(!m)return box(note('Włącz przegląd serwera.'));
  const names=new Map((server.inventory?.channels||[]).map(c=>[c.id,c.name]));
  return block(box(title('Migracja botów do Maliny'),note('Plan na podstawie struktury serwera. Nie usuwamy botów, nie wysyłamy wiadomości i nie zmieniamy uprawnień podczas przygotowań.'),button('Uzupełnij brakujące szkice',()=>{if(confirm('Wypełnić brakujące kanały i proponowane role w szkicach? Nic nie zostanie aktywowane.'))return save('migration-seed',{},'Uzupełniono szkice.');},'primary')),
    box(title('Boty do zastąpienia'),...m.bots.map(b=>box(title(b.bot),note(b.evidence),note('Moduły: '+b.modules),note(b.remaining)))),
    box(title('Istniejące kanały'),...Object.entries(m.targets).map(([k,id])=>row(el('strong','',k),note(names.get(id)||'Nie znaleziono')))),
    box(title('Blokery przed przełączeniem'),...m.blockers.map(x=>note('⚠ '+x)),note('Nie przesuwamy roli Maliny ani nie zmieniamy ról członków automatycznie.')),
    box(title('Konfiguracja'),row(button('Powitania',()=>navigate('Powitania')),button('Aktywność',()=>navigate('Aktywność')),button('Muzyka',()=>navigate('Muzyka'))))
  );
}
export function economyView(ctx){
  const {el,box,block,row,title,note,field,button,pill,server,active,save}=ctx;
  const data=server.suite?.economy;if(!data)return box(note('Brak danych.'));
  const d=data.draft,currency=input(d.currency,'text',{maxLength:24}),daily=input(d.daily,'number',{min:1,max:1000}),cool=input(d.huntCooldown,'number',{min:15,max:1440}),list=el('div',''),items=[];
  function add(item={id:'',name:'',price:25}){
    if(items.length>=40)return;
    const id=input(item.id,'text',{maxLength:24}),name=input(item.name,'text',{maxLength:60}),price=input(item.price,'number',{min:1,max:100000}),entry={id,name,price};items.push(entry);
    const panel=box(field('ID (małe litery, cyfry, -)',id),field('Nazwa kosmetyku',name),field('Cena',price),button('Usuń wiersz',()=>{items.splice(items.indexOf(entry),1);panel.remove();},'ghost'));list.append(panel);
  }
  for(const item of d.items)add(item);
  return block(box(title('Skarbiec'),pill(data.active?'Aktywny':'Szkic',!!data.active),note('Fikcyjne monety — bez pieniędzy, zakładów i wypłat. Wspólne saldo z kartami Tawerny. Poziomy aktywności Discorda są osobne.'),
    field('Nazwa waluty',currency),field('Dzienna nagroda',daily),field('Odnowienie polowania (min)',cool),title('Sklep kosmetyczny'),list,button('Dodaj przedmiot',()=>add()),
    button('Zapisz szkic',()=>save('economy',{action:'draft',value:{currency:currency.value,daily:Number(daily.value),huntCooldown:Number(cool.value),items:items.map(x=>({id:x.id.value,name:x.name.value,price:Number(x.price.value)}))}},'Zapisano szkic.'),'primary'),
    active('economy')?row(button('Aktywuj szkic',()=>{if(confirm('Aktywować skarbiec?'))return save('economy',{action:'activate'},'Aktywowano.');}),data.active?button('Wyłącz konfigurację',()=>save('economy',{action:'deactivate'},'Wyłączono.')):null):note('Moduł wyłączony — nadal można przygotowywać szkic.')),
    box(title('Rozrywka'),note('/skarbiec saldo, daily, sklep, kup, ekwipunek, polowanie, zoo, walka, usun. Polowania dają kolekcjonerskie zwierzęta; walki z NPC nie odbierają waluty ani przedmiotów.')));
}
