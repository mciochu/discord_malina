'use strict';
/* Independent synthetic demonstration. No calls to real APIs. */
const $ = id => document.getElementById(id);
const fmt = n => new Intl.NumberFormat('pl-PL').format(n);
const make = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text !== null && text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const periods = {
  day:{label:'Dzisiaj',peak:32,messages:248,unique:24,mult:1,chart:[5,9,7,17,14,20,18,26,22,32,28,21,24,18],times:['00:00','00:30','01:00','01:30','01:42'],title:'Liczba widzów w czasie obecnego LIVE'},
  week:{label:'7 dni',peak:46,messages:1572,unique:91,mult:6,chart:[18,26,21,33,27,42,37,46,29,34,32,28,39,35],times:['Pon','Wt','Czw','Sob','Ndz'],title:'Syntetyczne pomiary z ostatnich 7 dni'},
  month:{label:'30 dni',peak:67,messages:6840,unique:286,mult:23,chart:[14,21,29,23,36,32,29,47,51,44,67,48,54,59],times:['1','7','14','21','30'],title:'Syntetyczne pomiary z ostatnich 30 dni'},
  all:{label:'Całość',peak:88,messages:12840,unique:412,mult:41,chart:[19,25,31,25,29,41,38,57,51,67,62,88,67,72],times:['T1','T3','T5','T7','T9'],title:'Syntetyczne pomiary z całego okresu'}
};
const viewers = [
  ['A',48,284,1],['B',37,398,1],['C',31,120,1],['D',26,196,1],['E',22,110,1],
  ['F',18,257,1],['G',16,72,1],['H',13,132,1],['I',10,55,1],['J',7,63,1]
];
const sampleTexts = [
  ['Cześć wszystkim!','Dzięki za transmisję.','To był fajny moment.'],
  ['Hej, co dziś gramy?','Właśnie dołączyłem.','Dobrze się ogląda.'],
  ['Miłego wieczoru!','Dzięki za podpowiedź.','Do następnego LIVE.'],
  ['O, już jestem.','Świetnie wygląda!','Dobrze, że wróciłeś.'],
  ['Ktoś też gra w weekend?','Dobra robota!','Miło było wpaść.'],
  ['Mam pytanie o grę.','Super pomysł.','Do zobaczenia!'],
  ['Powodzenia!','Ale tempo.','Dzięki!'],
  ['Co u was?','To było blisko.','Dobranoc!'],
  ['Siema!','Fajna rozgrywka.','Pozdrowienia.'],
  ['Witajcie!','Ładnie wyszło.','Na razie!']
];
const sessions = [
  ['27 grudnia','Wieczorny LIVE','1 godz. 42 min',32,248,24],
  ['26 grudnia','Granie i pogaduchy','2 godz. 16 min',46,413,37],
  ['23 grudnia','Spokojna transmisja','1 godz. 5 min',21,129,16],
  ['21 grudnia','Wspólna sesja','2 godz. 8 min',38,385,29],
  ['19 grudnia','Wieczorne spotkanie','0 godz. 54 min',19,102,12]
];
const metricLabels={messages:'Wiadomości',likes:'Polubienia',sessions:'Transmisje'};
let period='day', selected='A';
const svgNS='http://www.w3.org/2000/svg';
function svgText(x,y,text,anchor){
  const node=document.createElementNS(svgNS,'text');
  node.setAttribute('x',String(x));node.setAttribute('y',String(y));node.setAttribute('text-anchor',anchor||'start');node.textContent=text;
  return node;
}
function chart(){
  const p=periods[period];
  const max=Math.ceil(p.peak/12)*12;
  const points=p.chart.map((val,i)=>[48+(582*i)/(p.chart.length-1),168-val/max*150]);
  const d=points.map(([x,y],i)=>(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)).join(' ');
  $('chartLine').setAttribute('d',d);
  $('chartArea').setAttribute('d',d+' L630 168 L48 168 Z');
  const end=points.at(-1);
  $('chartPoint').setAttribute('cx',String(end[0]));$('chartPoint').setAttribute('cy',String(end[1]));
  $('chartX').replaceChildren(...p.times.map((time,i)=>svgText(48+i*582/(p.times.length-1),199,time,i===0?'start':i===p.times.length-1?'end':'middle')));
  $('chartY').replaceChildren(...[max,max*2/3,max/3,0].map((n,i)=>svgText(4,23+i*50,String(n))));
  $('chartSubtitle').textContent=p.title;
  $('chartDesc').textContent=p.title+'. Szczyt '+p.peak+'. Wykres demonstracyjny.';
  $('chartMax').textContent='Szczyt: '+p.peak;
}
function dataRows(){
  const p=periods[period];
  return viewers.map(([id,messages,likes,sessions],i)=>({
    id,messages:messages*p.mult+(period==='day'?0:i*2),
    likes:likes*p.mult,
    sessions:period==='day'?sessions:period==='week'?Math.max(1,5-i%5):period==='month'?Math.max(3,18-i):Math.max(8,28-i)
  }));
}
function detail(){
  const row=dataRows().find(r=>r.id===selected);
  if(!row)return;
  $('detailName').textContent='Widz '+row.id;
  $('detailInitial').textContent=row.id;
  $('detailMessages').textContent=fmt(row.messages);
  $('detailLikes').textContent=fmt(row.likes);
  const query=$('messageSearch').value.trim().toLocaleLowerCase('pl');
  const entries=sampleTexts[viewers.findIndex(v=>v[0]===selected)].filter(text=>text.toLocaleLowerCase('pl').includes(query));
  $('detailCount').textContent=String(entries.length);
  $('viewerMessages').replaceChildren();
  if(!entries.length){
    $('viewerMessages').append(make('p','Brak wiadomości pasujących do filtra.','message-empty'));
    return;
  }
  entries.forEach((text,i)=>{
    const node=make('div',null,'message');
    node.append(make('small',['21:36','21:24','21:08'][i]+' · demo'),make('p',text));
    $('viewerMessages').append(node);
  });
}
function ranking(restoreFocus=false){
  const metric=$('metric').value;
  const all=dataRows().sort((a,b)=>b[metric]-a[metric]||a.id.localeCompare(b.id));
  const sum=all.reduce((a,r)=>a+r[metric],0);
  const q=$('viewerSearch').value.trim().toLocaleLowerCase('pl');
  const rows=all.map((r,i)=>({...r,rank:i+1})).filter(r=>('widz '+r.id).toLocaleLowerCase('pl').includes(q));
  $('rankRows').replaceChildren();
  $('metricHeader').textContent=metricLabels[metric];
  $('rankingCount').textContent=q?'Wyniki '+rows.length:'TOP 10';
  $('rankFooter').textContent=rows.length+' / 10 przykładowych widzów';
  if(!rows.length){
    const tr=make('tr'),td=make('td','Nie znaleziono widza.','empty-row');
    td.colSpan=5;tr.append(td);$('rankRows').append(tr);
  }
  rows.forEach(r=>{
    const tr=make('tr',null,'viewer-row');
    const rank=make('td',String(r.rank).padStart(2,'0'),'rank-label'+(r.rank<=3?' podium':''));
    const name=make('td'),label=make('div',null,'viewer-cell');
    const avatar=make('span',r.id,'avatar');avatar.setAttribute('aria-hidden','true');
    label.append(avatar,make('span','Widz '+r.id));name.append(label);
    const count=make('td',fmt(r[metric]),'number');
    const share=make('td',null,'mobile-hide');
    const bar=make('span',null,'share'),progress=make('progress');
    const pct=sum?Math.round(r[metric]/sum*100):0;
    progress.max=100;progress.value=pct;progress.setAttribute('aria-label',pct+' procent TOP 10');
    bar.append(progress,make('span',pct+'%'));share.append(bar);
    const end=make('td'),btn=make('button','›');
    btn.type='button';btn.dataset.viewer=r.id;btn.dataset.testid='viewer';
    btn.setAttribute('aria-pressed',String(selected===r.id));btn.setAttribute('aria-label','Zobacz szczegóły widza '+r.id);
    btn.addEventListener('click',()=>choose(r.id,true));
    tr.addEventListener('click',e=>{if(e.target!==btn)choose(r.id,false);});
    end.append(btn);tr.append(rank,name,count,share,end);$('rankRows').append(tr);
  });
  detail();
  if(restoreFocus){
    const button=[...$('rankRows').querySelectorAll('button')].find(b=>b.dataset.viewer===selected);
    button?.focus({preventScroll:true});
  }
}
function choose(id,focus){
  selected=id;$('messageSearch').value='';ranking(focus);
  if(window.matchMedia('(max-width:640px)').matches)$('viewerDetail').scrollIntoView({block:'start',behavior:'smooth'});
}
function overview(){
  const p=periods[period];
  $('peak').textContent=fmt(p.peak);$('messages').textContent=fmt(p.messages);$('unique').textContent=fmt(p.unique);
  $('periodNote').textContent=p.label+' · dane testowe';
  $('peakLabel').textContent=period==='day'?'Najwięcej jednocześnie':'Szczyt w wybranym okresie';
  chart();ranking();discord();
}
function state(){
  const s=$('demoState').value;
  const states={
    live:{view:'18',pill:'LIVE · 01:42',badge:'Zapis działa',tone:'',receiver:'Połączony',archive:'Działa',observation:'Aktualny',hint:'Zapis działa. Nie jest to gwarancja kompletności wszystkich danych dostawcy.'},
    partial:{view:'18',pill:'LIVE · 01:42',badge:'Zapis niepełny',tone:'warn',receiver:'Połączony',archive:'Znana luka',observation:'Aktualny',hint:'Wykryto lukę demonstracyjną. Zachowany ranking obejmuje tylko zapisane wiadomości.'},
    offline:{view:'18*',pill:'OFFLINE',badge:'Ostatni zapis',tone:'neutral',receiver:'Rozłączony',archive:'Ostatni zapis',observation:'Nieaktualny',hint:'* Ostatni pomiar z transmisji, nie aktualna liczba widzów.'},
    unknown:{view:'—',pill:'LIVE · 01:42',badge:'Stan nieznany',tone:'warn',receiver:'Połączony',archive:'Brak potwierdzenia',observation:'Brak pomiaru',hint:'Nie ma wiarygodnego pomiaru. Nie zastępujemy braku danych zerem.'}
  };
  const t=states[s];
  $('viewers').textContent=t.view;$('livePillText').textContent=t.pill;
  $('livePill').classList.toggle('offline',s==='offline');
  $('healthBadge').textContent=t.badge;$('healthBadge').className='badge'+(t.tone?' '+t.tone:'');
  const setStatus=(id,text,tone)=>{
    const dot=make('i',null,'small-dot'+(tone?' '+tone:''));
    $(id).replaceChildren(dot,document.createTextNode(' '+text));
  };
  setStatus('receiverStatus',t.receiver,s==='offline'?'neutral':'');
  setStatus('archiveStatus',t.archive,s==='live'?'':s==='offline'?'neutral':'warn');
  setStatus('observationStatus',t.observation,s==='live'||s==='partial'?'':s==='offline'?'neutral':'warn');
  $('healthHint').querySelector('p').textContent=t.hint;
  discord();
}
function archive(){
  sessions.forEach(([date,name,duration,peak,messages,users])=>{
    const details=make('details');
    const summary=make('summary'),title=make('span',null,'archive-title');
    title.append(make('b',name),make('small',date+' · '+duration));
    summary.append(make('span','◷','archive-icon'),title,make('span',fmt(messages)+' wiadomości','archive-data'),make('span','›','chevron'));
    const metrics=make('div',null,'archive-metrics');
    [['Szczyt widowni',peak],['Wiadomości',messages],['Aktywni widzowie',users]].forEach(([label,value])=>{
      const cell=make('div');cell.append(make('small',label),make('strong',fmt(value)));metrics.append(cell);
    });
    details.append(summary,metrics);
    details.addEventListener('toggle',()=>{if(details.open)[...$('archiveRows').querySelectorAll('details')].forEach(other=>{if(other!==details)other.open=false;});});
    $('archiveRows').append(details);
  });
}
function discord(){
  const mode=$('discordMode').value,container=$('discordMock');
  container.replaceChildren();
  if(mode==='ranking'){
    const p=periods[period];
    container.append(make('h3','Ranking widzów TikTok'),make('p',p.label+' · wiadomości'));
    const ol=make('ol');
    dataRows().sort((a,b)=>b.messages-a.messages).slice(0,10).forEach((row,i)=>{
      const li=make('li');li.append(make('span',String(i+1).padStart(2,'0')+'. Widz '+row.id),make('strong',fmt(row.messages)));ol.append(li);
    });
    container.append(ol,make('small',$('demoState').value==='partial'?'Zapis niepełny · każdy zapisany komentarz = 1':'Każdy zapisany komentarz = 1 · dane demo'));
  }else if(mode==='end'){
    container.append(make('h3','Transmisja zakończona'),make('p','Wieczorny LIVE · dziękujemy za wspólne granie!'));
    const dl=make('dl');
    [['Czas trwania','1 godz. 42 min'],['Szczyt widzów','32'],['Wiadomości','248'],['Aktywni widzowie','24']].forEach(([k,v])=>{const x=make('div');x.append(make('dt',k),make('dd',v));dl.append(x);});
    container.append(dl,make('small','Podsumowanie edytowane w tej samej wiadomości.'));
  }else{
    container.append(make('h3','🔴 Transmisja właśnie wystartowała!'),make('p','Wieczorny LIVE · spotkajmy się na czacie.'));
    const dl=make('dl');
    [['Kategoria','Gry'],['Rozpoczęto','Przed chwilą']].forEach(([k,v])=>{const x=make('div');x.append(make('dt',k),make('dd',v));dl.append(x);});
    container.append(dl,make('small','Link otwierający transmisję pojawiłby się w prawdziwej karcie.'));
  }
}
$('periods').addEventListener('click',e=>{
  const btn=e.target.closest('button[data-period]');if(!btn)return;
  period=btn.dataset.period;
  $('periods').querySelectorAll('button').forEach(b=>{b.classList.toggle('selected',b===btn);b.setAttribute('aria-pressed',String(b===btn));});
  overview();
});
$('metric').addEventListener('change',()=>ranking());
$('viewerSearch').addEventListener('input',()=>ranking());
$('messageSearch').addEventListener('input',detail);
$('demoState').addEventListener('change',state);
$('discordMode').addEventListener('change',discord);
document.querySelectorAll('.nav-link').forEach(link=>link.addEventListener('click',()=>document.querySelectorAll('.nav-link').forEach(item=>{if(item===link)item.setAttribute('aria-current','true');else item.removeAttribute('aria-current');})));
archive();overview();state();
