import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {request} from 'node:http';
import {mkdtempSync,rmSync,mkdirSync,readdirSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

test('panel SIGTERM drains both TikTok buffers with an open SSE connection and a hung provider stop', {timeout:10000}, async t=>{
  const dir=mkdtempSync(join(tmpdir(),'malina-panel-stop-')), archive=join(dir,'archive');
  mkdirSync(archive,{mode:0o700});
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  // Exercise the real panel and shutdown adapter but inject a deterministic
  // clock/provider and block all external HTTP. No production files or secrets.
  const childCode=String.raw`
    import {join} from 'node:path';
    globalThis.fetch=async()=>{throw Error('fixture network disabled');};
    const {engine}=await import('./src/live/engine.js');
    const {createPanel,installPanelShutdown}=await import('./src/dashboard.js');
    const dir=process.argv[1],path=join(dir,'live.sqlite'),chatLogDir=join(dir,'archive');
    const g='123456789012345678',p='fixture',b='123456789';
    let clock=Date.parse('2026-12-27T20:00:00Z');
    const seed=engine({path,chatLogDir,publicGuild:g,now:()=>clock,provider:()=>{throw Error('unexpected seed provider');}});
    const r=seed.create(g,'Studio');
    await seed.admin(g,{op:'settings',room:r.id,version:r.version,config:{profile:p,tiktok:false,autoChat:true}},{source:'web',id:'host',name:'Host',admin:true,owner:true},[],()=>true);
    seed.close();
    const provider=o=>{
      o.status({state:'connected',broadcast:b});
      for(let i=0;i<2;i++)o.receive({type:'chat',eventId:'observed:'+i,eventIdSource:'observed',accountId:'123',name:'Synthetic',text:'identical',at:clock,delay:0,mod:false});
      console.log('EVENTS_READY');
      return ()=>{console.log('PROVIDER_STOP');return new Promise(()=>{});};
    };
    const server=createPanel({origin:'https://test.invalid',clientId:g,oauth:{ready:()=>true},preview:false,
      liveOptions:{path,chatLogDir,publicGuild:g,now:()=>clock,provider}});
    installPanelShutdown(server);
    server.listen(0,'127.0.0.1',()=>{console.log('PORT='+server.address().port);clock+=16000;});
  `;
  const child=spawn(process.execPath,['--input-type=module','-e',childCode,dir],{env:{PATH:process.env.PATH,HOME:process.env.HOME},stdio:['ignore','pipe','pipe']});
  let output='',errors='';
  child.stdout.on('data',x=>output+=x.toString());child.stderr.on('data',x=>errors+=x.toString());
  const exited=once(child,'exit');
  t.after(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');});
  const waitFor=async pattern=>{
    for(let i=0;i<200;i++){
      const got=output.match(pattern);if(got)return got;
      if(child.exitCode!==null||child.signalCode!==null)break;
      await new Promise(resolve=>setTimeout(resolve,20));
    }
    assert.fail('fixture did not become ready: '+output+' '+errors);
  };
  const [,port]=await waitFor(/PORT=(\d+)/);
  await waitFor(/EVENTS_READY/);
  const stream=await new Promise((resolve,reject)=>{
    const payload=JSON.stringify({op:'stream'});
    const req=request({host:'127.0.0.1',port:Number(port),method:'POST',path:'/api/live/public',
      headers:{host:'test.invalid',origin:'https://test.invalid','content-type':'application/json','content-length':Buffer.byteLength(payload)}},res=>{res.resume();resolve(res);});
    req.on('error',reject);req.end(payload);
  });
  assert.equal(stream.statusCode,200);assert.match(stream.headers['content-type'],/event-stream/);
  const path=join(dir,'live.sqlite');
  const before=new DatabaseSync(path,{readOnly:true});
  try{assert.equal(before.prepare('SELECT COALESCE(SUM(chat),0) n FROM tt_daily').get().n,0);}finally{before.close();}
  assert.equal(readdirSync(archive).filter(x=>x.endsWith('.jsonl')).length,0);
  child.kill('SIGTERM');child.kill('SIGTERM');
  const [code,signal]=await exited;
  assert.equal(signal,null,output+' '+errors);assert.equal(code,0,output+' '+errors);
  assert.equal((output.match(/PROVIDER_STOP/g)||[]).length,1);
  const db=new DatabaseSync(path,{readOnly:true});
  try{
    assert.equal(db.prepare('SELECT SUM(chat) n FROM tt_daily').get().n,2);
    assert.equal(db.prepare('SELECT SUM(active) n FROM tt_recording_health').get().n,0);
    assert.equal(db.prepare('SELECT SUM(interrupted) n FROM tt_recording_health').get().n,0);
  }finally{db.close();}
  const rows=readdirSync(archive).filter(x=>x.endsWith('.jsonl')).flatMap(x=>readFileSync(join(archive,x),'utf8').trim().split('\n'));
  assert.equal(rows.length,2);
});

