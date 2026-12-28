import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Script } from 'node:vm';

const url = name => new URL('../web/testy/' + name, import.meta.url);
const requiredIds = ['overview','periods','viewers','peak','messages','unique','activityChart',
  'chartLine','chartMetric','chartSample','chartSampleValue','demoState','ranking','metric',
  'viewerSearch','rankRows','viewerDetail','detailName','detailMessages','messageSearch',
  'viewerMessages','messagePrev','messageNext','rawRange','archive','archiveRows',
  'archiveSearch','archiveSort','archiveCompare','archiveName','archiveStart','archiveEnd','archiveMetrics',
  'discord','discordMode','discordMock'];
test('analytics prototype retains isolated, accessible static entry points', async () => {
  const [html,css,js] = await Promise.all(['shadcn.html','shadcn.css','shadcn.js'].map(x=>readFile(url(x),'utf8')));
  for (const id of requiredIds) assert.equal([...html.matchAll(new RegExp('\\sid="'+id+'"','g'))].length,1,id);
  for (const p of ['day','week','month','all']) assert.match(html,new RegExp('data-period="'+p+'"'));
  assert.match(html,/<html lang="pl">/);
  assert.match(html,/<main\b/);
  assert.match(html,/DEMO/);
  assert.match(html,/przykładow|syntetycz|demonstracj/i);
  assert.doesNotMatch(html,/<(?:form|iframe|object|embed)\b/i);
  assert.doesNotMatch(html,/<\w+[^>]*\son\w+\s*=/i);
  const localAssets=[...html.matchAll(/<(?:script|img|link)\b[^>]*\b(?:src|href)="([^"]+)"/gi)].map(x=>x[1]);
  assert.ok(localAssets.includes('/testy/shadcn.js') && localAssets.includes('/testy/shadcn.css'));
  assert.ok(localAssets.every(x=>x.startsWith('/testy/')),localAssets.join(', '));
  assert.doesNotMatch(css,/@import\s|url\(\s*['"]?(?:https?:|\/\/)/i);
  assert.doesNotMatch(js,/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\s*\(/);
  assert.doesNotMatch(js,/\b(?:localStorage|sessionStorage|indexedDB)\s*\./);
  assert.doesNotThrow(()=>new Script(js));
});

const chrome = process.env.MALINA_TEST_CHROME;
const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function getPort(){
  const socket=createServer();
  socket.listen(0,'127.0.0.1');
  await once(socket,'listening');
  const port=socket.address().port;
  await new Promise((ok,fail)=>socket.close(e=>e?fail(e):ok()));
  return port;
}

test('analytics interactions fit all widths and stay local in real Chromium',
  {skip:!chrome,timeout:120000}, async t=>{
  // The actual server and its CSP, not an altered HTML fixture.
  const {createPanel}=await import('../src/dashboard.js');
  const port=await getPort(), host='127.0.0.1:'+port;
  let botCalls=0;
  const panel=createPanel({origin:'https://'+host,clientId:'123456789012345678',
    oauth:{ready:()=>true},bot:()=>{botCalls++;throw Error('No bot in demo');}});
  panel.listen(port,'127.0.0.1');
  t.after(()=>panel.shutdown());
  await once(panel,'listening');
  const profile=await mkdtemp(join(tmpdir(),'malina-analytics-test-'));
  const child=spawn(chrome,['--headless','--disable-gpu','--disable-dev-shm-usage',
    '--disable-background-networking','--no-first-run','--remote-debugging-port=0',
    '--user-data-dir='+profile,'about:blank'],{
    stdio:['ignore','ignore','pipe'],env:{...process.env,
      LD_LIBRARY_PATH:process.env.MALINA_TEST_BROWSER_LIBS||process.env.LD_LIBRARY_PATH||''}
  });
  t.after(async()=>{
    if(child.exitCode===null){child.kill('SIGTERM');await Promise.race([once(child,'exit').catch(()=>{}),sleep(2000)]);}
    await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});
  });
  const endpoint=await new Promise((ok,fail)=>{
    let output='';
    const timer=setTimeout(()=>fail(Error('Chromium startup timed out')),10000);
    child.stderr.on('data',d=>{
      output+=d;
      const m=output.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if(m){clearTimeout(timer);ok(m[1]);}
    });
    child.once('error',e=>{clearTimeout(timer);fail(e);});
    child.once('exit',code=>{clearTimeout(timer);fail(Error('Chromium exit '+code+': '+output.slice(-800)));});
  });
  const pages=await (await fetch('http://'+new URL(endpoint).host+'/json/list')).json();
  const ws=new WebSocket(pages.find(x=>x.type==='page').webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
  t.after(()=>ws.close());
  let seq=0;
  const pending=new Map(),errors=[],requests=[];
  ws.addEventListener('message',e=>{
    const v=JSON.parse(e.data);
    if(v.id && pending.has(v.id)){
      const [ok,fail]=pending.get(v.id);pending.delete(v.id);
      v.error?fail(Error(JSON.stringify(v.error))):ok(v.result);
    }else if(v.method==='Runtime.exceptionThrown') errors.push(v.params.exceptionDetails.text);
    else if(v.method==='Network.requestWillBeSent') requests.push(v.params.request);
  });
  const call=(method,params={})=>new Promise((ok,fail)=>{
    const id=++seq;pending.set(id,[ok,fail]);ws.send(JSON.stringify({id,method,params}));
  });
  const run=async expression=>{
    const v=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(v.exceptionDetails)throw Error(JSON.stringify(v.exceptionDetails));
    return v.result.value;
  };
  const idText=id=>run('document.getElementById('+JSON.stringify(id)+').textContent.trim()');
  const number=async id=>Number((await idText(id)).replace(/\s/g,''));
  const setControl=(id,value,event='change')=>run('(()=>{const n=document.getElementById('+JSON.stringify(id)+');n.value='+JSON.stringify(value)+';n.dispatchEvent(new Event('+JSON.stringify(event)+',{bubbles:true}));})()');
  const click=id=>run('document.getElementById('+JSON.stringify(id)+').click()');
  const queryClick=selector=>run('document.querySelector('+JSON.stringify(selector)+').click()');
  const rows=()=>run('Array.from(document.querySelectorAll("#viewerMessages [data-event-id]"),x=>({id:x.dataset.eventId,text:x.textContent,body:x.querySelector("p")?.textContent||""}))');
  const overflow=()=>run('document.documentElement.scrollWidth > document.documentElement.clientWidth+2');
  await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
  await call('Page.bringToFront');await call('Emulation.setFocusEmulationEnabled',{enabled:true});
  for(const [width,height] of [[1440,1000],[768,1024],[390,844],[320,740]]){
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await call('Page.navigate',{url:'http://'+host+'/testy/shadcn'});
    let ready=false;
    for(let i=0;i<80;i++){
      await sleep(50);
      try{if(await run('document.readyState==="complete" && document.querySelectorAll("#rankRows [data-viewer]").length===10 && document.querySelector("#chartLine")?.getAttribute("d")?.length>5 && document.querySelector("[data-period=day]")?.getAttribute("aria-pressed")==="true"')){ready=true;break;}}catch{}
    }
    assert.ok(ready,'render at '+width);
    assert.equal(await overflow(),false,'initial overflow '+width);
    const dayMessages=await number('messages'),dayPeak=await number('peak');
    assert.ok(dayMessages>0 && dayPeak>0);
    const dayChart=await run('document.getElementById("chartArea").getAttribute("d")');
    await setControl('chartMetric','messages');
    assert.notEqual(await run('document.getElementById("chartArea").getAttribute("d")'),dayChart,'message series differs');
    await setControl('chartMetric','cumulative');
    await setControl('chartSample','0','input');
    const firstSample=await idText('chartSampleValue');
    const chartMax=await run('document.getElementById("chartSample").max');
    await setControl('chartSample',chartMax,'input');
    assert.notEqual(await idText('chartSampleValue'),firstSample);
    await setControl('chartMetric','viewers');

    // Ranking, raw duplicate content, immutable event ID/time, pagination and search.
    await queryClick('#rankRows [data-viewer="A"]');
    assert.match(await idText('detailName'),/Widz A/);
    const totalA=await number('detailMessages');
    const pageOne=await rows();
    assert.equal(pageOne.length,8);
    assert.equal(totalA,48);
    assert.ok(totalA>pageOne.length);
    assert.equal(new Set(pageOne.map(r=>r.id)).size,pageOne.length);
    await click('messageNext');
    const pageTwo=await rows();
    assert.equal(pageTwo.length,8);
    assert.ok(pageTwo.every(r=>!pageOne.some(p=>p.id===r.id)));
    await click('messagePrev');
    assert.deepEqual(await rows(),pageOne);
    assert.ok(pageOne[0].body,'raw message has readable body');
    await setControl('messageSearch',pageOne[0].body,'input');
    const matches=await rows();
    assert.ok(matches.length>1,'repeated message is counted separately');
    assert.ok(matches.some(r=>r.id===pageOne[0].id && r.text===pageOne[0].text),'filter must not change its timestamp');
    assert.equal(await number('detailMessages'),totalA,'search does not filter statistics');
    await setControl('messageSearch','___brak_dopasowania___','input');
    assert.equal((await rows()).length,0);
    assert.equal(await number('detailMessages'),totalA);
    await setControl('messageSearch','','input');
    await setControl('viewerSearch','___brak_widza___','input');
    assert.equal(await run('document.querySelectorAll("#rankRows [data-viewer]").length'),0);
    await setControl('viewerSearch','','input');
    assert.equal(await run('document.querySelectorAll("#rankRows [data-viewer]").length'),10);

    // Drive selected period with keyboard (rather than only synthetic clicks).
    await run('document.querySelector("[data-period=week]").focus()');
    assert.equal(await run('document.activeElement?.dataset.period'),'week');
    await call('Input.dispatchKeyEvent',{type:'rawKeyDown',key:' ',code:'Space',windowsVirtualKeyCode:32,nativeVirtualKeyCode:32});
    await call('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32,nativeVirtualKeyCode:32});
    assert.equal(await run('document.querySelector("[data-period=week]").getAttribute("aria-pressed")'),'true');
    assert.equal(await run('document.querySelectorAll("#periods [aria-pressed=true]").length'),1);
    assert.ok(await number('messages')>dayMessages);
    assert.ok(await number('detailMessages')>totalA);
    await setControl('metric','likes');
    assert.match(await idText('metricHeader'),/polubienia/i);
    await setControl('metric','messages');
    await setControl('demoState','unknown');
    assert.match(await idText('viewers'),/^(?:—|–|brak)$/i,'missing measurement != zero');
    await setControl('demoState','offline');
    const offlineLabel=await run('document.getElementById("viewers").closest(".kpi").textContent');
    assert.match(offlineLabel,/ostatni|offline|brak/i);
    await setControl('demoState','partial');
    assert.match(await idText('healthBadge'),/niepełn|luka/i);
    await setControl('demoState','live');

    // Archive and Discord use a real single preview, never send a real message.
    assert.equal(await run('document.querySelectorAll("#archiveRows [data-archive-id]").length'),5);
    assert.ok((await idText('archiveStart')).includes('26.12.2026'));
    await setControl('archiveCompare','a23');
    assert.match(await idText('archiveMetrics'),/284/);
    await setControl('archiveSearch','23 grudnia','input');
    assert.equal(await run('document.querySelectorAll("#archiveRows [data-archive-id]").length'),1);
    await queryClick('#archiveRows [data-archive-id="a23"]');
    assert.ok((await idText('archiveStart')).includes('23.12.2026'));
    await setControl('archiveCompare','a26');
    assert.match(await idText('archiveMetrics'),/284/);
    await setControl('archiveSearch','','input');
    const controls=['start','end','ranking'];
    const snapshots=[];
    for(const mode of controls){
      await setControl('discordMode',mode);
      snapshots.push(await idText('discordMock'));
      assert.ok(snapshots.at(-1).length>20);
      assert.equal(await overflow(),false,'Discord '+mode+' overflow '+width);
    }
    assert.equal(new Set(snapshots).size,controls.length);
    assert.match(snapshots[2],/ranking/i);
    assert.equal(await run('document.querySelectorAll("#discordMock .discord-rank-list li").length'),10);
    await queryClick('#discordMock [data-discord-period="day"]');
    assert.equal(await run('document.getElementById("discordMock").dataset.private'),'true');
    assert.equal(await run('document.querySelector("#periods [data-period=week]").getAttribute("aria-pressed")'),'true','private change must not change analytic period');
    assert.equal(await run('document.querySelectorAll("#discordMock .discord-rank-list li").length'),10);
    assert.equal(await run('document.querySelectorAll("#discordMock").length'),1);
    assert.ok(await run('Array.from(document.querySelectorAll("#discordMock a[href]")).every(a=>a.getAttribute("href").startsWith("#")||a.getAttribute("href").startsWith("/testy"))'));
    assert.equal(await overflow(),false,'final overflow '+width);
  }
  assert.equal(botCalls,0);
  assert.deepEqual(errors,[]);
  for(const r of requests){
    const u=new URL(r.url);
    assert.equal(u.host,host,'unexpected network host '+u.host);
    assert.equal(r.method,'GET');
    assert.ok(['/testy/shadcn','/testy/shadcn.css','/testy/shadcn.js','/testy/malina.png','/favicon.ico'].includes(u.pathname),'unexpected request '+u.pathname);
  }
});
