'use strict';
const $=id=>document.getElementById(id);
const viewers=[
 ['A',47,140,5],['B',36,98,4],['C',32,160,5],['D',28,78,3],['E',21,110,5],['F',19,37,2],['G',17,64,3],['H',14,30,2],['I',12,45,2],['J',10,20,1]
];
const words={messages:'Wiadomości',likes:'Polubienia',sessions:'Transmisje'};
const cols={messages:1,likes:2,sessions:3};
const factor={live:1,week:2.4,month:7.8,all:11.5};
let period='live',metric='messages',selected='A',expanded=false,scenario='live';
const sampleMessages=['Dobra, spróbujmy jeszcze raz.','Dzięki za transmisję!','Jaki dziś plan?','To było dobre 😂','Kto też gra?','Ale fajny stream.','Witam wszystkich.','Dzięki za pomoc.','Zostaję do końca.','To się uda!'];
const events=[
 ['21:42','✎','chat','Widz A','„Dzięki za pomoc!”'],
 ['21:41','↗','join','Widz K','Dołączył do transmisji'],
 ['21:40','♥','heart','Widz C','12 polubień'],
 ['21:39','✎','chat','Widz D','„Ale fajny stream.”'],
 ['21:38','✎','chat','Widz B','„Kto też gra?”'],
 ['21:37','♥','heart','Widz E','5 polubień'],
 ['21:35','↗','join','Widz L','Dołączył do transmisji'],
 ['21:34','✎','chat','Widz F','„Dzięki za transmisję!”']
];
const samples=[
 ['27 grudnia','Wieczorne granie',248,32,'1 h 42 m'],['26 grudnia','Pomoc widzom',182,28,'2 h 15 m'],['24 grudnia','Świąteczny LIVE',316,36,'3 h 08 m'],['21 grudnia','Genshin co-op',96,18,'1 h 20 m'],['19 grudnia','Spokojny wieczór',145,24,'1 h 56 m']
];
const graph={15:[19,21,24,23,26,32,28,22,18],60:[8,10,14,13,16,19,23,19,25,32,28,24,21,18,18],all:[3,7,9,12,8,14,16,19,23,22,18,24,32,25,21,18,18]};
function node(tag,cls,txt){const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el}
function value(row,key){const x=row[cols[key]];return Math.round(x*factor[period])}
function pressed(container,attr,v){container.querySelectorAll('button['+attr+']').forEach(b=>b.setAttribute('aria-pressed',String(b.getAttribute(attr)===v)))}
function drawGraph(windowKey){
 const a=graph[windowKey], pts=a.map((v,i)=>[38+540*i/(a.length-1),176-156*v/36]);
 $('chartLine').setAttribute('points',pts.map(p=>p.join(',')).join(' '));
 $('chartArea').setAttribute('d','M'+pts[0].join(' ')+' '+pts.slice(1).map(p=>'L'+p.join(' ')).join(' ')+' L578 176 L38 176 Z');
 const last=pts.at(-1);$('chartEnd').setAttribute('cx',last[0]);$('chartEnd').setAttribute('cy',last[1]);
 $('chartAvg').textContent=(a.reduce((s,n)=>s+n,0)/a.length).toLocaleString('pl-PL',{maximumFractionDigits:1});
 $('lastSample').textContent=scenario==='unknown'?'—':a.at(-1);
 $('axisStart').textContent=windowKey==='all'?'-102 min':'-'+windowKey+' min';
 $('axisMid').textContent=windowKey==='all'?'-51 min':windowKey==='15'?'-7,5 min':'-30 min';
 pressed($('graph-period'),'data-window',windowKey);
}
function drawEvents(){
 $('events').replaceChildren(...events.slice(0,expanded?8:4).map(([time,symbol,kind,title,body])=>{
  const row=node('div','event-row'),icon=node('span','event-symbol '+kind,symbol),info=node('div','event-body'),t=node('time','event-time',time);
  icon.setAttribute('aria-hidden','true');info.append(node('strong','',title),node('span','',body));row.append(icon,info,t);return row;
 }));
 $('showEvents').setAttribute('aria-expanded',String(expanded));
 $('showEvents').textContent=expanded?'Zwiń historię zdarzeń ↑':'Rozwiń historię zdarzeń ↓';
}
function drawViewer(){
 const row=viewers.find(x=>x[0]===selected);
 $('viewerTitle').textContent='Widz '+row[0];$('detailCount').textContent=value(row,'messages');
 const i=viewers.indexOf(row);
 $('messages').replaceChildren(...[0,1,2].map((n)=>{
  const div=node('div','message');div.append(node('time','','21:'+String(42-n*4-i).padStart(2,'0')),node('span','',sampleMessages[(i+n*3)%sampleMessages.length]));return div;
 }));
}
function drawRank(){
 $('metricHead').textContent=words[metric];
 const sorted=[...viewers].sort((a,b)=>value(b,metric)-value(a,metric)||a[0].localeCompare(b[0]));
 $('rankRows').replaceChildren(...sorted.map((row,i)=>{
  const tr=node('tr',row[0]===selected?'selected-row':'');
  const place=node('td','place '+(i<3?'top':''),String(i+1).padStart(2,'0'));const name=node('td');const button=node('button','rank-btn');button.type='button';button.setAttribute('aria-pressed',String(row[0]===selected));button.dataset.viewer=row[0];
  const initial=node('span','initial',row[0]);initial.setAttribute('aria-hidden','true');button.append(initial,node('span','','Widz '+row[0]),node('span','arrow','›'));name.append(button);tr.append(place,name,node('td','',value(row,metric).toLocaleString('pl-PL')));return tr;
 }));
 drawViewer();
}
function chooseArchive(index){
 const [date,title,comments,peak,duration]=samples[index];
 $('archive-list').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
 $('archive-detail').textContent=date+' · '+title+' — czas: '+duration+' · szczyt: '+peak+' widzów · '+comments+' wiadomości. Wyłącznie przykład.';
}
function drawArchive(){
 $('archive-list').replaceChildren(...samples.map(([date,title,,,duration],i)=>{
  const b=node('button','archive-row');b.type='button';b.dataset.archive=i;
  const label=node('span');label.append(node('strong','',title),node('small','',date));b.append(label,node('b','',duration),node('span','','›'));return b;
 }));chooseArchive(0);
}
function switchScenario(v){
 scenario=v;
 document.querySelectorAll('.scenario').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.scenario===v));b.classList.toggle('active',b.dataset.scenario===v)});
 const badge=$('liveBadge');const dot=node('span','dot '+(v==='live'?'red':v==='unknown'?'amber':'muted-dot'));
 badge.replaceChildren(dot,document.createTextNode(v==='live'?' LIVE':v==='unknown'?' NIEZNANY':' OFFLINE'));
 $('viewers').textContent=v==='live'?'18':'—';$('lastSample').textContent=v==='unknown'?'—':'18';
 $('recordDot').className='dot '+(v==='live'?'green':v==='unknown'?'amber':'muted-dot');
 $('recordText').textContent=v==='live'?'Zapis demonstracyjny aktywny':v==='unknown'?'Brak potwierdzonego pomiaru':'Transmisja przykładowa zakończona';
 $('simFeedback').textContent=v==='live'?'Wybrano przykładową aktywną transmisję. Nie wysyłamy żadnych poleceń.':v==='unknown'?'Nie znamy teraz liczby widzów. Wykres przedstawia ostatnie zapisane próbki.':'Bieżący pomiar niedostępny. Zapisane przykładowe statystyki nadal można przeglądać.';
}
$('graph-period').addEventListener('click',e=>{const b=e.target.closest('button[data-window]');if(b)drawGraph(b.dataset.window)});
$('showEvents').addEventListener('click',()=>{expanded=!expanded;drawEvents()});
document.querySelector('.rank-period').addEventListener('click',e=>{const b=e.target.closest('button[data-period]');if(b){period=b.dataset.period;pressed(b.parentElement,'data-period',period);drawRank()}});
$('metric').addEventListener('change',e=>{metric=e.target.value;drawRank()});
$('rankRows').addEventListener('click',e=>{const b=e.target.closest('button[data-viewer]');if(b){selected=b.dataset.viewer;drawRank();$('rankRows').querySelector('[data-viewer="'+selected+'"]').focus();if(matchMedia('(max-width:700px)').matches)$('viewerDetail').scrollIntoView({block:'start'});}});
$('archive-list').addEventListener('click',e=>{const b=e.target.closest('button[data-archive]');if(b)chooseArchive(Number(b.dataset.archive))});
document.querySelector('.scenario-grid').addEventListener('click',e=>{const b=e.target.closest('button[data-scenario]');if(b)switchScenario(b.dataset.scenario)});
$('openControls').addEventListener('click',()=>{location.hash='controls';document.querySelector('.scenario').focus({preventScroll:true})});
document.querySelector('.rail').addEventListener('click',e=>{const a=e.target.closest('.rail-link');if(a){document.querySelectorAll('.rail-link').forEach(x=>{x.classList.toggle('active',x===a);if(x===a)x.setAttribute('aria-current','true');else x.removeAttribute('aria-current')})}});
drawGraph('60');drawEvents();drawRank();drawArchive();switchScenario('live');
function discordFields(fields){
 const grid=node('div','discord-fields');
 for(const [label,value] of fields){const field=node('span');field.append(node('strong','',label),node('b','',value));grid.append(field)}
 return grid;
}
function drawDiscord(mode){
 const card=$('discord-card');
 pressed(document.querySelector('.discord-modes'),'data-discord',mode);
 if(mode==='start'){
  card.replaceChildren(node('h3','','🔴 Live wystartował!'),node('p','','Wieczorne Genshin Impact'),discordFields([['Kategoria','Genshin'],['Rozpoczęto','20:00'],['Status','LIVE']]),node('div','discord-sub','TikTok LIVE · dane przykładowe'),node('span','discord-button','Otwórz TikTok ↗'),node('div','discord-tip','W tym podglądzie link jest nieaktywny.'));
 }else if(mode==='end'){
  card.replaceChildren(node('h3','','Transmisja zakończona'),node('p','','Wieczorne Genshin Impact'),discordFields([['Czas','1 h 42 m'],['Szczyt','32'],['Średnia próbek','19,5']]),discordFields([['Wiadomości','248'],['Widzowie','24'],['Koniec','21:42']]),node('div','discord-sub','Edycja tej samej wiadomości · demo'));
 }else{
  const rank=node('div','discord-rank');
  viewers.forEach((v,i)=>{const row=node('div','discord-rank-row');row.append(node('span','',(i<3?['🥇','🥈','🥉'][i]:String(i+1).padStart(2,'0'))+'  Widz '+v[0]),node('b','',String(v[1])));rank.append(row)});
  card.replaceChildren(node('h3','','Ranking widzów TikTok'),node('p','','Wiadomości · Ten LIVE'),rank,node('div','discord-sub','Każdy zarejestrowany komentarz = 1 punkt · demo'));
 }
}
document.querySelector('.discord-modes').addEventListener('click',e=>{const b=e.target.closest('button[data-discord]');if(b)drawDiscord(b.dataset.discord)});
drawDiscord('start');
