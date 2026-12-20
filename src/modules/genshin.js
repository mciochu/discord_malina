import {exact,requireThat,snowflake} from '../policy.js';
import {PermissionFlagsBits as P,ChannelType as T} from 'discord.js';
export async function action({guild,input,store,access}){
  if(input.action==='code-delete'){
    exact(input,['action','code']);requireThat(typeof input.code==='string'&&store.remove(guild.id,'genshin-codes',input.code),404);
    return 'Usunięto kod';
  }
  if(input.action==='queue-done'){
    exact(input,['action','user']);requireThat(snowflake(input.user)&&store.remove(guild.id,'genshin-queue',input.user),404);
    return 'Zakończono zgłoszenie';
  }
  if(input.action==='code-publish'){
    exact(input,['action','channel','code']);
    const c=await access.get(input.channel,P.SendMessages);requireThat([T.GuildText,T.GuildAnnouncement].includes(c.type),403);
    const code=store.get(guild.id,'genshin-codes',input.code);requireThat(code&&(!code.expires||code.expires>Date.now()),404);
    await c.send({content:'Kod Genshin Impact: **'+code.code+'** • '+code.reward+'\nhttps://genshin.hoyoverse.com/en/gift?code='+code.code,allowedMentions:{parse:[]},flags:4});
    return 'Opublikowano zatwierdzony kod';
  }
  exact(input,['action','code','reward','expires','source']);
  requireThat(input.action==='code-add'&&typeof input.code==='string'&&/^[A-Z0-9]{4,32}$/.test(input.code)&&typeof input.reward==='string'&&input.reward.trim()&&input.reward.length<=100);
  requireThat(input.expires===null||(Number.isSafeInteger(input.expires)&&input.expires>Date.now()));
  let url;try{url=new URL(input.source);}catch{}
  requireThat(url?.protocol==='https:'&&['genshin.hoyoverse.com','www.hoyolab.com','hoyolab.com'].includes(url.hostname)&&!url.username&&!url.password&&input.source.length<=500);
  store.put(guild.id,'genshin-codes',input.code,{code:input.code,reward:input.reward.trim(),expires:input.expires,source:url.href},100);
  return 'Zapisano kod zatwierdzony przez administratora';
}
