import { Client, Events, GatewayIntentBits } from 'discord.js';
import { readConfig } from './config.js';
import { inspect } from './inventory.js';
import { ModuleHost } from './module-host.js';

const {token}=readConfig();
const guildId=process.env.DISCORD_GUILD_ID?.trim()||null;
const once=process.argv.includes('--inventory-once');
const client=new Client({intents:[GatewayIntentBits.Guilds]});
const host=new ModuleHost({client,guildId});
let timer,stopping=false;
function stop(code) {
  if(stopping) return; stopping=true; clearInterval(timer); client.destroy(); process.exitCode=code;
}
client.once(Events.ClientReady,async ready=>{
  console.log('Bot ready: %s; guilds: %d',ready.user.tag,ready.guilds.cache.size);
  if(once) {
    try {const s=await inspect(client,guildId); console.log('Inventory: %d channels, %d roles',s.channels.length,s.roles.length);stop(0);}
    catch {console.error('Discovery failed');stop(1);}
    return;
  }
  await host.tick();
  if(!stopping) timer=setInterval(()=>host.tick(),10000);
});
client.on(Events.Error,()=>console.error('Discord client error'));
for(const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>stop(0));
try {await client.login(token);} catch {console.error('Discord login failed');stop(1);}
