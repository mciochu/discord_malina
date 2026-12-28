import { input, select } from './common.js';
import { liveNotifications } from './tiktok-announcements.js';
const choices=[['day','Dzisiaj'],['week','Ostatnie 7 dni'],['month','Ostatnie 30 dni'],['all','Całość']];
const metrics=[['ranked','Wiadomości'],['lives','Różne aktywne LIVE'],['likes','Polubienia (zdarzenia)'],['gifts','Prezenty (zdarzenia)'],['shares','Udostępnienia (zdarzenia)']];
const metricLabel=(id)=>metrics.find(([k])=>k===id)?.[1]||id;
const metricInfo={
  ranked:{title:'Rozmowni',unit:'wiadomości',hint:'Każda zarejestrowana wiadomość to jeden punkt.'},
  lives:{title:'Stali bywalcy',unit:'aktywne LIVE',hint:'Liczymy różne transmisje z co najmniej jedną wiadomością.'},
  likes:{title:'Polubienia',unit:'zdarzenia polubień',hint:'Liczba otrzymanych zdarzeń, nie suma kliknięć.'},
  gifts:{title:'Prezenty',unit:'zdarzenia prezentów',hint:'Zdarzenia prezentów, nie pieniądze ani punkty aktywności.'},
  shares:{title:'Udostępnienia',unit:'zdarzenia udostępnień',hint:'Liczba otrzymanych zdarzeń, nie zasięg transmisji.'}
};
const fmt=v=>Number.isFinite(v)?v.toLocaleString('pl-PL'):'—';
const shortDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v.split('-').reverse().slice(0,2).join('.') : '—';
const states={off:'Wyłączone',checking:'Sprawdzanie',offline:'Poza transmisją',connecting:'Łączenie',connected:'Połączono',lost:'Utracono połączenie',failed:'Błąd połączenia',limited:'Limit API',saving:'Oczekiwanie na limit',ended:'Zakończono'};
function auditPanel(ctx){
  const {el,block,box,row,title,note,field,button,call,pill}=ctx;
  let request=0,controller=null,viewer='',catalogPage=0,messagePage=0,active=false,dirty=false;
  const panel=box(title('Statystyki i weryfikacja'),note('Prywatny podgląd administratora. Porównaj ranking z wiadomościami zapisanymi na dysku. Nic nie jest publikowane na Discordzie.'));
  panel.classList.add('tt-audit');panel.hidden=true;
  const since=input('','date'),until=input('','date'),session=select([['','Wszystkie transmisje']],'');
  const viewerQuery=input('','search',{placeholder:'Szukaj nazwy widza',maxLength:100});
  const messageQuery=input('','search',{placeholder:'Szukaj w wiadomościach',maxLength:100});
  const status=note('');status.setAttribute('role','status');
  const table=el('div','tt-audit-list'),detail=el('div','block tt-audit-detail');
  const args=()=>({since:since.value,until:until.value,session:session.value});
  const identity=x=>({historical:'Nick historyczny',nickname:'Tylko nick',account:'Konto TikTok'})[x]||'Niezweryfikowany';
  const date=x=>new Date(x).toLocaleString('pl-PL');
  const clear=()=>{viewer='';messagePage=0;messageQuery.value='';detail.replaceChildren();};
  function invalidate(){
    request++;controller?.abort();controller=null;
    panel.setAttribute('aria-busy','false');
  }
  function showError(data){
    status.textContent=data?.busy?'Inne sprawdzenie archiwum trwa. Spróbuj za chwilę.':data?.invalid?'Nieprawidłowy zakres dat lub wybór.':'Archiwum niedostępne dla tego konta lub chwilowo nie można go odczytać.';
  }
  async function fetchAudit(body,ok){
    invalidate();
    const id=request;controller=new AbortController();
    status.textContent='Odczytuję dane…';panel.setAttribute('aria-busy','true');
    try{
      const data=await call('tiktok-audit',body,{signal:controller.signal});
      if(id!==request||!active||!panel.isConnected)return false;
      if(!data.available){showError(data);return false;}
      status.textContent='';ok(data);return true;
    }catch{if(id===request&&active&&panel.isConnected){status.textContent='Nie udało się odczytać danych. Spróbuj ponownie.';}return false;}
    finally{if(id===request){controller=null;panel.setAttribute('aria-busy','false');}}
  }
  async function catalog(page=0){
    clear();table.replaceChildren();catalogPage=page;dirty=false;
    return fetchAudit({action:'catalog',...args(),query:viewerQuery.value,page},data=>{
      const selected=session.value;
      session.replaceChildren(new Option('Wszystkie transmisje',''),...data.sessions.map(x=>new Option(date(x.started)+(x.ended?'':' · bez potwierdzonego końca'),x.key)));
      session.value=selected;
      table.append(el('div','tt-audit-list-head',el('span','','Miejsce / widz'),el('span','','Wiadomości')));
      for(const u of data.viewers){
        const b=button('',()=>{viewer=u.key;messagePage=0;messageQuery.value='';return messages();});
        b.classList.add('tt-audit-viewer');b.dataset.viewer=u.key;b.setAttribute('aria-pressed','false');b.append(el('span','tt-audit-position','#'+u.position),el('span','tt-audit-person',el('strong','',u.name||'Bez nazwy'),el('small','muted',identity(u.identity))),el('strong','tt-audit-count',fmt(u.messages)));
        table.append(b);
      }
      if(!data.viewers.length)table.append(note('Brak widzów w wybranym zakresie.'));
      if(data.sessionsLimited)table.append(note('Lista transmisji ograniczona do 2000 najnowszych. Starsze dane można ograniczyć datami.'));
      table.append(row(button('‹ Poprzedni',()=>catalog(catalogPage-1)),note('Strona '+(page+1)),button('Następny ›',()=>catalog(catalogPage+1))));
      table.lastElementChild.firstElementChild.disabled=page===0;table.lastElementChild.lastElementChild.disabled=!data.more;
    });
  }
  async function messages(page=0){
    if(!viewer||dirty)return;
    messagePage=page;detail.replaceChildren();
    for(const b of table.querySelectorAll('.tt-audit-viewer'))b.setAttribute('aria-pressed',String(b.dataset.viewer===viewer));
    return fetchAudit({action:'messages',...args(),viewer,query:messageQuery.value,page},data=>{
      const v=data.viewer,difference=v.messages-data.recorded;
      const cell=(label,value)=>el('div','tt-live-stat',el('span','tt-stat-label',label),el('strong','tt-stat-value',fmt(value)));
      const summary=el('div','tt-audit-summary',cell('W rankingu',v.messages),cell('W archiwum',data.recorded),cell('Różnica (ranking − archiwum)',difference));
      const changing=data.consistency==='recording',partial=data.partial||data.consistency==='partial'||changing;
      detail.append(el('div','rank-header',block(title(v.name||'Widz TikTok'),note(identity(v.identity)+' · '+(v.position?'miejsce #'+v.position:'poza rankingiem'))),pill(changing?'Zapis w toku':partial?'Niepełny odczyt':difference===0?'Liczby zgodne':'Do sprawdzenia',!partial&&difference===0)),
        summary,note(changing?'Dane mogły zmienić się podczas sprawdzania. Odśwież wynik; nie jest to dowód błędu rankingu.':partial?'Odczyt niepełny (limit odczytu, luka lub brak spójności plików). Zawęź daty/transmisję; różnica nie jest dowodem błędu rankingu.':difference===0?'Liczba w zachowanym archiwum odpowiada licznikowi. Nie potwierdza to kompletności czatu po stronie TikToka.':'Różnica może wynikać z wcześniejszego okresu zapisu, utraconych plików lub technicznych duplikatów. Nie zmieniamy licznika automatycznie.'),
        note('Powtórne zdarzenia techniczne: '+fmt(data.duplicates)+' · poza znaną transmisją: '+fmt(data.unranked)+' · uszkodzone rekordy: '+fmt(data.invalid)),
        el('div','tt-audit-filters',field('Treść wiadomości',messageQuery),button('Szukaj',()=>messages(0),'primary')),
        note('Znaleziono: '+fmt(data.matched)+' · źródło WSS v1/v2 i identyfikator zapisu (nie ID konta).'));
      const list=el('div','tt-audit-messages');
      for(const m of data.rows)list.append(el('article','tt-audit-message',el('div','tt-audit-message-meta',el('time','',date(m.at)),el('small','muted',m.source+' · '+m.ref+(m.counted===false?' · poza rankingiem':''))),el('p','',m.text),m.truncated?note('Treść zapisana w postaci skróconej.'):null));
      if(!data.rows.length)list.append(note('Brak zapisanych wiadomości na tej stronie.'));
      const prev=button('‹ Poprzednia',()=>messages(messagePage-1)),next=button('Następna ›',()=>messages(messagePage+1));prev.disabled=page===0;next.disabled=!data.more;
      detail.append(list,row(prev,note('Strona '+(page+1)),next));
    });
  }
  const filters=el('div','tt-audit-filters',field('Od',since),field('Do',until),field('Transmisja',session),field('Widz',viewerQuery),button('Pokaż widzów',()=>catalog(0),'primary'));
  const changeFilters=()=>{invalidate();dirty=true;clear();table.replaceChildren();status.textContent='Zastosuj wybrany zakres przyciskiem Pokaż widzów.';};
  since.onchange=until.onchange=session.onchange=viewerQuery.oninput=changeFilters;
  viewerQuery.onkeydown=e=>{if(e.key==='Enter')catalog(0);};
  messageQuery.onkeydown=e=>{if(e.key==='Enter')messages(0);};
  panel.append(filters,status,table,detail);
  panel.open=async (selected='',range={})=>{
    if(active&&!selected)return;
    active=true;panel.hidden=false;
    if(selected){since.value=range.since||'';until.value=range.until||'';session.value='';viewerQuery.value='';}
    const ok=await catalog(0);
    if(ok&&selected&&active&&!dirty){viewer=selected;return messages(0);}
  };
  panel.close=()=>{active=false;invalidate();dirty=false;clear();table.replaceChildren();status.textContent='';panel.hidden=true;};
  panel.profileChanged=()=>{session.value='';if(active)return catalog(0);};
  panel.refresh=()=>active?(dirty?catalog(0):viewer?messages(messagePage):catalog(catalogPage)):undefined;
  return panel;
}
export function tiktokIntegration(ctx,{showSettings=false,showRanking=false,onData=()=>{}}={}) {
  const {el,block,box,row,title,note,field,button,pill,call,toast,navigate}=ctx;
  let current=null, seq=0, metric='ranked', period='all', activeViewer=null, archiveExpanded=false, lastLoadedAt=0;
  const target=el('div','block tiktok-workspace');
  const content=el('div','block tiktok-content');
  const feedback=note('');
  feedback.className='muted tiktok-load-status';
  feedback.setAttribute('role','status');
  const audit=showRanking?auditPanel(ctx):null;
  const selectTab=(inspect,viewer='',range={})=>{
    content.hidden=inspect;
    rankTab.classList.toggle('primary',!inspect);auditTab.classList.toggle('primary',inspect);
    rankTab.setAttribute('aria-pressed',String(!inspect));auditTab.setAttribute('aria-pressed',String(inspect));
    if(inspect)return audit.open(viewer,range);
    audit.close();
  };
  const rankTab=showRanking?button('Ranking i transmisje',()=>selectTab(false),'primary'):null;
  const auditTab=showRanking?button('Statystyki i weryfikacja',()=>selectTab(true)):null;
  if(showRanking){rankTab.setAttribute('aria-pressed','true');auditTab.setAttribute('aria-pressed','false');}
  target.append(feedback,...(showRanking?[el('div','tt-audit-tabs',rankTab,auditTab)]:[]),content,...(audit?[audit]:[]));
  let presentedPeriod=null,presentedMetric=null;
  const slots=new Map(), sectionOrder=['status','settings','notifications','ranking','publishing','archive'];
  function syncSections(sections){
    if(!slots.size)content.replaceChildren();
    for(const [key,node,signature] of sections){
      const previous=slots.get(key);
      if(!node){previous?.node.remove();slots.delete(key);continue;}
      if(previous&&previous.signature===signature)continue;
      if(previous){
        const focus=previous.node.contains(document.activeElement)?document.activeElement.dataset.rankFocus:null;
        const open=new Set([...previous.node.querySelectorAll('details[open][data-keep-open]')].map(d=>d.dataset.keepOpen));
        previous.node.replaceWith(node);
        for(const d of node.querySelectorAll('details[data-keep-open]'))if(open.has(d.dataset.keepOpen))d.open=true;
        if(focus)[...node.querySelectorAll('[data-rank-focus]')].find(x=>x.dataset.rankFocus===focus)?.focus({preventScroll:true});
      }
      else {const after=sectionOrder.slice(sectionOrder.indexOf(key)+1).map(k=>slots.get(k)?.node).find(Boolean);content.insertBefore(node,after||null);}
      slots.set(key,{node,signature});
    }
  }
  const notifications=showSettings?liveNotifications(ctx):null;
  async function load(action='view',extra={}){
    const req=++seq, requestedPeriod=period, requestedMetric=metric;
    target.setAttribute('aria-busy','true');
    feedback.textContent=current?'Aktualizuję dane…':'Ładowanie danych TikTok LIVE…';
    try{
      const data=await call('tiktok-integration',{action,period:requestedPeriod,metric:requestedMetric,...extra});
      if(req!==seq||!target.isConnected)return;
      const profileChanged=current&&current.profile!==data.profile;
      const sameView=presentedPeriod===requestedPeriod&&presentedMetric===requestedMetric;
      if(!sameView||profileChanged||activeViewer?.startsWith('row:'))activeViewer=null;
      if(profileChanged)archiveExpanded=false;
      current=data;lastLoadedAt=Date.now();presentedPeriod=requestedPeriod;presentedMetric=requestedMetric;onData(data);render();
      if(profileChanged||action==='settings')notifications?.refresh();
      if(profileChanged)await audit?.profileChanged();
      if(req!==seq||!target.isConnected)return;
      if(action!=='view')toast('Zapisano integrację TikTok.');
      feedback.textContent='';return {profileChanged:!!profileChanged};
    }catch(e){
      if(req!==seq||!target.isConnected)return;
      if(current){period=presentedPeriod;metric=presentedMetric;const control=content.querySelector('[data-rank-period]'),support=content.querySelector('[data-rank-support]');if(control)control.value=period;if(support)support.value=metric;feedback.textContent='Aktualizacja nieudana. Ostatnie pobrane dane: '+new Date(lastLoadedAt).toLocaleString('pl-PL')+'.';}
      else {feedback.textContent='Nie udało się pobrać danych TikTok LIVE.';content.replaceChildren(box(title('TikTok LIVE'),note('Sprawdź połączenie lub spróbuj ponownie.'),button('Spróbuj ponownie',()=>load())));}
      if(action!=='view')toast(e.status===409?'Ustawienia zmieniono w innym panelu. Odśwież.':'Nie udało się zapisać ustawień TikTok.',true);
    }finally{
      if(req===seq)target.setAttribute('aria-busy','false');
    }
  }
  function render(){
    const c=current, con=c.connection||{}, a=c.analytics;
    const profile=input(c.profile,'text',{maxLength:24,placeholder:'dretwyandrzej'});
    const automatic=input(c.automatic,'checkbox');
    const discord=input(c.rankDiscord,'checkbox');
    const linking=input(c.linkDiscord,'checkbox');
    const key=input('','password',{maxLength:256,placeholder:c.keyConfigured?'Klucz jest zapisany':'Wklej klucz Euler'});
    const live=con.live===true;
    const liveLabel=con.state==='lost'||con.state==='connecting'?'Ponowne łączenie':live?'● LIVE potwierdzony':con.live===false?'Offline potwierdzony':states[con.state]||'Nieznany stan';
    const isObserved=Number.isFinite(con.viewers)&&con.viewers>=0;
    const viewerValue=isObserved&&con.viewerQuality==='fresh'?fmt(con.viewers):isObserved&&con.viewerQuality==='last-known'?fmt(con.viewers)+' · ostatni pomiar':'—';
    const recording=a?.recordingHealth||c.board?.recordingHealth;
    const recordingText=({unknown:'Stan zapisu nieznany',recording:'Zapis działa',incomplete:'Zapis niepełny',unavailable:'Zapis niedostępny'})[recording?.state]||'Stan zapisu nieznany';
    const archiveText=!a.archive?'Stan nieznany':a.archive.paused?'Wstrzymane':a.archive.dropped?'Utracone wpisy':a.archive.pending?'Zapis w toku':'Brak zgłoszonej awarii';
    const when=value=>Number.isFinite(value)&&value>0?new Date(value).toLocaleString('pl-PL'):'—';
    const stat=(label,value)=>el('div','tt-live-stat',el('span','tt-stat-label',label),el('strong','tt-stat-value',value));
    const status=box(el('div','tt-live-header',block(el('span','tt-eyebrow','MALINA LIVE · TIKTOK'),title(showRanking?'Aktualny TikTok LIVE':'Wspólny odbiornik TikTok LIVE')),pill(liveLabel,live&&con.state==='connected')),
      el('div','tt-profile-line',el('span','tt-profile-mark','♪'),block(el('strong','tt-profile-name',c.profile?'@'+c.profile:'Nie wybrano konta'),note('Odbiornik: '+(states[con.state]||'Nieznany stan')))),
      showRanking?el('div','tt-live-stats',stat('Widzowie',viewerValue),stat('Pomiar widzów',when(con.viewerObservedAt)),stat('Ostatnia kontrola',when(con.checkedAt)),stat('Rejestracja statystyk',recordingText),stat('Archiwum',archiveText)):note('Ten sam odbiornik obsługuje Malinę LIVE, Song Request i ranking. Wyłączenie zamawiania piosenek nie zatrzymuje statystyk.'),
      row(button('Odśwież dane',()=>load()),button(showSettings?'Ranking TikTok LIVE':'Ustawienia integracji',()=>navigate(showSettings?'TikTok LIVE':'Ustawienia'))));
    status.classList.add('tt-live-status');
    const settings=showSettings?box(title('Integracja TikTok'),field('Profil TikTok',profile),field('Automatyczne wykrywanie i łączenie z LIVE',automatic),
      field('Udostępnij ranking w Discord przez /stream ranking',discord),
      field('Zezwól widzom na dobrowolne powiązanie kont przez /stream konto-tiktok',linking),
      note('Wymaga jednorazowego kodu wysłanego z własnego konta TikTok i oddzielnego potwierdzenia na Discordzie. Powiązanie jest widoczne wyłącznie w panelu administratora.'),
      note('Ranking Discord jest domyślnie niedostępny. Włączenie nie powoduje automatycznych wiadomości.'),
      button('Zapisz',()=>load('settings',{version:c.version,config:{profile:profile.value.trim(),autoChat:automatic.checked,rankDiscord:discord.checked,linkDiscord:linking.checked}}),'primary'),
      title('Klucz Euler Stream'),field('Klucz API (nie jest wyświetlany)',key),
      row(button('Zapisz klucz',()=>{if(key.value.trim())load('key',{euler:key.value.trim()});}),c.keyConfigured?button('Usuń zapisany klucz',()=>{if(confirm('Usunąć zapisany klucz Euler Stream?'))load('key',{euler:''});}):null),
      note('Zmiany pojawiają się w Malina LIVE po aktualizacji stanu. Nie trzeba ustawiać profilu ani klucza drugi raz.')):null;
    const board=c.board||{entries:a.ranking||[],available:a.available,metric,period};
    const info=metricInfo[metric]||metricInfo.ranked;
    const selected=metric==='ranked'?'talk':metric==='lives'?'regular':'support';
    const choose=(label,kind,kindMetric,hint)=>{
      const b=button(label,()=>{metric=kindMetric;load();},selected===kind?'primary':'secondary');
      b.classList.add('rank-tab');b.setAttribute('aria-pressed',String(selected===kind));b.title=hint;return b;
    };
    const periodSelect=select(choices,period);periodSelect.dataset.rankPeriod='';periodSelect.onchange=()=>{period=periodSelect.value;load();};
    const support=select(metrics.slice(2),selected==='support'?metric:'likes');support.dataset.rankSupport='';
    support.onchange=()=>{metric=support.value;load();};
    const trend=u=>Number.isSafeInteger(u.trend)?(u.trend>0?'↑ '+fmt(u.trend):u.trend<0?'↓ '+fmt(Math.abs(u.trend)):'—'):'—';
    const trendBadge=u=>el('span','rank-trend '+(u.trend>0?'rank-rise':u.trend<0?'rank-fall':'rank-steady'),trend(u));
    const countFor=u=>metric==='ranked'?(u.messages??u.ranked??0):(u[metric]??0);
    const identity=u=>u.identity==='historical'?el('span','rank-identity','Nick historyczny'):u.identity==='nickname'?el('span','rank-identity','Niezweryfikowany nick'):null;
    const statCell=(label,value,extra='')=>el('div','rank-stat '+extra,el('span','rank-stat-label',label),el('strong','rank-stat-number',fmt(value)));
    const detail=u=>{
      const details=el('div','rank-details');
      const chart=el('div','rank-chart'), daily=u.daily||[], max=Math.max(1,...daily.map(countFor));
      for(const d of daily){
        const bar=el('progress','');bar.max=max;bar.value=countFor(d);bar.setAttribute('aria-label',d.day+': '+bar.value);
        chart.append(el('div','rank-chart-row',el('span','rank-chart-date',shortDate(d.day)),bar,el('strong','rank-chart-value',fmt(bar.value))));
      }
      details.append(el('div','rank-detail-body',el('strong','rank-detail-name',displayName(u)),
        el('div','rank-detail-dates',el('span','','Pierwszy zapis: '+(u.first||'—')),el('span','','Ostatni zapis: '+(u.last||'—'))),
        el('div','rank-stat-grid',statCell('Wiadomości',u.messages,'rank-stat-accent'),statCell('Aktywne LIVE',u.lives),statCell('Polubienia',u.likes),statCell('Prezenty',u.gifts),statCell('Udostępnienia',u.shares)),
        el('h3','rank-detail-title','Aktywność dzienna'),note(info.unit+' · maks. 30 zarejestrowanych dni'),daily.length?chart:note('Brak zarejestrowanych pomiarów dziennych.'),
        u.profileKey?button('Sprawdź wiadomości',()=>selectTab(true,u.profileKey,{since:board.since,until:board.until})):null));
      return details;
    };
    const entries=board.available?(board.entries||[]).slice(0,10):[];
    const displayName=u=>String(u.name||'Widz TikToka');
    // Opaque keys distinguish historical usernames from verified accounts.
    // Missing keys never enable private audit navigation or cross-refresh identity inference.
    const entryKey=(u,i)=>u.profileKey||'row:'+i;
    if(activeViewer&&!entries.some((u,i)=>entryKey(u,i)===activeViewer))activeViewer=null;
    const tableBody=el('tbody','');
    const detailRow=el('tr','rank-table-detail');
    const detailCell=el('td','');detailCell.colSpan=6;detailRow.append(detailCell);
    const buttons=[];
    const renderDetail=()=>{
      detailRow.remove();detailCell.replaceChildren();
      for(const [key,b] of buttons)b.setAttribute('aria-expanded',String(key===activeViewer));
      const i=entries.findIndex((u,i)=>entryKey(u,i)===activeViewer);
      if(i>=0){detailCell.append(detail(entries[i]));tableBody.querySelectorAll('.rank-table-row')[i].after(detailRow);}
    };
    for(const [i,u] of entries.entries()){
      const key=entryKey(u,i), name=el('strong','rank-table-name',displayName(u));name.title=displayName(u);
      const show=button('Szczegóły',()=>{activeViewer=activeViewer===key?null:key;renderDetail();});
      show.classList.add('rank-table-toggle');show.dataset.rankFocus='viewer:'+key;
      show.setAttribute('aria-label','Szczegóły: '+displayName(u));
      buttons.push([key,show]);
      const mark=el('span',i<3?'rank-medal rank-compact-medal rank-compact-place-'+(i+1):'rank-list-index',String(i+1));
      const tr=el('tr','rank-table-row',
        el('td','rank-table-position',mark),el('td','rank-table-person',name,identity(u)),el('td','rank-table-score',fmt(countFor(u))),
        el('td','rank-table-extra',fmt(u.lives)),el('td','rank-table-extra',trendBadge(u)),el('td','rank-table-action',show));
      tableBody.append(tr);
    }
    const head=(text,cls='')=>{const th=el('th',cls,text);th.scope='col';return th;};
    const rankingTable=el('table','rank-table',el('thead','',el('tr','',head('#'),head('Widz'),head(info.unit,'rank-table-score'),head('LIVE','rank-table-extra'),head('Trend','rank-table-extra'),head('','rank-table-action'))),tableBody);
    rankingTable.setAttribute('aria-label','Ranking aktywności TikTok: '+info.unit);
    renderDetail();
    const quality=board.quality||a.quality;
    const ranking=showRanking?box(
      el('div','rank-header',block(el('span','tt-eyebrow','SPOŁECZNOŚĆ · TIKTOK'),title('Ranking aktywności TikTok'),note('Poznaj aktywnych widzów i regularnych bywalców.')),el('span','rank-top-badge','TOP 10')),
      el('div','rank-controls',field('Okres rankingu',periodSelect),el('div','rank-tabs',choose('Rozmowni','talk','ranked','Każda zarejestrowana wiadomość'),choose('Stali bywalcy','regular','lives','Różne aktywne LIVE'),choose('Wspierający','support','likes','Osobne zdarzenia wsparcia')),selected==='support'?field('Rodzaj wsparcia',support):null),
      el('div','rank-metric-banner',block(el('span','tt-eyebrow','KRYTERIUM'),el('strong','rank-metric-title',info.title),note(info.hint)),el('div','rank-metric-count',el('strong','',fmt(entries.length)),el('span','','miejsc'))),

      !board.available?el('div','rank-empty rank-unavailable',el('strong','','Statystyki są chwilowo niedostępne'),note('Song Request działa niezależnie. Spróbuj odświeżyć później.')):null,
      entries.length?rankingTable:null,
      !entries.length&&board.available?el('div','rank-empty',el('span','rank-empty-icon','TOP'),el('strong','','Czekamy na pierwsze wyniki'),note('W tym okresie nie ma jeszcze zarejestrowanej aktywności dla wybranego kryterium. Ranking uzupełni się przy kolejnych transmisjach.')):null,
      el('details','rank-explainer',el('summary','','Jak liczymy i porównujemy?'),note('Każdą zarejestrowaną wiadomość liczymy raz. Prezentów ani reakcji nie dodajemy do punktów rozmów. Niezweryfikowane nazwy widzów pozostają osobne od kont z identyfikatorem TikTok.'),quality?.version===2?el('div','rank-quality',statCell('Z ID TikTok',quality.stableMessages),statCell('Tylko nick',quality.nicknameMessages),statCell('Nick historyczny',quality.historicalMessages||0),statCell('Bez nazwy',quality.unnamedMessages)):null,quality?.version===2&&quality.since?note('Zapis jakości obejmuje okres od '+quality.since+'. Starsze znane ID: '+fmt(quality.legacyStableMessages||0)+' wiadomości. Wpisy bez ID zdarzenia liczymy przy każdym odebraniu; nie filtrujemy po treści.'):null,note(board.comparable?'Strzałki porównują pozycje w poprzednim okresie kalendarzowym tej samej długości; bieżący dzień nie jest jeszcze zakończony.':'Trend niedostępny: brak zarejestrowanego poprzedniego okresu lub wybrano całość.'))):null;
    ranking?.classList.add('rank-workspace');
    const card=c.card;
    let publishing=null;
    if(showRanking&&card){
      const channel=select([['','Wybierz kanał'],...(c.rankChannels||[]).map(x=>[x.id,'# '+(x.name||'kanał')])],card.channel);
      const cardPeriod=select(choices,card.period), cardMetric=select(metrics,card.metric);
      if(card.message)channel.disabled=true;
      const config=()=>({revision:card.revision,card:{channel:channel.value,period:cardPeriod.value,metric:cardMetric.value}});
      const stuck=['sending','uncertain'].includes(card.status);
      const statusText={off:'Wyłączona',pending:'Oczekuje na wysłanie',sending:'Wysłanie niepotwierdzone',active:'Opublikowana',uncertain:'Publikacja niepotwierdzona'};
      publishing=box(el('div','rank-header',block(el('span','tt-eyebrow','PUBLIKACJA · DISCORD'),title('Karta TOP 10 na Discordzie')),pill(statusText[card.status]||'Nieznany stan',card.status==='active')),
        el('div','rank-publish-grid',field('Kanał',channel),field('Okres karty',cardPeriod),field('Kryterium karty',cardMetric)),
        note('Zapis sam nie wysyła nowej wiadomości. Publikacja po potwierdzeniu tworzy dokładnie jedną kartę, a kolejne aktualizacje edytują tę samą wiadomość. Zatrzymanie nie usuwa jej z Discorda.'),
        card.error?note(card.error):null,
        row(!stuck?button('Zapisz konfigurację',()=>load('board-config',config())):null,
          !stuck?button(card.message?'Wznów aktualizowanie karty':'Opublikuj TOP 10',()=>{if(channel.value&&confirm('Opublikować lub aktualizować jedną kartę rankingu na wybranym kanale Discord?'))load('board-publish',config());},'primary'):null,
          !stuck&&['active','pending'].includes(card.status)?button('Zatrzymaj',()=>load('board-pause',{revision:card.revision})):null),
        stuck?note('Malina nie ponawia niepewnego wysłania. Sprawdź kanał i skontaktuj się z administratorem technicznym.'):null);
      publishing.classList.add('rank-publishing');
    }
    const legacy=a.legacyArchive;
    const legacyInfo=legacy?el('details','rank-explainer',el('summary','','Starsze archiwum czatu · import do rankingu'),
      note('Importujemy zarejestrowane komentarze do statystyk. Dawne nicki bez identyfikatora pozostają osobne od nowych kont. Zapisy, które mogą się dublować z już policzonymi, nie są doliczane. Oryginalne pliki zachowujemy.'),
      note(({running:'Import w toku',complete:'Import zakończony',waiting:'Oczekiwanie na import',unavailable:'Import niedostępny'})[legacy.state]||'Stan nieznany'),
      Number.isFinite(legacy.imported)?el('div','rank-quality',statCell('Zaimportowane wiadomości',legacy.imported),statCell('Pokrywające się zapisy',legacy.overlap),statCell('Nierozstrzygnięte',legacy.unresolved),statCell('Nieprawidłowe',legacy.invalid),statCell('Pliki ukończone',legacy.completedFiles),statCell('Pliki zmienione/niedostępne',legacy.changedFiles)):null):null;
    const health=a.archive;
    const sessions=a.sessions||[];
    const sessionList=el('div','tt-archive-list');
    const toggle=button('',()=>{archiveExpanded=!archiveExpanded;renderSessions();});
    toggle.dataset.rankFocus='archive-toggle';
    const renderSessions=()=>{
      const visible=archiveExpanded?sessions:sessions.slice(0,5);
      sessionList.replaceChildren(...visible.map(s=>el('div','tt-archive-row',block(el('strong','',when(s.started)),note(s.ended?'Zakończono '+when(s.ended):'Ostatnie dane: '+when(s.last))),el('span','','Wiad. '+fmt(s.messages)),el('span','','Szczyt '+fmt(s.peak)))));
      toggle.textContent=archiveExpanded?'Pokaż 5 transmisji':'Pokaż wszystkie ('+sessions.length+')';
      toggle.setAttribute('aria-expanded',String(archiveExpanded));
    };
    renderSessions();
    const healthInfo=health?el('details','rank-explainer',el('summary','','Stan prywatnego zapisu archiwum'),note('Liczniki od uruchomienia Maliny. Komentarze zapisujemy bez filtrowania; tylko zdarzenia dodatkowe mogą być próbkowane.'),el('div','rank-quality',statCell('Zapisane rekordy',health.written),statCell('Oczekujące',health.pending),statCell('Próbkowane zdarzenia',health.metricSkipped)),health.paused||health.dropped?note('Zapis archiwum niedostępny lub utracone wpisy: '+fmt(health.dropped)+'. Song Request działa niezależnie.'):null):null;
    if(legacyInfo)legacyInfo.dataset.keepOpen='legacy';
    if(healthInfo)healthInfo.dataset.keepOpen='archive';
    const archive=showRanking?box(title('Archiwum transmisji'),note('Do 50 ostatnich transmisji, w tym bezpiecznie zaimportowane historyczne zapisy. Utrata połączenia nie oznacza zakończenia LIVE.'),
      sessionList,sessions.length>5?toggle:null,!sessions.length?note('Nie zarejestrowano jeszcze transmisji.'):null,
      note(recordingText+(recording?.lastCommit?' · ostatni zapis: '+when(recording.lastCommit):'')+' · nie potwierdza kompletności danych po stronie TikToka.'),legacyInfo,healthInfo):null;
    syncSections([
      ['status',status,JSON.stringify([c.profile,con,showRanking,recording])],
      ['settings',settings,JSON.stringify([c.version,c.profile,c.automatic,c.rankDiscord,c.linkDiscord,c.keyConfigured])],
      ['notifications',notifications,'stable'],
      ['ranking',ranking,JSON.stringify([c.profile,board,metric,period,quality])],
      ['publishing',publishing,JSON.stringify([card,c.rankChannels])],
      ['archive',archive,JSON.stringify([c.profile,a.sessions,legacy,health,recording])]
    ]);
  }
  content.replaceChildren(box(title(showRanking?'Aktualny TikTok LIVE':'Integracja TikTok'),note('Pobieram aktualny stan odbiornika.')),
    ...(showRanking?[box(title('Ranking aktywności TikTok'),note('Pobieram ranking i historię transmisji.'))]:[]));
  target.refresh=async()=>{const result=await load();if(!result?.profileChanged&&audit&&!audit.hidden&&target.isConnected)await audit.refresh();};
  // Start after the workspace has been mounted; detached requests cannot update the next tab.
  queueMicrotask(()=>{if(target.isConnected)load();});
  return target;
}
