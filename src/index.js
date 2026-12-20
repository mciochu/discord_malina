import {commandScope,registerEnabled} from './command-scope.js';
import {finishContests} from './contest.js';
import {memberRolesChanged} from './leases.js';
import {registerEconomy,handleEconomy} from './economy.js';
import {registerAudio,handleAudio,audioTick,shutdownAudio} from './audio.js';
import {registerMusic,handleMusic} from './music.js';
import {onMessage,onStar,logEvent,registerActivity,handleActivity} from './activity.js';
import {memberEvent,handleOnboarding,screeningComplete,handleVerificationReaction} from './onboarding.js';
import { Client, Events, GatewayIntentBits, Partials, MessageFlags, PermissionFlagsBits } from 'discord.js';
import { mkdirSync } from 'node:fs';
import { readConfig } from './config.js';
import { inspect } from './inventory.js';
import { ModuleHost } from './module-host.js';
import { openStore } from './store.js';
import { Expiring } from './policy.js';
import { administrator, operations } from './operations.js';
import {registerServerTools,handleServerTools,voiceRoom,cleanupRooms,welcomeMember} from './servertools.js';
import {runRules,riskIncreased} from './rules-engine.js';
import {exportBackup} from './backup-export.js';
import { scheduler } from './scheduler.js';
import { registerCommunity, handleCommunity } from './community.js';
import {registerStream,handleStream,forgetStream} from './stream-studio.js';
import {registerGenshin,handleGenshin,forgetGenshin} from './genshin.js';
import { serveBot } from './ipc.js';

process.umask(0o077);
mkdirSync('data', { recursive: true, mode: 0o700 });
const { token } = readConfig();
const client = new Client({ intents: [GatewayIntentBits.Guilds,GatewayIntentBits.GuildVoiceStates,GatewayIntentBits.GuildModeration,...(process.env.MALINA_ENABLE_MESSAGE_EVENTS==='1'?[GatewayIntentBits.GuildMessages,GatewayIntentBits.GuildMessageReactions]:[]),...(process.env.MALINA_ENABLE_MESSAGE_CONTENT==='1'&&process.env.MALINA_ENABLE_MESSAGE_EVENTS==='1'?[GatewayIntentBits.MessageContent]:[]),...(process.env.MALINA_ENABLE_MEMBER_INTENT==='1'?[GatewayIntentBits.GuildMembers]:[])], partials:[Partials.Message,Partials.Channel,Partials.Reaction], allowedMentions: { parse: [] } });
const store = openStore();
const host = new ModuleHost(client, store);
const limits = new Expiring();
const timers = [];
let server,
  stopping = false;

async function stop(code) {
  if (stopping) return;
  stopping = true;
  timers.forEach(clearInterval);
  shutdownAudio();
  server?.close();
  await client.destroy();
  store.close();
  process.exitCode = code;
}
const command = {
  name: 'malina',
  description: 'Otwórz panel zarządzania Maliną',
  defaultMemberPermissions: PermissionFlagsBits.Administrator,
};
const commandsByGuild=commandScope();
async function register(guild) {
  try {
    if (!guild.available || !process.env.PUBLIC_ORIGIN) return;
    await commandsByGuild.sync(guild,client.user.id,host.preview,command,async commands=>{
    await registerEnabled(host,guild,commands,[
      ['community',registerCommunity],['genshin',registerGenshin],['stream-studio',registerStream],
      ['activity',registerActivity],['music',registerMusic],['music',registerAudio],
      ['economy',registerEconomy],['servertools',registerServerTools]
    ]);
    });
  } catch {
    console.error('Panel command unavailable');
  }
}
if(!host.preview){
client.on(Events.VoiceStateUpdate,(old,state)=>{
  if(state.channelId&&old.channelId!==state.channelId){
    const room=store.get(state.guild.id,'rooms',state.channelId);
    if(room?.emptySince)store.put(state.guild.id,'rooms',state.channelId,{...room,emptySince:null});
  }
  if(old.channelId!==state.channelId){voiceRoom(state,host,store).catch(()=>console.error('Voice room creation failed'));if(!state.member?.user.bot)logEvent(state.guild,host,store,'voice',Date.now(),{member:state.id,from:old.channelId,to:state.channelId}).catch(()=>{});}
});
client.on(Events.GuildMemberAdd,m=>{
  logEvent(m.guild,host,store,'join',Date.now(),{member:m.id}).catch(()=>{});
  memberEvent('greeting',m,host,store).catch(()=>console.error('Onboarding greeting failed'));
  if(!host.configured(m.guild.id).some(x=>x.id==='onboarding'&&x.enabled)||!store.get(m.guild.id,'onboarding','active')?.config.greeting.channel)welcomeMember(m,host,store).catch(()=>console.error('Welcome failed'));
  runRules(client,host,store,m.guild.id,'member-join',m.displayName).catch(()=>console.error('Member rule failed'));
});
client.on(Events.GuildRoleUpdate,(before,after)=>{
  if(riskIncreased(before,after))runRules(client,host,store,after.guild.id,'role-risk',after.name).catch(()=>console.error('Role rule failed'));
});
client.on(Events.GuildMemberRemove,m=>{memberEvent('farewell',m,host,store).catch(()=>console.error('Onboarding farewell failed'));logEvent(m.guild,host,store,'leave',Date.now(),{member:m.id}).catch(()=>{});});
client.on(Events.MessageCreate,m=>onMessage(m,host,store).catch(()=>{}));
client.on(Events.MessageUpdate,(old,m)=>{if(m.guild&&!m.author?.bot&&m.editedTimestamp&&old.editedTimestamp!==m.editedTimestamp)logEvent(m.guild,host,store,'message-edit',Date.now(),{channel:m.channelId,message:m.id,member:m.author?.id}).catch(()=>{});});
client.on(Events.MessageDelete,m=>{if(m.guild&&!m.author?.bot)logEvent(m.guild,host,store,'message-delete',Date.now(),{channel:m.channelId,message:m.id,member:m.author?.id}).catch(()=>{});});
client.on(Events.MessageReactionAdd,(r,u)=>{onStar(r,u,host,store).catch(()=>{});handleVerificationReaction(r,u,host,store).catch(()=>{});});
client.on(Events.GuildBanAdd,b=>logEvent(b.guild,host,store,'ban',Date.now(),{member:b.user.id}).catch(()=>{}));
client.on(Events.GuildBanRemove,b=>logEvent(b.guild,host,store,'unban',Date.now(),{member:b.user.id}).catch(()=>{}));
client.on(Events.GuildMemberUpdate,(old,m)=>{
  memberRolesChanged(store,old,m);
  if(old.pending&&!m.pending)screeningComplete(m,host,store).catch(()=>console.error('Start role failed'));
  if(!old.premiumSinceTimestamp&&m.premiumSinceTimestamp)memberEvent('boost',m,host,store).catch(()=>console.error('Onboarding boost failed'));
  if(old.roles.cache.size!==m.roles.cache.size||[...old.roles.cache.keys()].some(id=>!m.roles.cache.has(id)))logEvent(m.guild,host,store,'member-role',Date.now(),{member:m.id}).catch(()=>{});
});
}
client.on(Events.InteractionCreate, async (interaction) => {
  if(interaction.applicationId!==client.user.id)return;
  if(!host.preview){
  if(await handleOnboarding(interaction,host,store))return;
  if(interaction.isChatInputCommand()&&interaction.commandName==='skarbiec'&&interaction.inCachedGuild()){await handleEconomy(interaction,host,store);return;}
  if(interaction.isChatInputCommand()&&interaction.commandName==='odtwarzacz'&&interaction.inCachedGuild()){await handleAudio(interaction,host,store);return;}
  if(interaction.isChatInputCommand()&&interaction.commandName==='muzyka'&&interaction.inCachedGuild()){await handleMusic(interaction,host,store);return;}
  if(interaction.isChatInputCommand()&&interaction.commandName==='poziomy'&&interaction.inCachedGuild()){await handleActivity(interaction,host,store);return;}
  if(interaction.isChatInputCommand()&&interaction.commandName==='stream'&&interaction.inCachedGuild()){await handleStream(interaction,host,store);return;}
  if(interaction.isChatInputCommand()&&interaction.commandName==='genshin'&&interaction.inCachedGuild()){await handleGenshin(interaction,host,store);return;}
  if(interaction.isChatInputCommand()&&['rola','zgloszenie'].includes(interaction.commandName)&&interaction.inCachedGuild()){
    await handleServerTools(interaction,host,store).catch(()=>console.error('Server tools failed'));return;
  }
  if (interaction.isChatInputCommand() && interaction.commandName==='tawerna' && interaction.inCachedGuild()) {
    await handleCommunity(interaction,host,store).catch(()=>console.error('Community interaction failed'));
    return;
  }
  }
  if (
    !process.env.PUBLIC_ORIGIN ||
    !interaction.isChatInputCommand() ||
    !commandsByGuild.accepts(interaction,client.user.id) ||
    !interaction.inCachedGuild()
  )
    return;
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const actor = interaction.user.id;
    limits.hit(actor, 5);
    await administrator(interaction.guild, actor);
    await interaction.editReply(
      'Panel Maliny • ' +
        process.env.PUBLIC_ORIGIN +
        '\nWybierz „Zaloguj przez Discord”, aby zarządzać serwerem.'
    );
  } catch {
    if (interaction.deferred)
      await interaction
        .editReply('Nie można otworzyć panelu. Sprawdź uprawnienia administratora lub spróbuj później.')
        .catch(() => {});
  }
});
client.on(Events.GuildCreate, register);
client.on(Events.GuildDelete, (g) => {commandsByGuild.forget(g.id);forgetGenshin(g.id);forgetStream(g.id);host.invalidate(g.id)});
for (const type of [
  'channelCreate',
  'channelDelete',
  'roleCreate',
  'roleDelete',
  'channelUpdate',
  'roleUpdate',
])
  client.on(type, (item, updated) => {
    const current = updated ?? item;
    if (!current.guild?.id) return;
    host.invalidate(current.guild.id);
    if(!host.preview)logEvent(current.guild,host,store,type.startsWith('role')?'role':'channel',Date.now(),type.startsWith('role')?{role:current.id}:{channel:current.id}).catch(()=>{});
    host.event(type, current).catch(() => console.error('Event failed'));
  });
client.on(Events.GuildUpdate, (_, g) => host.invalidate(g.id));
client.once(Events.ClientReady, async (ready) => {
  try {
    console.log('Bot ready. Guilds:', ready.guilds.cache.size);
    if (process.argv.includes('--inventory-once')) {
      const s = await inspect(client, process.env.DISCORD_GUILD_ID || null);
      console.log('Inventory:', s.channels.length, s.roles.length);
      return stop(0);
    }
    await host.tick();
    const dispatch=operations(client,host,store,register);
    server = serveBot(dispatch);
    const backup=async()=>{
      let event='backup-ok';
      try{
        const path=await store.snapshot();
        if(process.env.MALINA_BACKUP_TARGET&&process.env.MALINA_BACKUP_KEY_PATH)
          await exportBackup(path,process.env.MALINA_BACKUP_TARGET,process.env.MALINA_BACKUP_KEY_PATH);
      }catch{event='backup-failed';console.error('Backup failed');}
      if(!host.preview)for(const id of client.guilds.cache.keys())await runRules(client,host,store,id,event).catch(()=>console.error('Backup rule failed'));
    };
    await backup();
    const runJobs=scheduler(client,host,store,dispatch);
    if(!host.preview)timers.push(
      setInterval(()=>finishContests(client,host,store).catch(()=>console.error('Contest cleanup failed')),60000),
      setInterval(()=>audioTick(client,host,store),30000),
      setInterval(()=>runJobs().catch(()=>console.error('Scheduler failed')),10000),
      setInterval(()=>cleanupRooms(client,host,store).catch(()=>console.error('Room cleanup failed')),60000),
      setInterval(()=>{for(const id of client.guilds.cache.keys())runRules(client,host,store,id,'weekly').catch(()=>console.error('Weekly rule failed'));},15000),
    );
    timers.push(
      setInterval(() => host.tick(), 10000),
      setInterval(backup, 86400000),
      setInterval(() => limits.prune(), 60000)
    );
    if (process.env.PUBLIC_ORIGIN) for (const guild of ready.guilds.cache.values()) await register(guild);
  } catch {
    console.error('Bot startup failed');
    await stop(1);
  }
});
client.on(Events.Error, () => console.error('Discord connection error'));
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop(0));
try {
  await client.login(token);
} catch {
  console.error('Login failed');
  await stop(1);
}
