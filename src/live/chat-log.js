import { appendFileSync, chmodSync, mkdirSync, readdirSync, statSync, statfsSync, constants, createReadStream } from 'node:fs';
import { readdir, stat, open } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

// Local-only, append-only JSON Lines archive. Never served by the HTTP router.
// V2 records use their own files. V1 files stay untouched. Low disk pauses
// archival, not playback. Only the private administrator audit may read text.
const oldFile=/^\d{4}-\d{2}-\d{2}__[a-z0-9_-]{1,32}__[a-f0-9]{20}__\d{4}\.jsonl$/;
const ownFile=/^\d{4}-\d{2}-\d{2}__[a-z0-9_-]{1,32}__[a-f0-9]{20}__v2__\d{4}\.jsonl$/;
const metrics=new Set(['like','gift','share','follow','subscribe','member','roomUser']);
const MiB=1024*1024;
const handleOf=value=>String(value||'unknown').toLowerCase().replace(/[^a-z0-9_-]/g,'_').slice(0,32)||'unknown';
const safeId=value=>typeof value==='string'&&/^\d{1,32}$/.test(value)?value:null;
const iso=value=>Number.isSafeInteger(value)&&value>0&&value<=8640000000000000?new Date(value).toISOString():null;
export function redactProof(text){return String(text??'').replace(/(!malina-link\s+)(?:\[ukryto kod\]|\S+)/giu,'$1[ukryto kod]');}
// Migration reads only exact legacy archive names from the existing private
// directory. The old writer used UTC dates, profile and a hash of the LIVE ID.
// Each page ends on a complete source row and is committed with its byte offset.
export async function legacyInventory(dir,profile){
  if(!/^[a-z0-9_-]{1,32}$/.test(profile))throw Error('scope');
  let entries;try{entries=await readdir(dir,{withFileTypes:true});}catch(e){if(e.code==='ENOENT')return [];throw e;}
  const files=[];
  for(const entry of entries){
    if(!entry.isFile()||!oldFile.test(entry.name)||entry.name.split('__')[1]!==profile)continue;
    const fd=await open(join(dir,entry.name),constants.O_RDONLY|constants.O_NOFOLLOW);
    try{const x=await fd.stat();if(x.isFile())files.push({name:entry.name,size:x.size,stamp:String(x.dev)+':'+x.ino+':'+x.mtimeMs});}finally{await fd.close();}
  }
  return files.sort((a,b)=>a.name.localeCompare(b.name));
}
export async function legacyPage(dir,profile,file,offset,cutoff){
  if(!oldFile.test(file.name)||file.name.split('__')[1]!==profile||!Number.isSafeInteger(offset)||offset<0||offset>file.size)return {changed:true};
  let fd;
  try{
    fd=await open(join(dir,file.name),constants.O_RDONLY|constants.O_NOFOLLOW);
    const x=await fd.stat();
    if(!x.isFile()||x.size!==file.size||String(x.dev)+':'+x.ino+':'+x.mtimeMs!==file.stamp||x.size>8*MiB)return {changed:true};
    const length=Math.min(128*1024,file.size-offset);
    let data=Buffer.alloc(length),read=await fd.read(data,0,length,offset);
    data=data.subarray(0,read.bytesRead);
    if(!data.length)return {offset,rows:[],done:true};
    // Unusually long rows are still read (the original part limit bounds
    // memory), rather than dropping a valid archived comment for its length.
    while(!data.includes(10)&&offset+data.length<file.size){
      const next=Buffer.alloc(Math.min(128*1024,file.size-offset-data.length));
      const n=await fd.read(next,0,next.length,offset+data.length);
      if(!n.bytesRead)break;
      data=Buffer.concat([data,next.subarray(0,n.bytesRead)]);
    }
    const rows=[];let cursor=0;
    while(cursor<data.length&&rows.length<500){
      let end=data.indexOf(10,cursor);
      if(end<0){
        if(offset+data.length<file.size)break;
        // The old append-only writer always terminated complete rows.
        rows.push({invalid:true});cursor=data.length;break;
      }
      const buf=data.subarray(cursor,end);cursor=end+1;
      let row;try{row=JSON.parse(buf.toString('utf8'));}catch{rows.push({invalid:true});continue;}
      const at=typeof row?.at==='string'?Date.parse(row.at):NaN;
      const live=typeof row?.live==='string'?row.live:'';
      const [utcDay,,hash]=file.name.split('__');
      if(!Number.isSafeInteger(at)||at<=0||at>=cutoff||new Date(at).toISOString().slice(0,10)!==utcDay||
        row?.profile!==profile||!live||live.length>128||typeof row.text!=='string'||
        createHash('sha256').update(profile+'\0'+live).digest('hex').slice(0,20)!==hash){rows.push({invalid:true});continue;}
      const name=typeof row.user==='string'?row.user.normalize('NFC').trim().slice(0,128):'';
      rows.push({at,live,name});
    }
    const end=offset+cursor;
    const after=await fd.stat();
    if(after.size!==file.size||String(after.dev)+':'+after.ino+':'+after.mtimeMs!==file.stamp)return {changed:true};
    return {offset:end,rows,done:end===file.size};
  }catch(e){if(['ENOENT','ELOOP'].includes(e.code))return {changed:true};throw e;}
  finally{await fd?.close();}
}
export function legacyDiskOK(dir,reserve=512*MiB){try{const d=statfsSync(dir);return d.bavail*d.bsize>=reserve+MiB;}catch(e){return e.code==='ENOENT';}}
export function chatArchive(dir,{now=Date.now,partBytes=8*MiB,reserveBytes=512*MiB,buffered=false,metricLimit=120,warn=()=>console.warn('Malina LIVE chat archive unavailable')}={}){
  let checked=-Infinity,available=0,retryAt=0,lastWarning=-Infinity,queue=[],queuedBytes=0,due=0;
  let written=0,dropped=0,metricSkipped=0,minute=-1,metricCount=0,scanning=false;
  const parts=new Map(),legacyCache=new Map(),skippedByType={};
  const report=()=>{if(now()-lastWarning>=60000){lastWarning=now();warn();}};
  function lastPart(base){
    const name=readdirSync(dir,{withFileTypes:true}).filter(x=>x.isFile()&&ownFile.test(x.name)&&x.name.startsWith(base)).map(x=>x.name).sort().at(-1);
    return name?{index:Number(name.slice(-10,-6)),size:statSync(join(dir,name)).size}:{index:0,size:0};
  }
  function checkDisk(extra=0){
    mkdirSync(dir,{recursive:true,mode:0o700});chmodSync(dir,0o700);checked=now();
    const disk=statfsSync(dir);available=disk.bavail*disk.bsize-reserveBytes;return available>=extra;
  }
  function archiveLine(entry){
    const {base,line,size}=entry;
    if(size>partBytes){dropped+=entry.records||1;report();return false;}
    if(now()-checked>=60000||available<size){
      if(!checkDisk(size)){retryAt=now()+60000;dropped+=entry.records||1;report();return false;}
    }
    let p=parts.get(base)||lastPart(base);
    if(p.size+size>partBytes)p={index:p.index+1,size:0};
    if(p.index>9999){dropped+=entry.records||1;report();return false;}
    appendFileSync(join(dir,base+String(p.index).padStart(4,'0')+'.jsonl'),line,{mode:0o600,flag:constants.O_CREAT|constants.O_APPEND|constants.O_WRONLY|constants.O_NOFOLLOW});
    p.size+=size;available-=size;parts.set(base,p);written+=entry.records||1;
    if(parts.size>128)parts.delete(parts.keys().next().value);
    return true;
  }
  function flush(){
    if(!queue.length)return;
    const batch=queue;queue=[];queuedBytes=0;
    if(now()<retryAt){dropped+=batch.length;return;}
    // Group consecutive same-file lines to limit synchronous writes. Rotation
    // remains per part; do not combine over the remaining part capacity.
    const beforeWritten=written,beforeDropped=dropped;
    try{
      const groups=new Map();
      for(const el of batch){if(!groups.has(el.base))groups.set(el.base,[]);groups.get(el.base).push(el);}
      for(const [base, entries] of groups){
        let combined=null;
        for(const entry of entries){
          if(now()<retryAt){dropped++;continue;}
          if(!combined){
            let p=parts.get(base);
            if(!p){
              if(now()-checked>=60000&&!checkDisk(entry.size)){retryAt=now()+60000;dropped++;report();continue;}
              p=lastPart(base);
            }
            const room=p.size+entry.size<=partBytes?partBytes-p.size:partBytes;
            combined={...entry,records:1,room};
          }else if(combined.size+entry.size<=combined.room){
            combined.line+=entry.line;combined.size+=entry.size;combined.records++;
          }else{
            archiveLine(combined);combined=null;
            let p=parts.get(base)||{size:0};
            combined={...entry,records:1,room:p.size+entry.size<=partBytes?partBytes-p.size:partBytes};
          }
        }
        if(combined&&now()>=retryAt)archiveLine(combined);
        else if(combined)dropped+=combined.records;
      }
    }catch{retryAt=now()+60000;report();dropped+=Math.max(0,batch.length-(written-beforeWritten)-(dropped-beforeDropped));}
  }
  function makeEntry({guild,profile,broadcast,session,event}){
    const observed=iso(event.at)||new Date(now()).toISOString(),handle=handleOf(profile);
    const live=String(broadcast||session||'unknown').slice(0,128);
    const key=createHash('sha256').update(handle+'\0'+live).digest('hex').slice(0,20);
    const base=observed.slice(0,10)+'__'+handle+'__'+key+'__v2__';
    const raw=String(event.logText??event.text??''),text=redactProof(raw);
    const validId=typeof event.eventId==='string'&&/^[A-Za-z0-9._:-]{1,160}$/.test(event.eventId);
    const record={schema:2,...(/^\d{17,20}$/.test(guild||'')?{guild}:{}),type:event.type,at:observed,observedAt:observed,providerAt:iso(event.providerAt),profile:handle,live,broadcast:broadcast?String(broadcast).slice(0,128):null,
      accountId:safeId(event.accountId),eventId:validId?event.eventId:'observed:'+randomUUID(),
      eventIdSource:event.eventIdSource==='observed'||!validId?'observed':'provider',user:String(event.name||'').slice(0,128),handle:String(event.handle||'').slice(0,24),moderator:!!event.mod};
    if(event.type==='chat'){
      record.text=text.slice(0,16384);
      if(text!==raw)record.redacted=true;
      if(text.length>16384)record.truncated=true;
    }else{
      const fields=Object.entries(event.metrics||{}).filter(([k,v])=>['likeCount','totalLikes','giftId','repeatCount','diamondCount','repeatEnd','shareCount'].includes(k)&&Number.isSafeInteger(v)&&v>=0);
      if(fields.length)record.metrics=Object.fromEntries(fields);
      if(event.type==='roomUser'&&Number.isSafeInteger(event.viewers)&&event.viewers>=0)record.viewers=event.viewers;
    }
    const line=JSON.stringify(record)+'\n';return {base,line,size:Buffer.byteLength(line)};
  }
  // Old nickname-only JSONL records have no guild/account/event IDs. Recompute
  // a separate bounded historical report, never mix it with the live ranking.
  // Read asynchronously to avoid blocking the receiver and never return text.
  async function scanLegacy(profile){
    const result={state:'ready',records:0,named:0,unnamed:0,invalid:0,sessions:0,files:0,entries:[],partial:false};
    const people=new Map(),sessions=new Set();let bytes=0;
    try{
      const files=(await readdir(dir,{withFileTypes:true})).filter(x=>x.isFile()&&oldFile.test(x.name)&&x.name.split('__')[1]===profile).map(x=>x.name).sort();
      for(const name of files){
        const path=join(dir,name),info=await stat(path);
        if(result.files>=64||bytes>=64*MiB){result.partial=true;break;}
        if(bytes+info.size>64*MiB||info.size>8*MiB){result.partial=true;continue;}
        bytes+=info.size;result.files++;
        const stream=createReadStream(path,{flags:constants.O_RDONLY|constants.O_NOFOLLOW});
        const lines=createInterface({input:stream,crlfDelay:Infinity});
        stream.on('error',()=>{result.partial=true;result.invalid++;lines.close();});
        for await(const line of lines){
          if(line.length>65536){result.invalid++;continue;}
          let row;try{row=JSON.parse(line);}catch{result.invalid++;continue;}
          if(row?.profile!==profile||typeof row.live!=='string'||typeof row.text!=='string'){result.invalid++;continue;}
          result.records++;
          sessions.add(row.live.slice(0,128));
          if(typeof row.user!=='string'||!row.user.trim()){result.unnamed++;continue;}
          result.named++;
          const name=row.user.normalize('NFC').trim().slice(0,128);
          if(!people.has(name)&&people.size>=20000){result.partial=true;continue;}
          people.set(name,(people.get(name)||0)+1);
        }
      }
      result.sessions=sessions.size;result.entries=[...people].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'pl')).slice(0,100).map(([name,messages])=>({name,messages}));
      if(result.partial||result.invalid){result.partial=true;result.state='partial';}
    }catch(e){if(e.code!=='ENOENT')result.state='unavailable';}
    return result;
  }
  return {
    write({guild,profile,broadcast,session,event}){
      if(!dir||event.type!=='chat'&&!metrics.has(event.type))return false;
      if(now()<retryAt){dropped++;return false;}
      if(event.type!=='chat'){
        const current=Math.floor(now()/60000);if(current!==minute){minute=current;metricCount=0;}
        if(metricCount>=metricLimit){metricSkipped++;skippedByType[event.type]=(skippedByType[event.type]||0)+1;return false;}
        metricCount++;
      }
      try{
        const entry=makeEntry({guild,profile,broadcast,session,event});
        if(entry.size>partBytes){dropped++;report();return false;}
        if(!buffered)return archiveLine(entry);
        if(queue.length>=100||queuedBytes+entry.size>128*1024)flush();
        if(now()<retryAt){dropped++;return false;}
        if(!queue.length)due=now()+1000;
        queue.push(entry);queuedBytes+=entry.size;
        return true;
      }catch{retryAt=now()+60000;report();dropped++;return false;}
    },
    maintain(){
      if(queue.length&&now()>=due)flush();
      if(!dir||now()<retryAt||now()-checked<60000)return;
      try{if(!checkDisk()){retryAt=now()+60000;report();}}
      catch{retryAt=now()+60000;report();}
    },
    flush,
    status(){return {schema:2,written,dropped,metricSkipped,skippedByType:{...skippedByType},pending:queue.length,paused:now()<retryAt};},
    legacy(profile){
      const p=handleOf(profile),entry=legacyCache.get(p);
      if(entry&&(entry.state==='scanning'||now()-entry.checkedAt<3600000))return entry;
      if(scanning)return entry||{state:'waiting'};
      scanning=true;legacyCache.set(p,{state:'scanning',checkedAt:now()});
      if(legacyCache.size>4)legacyCache.delete(legacyCache.keys().next().value);
      scanLegacy(p).then(result=>legacyCache.set(p,{...result,checkedAt:now()})).catch(()=>legacyCache.set(p,{state:'unavailable',checkedAt:now()})).finally(()=>{scanning=false;});
      return legacyCache.get(p);
    },
  };
}
