'use strict';
const one=(s)=>document.querySelector(s),all=(s)=>[...document.querySelectorAll(s)];
const names=Array.from({length:10},(_,i)=>'Widz '+String.fromCharCode(65+i));
const counts=[54,42,37,29,25,18,14,12,10,7];
const samples=[
 ['Siema, jak tam dzisiejszy stream?','Ale fajnie to wygląda.','Dzięki za transmisję.'],
 ['Dzięki za pomoc.','Która postać dzisiaj?','Do zobaczenia!'],
 ['Super rozgrywka!','Miłego wieczoru.','Jestem od początku.'],
 ['Fajna muza!','Dobre tempo.','Jeszcze jedna piosenka?'],
 ['Witajcie!','Wracam po przerwie.','Lecimy dalej.'],
 ['Dobrze idzie!','Pozdrowienia.','Super!'],
 ['Jestem na chwilę.','Dzięki!','Dobranoc.'],
 ['Świetny stream.','Widzimy się później.','Hej.'],
 ['Wpadłem na moment.','Zostawiam serduszko.','Miłego!'],
 ['Cześć wszystkim.','Co dzisiaj gramy?','Do jutra.']
];
const sessions=[
 {day:'27',month:'gru',date:'27 grudnia',title:'Wieczorna transmisja',time:'19:00',duration:'01:38',peak:31,viewers:21,messages:232},
 {day:'24',month:'gru',date:'24 grudnia',title:'Świąteczny LIVE',time:'17:24',duration:'02:10',peak:35,viewers:26,messages:310},
 {day:'22',month:'gru',date:'22 grudnia',title:'Wspólne granie',time:'18:46',duration:'00:58',peak:18,viewers:15,messages:147},
 {day:'19',month:'gru',date:'19 grudnia',title:'Piątkowy chill',time:'20:15',duration:'01:27',peak:28,viewers:19,messages:198},
 {day:'15',month:'gru',date:'15 grudnia',title:'Wieczór z Maliną',time:'19:48',duration:'01:05',peak:21,viewers:17,messages:162}
];
const periodNames={live:'LIVE',week:'7 dni',month:'30 dni'};
const labels={messages:'wiadomości',sessions:'transmisji',active:'min aktywności'};
let state={tab:'live',period:'live',metric:'messages',query:'',viewer:null,session:null};
let lastTrigger=null;
const create=(tag,cls,value)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(value!==undefined)el.textContent=String(value);return el};
const num=(n)=>n.toLocaleString('pl-PL');
const compact=(n)=>String(n).padStart(2,'0');
function valueFor(i,metric=state.metric,period=state.period){
  const multiplier={live:1,week:3,month:7}[period];
  if(metric==='sessions')return period==='live'?1:Math.max(1,Math.min(period==='week'?5:15,Math.round((11-i)*multiplier/5)));
  if(metric==='active')return Math.max(2,Math.round(counts[i]*multiplier*1.6+(i%3)*3));
  return counts[i]*multiplier+(period==='live'?0:(i%4)*2);
}
function showTab(tab,focus=true){
  if(!['live','ranking','archive','discord'].includes(tab))return;
  state.tab=tab;lastTrigger=null;
  all('.view').forEach(el=>{el.hidden=el.id!==tab;el.classList.toggle('active-view',el.id===tab)});
  all('.nav-tab').forEach(b=>{const selected=b.dataset.tab===tab;b.classList.toggle('active',selected);if(selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
  closeDetail(false);
  if(tab==='ranking')renderRanking();
  if(tab==='archive')renderArchive();
  if(tab==='discord')renderDiscord();
  if(focus){window.scrollTo({top:0,behavior:'instant'});one('#'+tab+'-title').scrollIntoView({block:'nearest'});}
}
function renderRanking(){
  const list=one('#ranking-list');list.replaceChildren();
  const ordered=names.map((name,i)=>({name,i,val:valueFor(i)})).sort((a,b)=>b.val-a.val||a.i-b.i).map((obj,i)=>({...obj,rank:i+1}));
  const display=ordered.filter(v=>v.name.toLocaleLowerCase('pl').includes(state.query.toLocaleLowerCase('pl')));
  one('#ranking-summary').textContent=periodNames[state.period]+' · '+display.length+' z '+ordered.length+' widzów · '+labels[state.metric];
  if(!display.length){list.append(create('li','empty','Brak wyników. Zmień wyszukiwane hasło.'));return;}
  display.forEach(v=>{
    const li=create('li'),button=create('button','rank-row');
    button.type='button';button.dataset.place=v.rank;button.dataset.viewer=v.i;if(v.rank===1)button.dataset.testid='viewer';button.setAttribute('aria-expanded',String(state.viewer===v.i));
    const rank=create('span','rank-num',compact(v.rank)),avatar=create('span','letter avatar-'+v.i,String.fromCharCode(65+v.i));avatar.setAttribute('aria-hidden','true');
    const person=create('span','rank-person');person.append(create('span','rank-name',v.name));const level=Math.max(1,Math.min(10,Math.round(v.val/ordered[0].val*10)));person.append(create('span','rank-bar b'+level));
    const score=create('span','rank-value',num(v.val));const arrow=create('span','chev','›');arrow.setAttribute('aria-hidden','true');
    button.append(rank,avatar,person,score,arrow);button.setAttribute('aria-label',v.rank+'. '+v.name+', '+num(v.val)+' '+labels[state.metric]+'. Pokaż szczegóły');
    button.addEventListener('click',()=>{lastTrigger=button;state.viewer=v.i;state.session=null;renderSelection();showViewer(v.i)});
    li.append(button);list.append(li);
  });
}
function renderSelection(){
 all('[data-viewer]').forEach(b=>b.setAttribute('aria-expanded',String(Number(b.dataset.viewer)===state.viewer)));
 all('[data-session]').forEach(b=>b.setAttribute('aria-expanded',String(Number(b.dataset.session)===state.session)));
}
function renderArchive(){
 const list=one('#archive-list');list.replaceChildren();
 sessions.forEach((s,i)=>{
   const b=create('button','archive-row');b.type='button';b.dataset.session=i;b.setAttribute('aria-expanded',String(state.session===i));
   const date=create('span','archive-date');date.append(create('strong','',s.day),create('small','',s.month));
   const info=create('span','archive-info');info.append(create('strong','',s.title),create('small','',s.duration+' · '+s.messages+' wiadomości'));
   const status=create('span','archive-indicator','Zakończona');b.append(date,info,status,create('span','chev','›'));
   b.setAttribute('aria-label',s.title+', '+s.date+', podsumowanie transmisji');
   b.addEventListener('click',()=>{lastTrigger=b;state.session=i;state.viewer=null;renderSelection();showSession(i)});list.append(b);
 });
}
function detailKpi(label,value){const d=create('div','detail-kpi');d.append(create('span','',label),create('strong','',value));return d}
function panelOpen(){
 one('#detail').classList.add('is-open');one('#close-detail').hidden=false;
 if(window.matchMedia('(max-width:1023px)').matches)one('#close-detail').focus({preventScroll:true});
}
function panelContent(){const c=one('#detail-content');c.replaceChildren();return c}
function showViewer(i){
 const c=panelContent(),person=create('div','detail-person'),title=create('div');title.append(create('h3','',names[i]),create('p','detail-meta','Profil demonstracyjny · '+periodNames[state.period]));
 person.append(create('span','letter avatar-'+i,String.fromCharCode(65+i)),title);c.append(person);
 const k=create('div','detail-kpis');k.append(detailKpi('Wiadomości',num(valueFor(i,'messages'))),detailKpi('Transmisje',num(valueFor(i,'sessions'))));c.append(k);
 c.append(create('h3','','Przykładowe wiadomości'));
 const ul=create('ul','messages');samples[i].forEach((m,j)=>{const li=create('li');li.append(create('time','detail-time','20:'+compact(42-j*3)),create('p','',m));ul.append(li)});c.append(ul,create('p','detail-caption','Trzy przykładowe wiadomości. W rzeczywistym panelu pełny czat byłby dostępny po autoryzacji.'));
 panelOpen();
}
function showSession(i){
 const s=sessions[i],c=panelContent();c.append(create('h3','',s.title),create('p','detail-description',s.date+' · '+s.time));
 const stat=create('div','detail-status');stat.append(create('span','status-dot'),create('span','','Zakończona · dane demo'));c.append(stat);
 const grid=create('div','detail-kpis');[['Czas trwania',s.duration],['Szczyt widzów',s.peak],['Aktywni',s.viewers],['Wiadomości',s.messages]].forEach(([l,v])=>grid.append(detailKpi(l,String(v))));c.append(grid);
 c.append(create('p','detail-caption','To syntetyczny przykład podsumowania po transmisji. Nie odczytuje żadnych rzeczywistych logów.'));
 panelOpen();
}
function defaultDetail(){
 const c=panelContent();
 if(state.tab==='live'){
  const status=create('div','detail-status');status.append(create('span','status-dot'),create('span','','Stan demonstracyjny: zapis poprawny'));c.append(status,create('h3','','Skrót transmisji'),create('p','detail-description','Podgląd aktywności i stanu panelu na bieżąco.'));
  const grid=create('div','detail-kpis');grid.append(detailKpi('Czas LIVE','01:42'),detailKpi('Szczyt','32'));c.append(grid,create('hr','detail-hr'),create('h3','','Szybkie przejście'));
  const r=create('button','text-btn','Otwórz ranking widzów →');r.addEventListener('click',()=>showTab('ranking'));const a=create('button','text-btn','Zobacz archiwum →');a.addEventListener('click',()=>showTab('archive'));c.append(r,a);
 }else if(state.tab==='discord'){
  c.append(create('h3','','Natywny Discord'),create('p','detail-description','Podgląd startu LIVE, podsumowania i rankingu. Bez wysłania wiadomości. W docelowym bocie użyjemy krótkich embedów lub komponentów Discord.'));
 }else{
  c.append(create('h3','',state.tab==='ranking'?'Wybierz widza':'Wybierz transmisję'),create('p','detail-description',state.tab==='ranking'?'Kliknij osobę na liście, aby zobaczyć jej aktywność i przykładowe wiadomości.':'Kliknij sesję, aby wyświetlić szczegółowe podsumowanie tutaj.'));
 }
}
function closeDetail(restore=true){
 one('#detail').classList.remove('is-open');one('#close-detail').hidden=true;state.viewer=null;state.session=null;renderSelection();defaultDetail();
 if(restore&&lastTrigger?.isConnected)lastTrigger.focus({preventScroll:true});lastTrigger=null;
}
function renderDiscord(){
 const mode=one('#discord-mode').value,preview=one('#discord-preview');preview.replaceChildren();
 const embed=create('div','discord-embed');let fields=[];
 if(mode==='start'){embed.append(create('h3','','🔴 Malina jest na żywo!'),create('p','','Transmisja demonstracyjna właśnie wystartowała.'));fields=[['Czas startu','20:42'],['Platforma','TikTok LIVE']];}
 else if(mode==='end'){embed.append(create('h3','','Transmisja zakończona'),create('p','','Dziękujemy za wspólny wieczór.'));fields=[['Czas trwania','01:42'],['Szczyt widowni','32'],['Wiadomości','248'],['Aktywni widzowie','24']];}
 else{embed.append(create('h3','','Ranking widzów · LIVE'),create('p','','Najwięcej wiadomości w trakcie transmisji.'));const ol=create('ol','discord-rank');names.slice(0,5).forEach((n,i)=>ol.append(create('li','',n+' · '+counts[i])));embed.append(ol);}
 if(fields.length){const grid=create('div','discord-fields');fields.forEach(([label,value])=>{const f=create('div','discord-field');f.append(create('strong','',label),create('span','',value));grid.append(f)});embed.append(grid);}
 embed.append(create('p','discord-foot','Malina LIVE • dane demonstracyjne'));
 preview.append(embed);if(mode==='start'){const btn=create('button','discord-native-button','Otwórz LIVE ↗');btn.disabled=true;btn.title='Przykład przycisku linkowego — nie prowadzi do transmisji';preview.append(btn);}
}
one('#discord-mode').addEventListener('change',renderDiscord);
all('.nav-tab').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.tab)));
all('[data-go]').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.go)));
all('[data-period]').forEach(b=>b.addEventListener('click',()=>{state.period=b.dataset.period;all('[data-period]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));closeDetail(false);renderRanking()}));
one('#metric').addEventListener('change',e=>{state.metric=e.target.value;closeDetail(false);renderRanking()});
one('#viewer-search').addEventListener('input',e=>{state.query=e.target.value.slice(0,100);closeDetail(false);renderRanking()});
one('#close-detail').addEventListener('click',()=>closeDetail());
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&one('#detail').classList.contains('is-open'))closeDetail()});
showTab('live',false);
