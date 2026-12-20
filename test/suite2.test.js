import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PermissionsBitField,PermissionFlagsBits as P} from 'discord.js';
import {openStore} from '../src/store.js';
import {play} from '../src/community.js';
import {exportBackup,restoreBackup,encryptBackup,decryptBackup} from '../src/backup-export.js';
import {weeklyKey,riskIncreased,runRules} from '../src/rules-engine.js';
import {action as bulk} from '../src/modules/bulk.js';
import {action as templates} from '../src/modules/templates.js';
import {action as servertools} from '../src/modules/servertools.js';
import {action as announcements} from '../src/modules/announcements.js';
import {action as rules} from '../src/modules/rules.js';
const g='123456789012345678',other='234567890123456789',actor='345678901234567890',target='456789012345678901',rid='567890123456789012',channel='678901234567890123';
function fixture(t){const s=openStore(':memory:');t.after(()=>s.close());return s;}
test('encrypted backup authenticates content, verifies SQLite, refuses overwrite',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'malina-backup-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const s=openStore(join(dir,'db.sqlite'));s.toggle(g,actor,'inventory',false);
  const source=await s.snapshot(join(dir,'snapshots'));s.close();
  const key=join(dir,'key');writeFileSync(key,Buffer.alloc(32,7),{mode:0o600});
  const destination=join(dir,'external');mkdirSync(destination);
  await assert.rejects(exportBackup(source,destination,key),/same filesystem/);
  const exported=await exportBackup(source,destination,key,{requireSeparateDevice:false});
  assert.notDeepEqual(readFileSync(exported),readFileSync(source));
  const output=join(dir,'restored.sqlite');await restoreBackup(exported,output,key);
  const restored=openStore(output);assert.equal(restored.settings(g).inventory,false);restored.close();
  await assert.rejects(restoreBackup(exported,output,key),{code:'EEXIST'});
  const data=encryptBackup(Buffer.from('hello'),Buffer.alloc(32,7));data[data.length-1]^=1;
  assert.throws(()=>decryptBackup(data,Buffer.alloc(32,7)));
});
test('weekly rules respect timezone and dangerous role permission changes',()=>{
  const rule={timezone:'Europe/Warsaw',day:5,hour:20,minute:0};
  assert.equal(weeklyKey(rule,Date.parse('2026-12-18T19:00:00Z')),'2026-12-18');
  assert.equal(weeklyKey(rule,Date.parse('2026-12-18T20:00:00Z')),null);
  const before={permissions:new PermissionsBitField(P.ViewChannel)},after={permissions:new PermissionsBitField(P.ManageRoles)};
  assert.equal(riskIncreased(before,after),true);assert.equal(riskIncreased(after,before),false);
});
test('rule execution sends once, with live permissions and no pings',async t=>{
  const s=fixture(t),sent=[];
  const m={user:{bot:false},permissions:{has:()=>true}};
  const c={id:channel,guildId:g,type:0,permissionsFor:()=>({has:()=>true}),send:async x=>sent.push(x)};
  const guild={id:g,available:true,members:{fetch:async()=>m,fetchMe:async()=>m},channels:{fetch:async()=>c}};
  const client={guilds:{cache:new Map([[g,guild]])}},host={configured:()=>[{id:'rules',enabled:true}]};
  const r={action:'create',name:'test',trigger:'role-risk',day:0,hour:0,minute:0,timezone:'UTC',channel,content:'@everyone {detail}'};
  await rules({guild,input:r,actor,access:{get:async()=>c},store:s});
  const now=Date.now();await runRules(client,host,s,g,'role-risk','role',now);await runRules(client,host,s,g,'role-risk','role',now);
  assert.equal(sent.length,1);assert.deepEqual(sent[0].allowedMentions.parse,[]);
});
test('bulk queue is scoped, validates stale inputs before enqueue and is atomic',async t=>{
  const s=fixture(t);
  const c={id:channel,type:0,name:'a',topic:'',rateLimitPerUser:0};
  const ctx={guild:{id:g},actor,access:{get:async()=>c},store:s,host:{configured:()=>[{id:'channels',enabled:true}]}};
  await assert.rejects(bulk({...ctx,input:{action:'slowmode',items:[{channel,previous:1}],slowmode:5}}),{status:409});
  assert.equal(s.jobs(g).length,0);
  await bulk({...ctx,input:{action:'slowmode',items:[{channel,previous:0}],slowmode:5}});
  assert.equal(s.jobs(g)[0].kind,'action');assert.equal(s.jobs(other).length,0);
});
test('template refuses collisions, queues rather than mutating Discord immediately',async t=>{
  const s=fixture(t);const channels=new Map();
  const ctx={guild:{id:g,channels:{fetch:async()=>channels}},actor,access:{scope:()=>{}},store:s,host:{configured:()=>[{id:'structure',enabled:true}]}};
  await templates({...ctx,input:{action:'queue',template:'gaming'}});assert.equal(s.jobs(g).length,1);
  channels.set(channel,{type:4,name:'Gry'});
  await assert.rejects(templates({...ctx,input:{action:'queue',template:'gaming'}}),{status:409});
});
test('social polls persist distinct voters; quotes are self-submitted and removable',t=>{
  const s=fixture(t);s.put(g,'community','settings',{fun:true,gaming:true});
  const msg=play(s,g,actor,'ankieta','Gra?|A|B');const id=msg.match(/Ankieta ([a-f0-9]+)/)[1];
  play(s,g,actor,'glos',id+' 1');play(s,g,actor,'glos',id+' 2');play(s,g,target,'glos',id+' 2');
  assert.match(play(s,g,actor,'wyniki',id),/B: 2/);
  assert.throws(()=>play(s,other,actor,'wyniki',id),{status:403});
  play(s,g,actor,'cytat','mój tekst');assert.match(play(s,g,target,'cytaty'),/mój tekst/);
  play(s,g,actor,'cytat','usuń');assert.equal(play(s,g,target,'cytaty'),'Brak cytatów.');
});
test('gaming LFG and voluntary duel, shared boss with cooldown',t=>{
  const s=fixture(t);s.put(g,'community','settings',{fun:true,gaming:true});
  const now=Date.now(),msg=play(s,g,actor,'lfg','Vintage Story',now),id=msg.match(/LFG ([a-f0-9]+)/)[1];
  assert.match(play(s,g,target,'dolacz',id,now),/Dołączono/);
  assert.match(play(s,g,actor,'ekipy','',now),/2 osób/);
  assert.match(play(s,g,actor,'pojedynek','',now,()=>0),/Czekasz/);
  assert.match(play(s,g,target,'pojedynek','',now,()=>1),/Wygrywasz/);
  assert.match(play(s,g,actor,'boss','',now,()=>0),/985\/1000/);
  assert.match(play(s,g,actor,'boss','',now,()=>0),/godzinę/);
});
test('self role setup rejects elevated roles and invalid triggers',async t=>{
  const s=fixture(t),member={id:actor,permissions:new PermissionsBitField(P.Administrator),roles:{highest:{comparePositionTo:()=>1}}};
  const me={...member,id:target};
  const role={id:rid,guild:{id:g},managed:false,permissions:new PermissionsBitField(P.ViewChannel)};
  const ctx={guild:{id:g,ownerId:actor},actor,member,me,roles:new Map([[rid,role]]),access:{scope:()=>{},get:async()=>({type:0})},store:s};
  await servertools({...ctx,input:{action:'selfroles',roles:[rid]}});assert.deepEqual(s.get(g,'servertools','config').selfroles,[rid]);
  role.permissions=new PermissionsBitField(P.ManageWebhooks);await assert.rejects(servertools({...ctx,input:{action:'selfroles',roles:[rid]}}),{status:403});
  await assert.rejects(servertools({...ctx,input:{action:'voice',trigger:channel}}),{status:403});
});
test('embed announcement validates limits and suppresses all pings',async()=>{
  const sent=[],c={send:async x=>sent.push(x)};
  await announcements({channel:c,input:{channel,embed:{title:'T',description:'@everyone',color:1}}});
  assert.deepEqual(sent[0].allowedMentions.parse,[]);
  await assert.rejects(announcements({channel:c,input:{channel,embed:{title:'',description:'x',color:1}}}),{status:400});
});
test('temporary role expiry is not cancellable and interrupted removal is retried',t=>{
  const dir=mkdtempSync(join(tmpdir(),'malina-temp-role-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'db.sqlite'),now=Date.now();
  let s=openStore(path);
  s.enqueue('temp',g,actor,now,{kind:'temporaryRole',member:target,role:rid});
  assert.equal(s.cancel(g,'temp'),false);
  assert.equal(s.claim(now).id,'temp');s.close();
  s=openStore(path);t.after(()=>s.close());
  assert.equal(s.jobs(g)[0].state,'pending');
  assert.equal(s.claim(now).id,'temp');assert.equal(s.retryRole('temp',now),true);
  assert.equal(s.claim(now),null);assert.equal(s.claim(now+3600000).data.attempts,1);
});
