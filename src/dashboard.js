import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { json, atomic, release, validateManifest } from './module-host.js';

const port=8787;
const hosts=new Set(['127.0.0.1:'+port,'localhost:'+port]);
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
const assets={'/':['index.html','text/html; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8']};
function send(res,status,value,type='application/json; charset=utf-8') {
  res.writeHead(status,{...headers,'Content-Type':type});
  res.end(type.startsWith('application/json')?JSON.stringify(value):value);
}
let writeQueue=Promise.resolve();
const server=http.createServer(async(req,res)=>{
  try {
    if(!hosts.has(req.headers.host)) return send(res,403,{error:'Forbidden host'});
    const url=new URL(req.url,'http://127.0.0.1:'+port);
    if(req.method==='GET' && assets[url.pathname]) {
      const [file,type]=assets[url.pathname];
      return send(res,200,await readFile(join(await release(),'web',file)),type);
    }
    if(req.method==='GET' && url.pathname==='/api/status') {
      const path=await release();
      const [inventory,status,settings,manifest,deploy]=await Promise.all([
        json('data/server-inventory.json',null),json('data/module-status.json',null),
        json('data/module-settings.json',{}),json(join(path,'src/modules/manifest.json'),[]),
        json('data/deploy-status.json',null)
      ]);
      const modules=validateManifest(manifest).map(m=>({...m,...status?.modules.find(x=>x.id===m.id),enabled:settings[m.id]!==false}));
      return send(res,200,{inventory,modules,deploy,heartbeat:status?.updatedAt||null,release:path.split('/').pop()});
    }
    if(req.method==='POST' && url.pathname==='/api/modules') {
      if(req.headers.origin!=='http://'+req.headers.host || req.headers['content-type']!=='application/json') return send(res,403,{error:'Forbidden origin'});
      let body='';
      for await(const chunk of req){body+=chunk;if(body.length>2048)return send(res,413,{error:'Request too large'});}
      let input; try{input=JSON.parse(body);}catch{return send(res,400,{error:'Invalid JSON'});}
      const manifest=validateManifest(await json(join(await release(),'src/modules/manifest.json'),[]));
      if(!input || !manifest.some(m=>m.id===input.id) || typeof input.enabled!=='boolean') return send(res,400,{error:'Invalid module'});
      const task=writeQueue.then(async()=>{const settings=await json('data/module-settings.json',{});settings[input.id]=input.enabled;await atomic('data/module-settings.json',settings);});
      writeQueue=task.catch(()=>{}); await task;
      return send(res,200,{ok:true});
    }
    return send(res,404,{error:'Not found'});
  } catch { if(!res.headersSent)send(res,500,{error:'Dashboard error'});else res.end(); }
});
server.requestTimeout=10000;
server.listen(port,'127.0.0.1',()=>console.log('Malina dashboard on loopback:'+port));
