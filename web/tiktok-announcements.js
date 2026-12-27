import { input, select } from './common.js';
const labels={pending:'Oczekuje na wysyłkę',claimed:'Niepewny wynik wysyłki, bez powtórki',sent:'Karta LIVE wysłana',finished:'Karta z podsumowaniem',uncertain:'Niepewny wynik wysyłki, bez powtórki',blocked:'Wysyłka zablokowana (sprawdź uprawnienia)',finish_blocked:'Nie można zaktualizować karty',skipped:'Pominięta transmisja'};
export function liveNotifications(ctx){
  const {el,block,box,row,title,note,field,button,pill,call,toast}=ctx;
  let seq=0, current=null;
  const target=el('div','block'), heading=title('Powiadomienia i podsumowania LIVE na Discordzie');
  function render(){
    const c=current;
    if(c.supported===false){target.replaceChildren(box(heading,note('Powiadomienia dostępne na serwerze przypisanym do bramy Malina LIVE.')));return;}
    const enabled=input(c.enabled&&c.profile===c.selectedProfile,'checkbox');
    const channels=[['','— Wybierz kanał —'],...c.channels.map(ch=>[ch.id,'# '+ch.name])];
    const channel=select(channels,c.channel);
    const mention=select([['none','Bez pingowania'],['everyone','@everyone – raz na rozpoczęcie'],['role','Wybrana rola – raz na rozpoczęcie']],c.mention);
    const role=select([['','— Wybierz rolę —'],...c.roles.map(r=>[r.id,r.name])],c.role);
    role.disabled=mention.value!=='role';
    mention.onchange=()=>{role.disabled=mention.value!=='role';};
    const suggest=c.channels.filter(ch=>ch.name.toLowerCase().includes('streamy'));
    target.replaceChildren(box(heading,row(pill(c.enabled&&c.profile===c.selectedProfile?'Włączone':'Wyłączone',c.enabled&&c.profile===c.selectedProfile),note(c.selectedProfile?'Profil: @'+c.selectedProfile:'Najpierw wybierz profil TikTok')),
      field('Włącz automatyczne karty LIVE',enabled),field('Kanał ogłoszeń',channel),
      suggest.length===1?note('Kanał pasujący do „streamy”: # '+suggest[0].name+'. Wybierz go ręcznie.'):null,
      field('Ping przy rozpoczęciu',mention),field('Rola do powiadomienia',role),
      note('Malina wyśle jedną kartę na nową transmisję. Nie powtarza ogłoszenia trwającego LIVE po włączeniu. Po potwierdzonym zakończeniu edytuje tę samą wiadomość bez pingowania. Nie używa dodatkowego połączenia z TikTokiem.'),
      c.enabled&&c.profile!==c.selectedProfile?note('Zmieniono profil. Zapisz konfigurację ponownie, żeby uzbroić nowy profil.'):null,
      c.waiting&&c.enabled?note('Oczekiwanie na potwierdzoną nową transmisję; trwająca zostanie pominięta.'):null,
      c.last?note('Ostatni wynik: '+(labels[c.last.state]||c.last.state)):null,
      note('Bot musi mieć dostęp do kanału, historię wiadomości, wysyłanie, embedy oraz uprawnienie do wybranego pingu. Wyłączenie zatrzymuje nowe ogłoszenia; istniejąca karta może zostać zakończona.'),
      button('Zapisz powiadomienia LIVE',()=>{
        if(enabled.checked&&mention.value==='everyone'&&!confirm('Włączyć @everyone raz przy każdym nowym TikTok LIVE na wybranym kanale?'))return;
        if(enabled.checked&&(!channel.value||(mention.value==='role'&&!role.value)))return toast('Wybierz kanał i, jeśli potrzeba, rolę.',true);
        load('settings',{version:c.version,config:{enabled:enabled.checked,channel:channel.value,mention:mention.value,role:mention.value==='role'?role.value:''}});
      },'primary')));
  }
  async function load(action='view',extra={}){
    const req=++seq;
    try{
      const data=await call('tiktok-announcements',{action,...extra});
      if(req!==seq)return;
      current=data;render();if(action==='settings')toast('Zapisano powiadomienia LIVE.');
    }catch(e){if(req!==seq)return;if(!current)target.replaceChildren(box(heading,note('Powiadomienia LIVE chwilowo niedostępne.')));else toast(e.status===409?'Ustawienia zmieniły się lub działa starsze powiadamianie. Odśwież panel.':'Nie udało się zapisać powiadomień LIVE.',true);}
  }
  target.replaceChildren(box(heading,note('Ładowanie powiadomień…')));
  load();
  target.refresh=()=>load();
  return target;
}
