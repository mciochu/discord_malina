import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile,mkdtemp,rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const chrome=process.env.MALINA_TEST_CHROME;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('../web/',import.meta.url);
const fixture=String.raw`<!doctype html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><main style="width:100%;max-width:1200px;margin:auto" id="host"></main><script type="module">
import {tiktokIntegration} from '/tiktok-integration.js';
const el=(tag,cls,...kids)=>{const x=document.createElement(tag);if(cls)x.className=cls;x.append(...kids.filter(k=>k!==undefined&&k!==null&&k!==false));return x;};
const block=(...x)=>el('div','block',...x),box=(...x)=>el('section','box',...x),row=(...x)=>el('div','row',...x),title=x=>el('h2','',x),note=x=>el('p','muted',x),field=(label,x)=>el('label','field',label,x),pill=(v,on)=>el('span',on?'pill ok':'pill',v);
const button=(label,fn,cls='secondary')=>{const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;};
window.fixtureCalls=[];window.fixtureAvailable=true;
const base=Date.parse('2026-12-28T19:00:00Z');
const sessions=[{sessionKey:'a',day:'2026-12-28',started:base,ended:base+7200000,last:base+7200000,peak:24,messages:80},{sessionKey:'b',day:'2026-12-27',started:base-86400000,ended:base-86400000+3600000,last:base-86400000+3600000,peak:17,messages:40}];
const users=[{identity:'account',name:'test viewer',profileKey:'a1',handle:'fixture_viewer',url:'https://www.tiktok.com/@fixture_viewer',messages:40,lives:2,likes:1,gifts:0,shares:0,daily:[]},{identity:'historical',name:'old nick',profileKey:'a2',messages:10,lives:1,likes:0,gifts:0,shares:0,daily:[]}];
const call=async(op,b)=>{window.fixtureCalls.push({op,b:{action:b.action,period:b.period,metric:b.metric}});if(op==='tiktok-audit')return {available:true,sessions:[],viewers:[],more:false};if(op!=='tiktok-integration'||b.action!=='view')throw Error('no real actions allowed');
const since=b.period==='day'?'2026-12-28':'2026-12-21',available=window.fixtureAvailable;
return {profile:'fixture',connection:{live:false,state:'offline',viewerQuality:'unknown',checkedAt:base},analytics:{period:b.period,since,available,studio:available?{peak:24,messages:b.period==='day'?80:120,activeViewers:2,until:'2026-12-28',daily:b.period==='day'?[{day:'2026-12-28',messages:80}]:[{day:'2026-12-27',messages:40},{day:'2026-12-28',messages:80}]}:null,sessions,recordingHealth:{state:'recording'},archive:{written:120,pending:0,dropped:0}},board:{entries:users,available,period:b.period,metric:b.metric,since,until:'2026-12-28'},card:{status:'off',revision:0,channel:'',period:'week',metric:'ranked'},rankChannels:[]};};
const workspace=tiktokIntegration({el,block,box,row,title,note,field,button,pill,call,toast(){},navigate(){}},{showRanking:true});
document.getElementById('host').append(workspace);window.workspace=workspace;
</script>`;
test('actual production studio module renders genuine API shapes, controls, empty states and mobile', {skip:!chrome,timeout:90000},async t=>{
  const assets=['style.css','tiktok-integration.js','common.js','tiktok-studio.js','tiktok-announcements.js'];
  const files=new Map(await Promise.all(assets.map(async name=>['/'+name,await readFile(new URL(name,root))])));
  const server=createServer((req,res)=>{if(req.url==='/'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(fixture);}
    if(files.has(req.url)){res.writeHead(200,{'content-type':req.url.endsWith('.css')?'text/css':'text/javascript'});return res.end(files.get(req.url));}
    res.writeHead(404);res.end();
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const dir=await mkdtemp(join(tmpdir(),'malina-studio-browser-'));
  const child=spawn(chrome,['--headless','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking','--no-first-run','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:['ignore','ignore','pipe'],env:{...process.env,LD_LIBRARY_PATH:process.env.MALINA_TEST_BROWSER_LIBS||process.env.LD_LIBRARY_PATH||''}});
  t.after(async()=>{if(child.exitCode===null){child.kill('SIGTERM');await Promise.race([once(child,'exit').catch(()=>{}),sleep(2000)]);}await rm(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100});});
  const endpoint=await new Promise((ok,fail)=>{let output='';const timer=setTimeout(()=>fail(Error('Chromium startup timed out')),10000);child.stderr.on('data',d=>{output+=d;const m=output.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(m){clearTimeout(timer);ok(m[1]);}});child.once('error',e=>{clearTimeout(timer);fail(e);});child.once('exit',code=>{clearTimeout(timer);fail(Error('Chromium exit '+code));});});
  const page=(await (await fetch('http://'+new URL(endpoint).host+'/json/list')).json()).find(x=>x.type==='page');
  const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});t.after(()=>ws.close());
  let seq=0;const pending=new Map(),errors=[];
  ws.addEventListener('message',e=>{const v=JSON.parse(e.data);if(v.id&&pending.has(v.id)){const [ok,fail]=pending.get(v.id);pending.delete(v.id);v.error?fail(Error(JSON.stringify(v.error))):ok(v.result);}else if(v.method==='Runtime.exceptionThrown')errors.push(v.params.exceptionDetails.text);});
  const call=(method,params={})=>new Promise((ok,fail)=>{const id=++seq;pending.set(id,[ok,fail]);ws.send(JSON.stringify({id,method,params}));});
  const run=async expression=>{const v=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(v.exceptionDetails)throw Error(JSON.stringify(v.exceptionDetails));return v.result.value;};
  await call('Runtime.enable');await call('Page.enable');
  for(const [width,height] of [[1440,1000],[768,900],[390,844],[320,740]]){
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await call('Page.navigate',{url:origin+'/'});
    let ready=false;for(let i=0;i<60;i++){await sleep(50);try{if(await run('document.querySelectorAll(".studio-kpi").length===4&&document.querySelectorAll(".studio-archive-row").length===2')){ready=true;break;}}catch{}}
    assert.ok(ready,'ready '+width);assert.equal(await run('document.documentElement.scrollWidth>document.documentElement.clientWidth+2'),false,'overflow '+width);
    assert.deepEqual(await run('Array.from(document.querySelectorAll(".studio-value"),e=>e.textContent)'),['—','24','120','2']);
    assert.equal(await run('document.querySelectorAll(".rank-table .studio-profile-link").length'),1);
    await run('Array.from(document.querySelectorAll(".studio-period")).find(e=>e.dataset.rankFocus==="period:day").click()');await sleep(100);
    assert.equal(await run('document.querySelectorAll(".studio-value")[2].textContent'),'80');
    await run('(()=>{const n=document.querySelector("[data-rank-focus=chart-metric]");n.value="messages";n.dispatchEvent(new Event("change"))})()');
    assert.match(await run('document.querySelector(".studio-readout").textContent'),/80 wiadomości/);
    await run('(()=>{const n=document.querySelector("[data-rank-focus=archive-compare]");n.value="b";n.dispatchEvent(new Event("change"))})()');
    assert.equal(await run('document.querySelectorAll(".studio-session-card").length'),2);
    assert.equal(await run('document.documentElement.scrollWidth>document.documentElement.clientWidth+2'),false,'after controls '+width);
    await run('window.fixtureAvailable=false;window.workspace.refresh()');
    assert.deepEqual(await run('Array.from(document.querySelectorAll(".studio-value"),e=>e.textContent)'),['—','—','—','—']);
    assert.ok(await run('document.querySelector(".studio-empty").textContent.includes("Brak pomiarów")'));
    assert.ok(await run('window.fixtureCalls.every(x=>x.b.action==="view")'));
  }
  assert.deepEqual(errors,[]);
});
