import test from 'node:test';
import assert from 'node:assert/strict';
import { Client, GatewayIntentBits, ContainerBuilder, MessagePayload, MessageFlags } from 'discord.js';
import { DatabaseSync } from 'node:sqlite';
import { analytics } from '../src/live/analytics.js';
import { rankingCardPayload, rankingProfilePayload, syncRankingCard, rankingInteractions } from '../src/live/ranking-discord.js';

const guild='123456789012345678',channel='234567890123456789',message='345678901234567890',bot='456789012345678901',actor='567890123456789012',other='678901234567890123';
const key=i=>i.toString(16).padStart(32,'0');
const row=(i)=>({name:'Widz '+i,identity:'account',profileKey:key(i),handle:'viewer'+i,url:'https://www.tiktok.com/@viewer'+i,avatarUrl:'https://p16.tiktokcdn.com/path/avatar.webp',messages:120-i,ranked:120-i,lives:8,likes:12,gifts:2,shares:1,trend:1});
const board={available:true,period:'week',metric:'ranked',entries:Array.from({length:10},(_,i)=>row(i+1)),comparable:true};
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


test('recording states serialize as one compact native card, with honest empty/unavailable results',()=>{
  const withHealth=(state,extra={})=>({...board,available:true,recordingHealth:{state,lastCommit:1,pending:0,observedGap:false,...extra}});
  const healthy=rankingCardPayload(withHealth('recording'));
  const unknown=rankingCardPayload(withHealth('unknown'));
  const gap=rankingCardPayload(withHealth('incomplete',{observedGap:true}));
  const knownGap=rankingCardPayload(withHealth('unknown',{observedGap:true}));
  assert.doesNotMatch(textOf(healthy),/Stan zapisu|Zapis rankingu niepełny/);
  assert.match(textOf(unknown),/Stan zapisu rankingu nieznany/);
  assert.match(textOf(gap),/Zapis rankingu niepełny/);
  assert.match(textOf(knownGap),/Zapis rankingu niepełny/);
  assert.deepEqual(gap,rankingCardPayload(withHealth('incomplete',{observedGap:true,lastCommit:999999,pending:6})));
  for(const p of [healthy,unknown,gap,knownGap]){
    assert.equal(p.components.length,1);
    assert.equal(p.components[0].components[1].content.split('\n').length,10);
    assert.equal(componentBy(p,c=>c.type===3&&c.custom_id.includes(':viewer:')).options.length,10);
    assert.equal(components(p).filter(c=>c.type===11).length,0);
    for(const c of p.components)new ContainerBuilder(c).toJSON();
    assert.deepEqual(serial(p).allowed_mentions.parse,[]);
  }
  const empty=rankingCardPayload({...withHealth('recording'),entries:[]});
  const emptyGap=rankingCardPayload({...withHealth('incomplete'),entries:[]});
  assert.match(textOf(empty),/Brak zarejestrowanej aktywności/);
  assert.match(textOf(emptyGap),/Brak wyników w dostępnym zapisie/);
  const unavailable=rankingCardPayload({...withHealth('unavailable'),available:false});
  assert.match(textOf(unavailable),/Nie udało się odczytać rankingu/);
  assert.match(textOf(unavailable),/Dane rankingu niedostępne/);
  assert.doesNotMatch(textOf(unavailable),/Widz 1|119|Brak zarejestrowanej aktywności/);
  assert.equal(componentBy(unavailable,c=>c.type===3&&c.custom_id.includes(':viewer:')),undefined);
  assert.equal(serial(unavailable).components.length,1);
  for(const c of unavailable.components)new ContainerBuilder(c).toJSON();
  const privateGap=rankingProfilePayload({...profile,recordingHealth:{state:'incomplete',observedGap:true}},{session:'private'});
  assert.match(textOf(privateGap),/Zapis rankingu niepełny/);
  assert.ok(componentBy(privateGap,c=>c.type===11));
  assert.equal(serial(privateGap).components.length,1);
});

test('public synchronization does not touch Discord if an unavailable board arrives, even with a claimed job',async()=>{
  let operations=0;
  const g={id:guild,channels:{fetch:async()=>{operations++;throw Error('must not fetch');}}};
  for(const job of [{channel,message,token:'claimed',board:{...board,available:false}},{channel,message:'',token:'claimed',board:{...board,recordingHealth:{state:'unavailable'}}},{channel,message:'',token:'claimed',board:{...board,available:undefined}}]){
    await syncRankingCard(g,{user:{id:bot}},async(_,b)=>{if(b.action!=='poll'){operations++;throw Error('must not ack or fail');}return job;});
  }
  assert.equal(operations,0);
});

test('real analytics claim and SQL failure: outage never publishes or edits; recovered gap updates same card once',async t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  let now=Date.parse('2026-12-27T20:00:00Z'), sends=0, edits=0, fetches=0, current;
  const a=analytics(db,()=>now,()=>{}), streamer='fixture', live='broadcast-A';
  const cfg={channel,period:'week',metric:'ranked'};
  const e=id=>({type:'chat',eventId:'observed:'+id,eventIdSource:'observed',accountId:'123',name:'Synthetic',text:'identical',at:now,delay:0,mod:false});
  a.connect(guild,streamer,live);a.ingest(guild,streamer,live,e(1));
  const g={id:guild,members:{me:{}}},client={user:{id:bot}};
  const ch={id:channel,type:0,guild:g,permissionsFor:()=>({has:()=>true}),messages:{fetch:async()=>{fetches++;return current;}},send:async p=>{
    sends++;current=nativeMessage(p);current.edit=async wanted=>{edits++;current.components=wanted.components;};return current;
  }};
  g.channels={fetch:async()=>ch};
  const call=async(guildId,b)=>{try{return a.cardWork(guildId,streamer,b);}catch{return {error:'busy'};}};
  a.cardAction(guild,streamer,'board-publish',{revision:0,card:cfg},[{id:channel}]);
  await syncRankingCard(g,client,call);
  assert.equal(sends,1);assert.equal(edits,0);assert.equal(a.cardView(guild).message,message);
  const original=current.components, key=a.board(guild,streamer).entries[0].profileKey, params={channel,message,period:'week',metric:'ranked',key};
  assert.equal(a.cardRead(guild,streamer,params,'profile').profile.recordingHealth.state,'recording');
  // Fail the next batch; DB still has old rows, but those are not a fresh successful board.
  db.exec("CREATE TRIGGER fixture_fail BEFORE INSERT ON tt_daily BEGIN SELECT RAISE(ABORT,'fixture'); END");
  now+=60001;a.ingest(guild,streamer,live,e(2));
  await syncRankingCard(g,client,call);
  assert.equal(sends,1);assert.equal(edits,0);assert.equal(fetches,0);assert.deepEqual(current.components,original);
  assert.equal(a.cardView(guild).status,'active');assert.equal(a.cardView(guild).message,message);
  assert.deepEqual(a.cardRead(guild,streamer,params,'view'),{error:'data-unavailable'});
  assert.deepEqual(a.cardRead(guild,streamer,params,'profile'),{error:'data-unavailable'});
  assert.deepEqual(a.cardRead(guild,streamer,{...params,channel:other},'view'),{error:'unavailable'});
  assert.deepEqual(a.cardWork(other,streamer,{action:'poll'}),{idle:true});
  // A new card in another guild (already configured) also cannot publish in backoff.
  assert.throws(()=>a.cardAction(other,streamer,'board-publish',{revision:0,card:cfg},[{id:channel}]));
  db.exec('DROP TRIGGER fixture_fail');now+=61000;a.ingest(guild,streamer,live,e(3));
  assert.equal(a.board(guild,streamer).entries[0].messages,2);
  await syncRankingCard(g,client,call);
  assert.equal(sends,1);assert.equal(edits,1);assert.match(textOf(current),/Zapis rankingu niepełny/);
  assert.equal(a.cardRead(guild,streamer,params,'profile').profile.recordingHealth.state,'incomplete');
  assert.match(textOf(rankingCardPayload(a.cardRead(guild,streamer,params,'view').board)),/Zapis rankingu niepełny/);
  now+=61000;await syncRankingCard(g,client,call);assert.equal(edits,1);
  // A failed claim is not permission to read/edit/send anything.
  db.exec("CREATE TRIGGER fixture_claim BEFORE INSERT ON tt_rank_cards BEGIN SELECT RAISE(ABORT,'claim'); END");
  now+=61000;const before=fetches;await syncRankingCard(g,client,call);assert.equal(fetches,before);
  assert.equal(sends,1);assert.equal(edits,1);
  db.exec('DROP TRIGGER fixture_claim');a.close();
});

test('authorized private interaction distinguishes unavailable data from an expired or foreign card',async()=>{
  const publicMsg=nativeMessage(rankingCardPayload(board));
  for(const error of ['data-unavailable','unavailable','busy']){
    const ui=rankingInteractions({user:{id:bot}},async()=>({error}),guild);
    const i=interaction('mlrank:u:view:day:ranked',publicMsg);
    await ui.interaction(i);
    assert.equal(i.events[0][0],'deferReply');assert.equal(i.events[0][1].flags,64);
    assert.match(textOf(i.events[1][1]),error==='unavailable'?/widok już wygasł/:/Dane rankingu są chwilowo niedostępne/);
    ui.close();
  }
});
