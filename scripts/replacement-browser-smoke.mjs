import http from 'node:http';
import {readFile,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join,extname,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');
import {defaults as onboardingDefaults} from '../src/onboarding.js';
import {defaults as activityDefaults} from '../src/activity.js';
import {defaults as economyDefaults} from '../src/economy.js';
import {configDefault as automodDefaults} from '../src/modules/automod.js';
import {migrationPlan} from '../src/replacement-plan.js';
const dir=tmpdir();
const id='123456789012345678',cat='223456789012345678';
const channels=[{id:cat,type:'GuildCategory',name:'INFORMACJE',position:0,parentId:null},...['regulamin','lobby','boosts','weryfikacja','auto-role','level-up','logi-ogólne','logi-wiadomości','logi-głosowe','logi-użytkownicy','muzyka','streamy','kody','nowości','pomoc','wspólne-granie','komendy'].map((name,i)=>({id:String(323456789012345678n+BigInt(i)),name,type:'GuildText',position:i,parentId:cat,topic:'Kanał serwera',slowmode:0})),{id:'423456789012345678',type:'GuildVoice',name:'Pogaduchy',position:0,parentId:cat,bitrate:64000,userLimit:0}].map(c=>({...c,view:true,manage:true,send:true,history:true}));
const guild={id,name:'Próbny serwer',memberCount:46,administrator:true,modules:JSON.parse(await readFile(root+'/src/modules/manifest.json','utf8')).map(m=>({...m,enabled:false,state:'ok'})),inventory:{server:{id,name:'Próbny serwer',memberCount:46,maxBitrate:96000,afkChannelId:null,afkTimeout:300,systemChannelId:null},permissions:['Administrator'],roles:[{id:'623456789012345678',position:1,name:'Moderator',permissions:['ViewChannel'],editable:true,managed:false,color:123,hoist:false,multiColor:false}],channels},history:[]};
guild.inventory.roles.push({id:'623456789012345679',name:'Nowy członek',permissions:['MentionEveryone'],editable:false,managed:false,position:2},{id:'623456789012345680',name:'Zweryfikowany',permissions:[],editable:false,managed:false,position:3},{id:'623456789012345681',name:'Martine',permissions:[],editable:false,managed:true,position:4});
guild.suite={migration:migrationPlan(guild.inventory),onboarding:{draft:onboardingDefaults(),active:null,memberIntent:false},activity:{draft:activityDefaults(),active:null,messageEvents:false,messageContent:false,giveaways:[]},economy:{draft:economyDefaults(),active:null},automod:{draft:automodDefaults(),rules:{}},music:{draft:{requestChannel:null},active:null,queue:[],lastfm:false,audioConfigured:false,audio:null},jobs:[],snapshots:[],undo:[],community:{},servertools:{},rules:[],health:{}};
const writes=[];
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2'};
let loggedIn=true;
const server=http.createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  if(path==='/api/session'){res.setHeader('content-type','application/json');return res.end(JSON.stringify({loggedIn,oauth:true,username:'Test',csrf:'mock',guilds:[{id,name:guild.name}]}));}
  if(path==='/api/guilds/'+id){res.setHeader('content-type','application/json');return res.end(JSON.stringify(guild));}
  if(path==='/api/guilds/'+id+'/onboarding'&&req.method==='POST'){let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);assert.equal(body.action,'draft');writes.push(body);guild.suite.onboarding.draft[body.section]=body.value;res.setHeader('content-type','application/json');return res.end(JSON.stringify({ok:true}));}
  if(req.method!=='GET'){res.writeHead(405);return res.end();}
  const file=['/src/channel-order.js','/src/templates.js'].includes(path)?root+path:resolve(root+'/web','.'+(path==='/'?'/index.html':path));
  if(!file.startsWith(root+'/web/')&&!['/src/channel-order.js','/src/templates.js'].includes(file.slice(root.length))){res.writeHead(404);return res.end();}
  res.setHeader('content-type',types[extname(file)]||'application/octet-stream');res.end(await readFile(file));
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const profile=await mkdtemp(join(tmpdir(),'malina-visual-'));
const chrome=process.env.MALINA_TEST_CHROME;assert.ok(chrome,'MALINA_TEST_CHROME required');
const proc=spawn(chrome,['--headless','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe'],env:{...process.env,LD_LIBRARY_PATH:process.env.MALINA_TEST_BROWSER_LIBS||process.env.LD_LIBRARY_PATH||''}});
try {
 const endpoint=await new Promise((ok,fail)=>{
   const timeout=setTimeout(()=>fail(Error('Chrome startup timed out')),8000);
   let buf='';proc.stderr.on('data',d=>{buf+=d;const m=buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(m){clearTimeout(timeout);ok(m[1]);}});
   proc.on('exit',code=>{clearTimeout(timeout);fail(Error('Chrome exit '+code+': '+buf.slice(-1000)));});
 });
 const u=new URL(endpoint);const pages=await (await fetch('http://'+u.host+'/json/list')).json();
 const ws=new WebSocket(pages.find(x=>x.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
 let seq=0;const pending=new Map(),errors=[];
 ws.addEventListener('message',e=>{const x=JSON.parse(e.data);if(x.id&&pending.has(x.id)){const [ok,fail]=pending.get(x.id);pending.delete(x.id);x.error?fail(Error(JSON.stringify(x.error))):ok(x.result);}else if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails.text);});
 const call=(method,params={})=>new Promise((ok,fail)=>{const n=++seq;pending.set(n,[ok,fail]);ws.send(JSON.stringify({id:n,method,params}));});
 const run=async expression=>{const x=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(x.exceptionDetails)throw Error(JSON.stringify(x.exceptionDetails));return x.result.value;};
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 await call('Runtime.enable');await call('Page.enable');
 for(const [width,height,label] of [[1440,1000,'desktop'],[390,844,'mobile']]){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
  for(let i=0;i<50;i++){await sleep(100);if(await run('!!document.querySelector("nav button")'))break;}
  for(const name of ['Migracja','Powitania','Aktywność','Bezpieczeństwo','Muzyka','Skarbiec']){
    await run('Array.from(document.querySelectorAll("nav button")).find(b=>b.textContent.trim()==='+JSON.stringify(name)+').click()');
    await sleep(200);
    assert.ok(await run('!!document.querySelector("nav button.selected")'));
    const layout=await run('({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,text:document.body.innerText.slice(-200)})');
    console.log(label,name,layout);assert.ok(layout.scroll<=width+1,'horizontal overflow');
    if(name==='Powitania'){
      const prior=writes.length;
      await run('(()=>{const t=document.querySelector("textarea");t.value="Test {user}";t.dispatchEvent(new Event("input"));})()');
      assert.ok(await run('document.body.innerText.includes("Test Podróżnik")'));
      await run('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==="Zapisz szkic").click()');
      for(let n=0;n<30&&writes.length===prior;n++)await sleep(100);
      assert.equal(writes.length,prior+1);assert.equal(writes.at(-1).value.text,'Test {user}');
      await sleep(300);
    }
  }
 }
 assert.deepEqual(errors,[]);console.log('Chromium: six migration screens, desktop/mobile and draft save passed.');
 ws.close();
} finally {proc.kill();server.close();await new Promise(r=>setTimeout(r,400));await rm(profile,{recursive:true,force:true});}
