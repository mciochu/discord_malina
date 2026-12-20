import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from '../src/store.js';
import {enka,genshinLocal,activeCodes,validUid} from '../src/genshin.js';
import {openStream,closeStream,startPoll,applyFeed,studioView} from '../src/stream-studio.js';
import {action as genshinAdmin} from '../src/modules/genshin.js';
const g='123456789012345678',other='234567890123456789',u='345678901234567890',v='456789012345678901';
const fixture=t=>{const s=openStore(':memory:');t.after(()=>s.close());return s;};
test('Enka validates UID and caches only public fields, calculates stats correctly',async()=>{
  let calls=0;
  const fetcher=async url=>{
    calls++;assert.equal(url,'https://enka.network/api/uid/612345678');
    return {ok:true,json:async()=>({ttl:120,playerInfo:{nickname:'Player',level:60,worldLevel:9,signature:'not retained'},avatarInfoList:[{avatarId:10000001,propMap:{4001:{val:'90'}},fightPropMap:{20:0.755,22:1.923,23:1.24,2001:2000,28:100}}]})};
  };
  const x=await enka('612345678',{fetcher});assert.equal(x.ar,60);assert.equal(x.showcase[0].crit,75.5);assert.equal(x.showcase[0].damage,192.3);assert.equal(x.signature,undefined);
  await enka('612345678',{fetcher});assert.equal(calls,1);
  assert.equal(validUid('https://evil.example/'),false);
  await assert.rejects(enka('bad',{fetcher}),{status:400});assert.equal(calls,1);
});
test('UID registration, queue, quiz and deletion isolated by guild and user',t=>{
  const s=fixture(t),now=Date.now();
  assert.throws(()=>genshinLocal(s,g,u,'kolejka','test',now));
  genshinLocal(s,g,u,'uid','612345678',now);
  genshinLocal(s,g,u,'kolejka','Build review',now);
  assert.equal(s.get(g,'genshin-queue',u).uid,'612345678');
  assert.match(genshinLocal(s,g,v,'kolejka','',now),/Build review/);
  assert.doesNotMatch(genshinLocal(s,g,v,'kolejka','',now),/612345678/);
  assert.match(genshinLocal(s,other,v,'kolejka','',now),/Brak/);
  genshinLocal(s,g,u,'odpowiedz','1',now);
  assert.match(genshinLocal(s,g,u,'odpowiedz','2',now),/już/);
  genshinLocal(s,g,u,'usun','',now);assert.equal(s.get(g,'genshin-users',u),null);assert.equal(s.get(g,'genshin-queue',u),null);
});
test('team draw is unique and resin calculator validated',t=>{
  const s=fixture(t);assert.equal(genshinLocal(s,g,u,'druzyna','A,B,C,D,E',0,()=>0),'Wylosowana drużyna: A • B • C • D');
  assert.match(genshinLocal(s,g,u,'resin','0'),/26 h 40 min/);
  assert.throws(()=>genshinLocal(s,g,u,'resin','201'));
});
test('codes require official source, expiration and guild scoping',async t=>{
  const s=fixture(t),ctx={guild:{id:g},store:s};
  const input={action:'code-add',code:'TESTCODE',reward:'Test only',source:'https://genshin.hoyoverse.com/en/news/',expires:Date.now()+10000};
  await assert.rejects(genshinAdmin({...ctx,input:{...input,source:'https://genshin.hoyoverse.com.evil.example/'}}),{status:400});
  await genshinAdmin({...ctx,input});assert.equal(activeCodes(s,g).length,1);assert.equal(activeCodes(s,other).length,0);
  assert.equal(activeCodes(s,g,input.expires).length,0);
});
test('stream feed is idempotent and only current poll can accept one vote per pseudonym',t=>{
  const s=fixture(t),session=openStream(s,g,1000),poll=startPoll(s,g,'Which boss?',['A','B']);
  const key='a'.repeat(64),batch={session:session.id,seq:1,comments:2,likes:10,viewers:8,votes:[{key,choice:1,poll}]};
  applyFeed(s,g,batch,2000);applyFeed(s,g,batch,2000);
  let current=studioView(s,g);assert.equal(current.comments,2);assert.equal(current.likes,10);assert.deepEqual(current.poll.counts,[1,0]);assert.equal(current.poll.voters,undefined);
  applyFeed(s,g,{...batch,seq:2,viewers:3,votes:[{key,choice:2,poll}]});
  current=studioView(s,g);assert.deepEqual(current.poll.counts,[0,1]);assert.equal(current.peak,8);
  assert.throws(()=>applyFeed(s,g,{...batch,seq:4}),{status:409});
  assert.throws(()=>applyFeed(s,other,batch),{status:409});
  closeStream(s,g);assert.equal(s.get(g,'stream-studio','session').poll.voters,undefined);
  assert.throws(()=>applyFeed(s,g,{...batch,seq:3}),{status:409});
});
test('malformed batches cannot retain raw chat or fake vote fields',t=>{
  const s=fixture(t),session=openStream(s,g);
  const batch={session:session.id,seq:1,comments:0,likes:0,viewers:null,votes:[]};
  assert.throws(()=>applyFeed(s,g,{...batch,comment:'private'}),{status:400});
  assert.throws(()=>applyFeed(s,g,{...batch,likes:-1}),{status:400});
  assert.equal(studioView(s,g).seq,0);
});
test('Discord votes use their own namespace and can be changed without double counting',async t=>{
  const {discordVote}=await import('../src/stream-studio.js');
  const s=fixture(t),session=openStream(s,g),poll=startPoll(s,g,'Which?',['A','B']);
  discordVote(s,g,u,1);discordVote(s,g,u,2);discordVote(s,g,v,1);
  applyFeed(s,g,{session:session.id,seq:1,comments:1,likes:0,viewers:1,votes:[{key:'a'.repeat(64),choice:2,poll}]});
  assert.deepEqual(studioView(s,g).poll.counts,[1,2]);
  assert.throws(()=>discordVote(s,g,u,3),{status:400});
  assert.throws(()=>startPoll(s,g,'Other?',['A','B']),{status:409});
});
