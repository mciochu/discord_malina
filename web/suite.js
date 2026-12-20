import {input,select} from './common.js';

function download(data,name) {
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
export function suiteView(ctx,section) {
  const {el,box,block,row,title,note,field,button,pill,server,active,save,toast,call,navigate}=ctx;
  const suite=server.suite||{jobs:[],snapshots:[],undo:[],community:{},health:{}};
  const go=(id,label)=>box(title(label),note('Włącz ten moduł w ustawieniach serwera.'),button('Moduły',()=>navigate('Moduły')));
  const date=t=>new Date(t).toLocaleString('pl-PL');
  if(section==='Archiwum') {
    const name=input('Kopia '+new Date().toLocaleDateString('pl-PL'),'text',{maxLength:100});
    return block(
      box(title('Kopie struktury'),note('Kopia metadanych serwera, ról, kategorii i nadpisań uprawnień. Nie zawiera historii rozmów. Nie odtwarza automatycznie usuniętych obiektów.'),
        active('archive')?block(field('Nazwa kopii',name),button('Zapisz kopię',()=>save('archive',{action:'snapshot',name:name.value.trim()},'Zapisano kopię.'),'primary')):go('archive','Archiwum'),
        ...suite.snapshots.map(s=>row(block(el('strong','',s.name),note(date(s.updated))),
          button('JSON',async()=>download(await call('snapshot-download',{id:s.key}),'malina-structure-'+s.key+'.json')),
          active('archive')?button('Usuń',()=>{if(confirm('Usunąć kopię '+s.name+'?'))return save('archive',{action:'delete',id:s.key},'Usunięto kopię.');}):null)),
        !suite.snapshots.length?note('Brak kopii.'):null),
      box(title('Cofanie zmian'),note('Tylko bezpieczne zmiany pól. Malina sprawdzi aktualne wartości i odmówi przy konflikcie.'),
        ...suite.undo.map(u=>row(block(el('strong','',u.target),note(u.op+' • '+date(u.updated))),button('Cofnij',()=>{if(confirm('Cofnąć zmianę '+u.target+'?'))return save('undo',{id:u.key},'Cofnięto zmianę.');}))),
        !suite.undo.length?note('Brak odwracalnych operacji.'):null)
    );
  }
  if(section==='Laboratorium') {
    const channels=server.inventory?.channels.filter(c=>c.view&&c.send&&['GuildText','GuildAnnouncement'].includes(c.type))||[];
    const channel=select(channels.map(c=>[c.id,'# '+c.name]));
    const message=el('textarea');message.maxLength=2000;message.rows=4;
    const when=input('','datetime-local');
    const statuses={pending:'Oczekuje',sending:'Wysyłanie',sent:'Zakończono',failed:'Odrzucono',uncertain:'Niepotwierdzone',cancelled:'Anulowano'};
    return block(box(title('Harmonogram ogłoszeń'),note('Wysyłka sprawdzi ponownie uprawnienia. Nie ponawiamy niepewnej publikacji.'),
      active('automation')?block(field('Kanał',channel),field('Treść',message),field('Termin lokalny',when),
        button('Zaplanuj',()=>{const due=new Date(when.value).getTime();if(!channel.value||!message.value.trim()||!Number.isFinite(due))return toast('Uzupełnij pola.',true);if(confirm('Zaplanować ogłoszenie na '+date(due)+'?'))return save('automation',{action:'schedule',channel:channel.value,content:message.value,due},'Zaplanowano.');},'primary')):go('automation','Harmonogram'),
      ...suite.jobs.map(j=>row(block(el('strong','',date(j.due)),note((statuses[j.state]||j.state)+(j.kind==='temporaryRole'?' • wygaśnięcie roli':j.kind==='action'?' • operacja administracyjna':''))),j.state==='pending'&&j.kind!=='temporaryRole'?button('Anuluj',()=>{if(confirm('Anulować zaplanowane ogłoszenie?'))return save('job-cancel',{id:j.id},'Anulowano.');}):null)),
      !suite.jobs.length?note('Kolejka jest pusta.'):null),
      box(title('Stan bota'),note('Uptime: '+(suite.health.uptime??'—')+' s • ping: '+(suite.health.ping??'—')+' ms • RAM: '+(suite.health.memory??'—')+' MB'))
    );
  }
  if(section==='Moderacja') {
    const member=input('','text',{placeholder:'ID użytkownika Discord'});
    const reason=input('','text',{maxLength:300});
    const minutes=input(10,'number',{min:1,max:40320});
    const action=select([['timeout','Wycisz'],['untimeout','Zdejmij wyciszenie'],['warn','Zapisz ostrzeżenie'],['kick','Wyrzuć'],['ban','Zbanuj bez usuwania wiadomości'],['unban','Odbanuj']]);
    return active('moderation')?box(title('Moderacja użytkowników'),note('Operacje wymagają odpowiednich uprawnień i hierarchii. Ban nie usuwa wiadomości. Wyrzucenia i bany nie mają automatycznego cofania.'),
      field('ID członka',member),field('Operacja',action),field('Powód',reason),field('Czas wyciszenia (minuty)',minutes),
      button('Wykonaj',()=>{if(confirm(action.selectedOptions[0].text+' użytkownika '+member.value+'?'))return save('moderation',{action:action.value,member:member.value.trim(),reason:reason.value.trim(),minutes:action.value==='timeout'?Number(minutes.value):0},'Zakończono operację.');},'primary')
    ):go('moderation','Moderacja');
  }
  if(section==='Tawerna'||section==='Gaming') {
    const options=section==='Gaming'?[['gaming','Losowanie gry','/tawerna akcja:gra tekst:gra1,gra2 • lfg, ekipy, dolacz']]:[
      ['fun','Chaos Cerberusa','wyrocznia, chaos, kawa, ruletka, kostka, ankieta, glos, wyniki, cytat, cytaty, pojedynek, boss, zadanie'],
      ['living','Żyjące postacie','postac — losowy dialog'],
      ['economy','Ekonomia i karty','daily, profil, karta, kolekcja, ranking, usunprofil — fikcyjne monety, bez zakupów za pieniądze']
    ];
    return active('community')?block(box(title(section),note('Dobrowolne komendy /tawerna. Odpowiedzi są prywatne; nie czytamy rozmów i nie śledzimy aktywności.')),
      ...options.map(([id,label,desc])=>box(row(title(label),pill(suite.community[id]?'Włączone':'Wyłączone',!!suite.community[id])),note(desc),
        button(suite.community[id]?'Wyłącz':'Włącz',()=>save('community',{action:'configure',setting:id,enabled:!suite.community[id]},'Zapisano ustawienie.'),suite.community[id]?'secondary':'primary')))
    ):go('community','Żyjąca tawerna');
  }
  return box(note('Nieznana sekcja.'));
}
export function permissionAudit(ctx) {
  const {el,box,title,note,server,row,pill}=ctx;
  return box(title('Audyt ról'),note('Wysokie uprawnienia nie zawsze oznaczają błąd. Sprawdź, czy każda rola rzeczywiście ich potrzebuje.'),
    ...(server.audit||[]).map(r=>row(el('div','',el('strong','',r.role),note(r.permissions.join(' · '))),pill(r.level==='critical'?'Krytyczne':r.level==='high'?'Wysokie':'Umiarkowane',false))),
    !(server.audit||[]).length?note(server.inventory?'Nie wykryto ról z oznaczonymi uprawnieniami.':'Włącz przegląd serwera.'):null);
}
export function auditHistory(ctx) {
  const {el,box,block,row,title,note,field,button,server,call,toast}=ctx;
  const q=input('','search',{placeholder:'Akcja, cel lub ID administratora',maxLength:100});
  const result=el('div','');
  let rows=[],before=Number.MAX_SAFE_INTEGER;
  const render=()=>result.replaceChildren(...rows.map(h=>row(block(el('strong','',h.action),note(h.target+' • '+h.actor)),el('time','',new Date(h.time).toLocaleString('pl-PL')))),!rows.length?note('Brak pasujących wpisów.'):null);
  const page=async(reset)=>{if(reset){rows=[];before=Number.MAX_SAFE_INTEGER;}try{const data=await call('audit-page',{before,query:q.value});rows.push(...data.rows);if(data.rows.length)before=data.rows.at(-1).id;else toast('Koniec historii.');render();}catch{toast('Nie udało się odczytać historii.',true);}};
  return block(box(title('Pełna historia'),field('Szukaj',q),row(button('Szukaj / wczytaj',()=>page(true),'primary'),button('Starsze',()=>page(false)),button('Eksport JSON',()=>download(rows,'malina-audit.json'))),note('Eksport obejmuje wczytane wpisy.'),result));
}
const flags=['ViewChannel','SendMessages','ReadMessageHistory','AddReactions','AttachFiles','EmbedLinks','Connect','Speak','UseVAD','Stream','UseApplicationCommands','SendMessagesInThreads'];
const flagLabels={ViewChannel:'Widoczność kanału',SendMessages:'Pisanie',ReadMessageHistory:'Historia wiadomości',AddReactions:'Reakcje',AttachFiles:'Załączniki',EmbedLinks:'Podglądy linków',Connect:'Dołączanie głosowe',Speak:'Mówienie',UseVAD:'Aktywacja głosem',Stream:'Udostępnianie ekranu',UseApplicationCommands:'Komendy aplikacji',SendMessagesInThreads:'Pisanie w wątkach'};
const flagBits={ViewChannel:10,SendMessages:11,ReadMessageHistory:16,AddReactions:6,AttachFiles:15,EmbedLinks:14,Connect:20,Speak:21,UseVAD:25,Stream:9,UseApplicationCommands:31,SendMessagesInThreads:38};
export function rolePermissions(ctx,role) {
  const {box,title,note,field,button,save,toast,active}=ctx;
  if(!active('permissions')||!role.editable)return null;
  const inputs=flags.map(k=>[k,input(role.permissions.includes(k),'checkbox')]);
  return box(title('Macierz zwykłych uprawnień'),note('Uprawnienia administracyjne są chronione i nie można ich nadać z panelu.'),
    ...inputs.map(([k,x])=>field(flagLabels[k],x)),button('Zapisz uprawnienia',()=>{
      const previous={},changes={};for(const [k,x] of inputs)if(x.checked!==role.permissions.includes(k)){previous[k]=role.permissions.includes(k);changes[k]=x.checked;}
      if(!Object.keys(changes).length)return toast('Brak zmian.');
      return save('permissions',{action:'role',role:role.id,previous,changes},'Zapisano uprawnienia.');
    },'primary'));
}
export function channelPermissions(ctx,c) {
  const {box,title,note,field,button,save,toast,active,server,el}=ctx;
  if(!active('permissions')||!c.view||!c.manage)return null;
  const roles=server.inventory.roles.filter(r=>r.editable);
  if(!roles.length)return null;
  const role=select(roles.map(r=>[r.id,r.name]));
  const matrix=el('div','');
  function draw(){
    const over=c.overwrites?.find(o=>o.id===role.value&&o.type===0);
    const current=k=>{const b=1n<<BigInt(flagBits[k]);return (BigInt(over?.allow||'0')&b)?'allow':(BigInt(over?.deny||'0')&b)?'deny':'inherit';};
    const values=flags.map(k=>[k,select([['inherit','Dziedzicz'],['allow','Zezwól'],['deny','Odmów']],current(k))]);
    matrix.replaceChildren(...values.map(([k,x])=>field(flagLabels[k],x)),button('Zapisz nadpisania',()=>{
      const previous={},changes={};for(const [k,x] of values)if(x.value!==current(k)){previous[k]=current(k);changes[k]=x.value;}
      if(!Object.keys(changes).length)return toast('Brak zmian.');
      return save('permissions',{action:'channel',role:role.value,channel:c.id,previous,changes},'Zapisano nadpisania.');
    },'primary'));
  }
  role.onchange=draw;draw();
  return box(title('Uprawnienia kanału'),note('Zmiany dotyczą wybranej zwykłej roli. Dostęp do kanału może ulec zmianie.'),field('Rola',role),matrix);
}
export function memberTools(ctx){
  const {box,title,note,field,button,save,toast,active,server,el,call,row}=ctx;
  const id=input('','text',{placeholder:'ID Discord',maxLength:20});
  const result=el('div','');
  return box(title('Członkowie'),note('Wyszukiwanie po identyfikatorze, bez pobierania pełnej listy członków.'),field('ID użytkownika',id),button('Sprawdź',async()=>{
    const m=await call('member-lookup',{id:id.value.trim()});
    const roles=server.inventory?.roles||[];
    const chosen=select(roles.filter(r=>r.editable&&r.permissions.every(p=>flags.includes(p))).map(r=>[r.id,r.name]));
    const minutes=input(60,'number',{min:1,max:43200});
    result.replaceChildren(title(m.name),note('Role: '+m.roles.map(id=>roles.find(r=>r.id===id)?.name||id).join(', ')),
      note(m.timeout?'Wyciszenie do: '+new Date(m.timeout).toLocaleString('pl-PL'):'Brak aktywnego wyciszenia'),
      ...(m.warnings||[]).map(w=>note('Ostrzeżenie • '+new Date(w.time).toLocaleString('pl-PL')+' • '+w.reason)),
      ...(active('members')&&!m.bot&&chosen.options.length?[field('Rola',chosen),row(
        button('Nadaj rolę',()=>{if(confirm('Nadać '+m.name+' rolę '+chosen.selectedOptions[0].text+'?'))return save('members',{action:'add',member:m.id,role:chosen.value},'Nadano rolę.');}),
        button('Odbierz rolę',()=>{if(confirm('Odebrać wybraną rolę?'))return save('members',{action:'remove',member:m.id,role:chosen.value},'Odebrano rolę.');})),field('Czas roli tymczasowej (minuty)',minutes),button('Nadaj tymczasowo',()=>{if(confirm('Nadać rolę na '+minutes.value+' minut?'))return save('members',{action:'temporary',member:m.id,role:chosen.value,minutes:Number(minutes.value)},'Nadano rolę tymczasową.');})]:[]));
  }),result);
}
export function discordAudit(ctx){
  const {box,title,note,button,call,el,row}=ctx;
  const result=el('div','');
  return box(title('Natywny dziennik Discorda'),note('Wymaga View Audit Log. Pokazuje ostatnie 50 wpisów także spoza Maliny.'),button('Pobierz',async()=>{
    const data=await call('discord-audit',{});
    result.replaceChildren(...data.rows.map(x=>row(el('div','',el('strong','','Zdarzenie '+x.action),note((x.actor||'—')+' → '+(x.target||'—'))),el('time','',new Date(x.time).toLocaleString('pl-PL')))),!data.rows.length?note('Brak wpisów.'):null);
  }),result);
}
export function serverTools(ctx){
  const {el,box,block,field,title,note,button,server,active,save,navigate}=ctx;
  if(!active('servertools')||!server.inventory)return box(title('Narzędzia społeczności'),note('Włącz przegląd i moduł narzędzi społeczności.'),button('Moduły',()=>navigate('Moduły')));
  const config=server.suite?.servertools||{}, channels=server.inventory.channels;
  const ch=(type,current)=>select([['','Wyłączone'],...channels.filter(c=>c.type===type&&c.view).map(c=>[c.id,c.name])],current||'');
  const voice=ch('GuildVoice',config.voice),tickets=ch('GuildCategory',config.tickets),welcome=ch('GuildText',config.welcome?.channel);
  const content=el('textarea');content.value=config.welcome?.content||'Witaj w tawernie, {user}!';content.maxLength=1000;
  const roles=server.inventory.roles.filter(r=>r.editable&&r.permissions.every(p=>flags.includes(p)));
  const checks=roles.map(r=>[r,input((config.selfroles||[]).includes(r.id),'checkbox')]);
  return block(
    box(title('Tymczasowe pokoje głosowe'),note('Dołączenie do kanału wejściowego tworzy osobny pokój. Usuwane są wyłącznie puste pokoje utworzone przez Malinę.'),field('Kanał wejściowy',voice),button('Zapisz',()=>save('servertools',{action:'voice',trigger:voice.value||null},'Zapisano ustawienia.'))),
    box(title('Role do samodzielnego wyboru'),note('Użytkownicy użyją /rola. Zaznaczenie roli może przyznawać dostęp do prywatnych kanałów — sprawdź jej uprawnienia.'),...checks.map(([r,x])=>field(r.name,x)),button('Zapisz listę',()=>{if(confirm('Udostępnić wybrane role wszystkim członkom serwera?'))return save('servertools',{action:'selfroles',roles:checks.filter(([,x])=>x.checked).map(([r])=>r.id)},'Zapisano role.');})),
    box(title('Prywatne zgłoszenia'),note('Komenda /zgloszenie tworzy prywatny kanał widoczny dla autora i administratorów. Zamknięcie zachowuje kanał.'),field('Kategoria',tickets),button('Zapisz',()=>save('servertools',{action:'tickets',category:tickets.value||null},'Zapisano zgłoszenia.'))),
    box(title('Powitania'),note(server.suite?.welcomeAvailable?'Wpisz {user}, aby wstawić nazwę nowego członka.':'Wymaga włączenia Guild Members Intent w konfiguracji VPS i Discord Developer Portal.'),field('Kanał',welcome),field('Wiadomość',content),button('Zapisz',()=>save('servertools',{action:'welcome',channel:welcome.value||null,content:content.value},'Zapisano powitania.')))
  );
}
export function batchTools(ctx,templates){
  const {box,block,field,title,note,button,server,active,save,toast,el}=ctx;
  if(!server.inventory)return box(note('Włącz przegląd.'));
  const checks=server.inventory.channels.filter(c=>c.view&&c.manage&&Number.isInteger(c.slowmode)).map(c=>[c,input(false,'checkbox')]);
  const slow=input(5,'number',{min:0,max:21600});
  const template=select(Object.entries(templates).map(([k,t])=>[k,t.name])),preview=el('div','');
  function show(){preview.replaceChildren(...templates[template.value].groups.map(g=>block(el('strong','',g.name),note(g.channels.map(([,n])=>n).join(' • ')))));}
  template.onchange=show;show();
  return block(
    box(title('Edycja masowa kanałów'),note('Maksymalnie 20 zmian. Operacje są wykonywane pojedynczo, ze sprawdzeniem starych wartości. Wyniki w kolejce zadań.'),
      active('bulk')&&active('channels')?block(field('Nowy slowmode (s)',slow),...checks.map(([c,x])=>field('# '+c.name+' ('+c.slowmode+' s)',x)),
        button('Zaplanuj zmiany',()=>{const items=checks.filter(([,x])=>x.checked).map(([c])=>({channel:c.id,previous:c.slowmode}));if(!items.length||items.length>20)return toast('Wybierz 1–20 kanałów.',true);if(confirm('Zaplanuj zmianę slowmode dla '+items.length+' kanałów na '+slow.value+' s?'))return save('bulk',{action:'slowmode',items,slowmode:Number(slow.value)},'Dodano zadania.');},'primary')):note('Włącz moduły Edycja masowa i Edycja kanałów.')),
    box(title('Szablony struktury'),note('Szablon wyłącznie dodaje nowe kanały i kategorie. Nie usuwa istniejących danych. Przy kolizji nazw zostanie odrzucony. Discord nie gwarantuje transakcyjności wielu operacji.'),field('Szablon',template),preview,
      active('templates')&&active('structure')?button('Dodaj strukturę',()=>{if(confirm('Dodać powyższe kategorie i kanały do serwera?'))return save('templates',{action:'queue',template:template.value},'Dodano zadanie do kolejki.');},'primary'):note('Włącz moduły Szablony serwerów i Układ serwera.'))
  );
}
export function ruleTools(ctx){
  const {box,block,field,title,note,button,server,active,save,el,row}=ctx;
  if(!active('rules'))return box(title('Kreator reguł'),note('Włącz moduł Kreator reguł.'));
  const trigger=select([['weekly','Co tydzień'],['role-risk','Rola otrzymuje niebezpieczne uprawnienia'],['member-join','Nowy członek'],['backup-ok','Kopia ukończona'],['backup-failed','Błąd kopii']]);
  const name=input('','text',{maxLength:60}),day=select(['Niedziela','Poniedziałek','Wtorek','Środa','Czwartek','Piątek','Sobota'].map((n,i)=>[String(i),n]),'5');
  const hour=input(20,'number',{min:0,max:23}),minute=input(0,'number',{min:0,max:59}),timezone=select([['Europe/Warsaw','Europa/Warszawa'],['UTC','UTC']]);
  const channel=select([['','Tylko dziennik Maliny'],...(server.inventory?.channels||[]).filter(c=>c.view&&c.send&&['GuildText','GuildAnnouncement'].includes(c.type)).map(c=>[c.id,'# '+c.name])]);
  const content=el('textarea');content.maxLength=1000;content.value='Malina: {detail}';
  const condition=block(field('Dzień tygodnia',day),row(field('Godzina',hour),field('Minuta',minute)),field('Strefa czasowa',timezone));
  trigger.onchange=()=>{condition.hidden=trigger.value!=='weekly';};
  return box(title('Reguły: zdarzenie → warunek → akcja'),note('Reguły są ograniczone do bezpiecznych powiadomień. Zmiany uprawnień są sprawdzane przed wysyłką.'),
    field('Nazwa',name),title('1. Zdarzenie'),field('Wyzwalacz',trigger),title('2. Warunek'),condition,
    note('Dla zdarzeń innych niż tygodniowe: maksymalnie jedno powiadomienie na minutę na regułę.'),
    title('3. Akcja'),field('Kanał',channel),field('Wiadomość ({detail} = szczegół zdarzenia)',content),
    button('Dodaj regułę',()=>{if(confirm('Uruchomić regułę '+name.value+'?'))return save('rules',{action:'create',name:name.value,trigger:trigger.value,day:Number(day.value),hour:Number(hour.value),minute:Number(minute.value),timezone:timezone.value,channel:channel.value||null,content:content.value},'Dodano regułę.');},'primary'),
    title('Aktywne reguły'),...(server.suite?.rules||[]).map(r=>row(block(el('strong','',r.name),note(r.trigger)),button('Usuń',()=>{if(confirm('Usunąć regułę?'))return save('rules',{action:'delete',id:r.key},'Usunięto.');})))
  );
}
