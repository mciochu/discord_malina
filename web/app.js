const $=id=>document.getElementById(id);
const set=(id,v)=>{$(id).textContent=v??'–';};
const cell=(row,v)=>{const td=document.createElement('td');td.textContent=v??'–';row.append(td);};
const fmt=v=>v?new Date(v).toLocaleString('pl-PL'):'–';
let busy=false;
async function refresh(){
 if(busy)return;busy=true;
 try{
  const response=await fetch('/api/status',{cache:'no-store'});if(!response.ok)throw Error();
  const x=await response.json(),g=x.inventory;
  const online=x.heartbeat&&Date.now()-Date.parse(x.heartbeat)<35000;
  set('health',online?'Bot online':'Brak świeżego sygnału');$('health').classList.toggle('online',!!online);
  set('server',g?.server.name||'Malina');set('members',g?.server.memberCount);set('channelCount',g?.channels.length);set('roleCount',g?.roles.length);
  set('updated','Ostatni odczyt: '+fmt(g?.updatedAt));set('version',x.release.slice(0,12));
  set('deploy','Wdrożenie: '+(x.deploy?.state||'lokalne')+' · '+fmt(x.deploy?.updatedAt)+(x.deploy?.detail?' · '+x.deploy.detail:''));
  const cards=$('moduleList');cards.replaceChildren();
  for(const m of x.modules){
   const card=document.createElement('article'),head=document.createElement('div'),title=document.createElement('strong'),button=document.createElement('button'),desc=document.createElement('p'),info=document.createElement('div');
   head.className='module-head';title.textContent=m.name;button.className='switch';button.textContent=m.enabled?'Włączony':'Wyłączony';button.setAttribute('aria-pressed',String(m.enabled));button.setAttribute('aria-label','Przełącz moduł '+m.name);
   button.onclick=async()=>{button.disabled=true;try{const r=await fetch('/api/modules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:m.id,enabled:!m.enabled})});if(!r.ok)throw Error();set('feedback','Zapisano. Bot zastosuje zmianę przy następnym cyklu.');}catch{set('feedback','Nie udało się zapisać ustawienia.');}finally{button.disabled=false;refresh();}};
   desc.textContent=m.description;desc.className='muted';info.className='module-info';info.textContent='Stan: '+(m.state||'oczekuje')+' · '+fmt(m.lastRun);head.append(title,button);card.append(head,desc,info);cards.append(card);
  }
  const channels=$('channelRows');channels.replaceChildren();const names=new Map((g?.channels||[]).map(c=>[c.id,c.name]));
  for(const c of (g?.channels||[]).sort((a,b)=>(a.position??0)-(b.position??0))){const row=document.createElement('tr');cell(row,(c.parentId?((names.get(c.parentId)||'')+' / '):'')+c.name);cell(row,c.type);cell(row,c.view?'Widoczny':'Brak dostępu');channels.append(row);}
  const roles=$('roleRows');roles.replaceChildren();for(const r of (g?.roles||[]).sort((a,b)=>b.position-a.position)){const row=document.createElement('tr');cell(row,r.name);cell(row,r.position);cell(row,r.permissions.join(', ')||'Brak');roles.append(row);}
 }catch{set('health','Brak połączenia');$('health').classList.remove('online');}finally{busy=false;}
}
refresh();setInterval(refresh,5000);
