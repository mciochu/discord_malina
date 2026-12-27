import test from 'node:test';
import assert from 'node:assert/strict';
import { Client, GatewayIntentBits, ContainerBuilder, MessagePayload, MessageFlags } from 'discord.js';
import { rankingCardPayload, rankingProfilePayload, syncRankingCard, rankingInteractions } from '../src/live/ranking-discord.js';

const guild='123456789012345678',channel='234567890123456789',message='345678901234567890',bot='456789012345678901',actor='567890123456789012',other='678901234567890123';
const key=i=>i.toString(16).padStart(32,'0');
const row=(i)=>({name:'Widz '+i,identity:'account',profileKey:key(i),handle:'viewer'+i,url:'https://www.tiktok.com/@viewer'+i,avatarUrl:'https://p16.tiktokcdn.com/path/avatar.webp',messages:120-i,ranked:120-i,lives:8,likes:12,gifts:2,shares:1,trend:1});
const board={period:'week',metric:'ranked',entries:Array.from({length:10},(_,i)=>row(i+1)),comparable:true};
const profile={...row(1),period:'week',position:1,first:'2026-12-01',last:'2026-12-27',daily:[{day:'2026-12-27',messages:7,ranked:7}]};
const all=c=>[c,...(c.components||[]).flatMap(all),...(c.accessory?all(c.accessory):[])];
const components=p=>p.components.flatMap(all);
const componentBy=(p,matcher)=>components(p).find(matcher);
const textOf=p=>components(p).filter(c=>c.type===10).map(c=>c.content).join('\n');
const nativeMessage=p=>({id:message,channelId:channel,author:{id:bot},flags:{bitfield:MessageFlags.IsComponentsV2},components:p.components,embeds:[],content:'',attachments:new Map()});
function serial(p){
  const c=new Client({intents:[GatewayIntentBits.Guilds]});
  try {return MessagePayload.create({client:c},p).resolveBody().body;} finally {c.destroy();}
}

test('native ranking is valid Discord Components V2, has ten one-line rows in a single container and no generated image',()=>{
  const p=rankingCardPayload(board);
  assert.equal(p.flags,MessageFlags.IsComponentsV2);
  assert.equal(p.embeds,undefined);assert.equal(p.content,undefined);assert.equal(p.files,undefined);
  assert.equal(p.components.length,1);assert.ok(components(p).length<=40);
  assert.ok(textOf(p).length<4000);
  assert.equal(p.components[0].accent_color,0xb52a46);
  const lines=p.components[0].components[1].content.split('\n');
  assert.equal(lines.length,10); assert.match(lines[0],/^🥇  \*\*119\*\*/); assert.match(lines[9],/^10\.  \*\*110\*\*/);
  assert.match(textOf(p),/Ranking widzów TikTok/);assert.match(textOf(p),/Ostatnie 7 dni/);
  assert.match(textOf(p),/\[Widz 10\]\(https:\/\/www.tiktok.com\/@viewer10\)/);
  assert.match(textOf(p),/Każda zarejestrowana wiadomość to jeden punkt/);
  assert.equal(components(p).filter(c=>c.type===11).length,0);
  assert.ok(components(p).filter(c=>c.type===11).every(c=>c.media.url.startsWith('https://p16.tiktokcdn.com/')));
  assert.equal(componentBy(p,c=>c.type===3&&c.custom_id.includes(':viewer:')).options.length,10);
  assert.equal(componentBy(p,c=>c.type===3&&c.custom_id.includes(':metric:')).options.length,5);
  for(const c of p.components)new ContainerBuilder(c).toJSON();
  const body=serial(p);assert.equal(body.flags,32768);assert.equal(body.components.length,1);assert.deepEqual(body.allowed_mentions.parse,[]);
  const edit=serial({...p,content:null,embeds:[],attachments:[]});assert.equal(edit.flags,32768);assert.equal(edit.content,'');assert.deepEqual(edit.embeds,[]);assert.deepEqual(edit.attachments,[]);
});

test('native profile displays verified masked link and trusted avatar, never arbitrary media/URLs',()=>{
  const p=rankingProfilePayload(profile,{session:'private',metric:'ranked'});
  assert.equal(p.flags,32768);assert.match(textOf(p),/\[Widz 1\]\(https:\/\/www.tiktok.com\/@viewer1\)/);
  assert.ok(componentBy(p,c=>c.type===2&&c.style===5&&c.url===profile.url));
  assert.ok(componentBy(p,c=>c.type===11));assert.equal(p.components.length,1);
  assert.match(textOf(p),/119\*\* wiadomości/);assert.match(textOf(p),/27\.12\.2026/);
  for(const c of p.components)new ContainerBuilder(c).toJSON();
  const unsafe=rankingProfilePayload({...profile,identity:'nickname',avatarUrl:'https://evil.example/x.png',url:'https://evil.example',name:'@everyone [x](https://bad.example)'},{session:'private'});
  assert.equal(componentBy(unsafe,c=>c.type===11),undefined);assert.equal(componentBy(unsafe,c=>c.type===2&&c.style===5),undefined);
  assert.doesNotMatch(textOf(unsafe),/@everyone|https:\/\/evil/);assert.match(textOf(unsafe),/niezweryfikowany nick/);
  const external=rankingCardPayload({...board,entries:[{...row(1),avatarUrl:'https://tiktokcdn.com.evil.example/a',url:'https://evil.example'}]});
  assert.equal(componentBy(external,c=>c.type===11),undefined);assert.ok(componentBy(external,c=>c.type===3&&c.custom_id.includes(':viewer:')));
  assert.doesNotMatch(textOf(external),/https:\/\/evil/);
});

test('existing owned legacy ranking is converted in place, API-added IDs do not trigger repeated edits',async()=>{
  let edits=0,sends=0,acks=[];
  const g={id:guild,members:{me:{}}},client={user:{id:bot}};
  const current={id:message,channelId:channel,author:{id:bot},flags:{bitfield:0},content:'legacy',components:[],embeds:[{title:'Malina • Ranking widzów TikTok',footer:{text:'Malina LIVE · TOP 10 • stara wersja'}}],attachments:new Map()};
  let seq=0;
  function serverIds(c){return {...c,id:++seq,...(c.components?{components:c.components.map(serverIds)}:{}),...(c.accessory?{accessory:serverIds(c.accessory)}:{}),...(c.type===11?{media:{...c.media,proxy_url:'https://media.discordapp.net/proxy',width:100,height:100}}:{})};}
  current.edit=async p=>{edits++;assert.equal(p.flags&32768,32768);assert.equal(p.content,null);assert.deepEqual(p.embeds,[]);assert.deepEqual(p.attachments,[]);
    Object.assign(current,{flags:{bitfield:p.flags},content:'',embeds:[],components:p.components.map(serverIds)});};
  const ch={id:channel,type:0,guild:g,permissionsFor:()=>({has:()=>true}),messages:{fetch:async()=>current},send:async()=>{sends++;throw Error('must never send');}};
  g.channels={fetch:async()=>ch};
  const call=async (_,b)=>b.action==='poll'?{channel,message,token:'token',board}:(acks.push(b.action),{});
  await syncRankingCard(g,client,call);assert.equal(edits,1);assert.equal(sends,0);assert.equal(acks.at(-1),'ack');
  await syncRankingCard(g,client,call);assert.equal(edits,1);assert.equal(acks.at(-1),'ack');
  current.components[0].accent_color=1;await syncRankingCard(g,client,call);assert.equal(edits,2);

  current.components=[{type:17,accent_color:0xb52a46,components:[{type:10,content:'-# Malina LIVE · TOP 10\n# Ranking widzów TikTok\nold header'}]},{type:17,components:[{type:10,content:'old row'}]}];
  await syncRankingCard(g,client,call);assert.equal(edits,3);assert.equal(sends,0);assert.equal(current.components.length,1);
  await syncRankingCard(g,client,call);assert.equal(edits,3);
  current.components[0].components[0].content='another card';await syncRankingCard(g,client,call);assert.equal(edits,3);assert.equal(sends,0);assert.equal(acks.at(-1),'fail');
});

function interaction(customId,msg,{user=actor,values=null}={}){
  const events=[];
  return {events,customId,message:msg,applicationId:bot,guildId:guild,channelId:channel,user:{id:user},inCachedGuild:()=>true,
    isButton:()=>values===null,isStringSelectMenu:()=>values!==null,values,
    deferReply:async function(p){this.deferred=true;events.push(['deferReply',p]);},
    deferUpdate:async function(){this.deferred=true;events.push(['deferUpdate']);},
    reply:async function(p){this.replied=true;events.push(['reply',p]);},
    editReply:async function(p){events.push(['editReply',p]);},
    update:async()=>{throw Error('never edit public message through interaction');}
  };
}
test('public controls open private native ranking/profile, private period buttons retain original card scope',async()=>{
  const calls=[];let now=Date.now();
  const ui=rankingInteractions({user:{id:bot}},async(g,b)=>{
    calls.push({g,...b});
    return b.op==='ranking-view'?{board:{...board,metric:b.metric,period:b.period}}:{profile:{...profile,profileKey:b.key,period:b.period}};
  },guild,{now:()=>now});
  const publicPayload=rankingCardPayload(board), publicMsg=nativeMessage(publicPayload);
  const start=interaction('mlrank:u:view:day:ranked',publicMsg);
  assert.equal(await ui.interaction(start),true);assert.deepEqual(start.events[0],['deferReply',{flags:64}]);
  const privateBoard=start.events[1][1];assert.equal(privateBoard.flags,32768);assert.equal(calls[0].message,message);assert.equal(calls[0].channel,channel);
  const privateMsg={...nativeMessage(privateBoard),id:'789012345678901234'};
  const viewer=componentBy(privateBoard,c=>c.type===3&&c.custom_id.includes(':viewer:'));
  const forged=interaction(viewer.custom_id,privateMsg,{values:[key(99)]});await ui.interaction(forged);assert.equal(calls.length,1);assert.equal(forged.events[0][0],'reply');
  const outsider=interaction(viewer.custom_id,privateMsg,{user:other,values:[key(1)]});await ui.interaction(outsider);assert.equal(calls.length,1);assert.equal(outsider.events[0][1].flags,32768|64);
  const open=interaction(viewer.custom_id,privateMsg,{values:[key(1)]});await ui.interaction(open);assert.equal(open.events[0][0],'deferUpdate');
  const privateProfile=open.events[1][1];assert.match(textOf(privateProfile),/PROFIL WIDZA/);assert.equal(calls[1].key,key(1));assert.equal(calls[1].message,message);
  const month=componentBy(privateProfile,c=>c.type===2&&c.custom_id?.endsWith(':profile:month'));
  const profileMsg={...nativeMessage(privateProfile),id:privateMsg.id};
  const change=interaction(month.custom_id,profileMsg);await ui.interaction(change);assert.equal(calls[2].period,'month');assert.equal(calls[2].key,key(1));assert.equal(calls[2].message,message);
  now+=11*60000;const stale=interaction(month.custom_id,profileMsg);await ui.interaction(stale);assert.equal(calls.length,3);assert.equal(stale.events[0][0],'reply');
  ui.close();
});

