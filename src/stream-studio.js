import {randomUUID,createHash} from 'node:crypto';
import {ApplicationCommandOptionType as O,MessageFlags} from 'discord.js';
import {Expiring} from './policy.js';
import {exact,requireThat} from './policy.js';
export const streamState=(store,g)=>store.get(g,'stream-studio','session')||null;
export function openStream(store,g,now=Date.now()){
  requireThat(!streamState(store,g)?.active,409);
  return store.put(g,'stream-studio','session',{id:randomUUID(),active:true,started:now,ended:null,comments:0,likes:0,viewers:null,peak:0,lastFeed:null,seq:0,poll:null,markers:[]});
}
export function closeStream(store,g,now=Date.now()){
  const s=streamState(store,g);requireThat(s?.active,409);s.active=false;s.ended=now;
  if(s.poll){s.poll.active=false;delete s.poll.voters;}
  const older=store.list(g,'stream-history',100);
  if(older.length>=100)store.remove(g,'stream-history',older.at(-1).key);
  store.put(g,'stream-history',s.id,s,100);return store.put(g,'stream-studio','session',s);
}
export function studioView(store,g){
  const s=streamState(store,g);if(!s)return null;
  const {poll,...data}=s;
  const signal=store.get(g,'stream-studio','signal');
  data.status=!s.active?'offline':signal?.lastEventAt>=s.started&&Date.now()-signal.lastEventAt<60000?'online':'unknown';
  if(!poll)return {...data,poll:null};
  const {voters,...p}=poll;
  return {...data,poll:p};
}
export function startPoll(store,g,question,options){
  requireThat(typeof question==='string'&&question.trim()&&question.length<=100&&Array.isArray(options)&&options.length>=2&&options.length<=5&&options.every(x=>typeof x==='string'&&x.trim()&&x.length<=40));
  const s=streamState(store,g);requireThat(s?.active,409);
  requireThat(!s.poll?.active,409);
  s.poll={id:randomUUID(),question:question.trim(),options:options.map(x=>x.trim()),active:true,counts:options.map(()=>0),voters:{}};
  store.put(g,'stream-studio','session',s);return s.poll.id;
}
export function applyFeed(store,g,input,now=Date.now()){
  exact(input,['session','seq','comments','likes','viewers','votes']);
  const s=streamState(store,g);requireThat(s?.active&&input.session===s.id,409);
  requireThat(Number.isSafeInteger(input.seq)&&input.seq>=1&&Number.isInteger(input.comments)&&input.comments>=0&&input.comments<=5000&&Number.isInteger(input.likes)&&input.likes>=0&&input.likes<=100000&& (input.viewers===null||Number.isInteger(input.viewers)&&input.viewers>=0&&input.viewers<=10000000)&&Array.isArray(input.votes)&&input.votes.length<=200);
  for(const v of input.votes){exact(v,['key','choice','poll']);requireThat(typeof v.key==='string'&&/^[a-f0-9]{64}$/.test(v.key)&&Number.isInteger(v.choice)&&v.choice>=1&&v.choice<=5&&typeof v.poll==='string'&&v.poll.length<=40);}
  if(input.seq<=s.seq)return {ok:true,duplicate:true};
  requireThat(input.seq===s.seq+1,409);
  s.seq=input.seq;s.comments+=input.comments;s.likes+=input.likes;s.lastFeed=now;
  if(input.viewers!==null){s.viewers=input.viewers;s.peak=Math.max(s.peak,input.viewers);}
  const series=s.series??[];
  if(!series.length||now-series.at(-1).at>=60000)s.series=[...series.slice(-179),{at:now,viewers:s.viewers,likes:s.likes,comments:s.comments}];
  for(const v of input.votes)recordVote(s,'tiktok:'+v.key,v.choice,v.poll);
  store.put(g,'stream-studio','session',s);
  return {ok:true};
}

function recordVote(s,key,choice,poll){
  const p=s.poll;if(!p?.active||p.id!==poll||choice>p.options.length||choice<1)return false;
  const old=p.voters[key];if(old===choice)return true;
  if(!old&&Object.keys(p.voters).length>=5000)return false;
  if(old)p.counts[old-1]--;p.voters[key]=choice;p.counts[choice-1]++;
  return true;
}
export function discordVote(store,g,user,choice){
  const s=streamState(store,g);requireThat(s?.active&&s.poll?.active&&Number.isInteger(choice),409);
  const key='discord:'+createHash('sha256').update(s.poll.id+':'+user).digest('hex');
  requireThat(recordVote(s,key,choice,s.poll.id),400);
  store.put(g,'stream-studio','session',s);
  return studioView(store,g).poll;
}
const command={name:'stream',description:'Malina • głosowania widzów',options:[
  {type:O.String,name:'akcja',description:'Pokaż głosowanie lub oddaj głos',required:true,choices:['ankieta','glos'].map(value=>({name:value,value}))},
  {type:O.Integer,name:'numer',description:'Numer odpowiedzi',minValue:1,maxValue:5}
]};
const registered=new Set(),limits=new Expiring(10000);
export async function registerStream(g,commands){
  const old=commands.find(c=>c.name===command.name);
  if(!old){const c=await g.commands.create(command);registered.add(c.id);}
  else if(old.description===command.description)registered.add(old.id);
}
export async function handleStream(i,host,store){
  if(!registered.has(i.commandId))return;
  try{
    limits.hit(i.guildId+':'+i.user.id,8);
    requireThat(host.configured(i.guildId).some(m=>m.id==='stream-studio'&&m.enabled),403);
    const action=i.options.getString('akcja',true);
    let p=studioView(store,i.guildId)?.poll;
    if(action==='glos')p=discordVote(store,i.guildId,i.user.id,i.options.getInteger('numer'));
    const content=p?(action==='glos'?'Zapisano głos.\n':'')+p.question+'\n'+p.options.map((x,j)=>(j+1)+'. '+x+' — '+p.counts[j]).join('\n'):'Nie ma aktywnego głosowania.';
    await i.reply({content,flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}});
  }catch{await i.reply({content:'Brak aktywnego głosowania lub nieprawidłowa odpowiedź.',flags:MessageFlags.Ephemeral}).catch(()=>{});}
}
