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
const archiveFixtures = [
  {id:'a26',name:'Granie i pogaduchy',start:'2026-12-26T22:24:00+01:00',end:'2026-12-27T00:40:00+01:00',peak:46,messages:413,users:37},
  {id:'a23',name:'Spokojna transmisja',start:'2026-12-23T20:35:00+01:00',end:'2026-12-23T21:40:00+01:00',peak:21,messages:129,users:16},
  {id:'a21',name:'Wspólna sesja',start:'2026-12-21T18:12:00+01:00',end:'2026-12-21T20:20:00+01:00',peak:38,messages:385,users:29},
  {id:'a19',name:'Wieczorne spotkanie',start:'2026-12-19T21:06:00+01:00',end:'2026-12-19T22:00:00+01:00',peak:19,messages:102,users:12},
  {id:'a17',name:'Wieczorna rozgrywka',start:'2026-12-17T19:30:00+01:00',end:'2026-12-17T21:00:00+01:00',peak:29,messages:288,users:21}
];
const metricLabels={messages:'Wiadomości',likes:'Polubienia',sessions:'Transmisje'};
let period='day', selected='A';
const svgNS='http://www.w3.org/2000/svg';
function svgText(x,y,text,anchor){
  const node=document.createElementNS(svgNS,'text');
  node.setAttribute('x',String(x));node.setAttribute('y',String(y));node.setAttribute('text-anchor',anchor||'start');node.textContent=text;
  return node;
}
// Chart and sample reader have their own UI state; choosing a sample never changes the ranking.
const chartMetrics={
  viewers:{label:'Widzowie',unit:'widzów',subtitle:'Próbki widowni',summary:'Szczyt'},
  messages:{label:'Wiadomości w przedziale',unit:'wiadomości',subtitle:'Liczba wiadomości w kolejnych przedziałach',summary:'Razem'},
  cumulative:{label:'Wiadomości narastająco',unit:'wiadomości',subtitle:'Suma wiadomości od początku okresu',summary:'Razem'}
};
let chartSelection=-1,shownChart=null;
function allocateChartCounts(total){
  // Synthetic independent distribution, exactly reconciling with the aggregate KPI.
  const weights=[4,8,7,10,9,13,9,15,12,16,11,8,5,3];
  const sum=weights.reduce((a,b)=>a+b,0);
  const quotas=weights.map(w=>total*w/sum);
  const counts=quotas.map(Math.floor);
  const remaining=total-counts.reduce((a,b)=>a+b,0);
  const order=quotas.map((q,i)=>({i,fraction:q-counts[i]})).sort((a,b)=>b.fraction-a.fraction||a.i-b.i);
  order.slice(0,remaining).forEach(({i})=>counts[i]++);
  return counts;
}
function chartSeries(p,key){
  if(key==='viewers')return p.chart.slice();
  const counts=allocateChartCounts(p.messages);
  if(key==='messages')return counts;
  let total=0;
  return counts.map(count=>total+=count);
}
function chartTickStep(peak){
  const rough=Math.max(1,peak/3),magnitude=10**Math.floor(Math.log10(rough));
  return Math.ceil([1,2,2.5,5,10].find(n=>n*magnitude>=rough)*magnitude);
}
function elapsedLabel(minutes){return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');}
function chartSampleLabel(key,i,count,periodKey){
  if(periodKey==='day'){
    if(key==='viewers')return elapsedLabel(Math.round(i*102/(count-1)));
    const from=elapsedLabel(Math.round(i*102/count)),to=elapsedLabel(Math.round((i+1)*102/count));
    return key==='messages'?from+'–'+to:'Do '+to;
  }
  if(key==='viewers')return 'Próbka '+(i+1)+' z '+count;
  return (key==='messages'?'Przedział ':'Do przedziału ')+(i+1)+' z '+count;
}
function selectChartSample(index){
  if(!shownChart||!Number.isFinite(index))return;
  const {key,series,points}=shownChart;
  chartSelection=Math.max(0,Math.min(series.length-1,Math.round(index)));
  const [x,y]=points[chartSelection],value=series[chartSelection];
  const label=chartSampleLabel(key,chartSelection,series.length,shownChart.periodKey)+' · '+fmt(value)+' '+chartMetrics[key].unit;
  $('chartPoint').setAttribute('cx',String(x));$('chartPoint').setAttribute('cy',String(y));
  $('chartCursor').setAttribute('x1',String(x));$('chartCursor').setAttribute('x2',String(x));
  $('chartSample').value=String(chartSelection);
  $('chartSample').setAttribute('aria-valuetext',label);
  $('chartSampleValue').textContent=label;
}
function chart(){
  const p=periods[period],key=$('chartMetric').value,info=chartMetrics[key];
  const series=chartSeries(p,key),peak=Math.max(...series),step=chartTickStep(peak),max=step*3;
  $('activityChart').setAttribute('data-chart-mode',key);
  // Viewers are point-in-time samples; comments belong to intervals (bars), and cumulative counts are interval-end values.
  const points=series.map((val,i)=>{
    const part=key==='viewers'?i/(series.length-1):key==='messages'?(i+.5)/series.length:(i+1)/series.length;
    return [48+582*part,168-val/max*150];
  });
  const pointPath=points.map(([x,y],i)=>(i?'L':key==='cumulative'?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)).join(' ');
  const d=key==='cumulative'?'M48 168 '+pointPath:pointPath;
  if(key==='messages'){
    const width=582/series.length*.69;
    $('chartLine').setAttribute('d','');
    $('chartArea').setAttribute('d',points.map(([x,y])=>'M'+(x-width/2).toFixed(1)+' 168V'+y.toFixed(1)+'H'+(x+width/2).toFixed(1)+'V168Z').join(' '));
  }else{
    $('chartLine').setAttribute('d',d);
    $('chartArea').setAttribute('d',d+' L630 168 L48 168 Z');
  }
  const axes=period==='day'?['00:00','00:30','01:00','01:30','01:42']:['Początek','25%','50%','75%','Koniec'];
  $('chartX').replaceChildren(...axes.map((label,i)=>{
    const part=period==='day'?[0,30,60,90,102][i]/102:i/(axes.length-1);
    return svgText(48+582*part,199,label,i===0?'start':i===axes.length-1?'end':'middle');
  }));
  $('chartY').replaceChildren(...[max,step*2,step,0].map((n,i)=>svgText(4,23+i*50,fmt(n))));
  const description=period==='day'?'1 transmisja demonstracyjna':p.label+' · syntetyczny okres';
  $('chartSubtitle').textContent=info.subtitle+' · '+description;
  $('chartLegend').textContent=info.label;
  $('chartTitle').textContent=info.label+' · '+p.label;
  $('chartDesc').textContent=info.subtitle+'. '+description+'. Wybierz próbkę suwakiem pod wykresem.';
  $('chartMax').textContent=info.summary+': '+fmt(key==='viewers'?peak:p.messages);
  if(!shownChart||shownChart.periodKey!==period||shownChart.key!==key)chartSelection=series.length-1;
  shownChart={periodKey:period,key,series,points};
  $('chartSample').max=String(series.length-1);
  selectChartSample(chartSelection);
}
$('chartMetric').addEventListener('change',chart);
$('chartSample').addEventListener('input',e=>selectChartSample(Number(e.target.value)));
$('activityChart').addEventListener('click',e=>{
  if(!shownChart)return;
  const rect=e.currentTarget.getBoundingClientRect();
  if(rect.width<=0)return;
  const chartX=(e.clientX-rect.left)*640/rect.width;
  const closest=shownChart.points.reduce((best,[x],i)=>Math.abs(x-chartX)<Math.abs(shownChart.points[best][0]-chartX)?i:best,0);
  selectChartSample(closest);
});
function dataRows(range=period){
  const p=periods[range];
  return viewers.map(([id,messages,likes,sessions],i)=>({
    id,messages:messages*p.mult+(range==='day'?0:i*2),
    likes:likes*p.mult,
    sessions:range==='day'?sessions:range==='week'?Math.max(1,5-i%5):range==='month'?Math.max(3,18-i):Math.max(8,28-i)
  }));
}
const rawPageSize=8;
let rawPage=0,rawLastPeriod='',rawLastViewer='',rawLastQuery='';
const rawDateFmt=new Intl.DateTimeFormat('pl-PL',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Europe/Warsaw'});
// Synthetic records are complete for each demo viewer and period; every record has a distinct event ID.
function rawDemoMessages(row){
  const viewerIndex=viewers.findIndex(v=>v[0]===row.id);
  if(viewerIndex<0)return [];
  const base=viewers[viewerIndex][1];
  const windows=['day','week','month','all'];
  const cumulative=windows.map(key=>base*periods[key].mult+(key==='day'?0:viewerIndex*2));
  const spans=[[0,102*60],[86400,6*86400+102*60],[7*86400,29*86400+102*60],[30*86400,59*86400+102*60]];
  const baseTime=Date.parse('2026-12-27T21:36:00+01:00');
  return Array.from({length:row.messages},(_,i)=>{
    const tier=cumulative.findIndex(n=>i<n);
    const previous=tier===0?0:cumulative[tier-1];
    const [start,end]=spans[tier];
    const count=cumulative[tier]-previous;
    const ago=start+Math.floor((i-previous)*(end-start)/Math.max(count,1));
    return {id:'DEMO-'+row.id+'-'+String(i+1).padStart(4,'0'),t:baseTime-ago*1000,text:sampleTexts[viewerIndex][Math.floor(i/2)%sampleTexts[viewerIndex].length]};
  });
}
function detail(){
  const row=dataRows().find(r=>r.id===selected);
  if(!row)return;
  const rankMetric=$('metric').value;
  const position=dataRows().sort((a,b)=>b[rankMetric]-a[rankMetric]||a.id.localeCompare(b.id)).findIndex(r=>r.id===selected)+1;
  $('detailName').textContent='Widz '+row.id;
  $('detailInitial').textContent=row.id;
  $('detailScope').textContent=periods[period].label+' · przykładowy profil';
  $('detailRank').textContent='#'+String(position).padStart(2,'0');
  $('detailRank').title='Pozycja wg kryterium: '+metricLabels[rankMetric];
  $('detailMessages').textContent=fmt(row.messages);
  $('detailLikes').textContent=fmt(row.likes);
  $('detailSessions').textContent=fmt(row.sessions);
  const query=$('messageSearch').value.trim().toLocaleLowerCase('pl');
  if(rawLastPeriod!==period||rawLastViewer!==selected||rawLastQuery!==query)rawPage=0;
  rawLastPeriod=period;rawLastViewer=selected;rawLastQuery=query;
  const all=rawDemoMessages(row);
  const entries=query?all.filter(entry=>entry.text.toLocaleLowerCase('pl').includes(query)):all;
  const pageCount=Math.max(1,Math.ceil(entries.length/rawPageSize));
  rawPage=Math.min(Math.max(0,rawPage),pageCount-1);
  const start=rawPage*rawPageSize,end=Math.min(start+rawPageSize,entries.length);
  $('detailCount').textContent=fmt(entries.length)+' / '+fmt(all.length);
  $('detailCount').title='Pasujące do szukania / wszystkie zapisane wpisy demo';
  $('rawRange').textContent=entries.length?fmt(start+1)+'–'+fmt(end)+' z '+fmt(entries.length):'0 z '+fmt(all.length);
  $('messagePrev').disabled=rawPage===0;
  $('messageNext').disabled=rawPage+1>=pageCount;
  $('viewerMessages').replaceChildren();
  if(!entries.length){
    $('viewerMessages').append(make('p','Brak wiadomości pasujących do wyszukiwania.','message-empty'));
    return;
  }
  entries.slice(start,end).forEach(entry=>{
    const node=make('div',null,'message');
    node.dataset.eventId=entry.id;
    const meta=make('div',null,'raw-meta'),time=make('time',rawDateFmt.format(entry.t));
    time.dateTime=new Date(entry.t).toISOString();
    meta.append(time,make('span',entry.id));
    node.append(meta,make('p',entry.text));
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
  $('rankScope').textContent=periods[period].label+' · '+metricLabels[metric].toLocaleLowerCase('pl');
  $('rankCoverage').textContent=metric==='messages'?'TOP 10: '+fmt(sum)+' / '+fmt(periods[period].messages):'Udział w TOP 10';
  $('rankCoverage').title=metric==='messages'?'Liczba wiadomości TOP 10 ze wszystkich zapisanych w okresie':'Procent obliczony z wartości TOP 10, nie ze wszystkich widzów';
  $('rankFooter').textContent=rows.length+' / '+all.length+' widzów demo'+(q&&!rows.some(r=>r.id===selected)?' · wybrany poza wynikami':'');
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
  selected=id;$('messageSearch').value='';rawPage=0;ranking(focus);
  if(window.matchMedia('(max-width:640px)').matches)$('viewerDetail').scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}
$('messagePrev').addEventListener('click',()=>{rawPage--;detail();});
$('messageNext').addEventListener('click',()=>{rawPage++;detail();});
function overview(){
  const p=periods[period];
  $('peak').textContent=fmt(p.peak);$('messages').textContent=fmt(p.messages);$('unique').textContent=fmt(p.unique);
  $('periodNote').textContent=p.label+' · dane testowe';
  $('peakLabel').textContent=p.label+' · najwięcej jednocześnie';
  $('messagesScope').textContent=p.label+' · każdy komentarz = 1';
  $('uniqueScope').textContent=p.label+' · unikalni w okresie';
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
  $('viewersLabel').textContent=s==='offline'?'Ostatni odczyt widzów':'Widzowie teraz';
  $('viewersScope').textContent=s==='offline'?'Nie jest pomiarem bieżącym':s==='unknown'?'Brak aktualnego pomiaru · LIVE':'Bieżący pomiar · niezależny od okresu';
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
const archiveDateLabel = new Intl.DateTimeFormat('pl-PL',{timeZone:'Europe/Warsaw',day:'numeric',month:'long',year:'numeric'});
const archiveDateTime = new Intl.DateTimeFormat('pl-PL',{timeZone:'Europe/Warsaw',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const archiveDecimals = new Intl.NumberFormat('pl-PL',{maximumFractionDigits:1,minimumFractionDigits:1});
let archiveSelected=archiveFixtures[0].id,archiveCompared=archiveFixtures[1].id;
const archiveDuration = s=>(Date.parse(s.end)-Date.parse(s.start))/60000;
const archiveDurationLabel = minutes=>{
  const hours=Math.floor(minutes/60),rest=minutes%60;
  return hours?hours+' godz. '+String(rest).padStart(2,'0')+' min':rest+' min';
};
const archiveFullDate = value=>archiveDateTime.format(new Date(value)).replace(',',' ·');
const archiveShortDate = value=>archiveDateLabel.format(new Date(value));
function archiveVisible(query,sort){
  const q=query.trim().toLocaleLowerCase('pl');
  return archiveFixtures.filter(s=>[s.name,archiveShortDate(s.start).replace(/\s\d{4}$/,''),archiveFullDate(s.start).slice(0,5)].join(' ').toLocaleLowerCase('pl').includes(q)).sort((a,b)=>{
    const recent=Date.parse(b.start)-Date.parse(a.start);
    if(sort==='peak')return b.peak-a.peak||recent;
    if(sort==='messages')return b.messages-a.messages||recent;
    if(sort==='duration')return archiveDuration(b)-archiveDuration(a)||recent;
    return recent;
  });
}
function archiveRender(focusId){
  const rows=archiveVisible($('archiveSearch').value,$('archiveSort').value);
  const target=$('archiveRows');target.replaceChildren();
  rows.forEach(s=>{
    const row=make('button',null,'archive-record');
    row.type='button';row.dataset.archiveId=s.id;row.setAttribute('aria-pressed',String(archiveSelected===s.id));
    row.setAttribute('aria-label',s.name+', '+archiveShortDate(s.start)+', czas '+archiveDurationLabel(archiveDuration(s))+', szczyt '+fmt(s.peak)+', wiadomości '+fmt(s.messages));
    const title=make('span',null,'archive-record-title');
    title.append(make('strong',s.name),make('small',archiveShortDate(s.start)));row.append(title);
    [['Czas',archiveDurationLabel(archiveDuration(s))],['Szczyt',fmt(s.peak)],['Czat',fmt(s.messages)]].forEach(([label,value])=>{
      const metric=make('span',null,'archive-record-metric');
      const caption=make('small',label,'archive-mobile-caption');caption.setAttribute('aria-hidden','true');
      metric.append(caption,make('span',value));row.append(metric);
    });
    row.addEventListener('click',()=>{
      archiveSelected=s.id;
      if(archiveCompared===s.id)archiveCompared='';
      archiveRender(s.id);
    });
    target.append(row);
  });
  const selectedVisible=rows.some(s=>s.id===archiveSelected);
  if(!rows.length)target.append(make('p','Brak transmisji pasujących do wyszukiwania.','archive-empty'));
  $('archiveResults').textContent=rows.length+' / '+archiveFixtures.length+' sesji DEMO'+(!selectedVisible?' · wybrana sesja poza wynikami':'');
  if(focusId){
    const button=[...target.querySelectorAll('button')].find(b=>b.dataset.archiveId===focusId);
    button?.focus({preventScroll:true});
  }
  archiveDetail();
}
function archiveDetail(){
  const session=archiveFixtures.find(s=>s.id===archiveSelected);
  if(!session)return;
  const compare=archiveFixtures.find(s=>s.id===archiveCompared && s.id!==session.id);
  $('archiveName').textContent=session.name;
  $('archiveStart').textContent=archiveFullDate(session.start);
  $('archiveEnd').textContent=archiveFullDate(session.end);
  const select=$('archiveCompare');
  const none=make('option','Bez porównania');none.value='';
  select.replaceChildren(none);
  archiveFixtures.filter(s=>s.id!==session.id).forEach(s=>{
    const option=make('option',archiveShortDate(s.start)+' · '+s.name);option.value=s.id;select.append(option);
  });
  select.value=compare?compare.id:'';
  $('archiveComparisonNote').textContent=compare?'Różnica względem: '+compare.name+' ('+archiveShortDate(compare.start)+').':'Wybierz drugą sesję, aby zobaczyć różnice. Nie są oceną jakości transmisji.';
  const metrics=[
    ['Czas trwania',archiveDuration(session),compare&&archiveDuration(compare),archiveDurationLabel,n=>fmt(n)+' min'],
    ['Szczyt widowni',session.peak,compare?.peak,fmt,fmt],
    ['Wiadomości',session.messages,compare?.messages,fmt,fmt],
    ['Aktywni widzowie',session.users,compare?.users,fmt,fmt],
    ['Wiadomości / min',session.messages/archiveDuration(session),compare&&compare.messages/archiveDuration(compare),n=>archiveDecimals.format(n),n=>archiveDecimals.format(n)]
  ];
  const container=$('archiveMetrics');container.replaceChildren(...metrics.map(([label,value,baseline,format,deltaFormat])=>{
    const cell=make('div',null,'archive-selection-metric');
    cell.append(make('small',label),make('strong',format(value)));
    if(compare){
      const difference=Math.round((value-baseline)*10)/10;
      cell.append(make('span','Odniesienie: '+format(baseline),'archive-baseline'),make('span','Δ '+(difference>0?'+':difference<0?'−':'')+deltaFormat(Math.abs(difference)),'archive-delta'));
    }
    return cell;
  }));
}
function archive(){
  $('archiveSearch').addEventListener('input',()=>archiveRender());
  $('archiveSort').addEventListener('change',()=>archiveRender());
  $('archiveCompare').addEventListener('change',()=>{
    archiveCompared=$('archiveCompare').value;archiveDetail();
  });
  archiveRender();
}
function discord(options={}){
  const mode=$('discordMode').value,container=$('discordMock'),stateName=$('demoState').value;
  const periodKey=Object.hasOwn(periods,options.range)?options.range:period;
  const shortPeriods={day:'Dzisiaj',week:'7 dni',month:'30 dni',all:'Całość'};
  const metric=Object.hasOwn(metricLabels,options.metric)?options.metric:'messages';
  const unit={messages:'wiadomości',likes:'zdarzenia polubień',sessions:'aktywne LIVE'}[metric];
  const privateView=Boolean(options.privateView),viewerId=options.viewer;
  const states={live:'Zapis działa',partial:'Zapis może być niepełny',offline:'Ostatnie zarejestrowane dane',unknown:'Brak bieżącego pomiaru'};
  const note=states[stateName]||'Stan zapisu nieznany';
  const block=(...parts)=>{const el=make('p',null,'discord-line');parts.forEach(p=>el.append(p));return el;};
  const bold=text=>make('strong',text);
  const eventTime=(text)=>{const el=make('span',text,'discord-time');return el;};
  const disabledLink=(text)=>{const btn=make('button',text+' ↗','discord-button discord-link');btn.type='button';btn.disabled=true;btn.title='Przykładowy link — wyłączony w makiecie';return btn;};
  const actionRow=(...buttons)=>{const el=make('div',null,'discord-actions');el.append(...buttons);return el;};
  const divider=()=>{const el=make('hr',null,'discord-separator');el.setAttribute('aria-hidden','true');return el;};
  const heading=(title,marker)=>{container.append(make('small',marker,'discord-marker'),make('h3',title));};
  const render=(patch={})=>discord({range:periodKey,metric,privateView:true,viewer:viewerId,...patch});
  container.replaceChildren();
  container.dataset.mode=mode;container.dataset.private=String(privateView);
  if(mode==='ranking'){
    const rows=dataRows(periodKey).sort((a,b)=>b[metric]-a[metric]||a.id.localeCompare(b.id)).slice(0,10);
    const viewer=viewerId&&rows.find(r=>r.id===viewerId);
    if(privateView)container.append(make('small','🔒 Widok prywatny – tylko dla Ciebie (demo)','discord-private'));
    heading(viewer?'Profil widza '+viewer.id:'Ranking widzów TikTok','Malina LIVE · '+(viewer?'PROFIL':'TOP 10'));
    container.append(block(bold(periods[periodKey].label),' · '+unit));
    if(viewer){
      const index=rows.indexOf(viewer)+1;
      container.append(block(bold(fmt(viewer.messages)), ' wiadomości · ',bold(fmt(viewer.sessions)),' aktywne LIVE'),
        block(bold(fmt(viewer.likes)), ' zd. polubień · pozycja ',bold('#'+index)),
        make('small','Przykładowy profil nie reprezentuje prawdziwego konta.','discord-subtext'));
    }else{
      const ol=make('ol',null,'discord-rank-list');
      rows.forEach((row,i)=>{
        const li=make('li'),position=make('span',['🥇','🥈','🥉'][i]||String(i+1).padStart(2,'0')+'.','discord-place');
        if(i<3)position.setAttribute('aria-label','Miejsce '+(i+1));
        li.append(position,bold(fmt(row[metric])),make('span','· Widz '+row.id,'discord-rank-name'));ol.append(li);
      });
      container.append(ol);
    }
    const meta={messages:'Każda zarejestrowana wiadomość to jeden punkt; bez filtrowania.',likes:'Liczba zdarzeń polubień, nie suma kliknięć.',sessions:'Każda transmisja z co najmniej jedną wiadomością.'}[metric];
    container.append(make('small',meta+' '+note+' · Dane przykładowe.','discord-subtext'),divider());
    const rangeGroup=actionRow(...Object.entries(periods).map(([key,p])=>{
      const btn=make('button',shortPeriods[key]||p.label,'discord-button'+(periodKey===key?' active':''));btn.type='button';btn.setAttribute('aria-pressed',String(periodKey===key));btn.dataset.discordPeriod=key;
      btn.addEventListener('click',()=>render({range:key,viewer:null,focusSelector:'[data-discord-period="'+key+'"]'}));return btn;
    }));
    container.append(rangeGroup);
    if(viewer){
      const back=make('button','Wróć do rankingu','discord-button');back.type='button';back.dataset.discordBack='true';back.addEventListener('click',()=>render({viewer:null,focusSelector:'[data-discord-viewer]'}));
      container.append(actionRow(back,disabledLink('Otwórz TikTok')));
    }else{
      const criterion=make('select',null,'discord-select');criterion.setAttribute('aria-label','Kryterium rankingu Discord (demo)');criterion.dataset.discordCriterion='true';
      for(const [key,label] of Object.entries(metricLabels)){const opt=make('option',label);opt.value=key;opt.selected=key===metric;criterion.append(opt);}
      criterion.addEventListener('change',()=>render({metric:criterion.value,viewer:null,focusSelector:'[data-discord-criterion]'}));
      const select=make('select',null,'discord-select');select.setAttribute('aria-label','Wybierz widza — prywatny profil (demo)');select.dataset.discordViewer='true';
      const placeholder=make('option','Wybierz widza — prywatny profil');placeholder.value='';placeholder.selected=true;placeholder.disabled=true;select.append(placeholder);
      for(const [i,row] of rows.entries()){const opt=make('option',(i+1)+'. Widz '+row.id);opt.value=row.id;select.append(opt);}
      select.addEventListener('change',()=>render({viewer:select.value,focusSelector:'[data-discord-back]'}));
      container.append(criterion,select);
    }
  }else if(mode==='end'){
    const p=periods.day,unknown=stateName==='unknown',partial=stateName==='partial';
    const samples=p.chart.filter(n=>Number.isFinite(n)&&n>=0);
    const mean=samples.length?Math.round(samples.reduce((a,b)=>a+b,0)/samples.length):null;
    heading('Transmisja zakończona','Malina LIVE · KONIEC');
    container.append(block(bold('Wieczorny LIVE'),' · TikTok'),
      block('Rozpoczęto ',eventTime('20:00'),' · Zakończono ',eventTime('21:42')),
      block('Czas trwania: ',bold('1 godz. 42 min')),
      divider(),
      block('Szczyt widowni: ',bold(unknown?'—':fmt(p.peak)),' · Średnia: ',bold(unknown||mean===null?'—':fmt(mean))),
      block('Zapisane komentarze: ',bold(fmt(p.messages)),' · Aktywne konta: ',bold(fmt(p.unique))),
      make('small',(unknown?'— oznacza brak pomiaru, nie zero widzów.':partial?'Znana luka w zapisie. Wartości obejmują tylko zarejestrowane zdarzenia.':'Średnia z '+samples.length+' próbek, nie pełne statystyki TikToka.')+' · Dane przykładowe.','discord-subtext'),
      divider(),actionRow(disabledLink('Profil TikTok')));
  }else{
    heading('🔴 LIVE wystartował!','Malina LIVE · START');
    container.append(block(bold('Wieczorny LIVE'),' · TikTok'),
      block('Kategoria: Gry · Rozpoczęto ',eventTime('20:00')),
      block('W chwili wykrycia: ',bold(stateName==='unknown'||!Number.isFinite(periods.day.chart[0])?'—':fmt(periods.day.chart[0])),' widzów'),
      make('small','Karta z chwili rozpoczęcia. Pokazana bez prawdziwych oznaczeń użytkowników. · Dane przykładowe.','discord-subtext'),
      divider(),actionRow(disabledLink('Otwórz streama')));
  }
  if(options.focusSelector)container.querySelector?.(options.focusSelector)?.focus({preventScroll:true});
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
