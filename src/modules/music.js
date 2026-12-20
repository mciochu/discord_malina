import {exact,requireThat,snowflake} from '../policy.js';
import {PermissionFlagsBits as P,ChannelType as T} from 'discord.js';
export async function action({guild,input,store,access}){
  const g=guild.id;
  if(input.action==='draft'){
    exact(input,['action','channel','voiceChannel','djRole']);requireThat([input.channel,input.voiceChannel,input.djRole].every(x=>x===null||snowflake(x)));
    store.put(g,'music','draft',{requestChannel:input.channel,voiceChannel:input.voiceChannel,djRole:input.djRole});return 'Zapisano szkic muzyki';
  }
  if(input.action==='activate'){
    exact(input,['action']);const cfg=store.get(g,'music','draft')||{requestChannel:null,voiceChannel:null,djRole:null};
    if(cfg.requestChannel){const c=await access.get(cfg.requestChannel,P.ViewChannel);requireThat([T.GuildText,T.GuildAnnouncement].includes(c.type),403);}
    if(cfg.voiceChannel){requireThat(!!process.env.MALINA_AUDIO_DIR,409);const c=await access.get(cfg.voiceChannel,P.Connect);requireThat(c.type===T.GuildVoice,403);await access.get(cfg.voiceChannel,P.Speak);}
    if(cfg.djRole)requireThat(cfg.djRole!==g&&!!(await guild.roles.fetch(cfg.djRole)),403);
    store.put(g,'music','config',cfg);return 'Zapisano konfigurację muzyki';
  }
  exact(input,['action','id']);requireThat(input.action==='remove'&&typeof input.id==='string');
  const q=store.get(g,'music','queue')||[],next=q.filter(x=>x.id!==input.id);requireThat(next.length<q.length,404);
  store.put(g,'music','queue',next);return 'Usunięto propozycję';
}
