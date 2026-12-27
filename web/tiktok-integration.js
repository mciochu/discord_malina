import { input, select } from './common.js';
import { liveNotifications } from './tiktok-announcements.js';
const choices=[['day','Dzisiaj'],['week','Ostatnie 7 dni'],['month','Ostatnie 30 dni'],['all','Całość']];
const metrics=[['ranked','Poprawne wiadomości'],['lives','Różne aktywne LIVE'],['likes','Polubienia (zdarzenia)'],['gifts','Prezenty (zdarzenia)'],['shares','Udostępnienia (zdarzenia)']];
const metricLabel=(id)=>metrics.find(([k])=>k===id)?.[1]||id;
const states={off:'Wyłączone',checking:'Sprawdzanie',offline:'Poza transmisją',connecting:'Łączenie',connected:'Połączono',lost:'Utracono połączenie',failed:'Błąd połączenia',limited:'Limit API',saving:'Oczekiwanie na limit',ended:'Zakończono'};
export function tiktokIntegration(ctx,{showSettings=false,showRanking=false,onData=()=>{}}={}) {
  const {el,block,box,row,title,note,field,button,pill,call,toast,navigate}=ctx;
  let current=null, seq=0, metric='ranked';
  const target=el('div','block'), period=select(choices,'all');
  const notifications=showSettings?liveNotifications(ctx):null;
  async function load(action='view',extra={}){
    const req=++seq;
    try{
      const data=await call('tiktok-integration',{action,period:period.value,metric,...extra});
      if(req!==seq)return;
      const profileChanged=current&&current.profile!==data.profile;
      current=data;onData(data);render();
      if(profileChanged||action==='settings')notifications?.refresh();
      if(action!=='view')toast('Zapisano integrację TikTok.');
    }catch(e){if(req!==seq)return;if(!current)target.replaceChildren(note('Brak dostępu do integracji lub błąd połączenia.'));toast(e.status===409?'Ustawienia zmieniono w innym panelu. Odśwież.':'Nie udało się odczytać lub zapisać ustawień TikTok.',true);}
  }
  function render(){
    const c=current, con=c.connection||{}, a=c.analytics;
    const profile=input(c.profile,'text',{maxLength:24,placeholder:'dretwyandrzej'});
    const automatic=input(c.automatic,'checkbox');
    const discord=input(c.rankDiscord,'checkbox');
    const linking=input(c.linkDiscord,'checkbox');
    const key=input('','password',{maxLength:256,placeholder:c.keyConfigured?'Klucz jest zapisany':'Wklej klucz Euler'});
    const status=box(title('Wspólny odbiornik TikTok LIVE'),row(pill(states[con.state]||con.state||'Nieznany stan',con.state==='connected'),note(c.profile?'@'+c.profile:'Nie wybrano konta')),
      note('Ten sam odbiornik obsługuje Malinę LIVE, Song Request i ranking. Wyłączenie zamawiania piosenek nie zatrzymuje statystyk.'),
      row(button('Odśwież',()=>load()),button(showSettings?'Ranking TikTok LIVE':'Ustawienia integracji',()=>navigate(showSettings?'TikTok LIVE':'Ustawienia'))));
    const settings=showSettings?box(title('Integracja TikTok'),field('Profil TikTok',profile),field('Automatyczne wykrywanie i łączenie z LIVE',automatic),
      field('Udostępnij ranking w Discord przez /stream ranking',discord),
      field('Zezwól widzom na dobrowolne powiązanie kont przez /stream konto-tiktok',linking),
      note('Wymaga jednorazowego kodu wysłanego z własnego konta TikTok i oddzielnego potwierdzenia na Discordzie. Powiązanie jest widoczne wyłącznie w panelu administratora.'),
      note('Ranking Discord jest domyślnie niedostępny. Włączenie nie powoduje automatycznych wiadomości.'),
      button('Zapisz',()=>load('settings',{version:c.version,config:{profile:profile.value.trim(),autoChat:automatic.checked,rankDiscord:discord.checked,linkDiscord:linking.checked}}),'primary'),
      title('Klucz Euler Stream'),field('Klucz API (nie jest wyświetlany)',key),
      row(button('Zapisz klucz',()=>{if(key.value.trim())load('key',{euler:key.value.trim()});}),c.keyConfigured?button('Usuń zapisany klucz',()=>{if(confirm('Usunąć zapisany klucz Euler Stream?'))load('key',{euler:''});}):null),
      note('Zmiany pojawiają się w Malina LIVE po aktualizacji stanu. Nie trzeba ustawiać profilu ani klucza drugi raz.')):null;
    const board=c.board||{entries:a.ranking||[],available:a.available,metric,period:period.value};
    const selected=metric==='ranked'?'talk':metric==='lives'?'regular':'support';
    const choose=(label,kind,kindMetric)=>{
      const b=button(label,()=>{metric=kindMetric;load();},selected===kind?'primary':'secondary');
      b.setAttribute('aria-pressed',String(selected===kind));return b;
    };
    const support=select(metrics.slice(2),selected==='support'?metric:'likes');
    support.onchange=()=>{metric=support.value;load();};
    const trend=u=>Number.isSafeInteger(u.trend)?(u.trend>0?'↑ '+u.trend:u.trend<0?'↓ '+Math.abs(u.trend):'bez zmian'):'—';
    const detail=u=>{
      const details=el('details','rank-details'), summary=el('summary','','Profil aktywności');
      const chart=el('div','block'), daily=u.daily||[], max=Math.max(1,...daily.map(d=>d[metric]||0));
      for(const d of daily){
        const bar=el('progress','');bar.max=max;bar.value=d[metric]||0;bar.setAttribute('aria-label',d.day+': '+bar.value);
        chart.append(row(note(d.day),bar,el('strong','',String(bar.value))));
      }
      details.append(summary,note('Pierwsze zarejestrowane zdarzenie: '+(u.first||'—')+' · ostatnie: '+(u.last||'—')),note('Komentarze: '+u.messages+' · po filtrze: '+u.ranked+' · aktywne LIVE: '+u.lives),note('Polubienia: '+u.likes+' · prezenty: '+u.gifts+' · udostępnienia: '+u.shares),title('Aktywność dzienna (maks. 30 zarejestrowanych dni)'),daily.length?chart:note('Brak zarejestrowanych pomiarów dziennych.'));
      return details;
    };
    const entries=(board.entries||[]).slice(0,10);
    const item=(u,i)=>el('article',i<3?'rank-podium-card rank-place-'+(i+1):'rank-list-card',row(block(el('strong','rank-name',(['🥇','🥈','🥉'][i]||(i+1)+'.')+' '+(u.name||'Widz TikToka')),note('Pozycja: '+trend(u))),el('strong','rank-score',String(u[metric]||0))),detail(u));
    const ranking=showRanking?box(title('Ranking aktywności TikTok'),field('Okres',period),
      el('div','rank-tabs',choose('Rozmowni','talk','ranked'),choose('Stali bywalcy','regular','lives'),choose('Wspierający','support','likes')),
      selected==='support'?field('Rodzaj zdarzenia',support):null,
      !board.available?note('Zapis statystyk chwilowo niedostępny. Song Request nadal działa.'):null,
      note(selected==='regular'?'Liczymy różne transmisje z co najmniej jedną poprawną wiadomością.':selected==='support'?'Każdy rodzaj wsparcia ma osobny ranking; prezentów nie przeliczamy na pieniądze i nie dodajemy do wiadomości.':'Ranking uwzględnia poprawne wiadomości po odfiltrowaniu spamu.'),
      note(board.comparable?'Strzałki porównują pozycje w poprzednim okresie kalendarzowym tej samej długości; bieżący dzień nie jest jeszcze zakończony.':'Trend niedostępny: brak zarejestrowanego poprzedniego okresu lub wybrano całość.'),
      entries.length?title('Podium'):null,entries.length?el('div','rank-podium',...entries.slice(0,3).map(item)):null,
      entries.length>3?title('TOP 10'):null,...entries.slice(3).map((u,i)=>item(u,i+3)),
      !entries.length?note('Brak nowych danych. Starsze logi nie zawierają stabilnych identyfikatorów kont.'):null):null;
    const card=c.card;
    let publishing=null;
    if(showRanking&&card){
      const channel=select([['','Wybierz kanał'],...(c.rankChannels||[]).map(x=>[x.id,'# '+(x.name||'kanał')])],card.channel);
      const cardPeriod=select(choices,card.period), cardMetric=select(metrics,card.metric);
      if(card.message)channel.disabled=true;
      const config=()=>({revision:card.revision,card:{channel:channel.value,period:cardPeriod.value,metric:cardMetric.value}});
      const stuck=['sending','uncertain'].includes(card.status);
      const statusText={off:'Wyłączona',pending:'Oczekuje na wysłanie',sending:'Wysłanie niepotwierdzone',active:'Opublikowana',uncertain:'Publikacja niepotwierdzona'};
      publishing=box(title('Karta TOP 10 na Discordzie'),row(pill(statusText[card.status]||'Nieznany stan',card.status==='active')),
        field('Kanał',channel),field('Okres karty',cardPeriod),field('Kryterium karty',cardMetric),
        note('Zapis sam nie wysyła nowej wiadomości. Publikacja po potwierdzeniu tworzy dokładnie jedną kartę, a kolejne aktualizacje edytują tę samą wiadomość. Zatrzymanie nie usuwa jej z Discorda.'),
        card.error?note(card.error):null,
        row(!stuck?button('Zapisz konfigurację',()=>load('board-config',config())):null,
          !stuck?button(card.message?'Wznów aktualizowanie karty':'Opublikuj TOP 10',()=>{if(channel.value&&confirm('Opublikować lub aktualizować jedną kartę rankingu na wybranym kanale Discord?'))load('board-publish',config());},'primary'):null,
          !stuck&&['active','pending'].includes(card.status)?button('Zatrzymaj',()=>load('board-pause',{revision:card.revision})):null),
        stuck?note('Malina nie ponawia niepewnego wysłania. Sprawdź kanał i skontaktuj się z administratorem technicznym.'):null);
    }
    const archive=showRanking?box(title('Archiwum transmisji'),note('Ostatnie 50 transmisji od momentu uruchomienia statystyk. Utrata połączenia nie oznacza zakończenia LIVE.'),
      ...a.sessions.map(s=>row(block(el('strong','',new Date(s.started).toLocaleString('pl-PL')),note((s.ended?'Zakończono '+new Date(s.ended).toLocaleString('pl-PL'):'Ostatnie dane: '+new Date(s.last).toLocaleString('pl-PL'))+' • komentarze: '+s.messages+' • szczyt: '+s.peak)))),
      !a.sessions.length?note('Nie zarejestrowano jeszcze transmisji.'):null):null;
    target.replaceChildren(...[status,settings,notifications,ranking,publishing,archive].filter(Boolean));
  }
  period.onchange=()=>load();
  target.replaceChildren(note('Ładowanie integracji TikTok…'));
  load();
  return target;
}
