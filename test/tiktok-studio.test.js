import test from 'node:test';
import assert from 'node:assert/strict';
import { store } from '../src/live/store.js';
import { chartSeries,duration } from '../web/tiktok-studio.js';

test('production analytics aggregates all recorded chats independent of TOP 10 and metric',()=>{
  let now=Date.parse('2026-03-29T22:15:00Z'); // 30 Mar Warsaw after DST
  const db=store(':memory:',()=>now),g='123456789012345678',p='streamer';
  const chat=(b,id,account,name,at=now)=>db.analytics.ingest(g,p,b,{type:'chat',eventId:id,accountId:account,name,at});
  try{
    // At 22:15Z the date is already the 30th in Warsaw.
    db.analytics.connect(g,p,'current');
    db.analytics.observe(g,p,'current',12);
    for(let i=1;i<=12;i++)chat('current','id'+i,String(i),'viewer'+i);
    chat('current','repeat','1','viewer1');
    chat('current','missing','','');
    chat('current','missing','',''); // technical duplicate only
    db.analytics.end(g,p,'current');
    db.analytics.connect(g,'other','unrelated');
    db.analytics.ingest(g,'other','unrelated',{type:'chat',eventId:'other',accountId:'55',name:'other',at:now});
    const day=db.analytics.view(g,p,'day');
    assert.equal(day.since,'2026-03-30');
    assert.equal(day.studio.messages,14);
    assert.equal(day.studio.activeViewers,12);
    assert.equal(day.studio.peak,12);
    assert.deepEqual(day.studio.daily.map(d=>({...d})),[{day:'2026-03-30',messages:14}]);
    assert.equal(db.analytics.board(g,p,'day','ranked').entries.length,10);
    assert.equal(db.analytics.view(g,'other','day').studio.messages,1);
    assert.equal(db.analytics.view('234567890123456789',p,'day').studio.messages,0);
    assert.equal(db.analytics.view(g,'other','day').studio.peak,null);
    assert.match(day.sessions[0].sessionKey,/^[a-f0-9]{32}$/);
    assert.equal('broadcast' in day.sessions[0],false);
    assert.deepEqual(chartSeries(day,'messages').map(v=>v.value),[14]);
    assert.deepEqual(chartSeries(day,'peak').map(v=>v.value),[12]);
    now+=86400000;
    db.analytics.connect(g,p,'next');
    chat('next','different','1','viewer1');
    assert.equal(db.analytics.view(g,p,'day').studio.messages,1);
    assert.equal(db.analytics.view(g,p,'day').studio.peak,null);
    const week=db.analytics.view(g,p,'week');
    assert.equal(week.studio.messages,15);
    assert.equal(week.studio.activeViewers,12);
    assert.deepEqual(chartSeries(week,'cumulative').map(v=>v.value),[14,15]);
  }finally{db.analytics.close();db.close();}
});
test('chart and duration preserve unknown readings and absent samples',()=>{
  const base={available:true,since:'2026-01-02',studio:{until:'2026-01-03',daily:[{day:'2026-01-02',messages:3}]},sessions:[
    {started:Date.parse('2026-01-01'),day:'2026-01-01',peak:30,sessionKey:'old'},
    {started:Date.parse('2026-01-02'),day:'2026-01-02',peak:0,sessionKey:'unknown'},
    {started:Date.parse('2026-01-03'),day:'2026-01-03',peak:7,sessionKey:'observed'}]};
  assert.deepEqual(chartSeries(base,'peak').map(p=>p.value),[7]);
  assert.deepEqual(chartSeries(base,'messages').map(p=>p.value),[3]);
  assert.deepEqual(chartSeries({...base,available:false},'peak'),[]);
  assert.equal(duration({started:100,ended:null}),null);
  assert.equal(duration({started:100,ended:99}),null);
  assert.equal(duration({started:100,ended:60100}),1);
});
