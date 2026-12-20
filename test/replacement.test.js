import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,symlinkSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PermissionsBitField,PermissionFlagsBits as P} from 'discord.js';
import {openStore} from '../src/store.js';
import {ModuleHost,loadModules} from '../src/module-host.js';
import {operations} from '../src/operations.js';
import {defaults as onboardDefaults,drafts,validateSection,checkRole,greetingPayload,panelPayload,handleOnboarding,handleVerificationReaction} from '../src/onboarding.js';
import {action as onboardAction} from '../src/modules/onboarding.js';
import {defaults as activityDefaults,award,userSettings,joinGiveaway,drawGiveaway,logEvent,validate as validateActivity} from '../src/activity.js';
import {action as activityAction} from '../src/modules/activity.js';
import {configDefault,ruleOptions,action as automodAction} from '../src/modules/automod.js';
import {lastfm,linkAllowed,queue} from '../src/music.js';
import {library} from '../src/audio.js';
import {playEconomy,validateEconomy,defaults as economyDefaults} from '../src/economy.js';
import {play} from '../src/community.js';
import {migrationPlan,seedDrafts} from '../src/replacement-plan.js';
const g='123456789012345678',other='234567890123456789',actor='345678901234567890',u='456789012345678901',rid='567890123456789012',channel='678901234567890123',starter='789012345678901234',msg='890123456789012345',bot='901234567890123456';
function fixture(t){const s=openStore(':memory:');t.after(()=>s.close());return s;}
test('onboarding drafts can be saved while module off; no Discord writes occur',async t=>{
  const s=fixture(t),cfg=onboardDefaults().greeting;
  const host={configured:()=>[{id:'onboarding',enabled:false}]};
  const guild={id:g};const value={...cfg,channel,text:'Hi {user}'};
  await onboardAction({guild,input:{action:'draft',section:'greeting',value},store:s,host});
  assert.equal(drafts(s,g).greeting.text,'Hi {user}');assert.equal(drafts(s,other).greeting.channel,null);assert.equal(s.get(g,'onboarding','active'),null);
  await assert.rejects(onboardAction({guild,input:{action:'activate'},store:s,host}),{status:403});
});
test('template validation, image host allowlist, no mention notifications, button and reaction payloads',async()=>{
  const cfg=onboardDefaults();
  validateSection('greeting',cfg.greeting);validateSection('verify',cfg.verify);
  assert.throws(()=>validateSection('greeting',{...cfg.greeting,image:'https://evil.example/x'}),{status:400});
  const payload=greetingPayload({...cfg.greeting,text:'@everyone {user} {server} {count}',footer:'{count}'},{user:'Traveler',server:'Zweryfikowany',count:46,avatar:'https://cdn.discordapp.com/avatars/1/a.png'});
  assert.equal(payload.embeds[0].description,'@everyone Traveler Zweryfikowany 46');assert.deepEqual(payload.allowedMentions.parse,[]);assert.ok(payload.embeds[0].thumbnail);
  const p=await panelPayload(cfg,'verify','test');assert.equal(p.components[0].toJSON().components[0].custom_id,'malina-onboard:test:accept');
  cfg.verify.method='reaction';assert.equal((await panelPayload(cfg,'verify','test')).components.length,0);
});
function roleFixture(){
  const permissions=new PermissionsBitField(P.Administrator);
  const admin={id:actor,user:{bot:false},permissions,roles:{highest:{comparePositionTo:()=>1}},isCommunicationDisabled:()=>false};
  const me={...admin,id:bot},guild={id:g,available:true,ownerId:actor,name:'Test'};
  const r={id:rid,guild,managed:false,permissions:new PermissionsBitField(P.ViewChannel)};
  const start={id:starter,guild,managed:false,permissions:new PermissionsBitField(P.ViewChannel)};
  const channels=new Map();
  const calls=[];
  const member={id:u,user:{id:u,bot:false,createdTimestamp:Date.now()-365*86400000},pending:false,manageable:true,roles:{cache:new Map([[starter,start]]),add:async r=>{calls.push('add:'+r.id);member.roles.cache.set(r.id,r);},remove:async r=>{calls.push('remove:'+r.id);member.roles.cache.delete(r.id);}}};
  guild.members={fetch:async ({user})=>user===actor?admin:member,fetchMe:async()=>me};
  guild.roles={fetch:async id=>id===rid?r:id===starter?start:new Map([[rid,r],[starter,start]])};
  guild.channels={fetch:async()=>channels};
  return {guild,admin,me,r,start,channels,member,calls};
}
test('role guard blocks mention everyone, admin, protected hierarchy and privileged overwrites',()=>{
  const {guild,me,r,channels}=roleFixture();assert.equal(checkRole(r,guild,me,channels),r);
  for(const p of [P.MentionEveryone,P.Administrator,P.ManageWebhooks]){
    r.permissions=new PermissionsBitField(p);assert.throws(()=>checkRole(r,guild,me,channels),{status:403});
  }
  r.permissions=new PermissionsBitField(P.ViewChannel);
  channels.set(channel,{permissionOverwrites:{cache:new Map([[rid,{allow:new PermissionsBitField(P.ManageRoles)}]])}});
  assert.throws(()=>checkRole(r,guild,me,channels),{status:403});
  channels.clear();me.roles.highest.comparePositionTo=()=>-1;assert.throws(()=>checkRole(r,guild,me,channels),{status:403});
});
test('verification only accepts own current panel, does not bypass native screening, swaps safe roles',async t=>{
  const s=fixture(t),{guild,member,calls}=roleFixture(),cfg=onboardDefaults();
  cfg.verify={...cfg.verify,channel,role:rid,remove:starter};
  const host={configured:()=>[{id:'onboarding',enabled:true}]};
  s.put(g,'onboarding','active',{config:cfg,actor,panels:{verify:{nonce:'current',message:msg}}});
  const i={isButton:()=>true,inCachedGuild:()=>true,customId:'malina-onboard:stale:accept',guild,guildId:g,channelId:channel,message:{id:msg},user:{id:u},deferReply:async()=>{i.deferred=true;},editReply:async()=>{}};
  await handleOnboarding(i,host,s);assert.equal(calls.length,0);
  i.customId='malina-onboard:current:accept';member.pending=true;await handleOnboarding(i,host,s);assert.equal(calls.length,0);
  member.pending=false;await handleOnboarding(i,host,s);assert.deepEqual(calls,['add:'+rid,'remove:'+starter]);
  await handleOnboarding(i,host,s);assert.equal(calls.length,2);
});
test('verification reaction honors custom emoji and exact message',async t=>{
  const s=fixture(t),{guild,calls}=roleFixture(),cfg=onboardDefaults();cfg.verify={...cfg.verify,channel,role:rid,remove:starter,method:'reaction',emoji:'✅'};
  const host={configured:()=>[{id:'onboarding',enabled:true}]};
  s.put(g,'onboarding','active',{config:cfg,actor,panels:{verify:{nonce:'reaction',message:msg}}});
  const r={message:{guild,id:msg,channelId:channel},emoji:{id:null,name:'⭐'}};
  await handleVerificationReaction(r,{id:u,bot:false},host,s);assert.equal(calls.length,0);
  r.emoji.name='✅';await handleVerificationReaction(r,{id:u,bot:false},host,s);assert.deepEqual(calls,['add:'+rid,'remove:'+starter]);
});
test('activity XP is cooldown limited, scoped and opt-out deletes prior XP',t=>{
  const s=fixture(t),cfg={...activityDefaults().xp,enabled:true,amount:50,ignore:[rid]},now=Date.now();
  assert.equal(award(s,g,u,rid,cfg,now),null);
  assert.equal(award(s,g,u,channel,cfg,now).xp,50);
  assert.equal(award(s,g,u,channel,cfg,now+1000),null);
  assert.equal(award(s,g,u,channel,cfg,now+60000).after,1);
  assert.equal(s.activityRanking(g).length,0);
  userSettings(s,g,u,'ranking-tak');assert.equal(s.activityRanking(g)[0].xp,100);assert.equal(s.activityRanking(other).length,0);
  userSettings(s,g,u,'usun');assert.equal(s.activityRanking(g).length,0);assert.equal(award(s,g,u,channel,cfg,now+120000),null);
  userSettings(s,g,u,'wlacz');assert.equal(award(s,g,u,channel,cfg,now+180000).xp,50);
});
test('activity drafts accept four separate log channels; safe giveaway draw is unique and persistent',async t=>{
  const s=fixture(t),cfg={...activityDefaults().logs,channel,messageChannel:rid,voiceChannel:starter,memberChannel:msg};
  validateActivity('logs',cfg);
  await activityAction({guild:{id:g},input:{action:'draft',section:'logs',value:cfg},store:s,host:{configured:()=>[]}});
  assert.equal(s.get(g,'activity','draft').logs.voiceChannel,starter);assert.equal(s.get(g,'activity','active'),null);
  const now=Date.now();s.put(g,'activity-giveaways','test',{prize:'Tytuł',ends:now+10,winnerCount:2,entries:{},state:'open'});
  joinGiveaway(s,g,u,'test',true,now);joinGiveaway(s,g,u,'test',true,now);joinGiveaway(s,g,actor,'test',true,now);
  assert.throws(()=>drawGiveaway(s,g,'test',now,()=>0),{status:409});
  const result=drawGiveaway(s,g,'test',now+10,()=>0);assert.equal(result.winners.length,2);assert.equal(new Set(result.winners).size,2);assert.equal(result.entries,undefined);
  assert.throws(()=>drawGiveaway(s,g,'test',now+10,()=>0),{status:409});
});
test('log routes voice, message, member and general events to separate private channels',async t=>{
  const s=fixture(t),{guild,me}=roleFixture(),cfg=activityDefaults();
  cfg.logs={...cfg.logs,channel,messageChannel:rid,voiceChannel:starter,memberChannel:msg};
  s.put(g,'activity','active',{actor,config:cfg});const sent=[];
  guild.roles.everyone={id:g};
  guild.channels.fetch=async id=>({id,guildId:g,type:0,permissionsFor:who=>({has:()=>who.id!==g}),send:async payload=>sent.push({id,payload})});
  const host={configured:()=>[{id:'activity',enabled:true}]};
  await logEvent(guild,host,s,'voice',Date.now(),{member:u,from:channel,to:starter,content:'SECRET'});
  await logEvent(guild,host,s,'message-delete',Date.now(),{message:msg});
  await logEvent(guild,host,s,'join');await logEvent(guild,host,s,'role');
  assert.deepEqual(sent.map(x=>x.id),[starter,rid,msg,channel]);assert.doesNotMatch(JSON.stringify(sent),/SECRET/);
  assert.deepEqual(sent[0].payload.allowedMentions.parse,[]);
});
test('AutoMod is prepared disabled and refuses duplicate existing mention-spam rule',async t=>{
  const s=fixture(t),cfg=configDefault();cfg.keywords=['test'];
  assert.equal(ruleOptions(cfg,'keywords').enabled,false);assert.equal(ruleOptions(cfg,'mentions').triggerType,5);
  await automodAction({guild:{id:g},input:{action:'draft',value:cfg},store:s});
  let creates=0;const guild={id:g,autoModerationRules:{fetch:async()=>[{triggerType:5}],create:async()=>{creates++;}}};
  await assert.rejects(automodAction({guild,input:{action:'prepare',kind:'mentions'},actor,store:s,access:{scope:()=>{}},roles:new Map(),client:{user:{id:bot}},host:{configured:()=>[{id:'automod',enabled:true}]}}),{status:409});
  assert.equal(creates,0);
});
test('Last.fm uses only fixed public API method and strips unrelated data; requests are local link queue',async t=>{
  const s=fixture(t);
  const rows=await lastfm('public_user','recent',{key:'a'.repeat(32),fetcher:async url=>{
    assert.equal(url.hostname,'ws.audioscrobbler.com');assert.equal(url.searchParams.get('method'),'user.getRecentTracks');
    return {ok:true,json:async()=>({recenttracks:{track:[{name:'Song',artist:{'#text':'Artist'},'@attr':{nowplaying:'true'},private:'no'}]}})};
  }});
  assert.deepEqual(rows,[{name:'Song',artist:'Artist',plays:null,playing:true}]);
  assert.equal(linkAllowed('https://www.youtube.com.evil.example/a'),false);
  assert.throws(()=>queue(s,g,u,'dodaj','http://localhost/private'),{status:400});
  queue(s,g,u,'dodaj','https://open.spotify.com/track/test|Test');assert.match(queue(s,g,u,'lista'),/Test/);
  assert.match(queue(s,other,u,'lista'),/pusta/);const id=s.get(g,'music','queue')[0].id;
  assert.throws(()=>queue(s,g,actor,'wycofaj',id),{status:404});queue(s,g,u,'wycofaj',id);
});
test('audio library excludes paths, symlinks, non-Opus extensions and directories',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'malina-audio-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  writeFileSync(join(dir,'a.ogg'),'test');writeFileSync(join(dir,'b.mp3'),'test');mkdirSync(join(dir,'folder.opus'));symlinkSync(join(dir,'a.ogg'),join(dir,'link.opus'));
  const list=await library(dir);assert.equal(list.length,1);assert.equal(list[0].name,'a.ogg');assert.match(list[0].id,/^[a-f0-9]{12}$/);
});
test('economy shares daily lock and balance with previous card game; shop and hunts are isolated',t=>{
  const s=fixture(t),cfg={...economyDefaults(),items:[{id:'title',name:'Tytuł',price:20}]};
  validateEconomy(cfg);s.put(g,'economy','config',cfg);s.put(g,'community','settings',{economy:true});
  const now=Date.now();assert.match(playEconomy(s,g,u,'daily','',now),/25 Mora/);
  assert.match(play(s,g,u,'daily','',now),/już/);
  assert.match(playEconomy(s,g,u,'kup','title',now),/5 Mora/);
  assert.match(playEconomy(s,g,u,'ekwipunek'),/Tytuł/);
  assert.match(playEconomy(s,g,u,'polowanie','',now,()=>0),/Kryształowy lis/);
  assert.match(playEconomy(s,g,u,'polowanie','',now,()=>0),/odnowieniu/);
  assert.match(playEconomy(s,g,u,'zoo'),/Kryształowy lis/);assert.throws(()=>playEconomy(s,other,u,'saldo'),{status:403});
});
test('migration seeds existing channel/role suggestions without altering active configuration',t=>{
  const s=fixture(t),inv={server:{id:g},channels:[{id:channel,name:'╰⋆ lobby',type:'GuildText'},{id:msg,name:'level-up',type:'GuildText'}],roles:[{id:rid,name:'Zweryfikowany',editable:false,permissions:['MentionEveryone']},{id:starter,name:'Nowy członek',editable:false,permissions:[]}]};
  const plan=migrationPlan(inv);assert.equal(plan.targets.lobby,channel);assert.ok(plan.blockers.some(x=>x.includes('MentionEveryone')));
  s.put(g,'onboarding','active',{example:true});seedDrafts(s,g,inv);
  assert.equal(drafts(s,g).greeting.channel,channel);assert.equal(drafts(s,g).verify.role,rid);assert.deepEqual(s.get(g,'onboarding','active'),{example:true});
  assert.equal(s.get(g,'activity','draft').xp.channel,msg);assert.equal(s.get(other,'activity','draft'),null);
});
test('operations allows draft-only config when feature disabled, refuses live operations',async t=>{
  const s=fixture(t),{guild,admin}=roleFixture();
  guild.members.fetch=async()=>admin;
  const client={isReady:()=>true,guilds:{cache:new Map([[g,guild]])}};
  const h=new ModuleHost(client,s,{preview:false});h.modules=await loadModules(process.cwd());const dispatch=operations(client,h,s);
  const run=(op,input)=>dispatch({guild:g,actor,op,input});
  await run('onboarding',{action:'draft',section:'greeting',value:onboardDefaults().greeting});
  await run('activity',{action:'draft',section:'xp',value:activityDefaults().xp});
  await run('automod',{action:'draft',value:configDefault()});
  await run('music',{action:'draft',channel,voiceChannel:null,djRole:null});
  await run('economy',{action:'draft',value:economyDefaults()});
  await assert.rejects(run('onboarding',{action:'activate'}),{status:403});
  await assert.rejects(run('automod',{action:'prepare',kind:'mentions'}),{status:403});
  assert.deepEqual(s.settings(g),{});
});
test('trusted live event opens session and announces once; a closed session is not immediately reopened',async t=>{
  const {observedLive}=await import('../src/stream-signal.js');
  const {closeStream,streamState}=await import('../src/stream-studio.js');
  const s=fixture(t),{guild}=roleFixture(),sent=[];
  guild.channels.fetch=async id=>({id,guildId:g,type:0,permissionsFor:()=>({has:()=>true}),send:async x=>sent.push(x)});
  s.put(g,'stream-studio','config',{actor,handle:'test',channel,autoLive:true});
  const now=Date.now(),input={action:'signal',room:'123456789012345678'};
  await observedLive(guild,s,input,now);await observedLive(guild,s,input,now+1000);
  assert.equal(sent.length,1);assert.equal(streamState(s,g).announcement,'sent');
  closeStream(s,g,now+2000);await observedLive(guild,s,input,now+3000);assert.equal(sent.length,1);
  await observedLive(guild,s,{...input,room:'234567890123456789'},now+4000);assert.equal(sent.length,2);
  await observedLive(guild,s,input,now+5000);assert.equal(sent.length,2);
  assert.equal(streamState(s,g).room,'234567890123456789');
});
