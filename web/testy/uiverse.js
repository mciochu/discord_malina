'use strict';
const byId=id=>document.getElementById(id);
const viewers=[
 ['A',42,120,3],['B',35,89,7],['C',29,154,0],['D',24,65,2],['E',21,100,1],['F',18,43,5],['G',16,78,1],['H',13,31,0],['I',9,66,2],['J',7,25,0]
].map(([key,messages,likes,gifts])=>({key,name:'Widz '+key,messages,likes,gifts}));
const periods={live:{name:'Obecny LIVE',factor:1},day:{name:'Dzisiaj',factor:1.8},week:{name:'Ostatnie 7 dni',factor:4.7},all:{name:'Cały okres',factor:9.4}};
const names={messages:'Wiadomości',likes:'Polubienia',gifts:'Prezenty'};
const sessions=[
 ['28.12.2026','Genshin Impact','01:42',248,32],['26.12.2026','Luźne granie','02:16',312,40],['24.12.2026','Pomoc na LIVE','01:12',179,28],['22.12.2026','Genshin Impact','03:04',428,36],['20.12.2026','Wieczorny LIVE','01:38',205,24]
];
let period='live',metric='messages',selected='A',session=0,offline=false;
const fmt=n=>new Intl.NumberFormat('pl-PL').format(n);
function amount(v,m){return Math.round(v[m]*periods[period].factor);}
function ranking(){return viewers.slice().sort((a,b)=>amount(b,metric)-amount(a,metric)||a.key.localeCompare(b.key));}
function element(tag,className,txt){let e=document.createElement(tag);if(className)e.className=className;if(txt!==undefined)e.textContent=txt;return e;}
function renderRanking(){
 const rows=byId('rank-rows');rows.replaceChildren();const sorted=ranking(),total=sorted.reduce((s,v)=>s+amount(v,metric),0),max=Math.max(...sorted.map(v=>amount(v,metric)),1);
 byId('metric-heading').textContent=names[metric];
 sorted.forEach((v,i)=>{
   const tr=element('tr',v.key===selected?'selected':'');const a=element('td'),b=element('td'),c=element('td','metric-num',fmt(amount(v,metric))),d=element('td','share-td'),e=element('td');
   a.append(element('span','rank-num '+(['gold','silver','bronze'][i]||''),String(i+1).padStart(2,'0')));
   const person=element('span','person');person.append(element('span','avatar',v.key),element('span','',v.name));b.append(person);
   const sh=element('span','share'),bar=element('progress');bar.max=max;bar.value=amount(v,metric);bar.setAttribute('aria-label','Udział względem lidera');sh.append(bar,element('span','',total?Math.round(amount(v,metric)*100/total)+'%':'0%'));d.append(sh);
   const btn=element('button','inspect','›');btn.type='button';btn.dataset.viewer=v.key;if(i===0)btn.dataset.testid='viewer';btn.setAttribute('aria-label','Pokaż szczegóły widza '+v.key);btn.setAttribute('aria-pressed',String(v.key===selected));
   btn.addEventListener('click',()=>{selected=v.key;byId('chat-search').value='';renderRanking();renderViewer();if(matchMedia('(max-width:1100px)').matches){byId('viewer').scrollIntoView({block:'start'});byId('viewer-title').focus({preventScroll:true});}else{const next=rows.querySelector('[data-viewer="'+v.key+'"]');if(next)next.focus({preventScroll:true});}});
   e.append(btn);tr.append(a,b,c,d,e);rows.append(tr);
 });
 byId('rank-count').textContent=sorted.length+' widzów';
}
function renderViewer(){
 const v=viewers.find(x=>x.key===selected)||viewers[0];byId('detail-avatar').textContent=v.key;byId('detail-name').textContent=v.name;
 byId('detail-rank').textContent='Pozycja '+(ranking().findIndex(x=>x.key===selected)+1)+' · '+fmt(amount(v,metric))+' '+names[metric].toLowerCase();
 byId('detail-msgs').textContent=fmt(amount(v,'messages'));byId('detail-likes').textContent=fmt(amount(v,'likes'));byId('detail-gifts').textContent=fmt(amount(v,'gifts'));renderChat();
}
const prompts=['Cześć! Dzisiaj też gramy w Genshina?','Kto potrzebuje pomocy w co-opie?','Dzięki za transmisję.','To była dobra zabawa!','Miłego wieczoru wszystkim!'];
function renderChat(){
 const host=byId('chat-list'),q=byId('chat-search').value.toLocaleLowerCase('pl').trim(),idx=viewers.findIndex(x=>x.key===selected);host.replaceChildren();
 const sample=[0,1,2].map((n)=>({time:['20:12','20:36','21:04'][n],text:prompts[(idx+n)%prompts.length]})).filter(x=>x.text.toLocaleLowerCase('pl').includes(q));
 sample.forEach(m=>{const box=element('article','chat-message'),time=element('time','',m.time);box.append(time,element('p','',m.text));host.append(box)});
 if(!sample.length)host.append(element('p','empty','Brak wiadomości pasujących do wyszukiwania.'));
}
function drawChart(){
 const ns='http://www.w3.org/2000/svg',host=byId('bars'),arr=[5,12,17,11,22,18,31,26,27,25,31,23];host.replaceChildren();
 arr.forEach((v,i)=>{const r=document.createElementNS(ns,'rect');const h=v*3;r.setAttribute('x',String(40+i*49));r.setAttribute('y',String(140-h));r.setAttribute('width','30');r.setAttribute('height',String(h));r.setAttribute('rx','4');const t=document.createElementNS(ns,'title');t.textContent=fmt(Math.round(v*periods[period].factor))+' wiadomości (demo)';r.append(t);host.append(r)});
 byId('axis40').textContent=fmt(Math.round(40*periods[period].factor));byId('axis30').textContent=fmt(Math.round(27*periods[period].factor));byId('axis20').textContent=fmt(Math.round(13*periods[period].factor));byId('chart-rate').textContent=period==='live'?'~ 2,4/min · demo':'Przedziały przykładowe';byId('chart-total').textContent=fmt(Math.round(248*periods[period].factor));byId('chart-period').textContent=periods[period].name;byId('chart').setAttribute('aria-label','Aktywność: '+periods[period].name+', '+byId('chart-total').textContent+' wiadomości (demo)');
}
function renderArchive(){
 const host=byId('archive-list');host.replaceChildren();sessions.forEach((s,i)=>{const b=element('button','archive-btn');b.type='button';b.setAttribute('aria-pressed',String(i===session));b.dataset.session=String(i);b.append(element('strong','',s[0]),element('small','',s[1]+' · '+s[2]));b.onclick=()=>{session=i;renderArchive();host.querySelector('[data-session="'+i+'"]').focus({preventScroll:true});};host.append(b)});
 const s=sessions[session],detail=byId('archive-detail');detail.replaceChildren(element('strong','',s[1]+' · '+s[0]),element('span','','Czas '+s[2]+' h'),element('span','',fmt(s[3])+' wiadomości'),element('span','','Szczyt '+s[4]+' widzów'),element('span','','Sesja demonstracyjna'));
}
document.querySelectorAll('[data-period]').forEach(btn=>btn.addEventListener('click',()=>{period=btn.dataset.period;document.querySelectorAll('[data-period]').forEach(x=>x.setAttribute('aria-pressed',String(x===btn)));renderRanking();renderViewer();drawChart();}));
byId('metric').addEventListener('change',e=>{metric=e.target.value;renderRanking();renderViewer()});
byId('chat-search').addEventListener('input',renderChat);
byId('state-toggle').addEventListener('click',()=>{offline=!offline;document.body.classList.toggle('offline',offline);byId('state-toggle').setAttribute('aria-pressed',String(offline));byId('state-toggle').textContent=offline?'Przywróć LIVE':'Symuluj offline';const pill=byId('live-status');pill.replaceChildren(element('i'),document.createTextNode(offline?' Offline · demo':' Na żywo · demo'));byId('kpi-viewers').textContent=offline?'—':'18';byId('hero-duration').textContent=offline?'Brak pomiaru na żywo':'01:42 h transmisji';byId('receiver-state').textContent=offline?'Rozłączony · demo':'Połączony · demo';byId('receiver-indicator').textContent=offline?'Offline':'Aktywny';byId('receiver-indicator').className=offline?'neutral':'good-text';byId('connection-badge').className='tag '+(offline?'bad':'good');byId('connection-badge').textContent=offline?'● Offline':'● OK';});
document.querySelectorAll('.sidebar nav a').forEach(a=>a.addEventListener('click',()=>{document.querySelectorAll('.sidebar nav a').forEach(x=>x.classList.toggle('selected',x===a))}));
renderRanking();renderViewer();renderArchive();drawChart();

function renderDiscord(mode){
 const box=byId('discord-embed');box.replaceChildren();let title,desc,fields,foot,rank=false;
 if(mode==='start'){title='🔴 Malina LIVE · rozpoczęcie';desc='Genshin Impact · luźne granie';fields=[['Status','Na żywo · demo'],['Rozpoczęto','20:00']];foot='Powiadomienie o transmisji · przykład'}
 else if(mode==='end'){title='Malina LIVE · transmisja zakończona';desc='Dziękujemy za wspólne granie!';fields=[['Czas trwania','1 godz. 42 min'],['Szczyt widowni','32'],['Wiadomości','248'],['Aktywni widzowie','24']];foot='Podsumowanie przykładowej sesji'}
 else{title='Malina · ranking widzów TikTok';desc='Najwięcej wiadomości · obecny LIVE';fields=[];rank=true;foot='TOP 10 · każda zapisana wiadomość to jeden punkt'}
 box.append(element('h3','',title),element('p','',desc));
 if(rank){const list=element('ol','embed-ranking');viewers.slice(0,10).forEach((v,i)=>{const li=element('li');li.append(element('span','',(['🥇','🥈','🥉'][i]||String(i+1).padStart(2,'0')+'.')+' '+v.name),element('strong','',fmt(v.messages)));list.append(li)});box.append(list)}
 if(fields.length){const group=element('div','embed-fields');fields.forEach(([label,value])=>{const x=element('div');x.append(element('strong','',label),element('span','',value));group.append(x)});box.append(group)}
 box.append(element('span','embed-foot',foot));
 if(mode==='start')box.append(element('span','mock-link','Otwórz stream ↗ (makieta)'));
}
document.querySelectorAll('[data-discord]').forEach(btn=>btn.addEventListener('click',()=>{document.querySelectorAll('[data-discord]').forEach(x=>x.setAttribute('aria-pressed',String(x===btn)));renderDiscord(btn.dataset.discord)}));
renderDiscord('start');
