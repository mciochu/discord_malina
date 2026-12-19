import { readFile, realpath, writeFile, rename } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function validateManifest(rows) {
  if (!Array.isArray(rows) || rows.length > 100) throw Error('Invalid manifest');
  const ids = new Set();
  for (const m of rows) {
    if (!m || typeof m.id !== 'string' || !/^[a-z][a-z0-9-]{0,40}$/.test(m.id) || ids.has(m.id) ||
        typeof m.name !== 'string' || typeof m.description !== 'string' ||
        !Number.isInteger(m.intervalMs) || m.intervalMs < 10000 || m.intervalMs > 86400000) throw Error('Invalid module');
    ids.add(m.id);
  }
  return rows;
}
export async function json(path, fallback) {
  try { return JSON.parse(await readFile(path,'utf8')); }
  catch(e) { if(e.code==='ENOENT') return fallback; throw e; }
}
export async function atomic(path,value) {
  const tmp=path+'.'+process.pid+'.tmp';
  await writeFile(tmp, JSON.stringify(value,null,2)+'\n',{mode:0o600});
  await rename(tmp,path);
}
export const releaseRoot = process.env.MALINA_RELEASE_ROOT || resolve('../discord-bot-runtime');
export async function release() {
  try { return await realpath(join(releaseRoot,'active')); }
  catch(e) { if(e.code==='ENOENT') return resolve('.'); throw e; }
}
export class ModuleHost {
  constructor(context) { this.context=context; this.path=null; this.modules=[]; this.running=false; this.last=new Map(); }
  async tick() {
    if(this.running) return;
    this.running=true;
    try {
      const path=await release();
      if(path!==this.path) {
        const manifest=validateManifest(await json(join(path,'src/modules/manifest.json'),null));
        const loaded=await Promise.all(manifest.map(async m=>{
          const mod=await import(pathToFileURL(join(path,'src/modules',m.id+'.js')).href);
          if(typeof mod.run!=='function') throw Error('Invalid module export: '+m.id);
          return {...m,run:mod.run};
        }));
        this.modules=loaded; this.path=path; this.last.clear();
      }
      const settings=await json('data/module-settings.json',{});
      const rows=[];
      for(const m of this.modules) {
        const enabled=settings[m.id]!==false;
        let last=this.last.get(m.id);
        if(enabled && (!last || Date.now()-last.time>=m.intervalMs)) {
          try { await m.run(this.context); last={time:Date.now(),state:'ok'}; }
          catch { last={time:Date.now(),state:'error'}; console.error('Module failed: '+m.id); }
          this.last.set(m.id,last);
        }
        rows.push({id:m.id,name:m.name,description:m.description,enabled,state:enabled?(last?.state||'pending'):'disabled',lastRun:last?new Date(last.time).toISOString():null});
      }
      await atomic('data/module-status.json',{updatedAt:new Date().toISOString(),release:this.path.split('/').pop(),modules:rows});
    } catch { console.error('Module host refresh failed; retaining last loaded modules'); }
    finally { this.running=false; }
  }
}
