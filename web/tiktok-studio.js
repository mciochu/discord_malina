import { input, select } from './common.js';
const number=v=>Number.isSafeInteger(v)&&v>=0?v.toLocaleString('pl-PL'):'—';
const periodLabels={day:'Dzisiaj',week:'7 dni',month:'30 dni',all:'Całość'};
const dateFormat=new Intl.DateTimeFormat('pl-PL',{timeZone:'Europe/Warsaw',dateStyle:'short',timeStyle:'short'});
const when=v=>Number.isFinite(v)&&v>0?dateFormat.format(v):'—';
const shortDay=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')?d.slice(8)+'.'+d.slice(5,7):'—';
export function duration(s){
  if(!Number.isFinite(s?.started)||!Number.isFinite(s?.ended)||s.ended<s.started||s.ended<=0)return null;
  return Math.floor((s.ended-s.started)/60000);
}
export function durationText(s){
  const n=duration(s);
  return n===null?'—':Math.floor(n/60)+' h '+(n%60)+' min';
}
export function chartSeries(a,metric){
  if(!a?.available||!a.studio)return [];
  if(metric==='peak')return (a.sessions||[]).filter(s=>s.peak>0&&Number.isSafeInteger(s.peak)&&s.day&&s.day>=(a.since||'')&&s.day<=a.studio.until)
    .sort((x,y)=>x.started-y.started).map(s=>({key:s.sessionKey,label:when(s.started),short:shortDay(s.day),value:s.peak}));
  let total=0;
  return (a.studio.daily||[]).filter(d=>Number.isSafeInteger(d.messages)&&d.messages>=0&&typeof d.day==='string').map(d=>{
    total+=d.messages;
    return {key:d.day,label:d.day,short:shortDay(d.day),value:metric==='cumulative'?total:d.messages};
  });
}
const ns='http://www.w3.org/2000/svg';
function svg(tag,attrs={},text){
  const n=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));
  if(text!==undefined)n.textContent=String(text);return n;
}
export function overview(ctx,c,state,period,changePeriod,recordingText,archiveText){
  const {el,block,box,row,title,note,field,button,pill}=ctx,a=c.analytics||{},con=c.connection||{},s=a.available?a.studio:null;
  const card=(label,value,description,icon)=>el('article','studio-kpi',el('div','studio-kpi-label',el('span','',label),el('span','studio-kpi-icon',icon)),el('strong','studio-value',value),el('small','muted',description));
  const controls=el('div','studio-periods');
  for(const [key,label] of Object.entries(periodLabels)){
    const b=button(label,()=>changePeriod(key),period===key?'primary':'secondary');
    b.classList.add('studio-period');b.setAttribute('aria-pressed',String(period===key));b.dataset.rankFocus='period:'+key;controls.append(b);
  }
  const conFresh=con.live===true&&con.viewerQuality==='fresh'&&Number.isSafeInteger(con.viewers)&&con.viewers>=0;
  const current=conFresh?number(con.viewers):'—';
  const measure=conFresh?'Pomiar '+when(con.viewerObservedAt):Number.isSafeInteger(con.viewers)&&con.viewerQuality==='last-known'?'Ostatni znany: '+number(con.viewers)+' · '+when(con.viewerObservedAt):'Brak bieżącego pomiaru';
  const kpis=el('div','studio-kpis',
    card('Widzowie teraz',current,measure,'◉'),
    card('Szczyt widowni',number(s?.peak),'LIVE rozpoczęte w okresie','↗'),
    card('Wiadomości',number(s?.messages),'Wszystkie zarejestrowane w okresie','≋'),
    card('Aktywni widzowie',number(s?.activeViewers),'Różne zapisane tożsamości · bez anonimowych','♧'));
  const metricControl=select([['peak','Szczyt widowni / LIVE'],['messages','Wiadomości dziennie'],['cumulative','Wiadomości narastająco']],state.chartMetric||'peak');
  metricControl.dataset.rankFocus='chart-metric';
  const plot=el('div','studio-plot'),readout=el('output','studio-readout','—');
  readout.setAttribute('aria-live','polite');
  const range=input(0,'range',{min:0,max:0,step:1,disabled:true});range.dataset.rankFocus='chart-sample';range.setAttribute('aria-label','Wybrany punkt wykresu');
  const description=note('');
  const draw=()=>{
    const metric=metricControl.value;state.chartMetric=metric;
    const points=chartSeries(a,metric);
    const unit=metric==='peak'?'widzów':'wiadomości';
    description.textContent=metric==='peak'?'Szczyty kolejnych zarejestrowanych transmisji (do 50 ostatnich). Nie jest to pomiar widzów w każdej minucie.':metric==='messages'?'Dni z zapisanymi wiadomościami · maks. 30 ostatnich dni okresu.':'Suma od pierwszego dnia widocznego wykresu (maks. 30 dni), nie od początku całego archiwum.';
    plot.replaceChildren();range.disabled=points.length<2;range.max=Math.max(0,points.length-1);
    if(!points.length){plot.append(el('div','studio-empty',el('strong','','Brak pomiarów'),note('Nie rysujemy danych, których Malina nie zarejestrowała.')));range.value=0;readout.textContent='—';return;}
    const idx=state.chartPoint?points.findIndex(p=>p.key===state.chartPoint):-1;
    range.value=idx>=0?idx:points.length-1;
    const high=Math.max(1,...points.map(x=>x.value)),step=Math.max(1,Math.ceil(high/3)),max=step*3;
    const x=i=>points.length===1?334:48+(580*i/(points.length-1));
    const y=v=>172-v/max*154;
    const graph=svg('svg',{viewBox:'0 0 640 215',role:'img','aria-label':metric==='peak'?'Szczyty widowni kolejnych transmisji':'Zapisane wiadomości na wykresie'});
    for(let i=0;i<4;i++){const v=i*step;graph.append(svg('line',{x1:48,x2:628,y1:y(v),y2:y(v),class:'studio-gridline'}),svg('text',{x:40,y:y(v)+4,'text-anchor':'end',class:'studio-axis'},number(v)));}
    const path=points.map((p,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+y(p.value).toFixed(2)).join(' ');
    if(points.length>1){graph.append(svg('path',{d:path+' L628 172 L48 172 Z',class:'studio-chart-area'}),svg('path',{d:path,class:'studio-chart-line'}));}
    const labels=[...new Set([0,Math.floor((points.length-1)/2),points.length-1])];
    for(const i of labels)graph.append(svg('text',{x:x(i),y:200,'text-anchor':points.length===1?'middle':i===0?'start':i===points.length-1?'end':'middle',class:'studio-axis'},points[i].short));
    const cursor=svg('line',{class:'studio-chart-cursor',y1:18,y2:172});
    const marker=svg('circle',{r:5,class:'studio-chart-point'});graph.append(cursor,marker);
    const choose=()=>{
      const i=Math.max(0,Math.min(points.length-1,Number(range.value)||0)),p=points[i];
      cursor.setAttribute('x1',x(i));cursor.setAttribute('x2',x(i));marker.setAttribute('cx',x(i));marker.setAttribute('cy',y(p.value));
      readout.textContent=p.label+' · '+number(p.value)+' '+unit;range.setAttribute('aria-valuetext',readout.textContent);
    };
    range.oninput=()=>{state.chartPoint=points[Number(range.value)]?.key;choose();};
    plot.append(graph);choose();
  };
  metricControl.onchange=()=>{state.chartPoint=null;draw();};draw();
  const chart=el('article','studio-card studio-chart',
    el('div','studio-card-head',block(el('h3','','Aktywność transmisji'),description),field('Miara wykresu',metricControl)),
    readout,plot,range,note('Odczytaj punkt suwakiem lub strzałkami. Brak danych nie oznacza zera.'));
  const status=el('article','studio-card studio-status',el('h3','','Stan systemu'),
    el('div','studio-status-row',el('span','','Rejestrowanie'),el('strong','',recordingText)),
    el('div','studio-status-row',el('span','','Archiwum'),el('strong','',archiveText)),
    el('div','studio-status-row',el('span','','Ostatnia kontrola'),el('strong','',when(con.checkedAt))),
    note('Stan zapisu nie jest gwarancją kompletności danych TikToka.'));
  return block(el('div','studio-filterbar',controls,note('Okres: '+periodLabels[period]+' · czas polski')),kpis,el('div','studio-overview-grid',chart,status));
}
export function archiveView(ctx,sessions,state){
  const {el,block,box,row,title,note,field,button,pill}=ctx;
  const all=sessions.filter(s=>typeof s.sessionKey==='string');
  if(state.selected&&!all.some(s=>s.sessionKey===state.selected))state.selected='';
  if(state.compare&&(state.compare===state.selected||!all.some(s=>s.sessionKey===state.compare&&duration(s)!==null)))state.compare='';
  if(!state.selected&&all.length)state.selected=all[0].sessionKey;
  const filter=select([['all','Wszystkie'],['ended','Zakończone'],['open','Bez potwierdzonego końca']],state.filter||'all');
  const sort=select([['new','Najnowsze'],['old','Najstarsze'],['messages','Najwięcej wiadomości'],['peak','Szczyt widowni']],state.sort||'new');
  const search=input(state.search||'','search',{placeholder:'Data, np. 27.12',maxLength:40});
  filter.dataset.rankFocus='archive-filter';sort.dataset.rankFocus='archive-sort';search.dataset.rankFocus='archive-search';
  const list=el('div','studio-archive-list'),detail=el('div','studio-archive-detail');
  function detailView(){
    const a=all.find(s=>s.sessionKey===state.selected);detail.replaceChildren();if(!a){detail.append(note('Wybierz transmisję, aby zobaczyć szczegóły.'));return;}
    const info=s=>el('div','studio-session-card',el('span','tt-eyebrow',duration(s)===null?'Brak potwierdzonego końca':'Zakończona'),el('strong','',when(s.started)),
      el('dl','studio-dl',el('dt','','Start'),el('dd','',when(s.started)),el('dt','','Koniec'),el('dd','',when(s.ended)),
      el('dt','','Czas trwania'),el('dd','',durationText(s)),el('dt','','Wiadomości'),el('dd','',number(s.messages)),el('dt','','Szczyt'),el('dd','',s.peak>0?number(s.peak):'—')));
    const cmp=select([['','Bez porównania'],...all.filter(s=>s.sessionKey!==a.sessionKey&&duration(s)!==null).map(s=>[s.sessionKey,when(s.started)])],state.compare||'');
    cmp.dataset.rankFocus='archive-compare';cmp.disabled=duration(a)===null;
    const b=all.find(s=>s.sessionKey===cmp.value);
    const comparison=el('div','studio-session-grid',info(a),b&&duration(a)!==null?info(b):null);
    const delta=b&&duration(a)!==null&&Number.isSafeInteger(a.messages)&&Number.isSafeInteger(b.messages)?a.messages-b.messages:null;
    cmp.onchange=()=>{state.compare=cmp.value;detailView();detail.querySelector('[data-rank-focus="archive-compare"]')?.focus();};
    detail.append(el('div','studio-card-head',el('h3','','Szczegóły transmisji'),field('Porównaj z zakończonym LIVE',cmp)),comparison,delta!==null?note('Różnica wiadomości (wybrana − porównywana): '+(delta>0?'+':'')+delta.toLocaleString('pl-PL')):null);
  }
  function redraw(){
    const query=search.value.trim().toLocaleLowerCase('pl-PL');
    state.filter=filter.value;state.sort=sort.value;state.search=search.value;
    const visible=all.filter(s=>(filter.value==='all'||(filter.value==='ended')===(duration(s)!==null))&&(!query||when(s.started).toLocaleLowerCase('pl-PL').includes(query)||s.day?.includes(query)));
    visible.sort((a,b)=>sort.value==='old'?a.started-b.started:sort.value==='messages'?(b.messages??0)-(a.messages??0)||b.started-a.started:sort.value==='peak'?(b.peak??0)-(a.peak??0)||b.started-a.started:b.started-a.started);
    if(!visible.some(s=>s.sessionKey===state.selected)){state.selected=visible[0]?.sessionKey||'';if(state.selected===state.compare)state.compare='';}
    list.replaceChildren(el('div','studio-archive-head',el('span','','Transmisja'),el('span','','Wiad.'),el('span','','Szczyt')));
    for(const s of visible){
      const b=button('',()=>{state.selected=s.sessionKey;if(state.compare===s.sessionKey)state.compare='';redraw();list.querySelector('[aria-pressed="true"]')?.focus();});
      b.classList.add('studio-archive-row');b.dataset.rankFocus='archive:'+s.sessionKey;b.setAttribute('aria-pressed',String(state.selected===s.sessionKey));
      b.append(block(el('strong','',when(s.started)),el('small','muted',duration(s)===null?'Koniec niepotwierdzony':durationText(s))),
        el('span','studio-archive-count',number(s.messages)),el('span','studio-archive-count',s.peak>0?number(s.peak):'—'));
      list.append(b);
    }
    if(!visible.length)list.append(note('Brak transmisji pasujących do filtrów.'));
    detailView();
  }
  filter.onchange=sort.onchange=redraw;search.oninput=redraw;redraw();
  return block(el('div','studio-archive-controls',field('Szukaj daty',search),field('Stan',filter),field('Sortuj',sort)),el('div','studio-archive-grid',list,detail));
}
export function profileLink(ctx,u,label){
  const {el}=ctx;
  if(u?.identity!=='account'||typeof u.handle!=='string'||!/^[\w.]{1,24}$/.test(u.handle)||u.url!=='https://www.tiktok.com/@'+u.handle)return el('strong','rank-table-name',label);
  const a=el('a','rank-table-name studio-profile-link',label);a.href=u.url;a.target='_blank';a.rel='noopener noreferrer';a.title='Profil TikTok: @'+u.handle;return a;
}
export function discordPreview(ctx,entries,info,period,countFor){
  const {el,note}=ctx;
  const preview=el('div','studio-discord-preview',el('div','studio-discord-author',el('span','studio-discord-app','M'),el('strong','','Malina'),el('span','studio-discord-tag','APL.')),
    el('div','studio-discord-card',el('small','muted','MALINA LIVE · TOP 10'),el('h3','','Ranking widzów TikTok'),el('p','muted',info.title+' · '+periodLabels[period])));
  const card=preview.lastChild;
  for(const [i,u] of entries.slice(0,10).entries())card.append(el('div','studio-discord-row',el('span','',String(i+1).padStart(2,'0')),profileLink(ctx,u,String(u.name||'Widz TikToka')),el('strong','',number(countFor(u)))));
  if(!entries.length)card.append(note('Brak wyników w bieżącym rankingu.'));
  card.append(note(info.unit+' · widok odczytowy'));return preview;
}
