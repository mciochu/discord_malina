import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createPanel } from '../src/dashboard.js';
const host='malina.test';
const variants=['tabler','shadcn','uiverse','control','mobile'];
test('UI lab serves only independent allowlisted static demo assets with isolated CSP',async t=>{
  let calls=0;
  const server=createPanel({origin:'https://'+host,clientId:'123456789012345678',oauth:{ready:()=>true},bot:()=>{calls++;throw Error('No bot in UI lab');}});
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.shutdown());
  const http=(path,method='GET',hostname=host)=>new Promise((resolve,reject)=>{
    const req=request({host:'127.0.0.1',port:server.address().port,path,method,headers:{host:hostname}},res=>{
      const parts=[];res.on('data',x=>parts.push(x));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(parts)}));
    });req.on('error',reject);req.end();
  });
  const root=await http('/');assert.equal(root.status,200);assert.equal(root.headers['x-frame-options'],'DENY');assert.match(root.headers['content-security-policy'],/frame-ancestors 'none'/);assert.match(root.headers['content-security-policy'],/connect-src 'self'/);
  const pages=[['/testy','index.html'],['/testy/','index.html'],['/testy/gallery.css','gallery.css'],['/testy/gallery.js','gallery.js'],...variants.flatMap(v=>[['/testy/'+v,v+'.html'],['/testy/'+v+'.css',v+'.css'],['/testy/'+v+'.js',v+'.js']])];
  for(const [path,file] of pages){
    const res=await http(path);assert.equal(res.status,200,path);assert.deepEqual(res.body,await readFile(new URL('../web/testy/'+file,import.meta.url)),path);assert.match(res.headers['content-security-policy'],/connect-src 'none'/);assert.match(res.headers['content-security-policy'],/form-action 'none'/);assert.equal(res.headers['cache-control'],'no-store');assert.equal(res.headers['set-cookie'],undefined);assert.equal(res.headers['cross-origin-resource-policy'],file.endsWith('.html')?'same-origin':'cross-origin');
    if(variants.some(v=>path==='/testy/'+v)){assert.equal(res.headers['x-frame-options'],'SAMEORIGIN');assert.match(res.headers['content-security-policy'],/frame-ancestors 'self'/);assert.match(res.headers['content-security-policy'],/frame-src 'none'/);}else{assert.equal(res.headers['x-frame-options'],'DENY');assert.match(res.headers['content-security-policy'],/frame-ancestors 'none'/);}
  }
  assert.match((await http('/testy')).headers['content-security-policy'],/frame-src 'self'/);
  const mascot=await http('/testy/malina.png'),originalMascot=await http('/assets/malina.png');assert.equal(mascot.status,200);assert.equal(mascot.headers['content-type'],'image/png');assert.equal(mascot.headers['cross-origin-resource-policy'],'cross-origin');assert.equal(originalMascot.headers['cross-origin-resource-policy'],'same-origin');assert.deepEqual(mascot.body,originalMascot.body);
  const head=await http('/testy','HEAD');assert.equal(head.status,200);assert.equal(head.body.length,0);
  assert.equal((await http('/testy','POST')).status,405);assert.equal((await http('/testy/unknown')).status,404);assert.equal((await http('/testy/unknown.js')).status,404);assert.equal((await http('/testy','GET','wrong.test')).status,403);
  const originalAudit=await http('/api/guilds/123456789012345678/tiktok-audit','POST');
  const traversedAudit=await http('/testy/%2e%2e/api/guilds/123456789012345678/tiktok-audit','POST');
  assert.ok([401,403].includes(originalAudit.status));assert.equal(traversedAudit.status,originalAudit.status);
  assert.equal(calls,0,'demo must not call bot');
  for(const name of ['gallery',...variants])execFileSync(process.execPath,['--check',new URL('../web/testy/'+name+'.js',import.meta.url).pathname]);
});
