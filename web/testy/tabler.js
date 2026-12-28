'use strict';
const byId=id=>document.getElementById(id);
const viewers=[
 ['A',72,11,190],['B',51,9,154],['C',39,8,121],['D',33,8,86],['E',24,6,78],['F',19,7,111],['G',17,3,44],['H',13,4,36],['I',9,2,23],['J',7,3,28]
];
const sessions=[
 ['28 gru 2026','Genshin — wieczorne granie',102,248,32,24],
 ['27 gru 2026','Wspólne zadania',89,196,26,21],
 ['25 gru 2026','Świąteczny LIVE',126,312,37,29],
 ['23 gru 2026','Luźne rozmowy',76,142,22,18],
 ['21 gru 2026','Genshin — eksploracja',115,275,31,25]
];
const presets={day:[.44,'dzisiaj'],week:[1,'7 dni'],month:[2.8,'30 dni'],all:[5.7,'całość']};
const metrics={messages:[1,'Wiadomości'],lives:[2,'Transmisje'],likes:[3,'Polubienia']};
let period='week',metric='messages',activeView='overview',activeViewer=null,activeSession=null;
function el(tag,text,cls){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;}
function duration(n){return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
function dataRows(){return viewers.map(v=>({letter:v[0],value:Math.max(1,Math.round(v[metrics[metric][0]]*presets[period][0]))})).sort((a,b)=>b.value-a.value||a.letter.localeCompare(b.letter));}
function showViewer(letter,focus=false){
 const entry=dataRows().find(v=>v.letter===letter);if(!entry)return;
 activeViewer=letter;byId('viewer-detail').hidden=false;byId('detail-title').textContent='Widz '+letter;
 byId('detail-summary').textContent=entry.value+' · '+metrics[metric][1].toLowerCase()+' · '+presets[period][1];
 const text=['Cześć wszystkim!','Dzisiaj gramy w Genshina?','Dzięki za transmisję.','Ale ciekawe zadanie!'];
 const index=letter.charCodeAt(0)-65;
 const messages=Array.from({length:3},(_,i)=>{const row=el('div',undefined,'message-row');row.append(el('time','21:'+String(10+index+i*3).padStart(2,'0')),el('span',text[(index+i)%text.length]));return row;});
 byId('detail-messages').replaceChildren(...messages);
 document.querySelectorAll('.viewer').forEach(button=>button.setAttribute('aria-expanded',String(button.dataset.viewer===letter)));
 if(focus){byId('viewer-detail').focus();byId('viewer-detail').scrollIntoView({block:'nearest'});}
}
function renderRank(){
 const rows=dataRows(),max=rows[0].value;
 const nodes=rows.map((entry,i)=>{
  const row=el('tr');const position=el('td');position.append(el('span',String(i+1).padStart(2,'0'),'rank-pos '+(['gold','silver','bronze'][i]||'')));
  const name=el('td');const button=el('button',undefined,'viewer');button.type='button';button.dataset.viewer=entry.letter;button.setAttribute('aria-controls','viewer-detail');button.setAttribute('aria-expanded',String(activeViewer===entry.letter));button.append(el('span',entry.letter,'avatar'),el('span','Widz '+entry.letter));button.addEventListener('click',()=>showViewer(entry.letter,true));name.append(button);
  const activity=el('td',undefined,'activity-col');const bar=el('span',undefined,'activity-bar');const progress=el('progress');progress.max=max;progress.value=entry.value;progress.setAttribute('aria-label','Aktywność względem lidera');bar.append(progress);activity.append(bar);
  const value=el('td',String(entry.value),'align-right');row.append(position,name,activity,value);return row;
 });
 byId('rank-body').replaceChildren(...nodes);byId('metric-heading').textContent=metrics[metric][1];byId('rank-summary').textContent='10 widzów · '+presets[period][1]+' · '+metrics[metric][1].toLowerCase();
 document.querySelectorAll('[data-period]').forEach(button=>{const selected=button.dataset.period===period;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));});
 if(activeViewer)showViewer(activeViewer);
}
document.querySelectorAll('[data-period]').forEach(button=>button.addEventListener('click',()=>{period=button.dataset.period;renderRank();}));
byId('metric').addEventListener('change',event=>{metric=event.target.value;renderRank();});
byId('detail-close').addEventListener('click',()=>{const previous=activeViewer;activeViewer=null;byId('viewer-detail').hidden=true;document.querySelectorAll('.viewer').forEach(button=>button.setAttribute('aria-expanded','false'));document.querySelector('[data-viewer="'+previous+'"]')?.focus();});
function selectSession(index){
 activeSession=index;const session=sessions[index];byId('session-detail').hidden=false;byId('session-title').textContent=session[1]+' · '+session[0];
 byId('session-stats').replaceChildren(...[['Czas',duration(session[2])],['Wiadomości',String(session[3])],['Szczyt widzów',String(session[4])],['Aktywni widzowie',String(session[5])]].map(([label,value])=>{const box=el('div');box.append(el('dt',label),el('dd',value));return box;}));
 document.querySelectorAll('.archive-row').forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));byId('session-detail').focus();byId('session-detail').scrollIntoView({block:'nearest'});
}
byId('archive-list').replaceChildren(...sessions.map((session,i)=>{const button=el('button',undefined,'archive-row');button.type='button';button.setAttribute('aria-pressed','false');const name=el('span');name.append(el('strong',session[1],'archive-name'),el('small',session[0]+' · zakończona'));const values=[['Czas',duration(session[2]),''],['Wiadomości',String(session[3]),''],['Szczyt',String(session[4]),'archive-likes']].map(([label,value,cls])=>{const span=el('span',undefined,cls);span.append(el('strong',value),el('small',label));return span;});button.append(name,...values,el('span','›','arrow'));button.addEventListener('click',()=>selectSession(i));return button;}));
byId('session-close').addEventListener('click',()=>{byId('session-detail').hidden=true;const previous=activeSession;activeSession=null;document.querySelectorAll('.archive-row').forEach(button=>button.setAttribute('aria-pressed','false'));document.querySelectorAll('.archive-row')[previous]?.focus();});
const states={ready:['Zapis aktywny','W tej symulacji dane są zbierane poprawnie.','18','Dostępne'],gap:['Niepełny zapis','Przerwa w rejestracji. Nie można potwierdzić kompletności.','18','Niepełne'],empty:['Brak pomiaru','Nie otrzymano jeszcze liczby widzów. To nie jest zero.','—','Dostępne'],error:['Odbiornik niedostępny','Nie można potwierdzić aktualności wyniku.','—','Nieznany stan']};
byId('state-select').addEventListener('change',event=>{const key=event.target.value,values=states[key],wrap=el('div');wrap.append(el('strong',values[0]),el('p',values[1]));const result=byId('state-result');result.className='health-result '+key;result.replaceChildren(el('span',undefined,'dot'),wrap);byId('sample-value').textContent=values[2];byId('archive-state').textContent=values[3];});
function showView(view){
 activeView=view;const summary=view==='overview';
 for(const key of ['overview','ranking','archive','discord'])byId('view-'+key).hidden=!(summary||view===key);
 byId('page-title').textContent=({overview:'TikTok LIVE',ranking:'Ranking widzów',archive:'Archiwum LIVE',discord:'Podgląd Discord'})[view];
 byId('page-subtitle').textContent=({overview:'Monitoruj transmisję i aktywność społeczności z jednego miejsca.',ranking:'Porównuj wyniki i przykładowe komentarze.',archive:'Przegląd zakończonych transmisji i ich wyników.',discord:'Karty powiadomień i rankingu w jednym kompaktowym stylu.'})[view];
 document.querySelectorAll('.nav-btn').forEach(button=>{const active=button.dataset.view===view;button.classList.toggle('active',active);if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});
 byId('to-overview').hidden=summary;byId('sidebar').classList.remove('open');byId('nav-toggle').setAttribute('aria-expanded','false');window.scrollTo(0,0);
}
document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>showView(button.dataset.view)));
byId('nav-toggle').addEventListener('click',()=>{const open=byId('sidebar').classList.toggle('open');byId('nav-toggle').setAttribute('aria-expanded',String(open));});
function renderDiscord(mode){
 const wrap=byId('discord-embed');
 const footer=el('div','Malina LIVE · dane demonstracyjne','dc-foot');
 if(mode==='rank'){
  wrap.replaceChildren(el('h3','🏆 Ranking widzów TikTok'),el('p','Wiadomości · 7 dni · TOP 10'),...viewers.map((v,i)=>{const row=el('div',undefined,'dc-rank-row');row.append(el('span',(['🥇','🥈','🥉'][i]||String(i+1).padStart(2,'0')+'.')+' Widz '+v[0]),el('strong',String(v[1])));return row;}),footer);
 }else{
  const end=mode==='end';const grid=el('div',undefined,'dc-grid');
  const data=end?[['Czas trwania','01:42'],['Szczyt widowni','32'],['Wiadomości','248'],['Aktywni widzowie','24']]:[['Kategoria','Genshin Impact'],['Rozpoczęto','21:04']];
  for(const [label,value] of data){const box=el('div');box.append(el('span',label),el('strong',value));grid.append(box);}
  wrap.replaceChildren(el('h3',end?'◷ Transmisja zakończona':'🔴 Malina · LIVE na TikToku'),el('p','Genshin — wieczorne granie'),grid);
  if(!end)wrap.append(el('span','Otwórz streama ↗','dc-link'));wrap.append(footer);
 }
 document.querySelectorAll('[data-dc]').forEach(button=>{const selected=button.dataset.dc===mode;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));});
}
document.querySelectorAll('[data-dc]').forEach(button=>button.addEventListener('click',()=>renderDiscord(button.dataset.dc)));
renderDiscord('start');renderRank();showView(activeView);
