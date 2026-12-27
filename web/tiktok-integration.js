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
export function tiktokIntegration(ctx,{showSettings=false,showRanking=false,onData=()=>{}}={}) {
  const {el,block,box,row,title,note,field,button,pill,call,toast,navigate}=ctx;
  let current=null, seq=0, metric='ranked', period='all';
  const target=el('div','block tiktok-workspace');
  const content=el('div','block tiktok-content');
  const feedback=note('');
  feedback.className='muted tiktok-load-status';
  feedback.setAttribute('role','status');
  target.append(feedback,content);
  let presentedPeriod=null,presentedMetric=null;
  const slots=new Map(), sectionOrder=['status','settings','notifications','ranking','publishing','archive'];
  function syncSections(sections){
    if(!slots.size)content.replaceChildren();
    for(const [key,node,signature] of sections){
      const previous=slots.get(key);
      if(!node){previous?.node.remove();slots.delete(key);continue;}
      if(previous&&previous.signature===signature)continue;
      if(previous)previous.node.replaceWith(node);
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
      const opened=sameView?new Set([...content.querySelectorAll('.rank-details[open]')].map(d=>d.dataset.profile)):new Set();
      current=data;presentedPeriod=requestedPeriod;presentedMetric=requestedMetric;onData(data);render();
      for(const d of content.querySelectorAll('.rank-details'))if(opened.has(d.dataset.profile))d.open=true;
      if(profileChanged||action==='settings')notifications?.refresh();
      if(action!=='view')toast('Zapisano integrację TikTok.');
      feedback.textContent='';
    }catch(e){
      if(req!==seq||!target.isConnected)return;
      if(current){period=presentedPeriod;metric=presentedMetric;const control=content.querySelector('[data-rank-period]');if(control)control.value=period;feedback.textContent='Aktualizacja nieudana. Wyświetlam ostatnie pobrane dane.';}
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
    const connected=con.state==='connected', live=con.live===true||connected;
    const when=value=>Number.isFinite(value)&&value>0?new Date(value).toLocaleString('pl-PL'):'—';
    const stat=(label,value)=>el('div','tt-live-stat',el('span','tt-stat-label',label),el('strong','tt-stat-value',value));
    const status=box(el('div','tt-live-header',block(el('span','tt-eyebrow','MALINA LIVE · TIKTOK'),title(showRanking?'Aktualny TikTok LIVE':'Wspólny odbiornik TikTok LIVE')),pill(live?'● LIVE':con.live===false?'Offline':states[con.state]||'Nieznany stan',live)),
      el('div','tt-profile-line',el('span','tt-profile-mark','♪'),block(el('strong','tt-profile-name',c.profile?'@'+c.profile:'Nie wybrano konta'),note('Odbiornik: '+(states[con.state]||'Nieznany stan')))),
      showRanking?el('div','tt-live-stats',stat('Widzowie',connected&&Number.isFinite(con.viewers)&&con.viewers>0?fmt(con.viewers):'—'),stat('Połączono',when(con.connectedAt)),stat('Ostatnia kontrola',when(con.checkedAt))):note('Ten sam odbiornik obsługuje Malinę LIVE, Song Request i ranking. Wyłączenie zamawiania piosenek nie zatrzymuje statystyk.'),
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
    const support=select(metrics.slice(2),selected==='support'?metric:'likes');
    support.onchange=()=>{metric=support.value;load();};
    const trend=u=>Number.isSafeInteger(u.trend)?(u.trend>0?'↑ '+fmt(u.trend):u.trend<0?'↓ '+fmt(Math.abs(u.trend)):'—'):'—';
    const trendBadge=u=>el('span','rank-trend '+(u.trend>0?'rank-rise':u.trend<0?'rank-fall':'rank-steady'),trend(u));
    const countFor=u=>metric==='ranked'?(u.messages??u.ranked??0):(u[metric]??0);
    const identity=u=>u.identity==='historical'?el('span','rank-identity','Nick historyczny'):u.identity==='nickname'?el('span','rank-identity','Niezweryfikowany nick'):null;
    const statCell=(label,value,extra='')=>el('div','rank-stat '+extra,el('span','rank-stat-label',label),el('strong','rank-stat-number',fmt(value)));
    const detail=u=>{
      const details=el('details','rank-details'), summary=el('summary','','Szczegóły widza');
      details.dataset.profile=String(u.name||'')+'|'+String(u.first||'');
      const chart=el('div','rank-chart'), daily=u.daily||[], max=Math.max(1,...daily.map(countFor));
      for(const d of daily){
        const bar=el('progress','');bar.max=max;bar.value=countFor(d);bar.setAttribute('aria-label',d.day+': '+bar.value);
        chart.append(el('div','rank-chart-row',el('span','rank-chart-date',shortDate(d.day)),bar,el('strong','rank-chart-value',fmt(bar.value))));
      }
      details.append(summary,el('div','rank-detail-body',el('strong','rank-detail-name',displayName(u)),
        el('div','rank-detail-dates',el('span','','Pierwszy zapis: '+(u.first||'—')),el('span','','Ostatni zapis: '+(u.last||'—'))),
        el('div','rank-stat-grid',statCell('Wiadomości',u.messages,'rank-stat-accent'),statCell('Aktywne LIVE',u.lives),statCell('Polubienia',u.likes),statCell('Prezenty',u.gifts),statCell('Udostępnienia',u.shares)),
        el('h3','rank-detail-title','Aktywność dzienna'),note(info.unit+' · maks. 30 zarejestrowanych dni'),daily.length?chart:note('Brak zarejestrowanych pomiarów dziennych.')));
      return details;
    };
    const entries=(board.entries||[]).slice(0,10);
    const displayName=u=>String(u.name||'Widz TikToka');
    const podiumCard=(u,i)=>{
      const label=['Lider rankingu','2. miejsce','3. miejsce'][i], medal=String(i+1).padStart(2,'0');
      const name=el('strong','rank-name',displayName(u));name.title=displayName(u);
      return el('article','rank-podium-card rank-place-'+(i+1),
        el('div','rank-medal-line',el('span','rank-medal',medal),el('span','rank-place-label',label),trendBadge(u)),
        el('div','rank-podium-person',el('span','rank-avatar',displayName(u).trim().slice(0,1).toUpperCase()||'•'),block(name,identity(u))),
        el('div','rank-score-wrap',el('strong','rank-score',fmt(countFor(u))),el('span','rank-unit',info.unit)),
        el('div','rank-podium-stats',statCell('Wiad.',u.messages,'rank-stat-accent'),statCell('LIVE',u.lives),statCell('Polub.',u.likes)),detail(u));
    };
    const listItem=(u,i)=>el('article','rank-list-card',el('div','rank-list-main',el('span','rank-list-index',String(i+1).padStart(2,'0')),el('span','rank-avatar rank-avatar-small',displayName(u).trim().slice(0,1).toUpperCase()||'•'),el('div','rank-list-name',el('strong','',displayName(u)),identity(u)),trendBadge(u),el('div','rank-list-value',el('strong','',fmt(countFor(u))),el('span','',info.unit))),detail(u));
    const podium=el('div','rank-podium',...entries.slice(0,3).map(podiumCard));podium.dataset.count=String(Math.min(entries.length,3));
    const quality=board.quality||a.quality;
    const ranking=showRanking?box(
      el('div','rank-header',block(el('span','tt-eyebrow','SPOŁECZNOŚĆ · TIKTOK'),title('Ranking aktywności TikTok'),note('Poznaj aktywnych widzów i regularnych bywalców.')),el('span','rank-top-badge','TOP 10')),
      el('div','rank-controls',field('Okres rankingu',periodSelect),el('div','rank-tabs',choose('Rozmowni','talk','ranked','Każda zarejestrowana wiadomość'),choose('Stali bywalcy','regular','lives','Różne aktywne LIVE'),choose('Wspierający','support','likes','Osobne zdarzenia wsparcia')),selected==='support'?field('Rodzaj wsparcia',support):null),
      el('div','rank-metric-banner',block(el('span','tt-eyebrow','KRYTERIUM'),el('strong','rank-metric-title',info.title),note(info.hint)),el('div','rank-metric-count',el('strong','',fmt(entries.length)),el('span','','miejsc'))),

      !board.available?el('div','rank-empty rank-unavailable',el('strong','','Statystyki są chwilowo niedostępne'),note('Song Request działa niezależnie. Spróbuj odświeżyć później.')):null,
      entries.length?el('div','rank-section-head',title('Podium'),note(info.unit)):null,entries.length?podium:null,
      entries.length>3?el('div','rank-section-head',title('Dalsze miejsca'),note('4–10')):null,entries.length>3?el('div','rank-list',...entries.slice(3).map((u,i)=>listItem(u,i+3))):null,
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
    const archive=showRanking?box(title('Archiwum transmisji'),note('Ostatnie 50 transmisji, w tym bezpiecznie zaimportowane historyczne zapisy. Utrata połączenia nie oznacza zakończenia LIVE.'),
      ...a.sessions.map(s=>row(block(el('strong','',new Date(s.started).toLocaleString('pl-PL')),note((s.ended?'Zakończono '+new Date(s.ended).toLocaleString('pl-PL'):'Ostatnie dane: '+new Date(s.last).toLocaleString('pl-PL'))+' • komentarze: '+s.messages+' • szczyt: '+s.peak)))),
      !a.sessions.length?note('Nie zarejestrowano jeszcze transmisji.'):null,legacyInfo,health?el('details','rank-explainer',el('summary','','Stan prywatnego zapisu archiwum'),note('Liczniki od uruchomienia Maliny. Komentarze zapisujemy bez filtrowania; tylko zdarzenia dodatkowe mogą być próbkowane.'),el('div','rank-quality',statCell('Zapisane rekordy',health.written),statCell('Oczekujące',health.pending),statCell('Próbkowane zdarzenia',health.metricSkipped)),health.paused||health.dropped?note('Zapis archiwum niedostępny lub utracone wpisy: '+fmt(health.dropped)+'. Song Request działa niezależnie.'):null):null):null;
    syncSections([
      ['status',status,JSON.stringify([c.profile,con,showRanking])],
      ['settings',settings,JSON.stringify([c.version,c.profile,c.automatic,c.rankDiscord,c.linkDiscord,c.keyConfigured])],
      ['notifications',notifications,'stable'],
      ['ranking',ranking,JSON.stringify([board,metric,period,quality])],
      ['publishing',publishing,JSON.stringify([card,c.rankChannels])],
      ['archive',archive,JSON.stringify([a.sessions,legacy,health])]
    ]);
  }
  content.replaceChildren(box(title(showRanking?'Aktualny TikTok LIVE':'Integracja TikTok'),note('Pobieram aktualny stan odbiornika.')),
    ...(showRanking?[box(title('Ranking aktywności TikTok'),note('Pobieram ranking i historię transmisji.'))]:[]));
  target.refresh=()=>load();
  // Start after the workspace has been mounted; detached requests cannot update the next tab.
  queueMicrotask(()=>{if(target.isConnected)load();});
  return target;
}
