import { input, select } from './common.js';
import { liveNotifications } from './tiktok-announcements.js';
const choices=[['day','Dzisiaj'],['week','Ostatnie 7 dni'],['month','Ostatnie 30 dni'],['all','Całość']];
const states={off:'Wyłączone',checking:'Sprawdzanie',offline:'Poza transmisją',connecting:'Łączenie',connected:'Połączono',lost:'Utracono połączenie',failed:'Błąd połączenia',limited:'Limit API',saving:'Oczekiwanie na limit',ended:'Zakończono'};
export function tiktokIntegration(ctx,{showSettings=false,showRanking=false,onData=()=>{}}={}) {
  const {el,block,box,row,title,note,field,button,pill,call,toast,navigate}=ctx;
  let current=null, seq=0;
  const target=el('div','block'), period=select(choices,'all');
  const notifications=showSettings?liveNotifications(ctx):null;
  async function load(action='view',extra={}){
    const req=++seq;
    try{
      const data=await call('tiktok-integration',{action,period:period.value,...extra});
      if(req!==seq)return;
      current=data;onData(data);render();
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
    const ranking=showRanking?box(title('Ranking aktywności TikTok'),field('Okres',period),
      !a.available?note('Zapis statystyk chwilowo niedostępny. Song Request nadal działa.'):null,
      note('Pozycja wg wiadomości po odfiltrowaniu spamu; surowa liczba komentarzy osobno. Tylko stabilne identyfikatory kont; wartości like/gift/share oznaczają otrzymane zdarzenia, nie liczbę wszystkich kliknięć ani wartość prezentów.'),
      ...a.ranking.map((u,i)=>row(block(el('strong','',(i+1)+'. '+(u.name||'Użytkownik TikToka')),note('Komentarze: '+u.messages+' • po filtrze: '+u.ranked+' • aktywne LIVE: '+u.lives),u.discord?note('Dobrowolnie powiązany Discord: '+u.discord):null,note('Polubienia (zdarzenia): '+u.likes+' • prezenty: '+u.gifts+' • udostępnienia: '+u.shares)))),
      !a.ranking.length?note('Brak nowych danych. Starsze logi nie zawierają stabilnych identyfikatorów kont.'):null):null;
    const archive=showRanking?box(title('Archiwum transmisji'),note('Ostatnie 50 transmisji od momentu uruchomienia statystyk. Utrata połączenia nie oznacza zakończenia LIVE.'),
      ...a.sessions.map(s=>row(block(el('strong','',new Date(s.started).toLocaleString('pl-PL')),note((s.ended?'Zakończono '+new Date(s.ended).toLocaleString('pl-PL'):'Ostatnie dane: '+new Date(s.last).toLocaleString('pl-PL'))+' • komentarze: '+s.messages+' • szczyt: '+s.peak)))),
      !a.sessions.length?note('Nie zarejestrowano jeszcze transmisji.'):null):null;
    target.replaceChildren(...[status,settings,notifications,ranking,archive].filter(Boolean));
  }
  period.onchange=()=>load();
  target.replaceChildren(note('Ładowanie integracji TikTok…'));
  load();
  return target;
}
