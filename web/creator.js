import {commandGuide} from './command-guide.js';
import {tiktokIntegration} from './tiktok-integration.js';
import {input,select} from './common.js';
export function creatorView(ctx,section){
  const {el,box,block,row,title,note,field,button,server,active,save,navigate,call}=ctx;
  const channels=(server.inventory?.channels||[]).filter(c=>c.view&&c.send&&['GuildText','GuildAnnouncement','GuildNews'].includes(c.type));
  const pickChannel=(term,current)=>select([['','Nie wybrano'],...channels.map(c=>[c.id,c.name])],current||channels.find(c=>c.name.toLowerCase().includes(term))?.id||'');
  const disabled=id=>box(title(section),note('Włącz odpowiedni moduł.'),button('Moduły',()=>navigate('Moduły')));
  if(section==='Genshin'){
    if(!active('genshin'))return disabled('genshin');
    const data=server.suite?.genshin||{codes:[],queue:[]};
    const code=input('','text',{maxLength:32}),reward=input('','text',{maxLength:100}),source=input('','url',{maxLength:500}),expires=input('','datetime-local'),channel=pickChannel('kody');
    return block(box(title('Kody promocyjne'),note('Tylko ręcznie zatwierdzone kody z oficjalnym źródłem. Nie testujemy ich na kontach graczy.'),
      field('Kod',code),field('Nagroda',reward),field('Oficjalne źródło',source),field('Termin wygaśnięcia (opcjonalny)',expires),
      button('Zapisz kod',()=>save('genshin',{action:'code-add',code:code.value.trim().toUpperCase(),reward:reward.value,source:source.value,expires:expires.value?new Date(expires.value).getTime():null},'Zapisano kod.'),'primary'),
      field('Kanał publikacji',channel),...data.codes.map(x=>row(block(el('strong','',x.code),note(x.reward)),button('Publikuj',()=>{if(channel.value&&confirm('Opublikować kod '+x.code+'?'))return save('genshin',{action:'code-publish',channel:channel.value,code:x.code},'Opublikowano.');}),button('Usuń',()=>{if(confirm('Usunąć kod?'))return save('genshin',{action:'code-delete',code:x.code},'Usunięto.');})))),
      box(title('Kolejka oceny kont'),note('Gracze zgłaszają się dobrowolnie przez /genshin kolejka.'),...data.queue.map((x,i)=>row(block(el('strong','',(i+1)+'. UID '+x.data.uid),note(x.data.description)),button('Zakończ',()=>save('genshin',{action:'queue-done',user:x.key},'Zakończono.')))),!data.queue.length?note('Brak zgłoszeń.'):null),
      commandGuide(ctx,true));
  }
  let sharedProfile='';
  const shared=tiktokIntegration(ctx,{showRanking:true,onData:data=>{sharedProfile=data.profile;}});
  if(!active('stream-studio'))return block(shared,disabled('stream-studio'));
  const data=server.suite?.stream||{},cfg=data.config||{},s=data.session;
  const autoLive=input(!!cfg.autoLive,'checkbox');
  const streamerRole=select([['','Tylko administratorzy'],...(server.inventory?.roles||[]).filter(r=>r.id!==server.id&&!r.managed).map(r=>[r.id,r.name])],data.access?.role||'');
  const channel=pickChannel('streamy',cfg.channel);
  const question=input('','text',{maxLength:100}),options=input('','text',{placeholder:'A | B | C',maxLength:180}),marker=input('','text',{maxLength:100});
  const counters=note(''),pollResults=el('div',''),feedTime=note('');
  function renderLive(current){
    counters.textContent=current?'Komentarze: '+current.comments+' • Polubienia: '+current.likes+' • Widzowie: '+(current.viewers??'—')+' • Szczyt: '+current.peak:'Brak sesji.';
    feedTime.textContent=current?.lastFeed?'Ostatnia paczka: '+new Date(current.lastFeed).toLocaleString('pl-PL'):'Brak danych z mostu.';
    pollResults.replaceChildren(...(current?.poll?[title(current.poll.question),...current.poll.options.map((x,i)=>note((i+1)+'. '+x+' — '+current.poll.counts[i]))]:[]));
  }
  renderLive(s);
  if(s?.active){
    const refresh=async()=>{
      if(!counters.isConnected)return;
      try{const response=await call('stream-state',{});renderLive(response.session);}catch{feedTime.textContent='Nie można odświeżyć danych. Sprawdź połączenie.';}
      if(counters.isConnected)setTimeout(refresh,15000);
    };
    setTimeout(refresh,15000);
  }
  return block(
    shared,
    box(title('Dostęp do studia'),note('Jedna rola streamera dla zarządzania sesjami, kolejką i głosowaniami. Widzowie mogą głosować bez tej roli.'),field('Rola streamera',streamerRole),button('Zapisz rolę',()=>save('stream-studio',{action:'access',role:streamerRole.value||null},'Zapisano rolę.'))),
    commandGuide(ctx,false),
    box(title('Studio TikTok'),note('Starsze studio głosowań i ogłoszeń; jego most jest niezależny od wspólnego odbiornika Malina LIVE powyżej. Brak danych nie dowodzi zakończenia transmisji.'),
      note('Konto TikTok jest wspólne: zmień je w Ustawieniach Maliny.'),field('Kanał streamy',channel),field('Ogłaszaj automatycznie po wykryciu aktywności LIVE',autoLive),button('Zapisz',()=>sharedProfile?save('stream-studio',{action:'configure',handle:sharedProfile,channel:channel.value||null,autoLive:autoLive.checked},'Zapisano.'):ctx.toast('Najpierw ustaw konto TikTok w głównych ustawieniach.',true)),
      note(data.relayConfigured?'Skonfigurowano identyfikator serwera mostu.':'Most nie jest jeszcze skonfigurowany.')),
    box(title(s?.active?'🔴 Sesja aktywna':'Sesja nieaktywna'),counters,feedTime,
      s?.active?row(s.announcement?note('Ogłoszenie: '+s.announcement):button('Ogłoś stream',()=>{if(confirm('Wysłać ogłoszenie na Discord?'))return save('stream-studio',{action:'announce'},'Ogłoszono.');}),button('Zakończ sesję',()=>{if(confirm('Zakończyć sesję?'))return save('stream-studio',{action:'end'},'Zakończono.');})):button('Rozpocznij sesję',()=>save('stream-studio',{action:'start'},'Rozpoczęto.'),'primary')),
    s?.active?box(title('Głosowania LIVE'),note('TikTok: !glos 1–5. Discord: /stream glos numer:1. Jeden głos na konto na każdej platformie; można zmienić wybór. Wyniki odświeżane co 15 s.'),
      field('Pytanie',question),field('Opcje oddzielone |',options),button('Uruchom',()=>save('stream-studio',{action:'poll',question:question.value,options:options.value.split('|').map(x=>x.trim())},'Uruchomiono.')),
      pollResults,s.poll?.active?button('Zamknij',()=>save('stream-studio',{action:'poll-close'},'Zamknięto.')):null):null,
    s?box(title('Znaczniki klipów'),...s.markers.map(m=>note(Math.floor(m.offset/60)+':'+String(m.offset%60).padStart(2,'0')+' • '+m.label)),s.active?block(field('Opis momentu',marker),button('Zapisz moment',()=>save('stream-studio',{action:'marker',label:marker.value},'Zapisano.'))):null):null
  );
}
