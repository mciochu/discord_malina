import {readdir,open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join} from 'node:path';
import {redactProof} from './chat-log.js';

const filePattern=/^\d{4}-\d{2}-\d{2}__[a-z0-9_-]{1,32}__[a-f0-9]{20}__(?:v2__)?\d{4}\.jsonl$/;
const MiB=1024*1024, perPage=25;
const pause=()=>new Promise(resolve=>setImmediate(resolve));

// Reads only the already-owned archive, never a caller-supplied path. Count
// and page rows in one bounded scan. A partial result is never a proof of
// disagreement with the aggregate. No raw account/event/broadcast IDs leave
// this module; the source reference identifies the exact file and byte offset.
export async function auditArchive(dir,o){
  const out={rows:[],matched:0,recorded:0,duplicates:0,unranked:0,invalid:0,partial:false,more:false,files:0,query:o.query};
  const started=Date.now(),seen=new Set();let bytes=0;
  const legacyFiles=new Map(o.files.map(f=>[f.name,f]));
  const isHistorical=o.account.startsWith('hist:');
  const earliestUTC=o.since?new Date(Date.parse(o.since+'T12:00Z')-86400000).toISOString().slice(0,10):'';
  const latestUTC=new Date(Date.parse(o.until+'T12:00Z')+86400000).toISOString().slice(0,10);
  let entries;try{entries=await readdir(dir,{withFileTypes:true});}catch{ return {...out,partial:true}; }
  const names=entries.filter(x=>x.isFile()&&filePattern.test(x.name)&&x.name.split('__')[1]===o.profile&&
    x.name.slice(0,10)>=earliestUTC&&x.name.slice(0,10)<=latestUTC&&
    (isHistorical?legacyFiles.has(x.name):x.name.includes('__v2__'))).map(x=>x.name).sort();
  if(isHistorical&&(!o.legacy||o.legacy.state!=='complete'))out.partial=true;
  if(isHistorical&&[...legacyFiles.values()].some(f=>f.changed||!f.done))out.partial=true;
  if(isHistorical&&[...legacyFiles.keys()].some(n=>n.slice(0,10)>=earliestUTC&&n.slice(0,10)<=latestUTC&&!names.includes(n)))out.partial=true;
  for(const name of names){
    if(!o.valid()||Date.now()-started>6000||out.files>=128||bytes>=64*MiB){out.partial=true;break;}
    const source=legacyFiles.get(name);let fd;
    try{
      fd=await open(join(dir,name),constants.O_RDONLY|constants.O_NOFOLLOW);
      const stat=await fd.stat();
      const stamp=x=>String(x.dev)+':'+x.ino+':'+x.mtimeMs;
      const length=source?source.offset:stat.size;
      if(!stat.isFile()||length>8*MiB||bytes+length>64*MiB||source&&(source.changed||stat.size!==source.size||stamp(stat)!==source.stamp||length>stat.size)){
        out.partial=true;continue;
      }
      out.files++;bytes+=length;
      const buf=Buffer.alloc(length);let read=0;
      while(read<length){const n=await fd.read(buf,read,length-read,read);if(!n.bytesRead)break;read+=n.bytesRead;}
      const after=await fd.stat();
      if(read!==length||source&&stamp(after)!==source.stamp){out.partial=true;continue;}
      let cursor=0,lines=0;
      const [utc,,hash]=name.split('__');
      while(cursor<length){
        if(++lines%500===0){await pause();if(!o.valid()||Date.now()-started>6000){out.partial=true;break;}}
        const offset=cursor,end=buf.indexOf(10,cursor);
        if(end<0){out.partial=true;break;}
        cursor=end+1;
        let row;try{row=JSON.parse(buf.subarray(offset,end).toString('utf8'));}catch{out.invalid++;continue;}
        if(!source&&row?.type!=='chat')continue;
        const at=typeof row?.at==='string'?Date.parse(row.at):NaN, live=row?.live;
        if(!Number.isSafeInteger(at)||at<=0||new Date(at).toISOString().slice(0,10)!==utc||row.profile!==o.profile||
          typeof live!=='string'||!live||live.length>128||typeof row.text!=='string'||
          o.digest(o.profile+'\0'+live).slice(0,20)!==hash){out.invalid++;continue;}
        const date=o.day(at);if(date<o.since||date>o.until)continue;
        let broadcast,kind,counted=true;
        if(source){
          if(!o.legacy||at>=o.legacy.started){out.invalid++;continue;}
          const trusted=/^\d{8,32}$/.test(live),bound=trusted?o.historicalBound(live):undefined;
          if(bound!==undefined&&at>=bound||!trusted&&o.legacy.earliest!==null&&at>=o.legacy.earliest)continue;
          const name=typeof row.user==='string'?row.user.normalize('NFC').trim().slice(0,128):'';
          if(!name||'hist:'+o.digest(name)!==o.account)continue;
          broadcast=trusted?live:live==='unknown'?'legacy-unknown:'+date:'legacy:'+o.digest(live);
          kind='WSS v1';
        }else{
          if(row.schema!==2||row.guild!==undefined&&row.guild!==o.guild||
            o.identityKey({accountId:row.accountId,name:row.user})!==o.account)continue;
          broadcast=typeof row.broadcast==='string'&&row.broadcast===live?live:'';
          // Guild-less V2 is only attributable if the owned analytics
          // session exists; do not infer a guild for unknown live IDs.
          if(row.guild===undefined&&(o.ambiguous||!broadcast||!o.hasSession(broadcast))){out.partial=true;continue;}
          counted=!!broadcast&&o.hasSession(broadcast);
          if(!['provider','observed'].includes(row.eventIdSource)||typeof row.eventId!=='string'||
            !/^[A-Za-z0-9._:-]{1,160}$/.test(row.eventId)){out.invalid++;continue;}
          kind='WSS v2';
        }
        if(o.broadcast&&broadcast!==o.broadcast)continue;
        if(!source&&row.eventIdSource==='provider'){
          const key=o.digest(JSON.stringify([broadcast,row.eventId]));
          if(seen.has(key)){out.duplicates++;continue;}
          if(seen.size>=200000){out.partial=true;break;}
          seen.add(key);
        }
        if(counted)out.recorded++;else out.unranked++;
        const text=redactProof(row.text);
        if(o.query&&!text.toLocaleLowerCase('pl').includes(o.query.toLocaleLowerCase('pl')))continue;
        const index=out.matched++;
        if(index<o.page*perPage||index>=(o.page+1)*perPage)continue;
        out.rows.push({at,counted,text:text.slice(0,16384),truncated:!!row.truncated||text.length>16384,source:kind,ref:o.digest(name+':'+offset).slice(0,12)});
      }
    }catch{out.partial=true;}finally{await fd?.close();}
  }
  out.partial ||= out.invalid>0||!o.valid();
  out.more=out.matched>(o.page+1)*perPage;
  return out;
}

