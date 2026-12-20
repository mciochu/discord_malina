import {votePack,retryMs} from '../web/lab.js';
let attempt=0,sendFailures=0,nextSend=0;
// Runs on the streamer's PC with Node 22+ and TikFinity Desktop.
// No raw chat text, TikTok credentials or account IDs are transmitted.
import {createHmac} from 'node:crypto';
const origin=process.env.MALINA_PANEL_ORIGIN,key=process.env.MALINA_STREAM_KEY;
if(!origin||new URL(origin).protocol!=='https:'||new URL(origin).origin!==origin||!key||key.length<32)throw Error('Configure MALINA_PANEL_ORIGIN and MALINA_STREAM_KEY');
let state=null,batch=null,comments=0,likes=0,viewers=null,votes=new Map(),busy=false,connected=false,lastEvent=0,room=null;
const call=async body=>{
  const r=await fetch(origin+'/api/stream-relay',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(body),signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!r.ok)throw Error('Relay HTTP '+r.status);return r.json();
};
async function flush(){
  if(busy||Date.now()<nextSend)return;busy=true;
  try{
    if(!batch){
      let next=await call({action:'state'});
      if(next.autoLive&&connected&&lastEvent&&Date.now()-lastEvent<=30000){await call({action:'signal',room});next=await call({action:'state'});}
      if(next.session!==state?.session){comments=0;likes=0;viewers=null;votes.clear();}
      if(next.poll!==state?.poll)votes.clear();
      state=next;
      if(!state.session||!connected)return;
      batch={session:state.session,seq:state.seq+1,comments,likes,viewers,votes:votePack(votes)};
      comments=0;likes=0;viewers=null;
    }
    await call(batch);batch=null;sendFailures=0;nextSend=0;
  }catch(e){nextSend=Date.now()+retryMs(sendFailures++);if(String(e.message).includes('409')){batch=null;state=null;}console.warn("Relay request not confirmed");}
  finally{busy=false;}
}
function connect(){
  const ws=new WebSocket('ws://127.0.0.1:21213/');
  ws.addEventListener('open',()=>{connected=true;console.log('TikFinity connected');});
  ws.addEventListener('message',e=>{
    if(typeof e.data!=='string'||e.data.length>100000)return;
    try{
      const {event,data:d}=JSON.parse(e.data);if(!d)return;
      if(['chat','gift','share','follow','like','roomUser','subscribe'].includes(event)){attempt=0;lastEvent=Date.now();const value=String(d.roomId||'');if(/^[1-9]\d{8,24}$/.test(value))room=value;}
      if(!state?.session)return;
      if(event==='chat'){
        comments=Math.min(5000,comments+1);
        const match=/^!glos\s+([1-5])\s*$/i.exec(d.comment||'');
        const user=d.userId??d.uniqueId??d.user?.userId;
        if(match&&user&&state.poll){
          const hash=createHmac('sha256',key).update(state.session+':'+String(user)).digest('hex');
          if(votes.has(hash)||votes.size<5000)votes.set(hash,{key:hash,choice:Number(match[1]),poll:state.poll});
        }
      }else if(event==='like'){
        const n=Number(d.likeCount);if(Number.isInteger(n)&&n>=0)likes=Math.min(100000,likes+n);
      }else if(event==='roomUser'){
        const n=Number(d.viewerCount);if(Number.isInteger(n)&&n>=0&&n<=10000000)viewers=n;
      }
    }catch{}
  });
  ws.addEventListener('error',()=>ws.close());
  ws.addEventListener('close',()=>{connected=false;lastEvent=0;room=null;setTimeout(connect,retryMs(attempt++));});
}
connect();setInterval(flush,15000);await flush();
