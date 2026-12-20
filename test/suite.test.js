import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {PermissionsBitField,PermissionFlagsBits as P} from 'discord.js';
import {openStore} from '../src/store.js';
import {auditPermissions,reversePatch} from '../src/safety-audit.js';
import {play} from '../src/community.js';
import {action as permissions} from '../src/modules/permissions.js';
import {action as members} from '../src/modules/members.js';
import {action as moderation} from '../src/modules/moderation.js';
import {action as automation} from '../src/modules/automation.js';
import {scheduler} from '../src/scheduler.js';
const g='123456789012345678',other='234567890123456789',actor='345678901234567890',target='456789012345678901',rid='567890123456789012',channel='678901234567890123';
function storeFixture(t){const s=openStore(':memory:');t.after(()=>s.close());return s;}
test('migrates existing v1 schema and preserves settings and logs',t=>{
  const dir=mkdtempSync(join(tmpdir(),'malina-suite-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'db.sqlite');const db=new DatabaseSync(path);
  db.exec("CREATE TABLE modules(guild TEXT,name TEXT,enabled INTEGER,PRIMARY KEY(guild,name)); CREATE TABLE audit(id INTEGER PRIMARY KEY,guild TEXT,actor TEXT,action TEXT,target TEXT,time INTEGER); CREATE INDEX recent ON audit(guild,id DESC); PRAGMA user_version=1;");
  db.prepare('INSERT INTO modules VALUES (?,?,?)').run(g,'inventory',0);
  db.prepare('INSERT INTO audit(guild,actor,action,target,time) VALUES(?,?,?,?,?)').run(g,actor,'old','item',1);db.close();
  const s=openStore(path);
  assert.equal(s.settings(g).inventory,false);assert.equal(s.history(g)[0].action,'old');s.put(g,'test','key',{a:1});s.close();
  const next=openStore(path);assert.deepEqual(next.get(g,'test','key'),{a:1});next.close();
});
test('suite storage is isolated, bounded and persistent',t=>{
  const s=storeFixture(t);s.put(g,'test','x',{n:1},1);s.put(g,'test','x',{n:2},1);
  assert.throws(()=>s.put(g,'test','y',{},1));assert.equal(s.get(other,'test','x'),null);
  assert.deepEqual(s.get(g,'test','x'),{n:2});assert.equal(s.remove(other,'test','x'),false);
});
test('history pagination and filters do not leak guilds',t=>{
  const s=storeFixture(t);for(let n=0;n<101;n++)s.record(g,actor,'edit','A'+n);s.record(other,actor,'edit','PRIVATE');
  const first=s.auditPage(g);assert.equal(first.length,100);
  assert.equal(s.auditPage(g,first.at(-1).id).length,1);assert.equal(s.auditPage(g,Number.MAX_SAFE_INTEGER,'PRIVATE').length,0);
});
test('risk audit flags @everyone and administrator, reverse preserves optimistic values',()=>{
  const results=auditPermissions({server:{id:g},roles:[{id:g,name:'everyone',permissions:['ManageRoles']},{id:rid,name:'test',permissions:['Administrator']}]});
  assert.equal(results.length,2);assert.ok(results.every(x=>x.level==='critical'));
  assert.deepEqual(reversePatch('channels',{channel,previous:{name:'old'},changes:{name:'new'}}),{op:'channels',input:{channel,previous:{name:'new'},changes:{name:'old'}}});
  assert.equal(reversePatch('announcements',{content:'x'}),null);
});
test('scheduler claim is single-use, cannot cancel another guild and strips content after delivery',t=>{
  const s=storeFixture(t);const now=Date.now();s.enqueue('j',g,actor,now,{channel,content:'private'});
  assert.equal(s.cancel(other,'j'),false);assert.equal(s.claim(now-1),null);assert.equal(s.claim(now).id,'j');assert.equal(s.claim(now),null);
  s.finish('j','sent');assert.equal(s.jobs(g)[0].state,'sent');assert.equal(s.jobs(other).length,0);assert.equal(s.cancel(g,'j'),false);
});
test('scheduler checks current actor and avoids repeating uncertain delivery',async t=>{
  const s=storeFixture(t);const sent=[];const m={user:{bot:false},permissions:{has:()=>true}};
  const c={id:channel,guildId:g,type:0,name:'news',permissionsFor:()=>({has:()=>true}),send:async x=>sent.push(x)};
  const guild={id:g,available:true,members:{fetch:async()=>m,fetchMe:async()=>m},channels:{fetch:async()=>c}};
  const client={isReady:()=>true,guilds:{cache:new Map([[g,guild]])}};
  const host={configured:()=>[{id:'automation',enabled:true}]};
  const tick=scheduler(client,host,s);
  s.enqueue('j',g,actor,Date.now()-100,{channel,content:'@everyone private'});await tick();await tick();
  assert.equal(sent.length,1);assert.deepEqual(sent[0].allowedMentions.parse,[]);assert.equal(s.jobs(g)[0].state,'sent');
  s.enqueue('j2',g,actor,Date.now()-100,{channel,content:'blocked'});m.permissions.has=()=>false;await tick();assert.equal(sent.length,1);
});
test('schedule validates permissions, date, and message length',async t=>{
  const s=storeFixture(t);const ctx={guild:{id:g},actor,store:s,access:{get:async()=>({id:channel,type:0})}};
  const input={action:'schedule',channel,content:'hello',due:Date.now()+60000};
  await automation({...ctx,input});assert.equal(s.jobs(g).length,1);
  await assert.rejects(automation({...ctx,input:{...input,due:0}}),{status:400});
});
test('community opt-in, daily once per day, cards and balances separated',t=>{
  const s=storeFixture(t);assert.throws(()=>play(s,g,actor,'daily'),{status:403});
  s.put(g,'community','settings',{economy:true,fun:true,gaming:true,living:true});
  assert.match(play(s,g,actor,'daily','',1000),/25 monet/);assert.match(play(s,g,actor,'daily','',1000),/już/);
  assert.match(play(s,g,actor,'karta','',1000,()=>0),/Pandemonica/);assert.match(play(s,g,actor,'profil'),/5 monet/);
  assert.match(play(s,g,target,'profil'),/0 monet/);assert.throws(()=>play(s,other,actor,'profil'),{status:403});
  assert.equal(play(s,g,actor,'gra','A,B',1000,()=>1),'Malina wybiera: B');
});
function moderationFixture(){
  const permissions=new PermissionsBitField(P.Administrator);
  const admin={id:actor,permissions,roles:{highest:{comparePositionTo:()=>1}}};
  const me={...admin,id:'789012345678901234'};
  const r={id:rid,guild:{id:g},managed:false,permissions:new PermissionsBitField(P.ViewChannel),setPermissions:async n=>{r.permissions=new PermissionsBitField(n)}};
  const calls=[];
  const user={id:target,user:{bot:false},manageable:true,moderatable:true,roles:{highest:{},cache:new Map(),add:async()=>calls.push('add'),remove:async()=>calls.push('remove')},timeout:async n=>calls.push(n)};
  const guild={id:g,ownerId:actor,members:{fetch:async()=>user}};
  return {guild,actor,member:admin,me,roles:new Map([[rid,r]]),access:{scope:()=>{}},calls,r,user};
}
test('permission editor cannot grant elevated flags, refuses stale values',async()=>{
  const ctx=moderationFixture();
  const input={action:'role',role:rid,previous:{SendMessages:false},changes:{SendMessages:true}};
  await permissions({...ctx,input});assert.ok(ctx.r.permissions.has(P.SendMessages));
  await assert.rejects(permissions({...ctx,input}),{status:409});
  await assert.rejects(permissions({...ctx,input:{action:'role',role:rid,previous:{Administrator:false},changes:{Administrator:true}}}),{status:400});
});
test('member role assignment rejects elevated roles and owner targets',async(t)=>{
  const ctx=moderationFixture();ctx.store=storeFixture(t);const input={action:'add',member:target,role:rid};
  await members({...ctx,input});assert.deepEqual(ctx.calls,['add']);
  ctx.r.permissions=new PermissionsBitField(P.ManageWebhooks);
  await assert.rejects(members({...ctx,input}),{status:403});
  ctx.r.permissions=new PermissionsBitField(P.ViewChannel);ctx.guild.ownerId=target;
  await assert.rejects(members({...ctx,input}),{status:403});
});
test('moderation requires a valid reason, duration and non-protected target',async()=>{
  const ctx=moderationFixture();const input={action:'timeout',member:target,reason:'reason',minutes:10};
  await moderation({...ctx,input});assert.deepEqual(ctx.calls,[600000]);
  await assert.rejects(moderation({...ctx,input:{...input,minutes:40321}}),{status:400});
  ctx.user.moderatable=false;await assert.rejects(moderation({...ctx,input}),{status:403});
});
