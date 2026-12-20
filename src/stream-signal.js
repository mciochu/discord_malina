import {PermissionFlagsBits as P,ChannelType as T} from 'discord.js';
import {exact,requireThat} from './policy.js';
import {openStream,closeStream,streamState} from './stream-studio.js';
import {administrator} from './operations.js';
import {guard} from './management.js';
const quiet=30*60000,locks=new Set();
export async function observedLive(g,store,input,now=Date.now()){
  exact(input,['action','room']);
  requireThat(input.action==='signal'&&(input.room===null||typeof input.room==='string'&&/^[1-9]\d{8,24}$/.test(input.room)));
  const cfg=store.get(g.id,'stream-studio','config');
  if(!cfg?.autoLive||!cfg.channel||!cfg.actor)return {ok:true,auto:false};
  if(locks.has(g.id))return {ok:true,duplicate:true};locks.add(g.id);
  try{
    const previous=store.get(g.id,'stream-studio','signal')||{};
    const room=input.room||previous.room||null;
    const different=!!(input.room&&previous.room&&input.room!==previous.room);
    if(input.room&&previous.closed?.includes(input.room))return {ok:true,suppressed:true};
    const closed=different?[...(previous.closed||[]),previous.room].slice(-30):(previous.closed||[]);
    let s=streamState(store,g.id);
    // A real room ID change is stronger evidence than a disconnected socket. No automatic offline claim.
    if(s?.active&&s.auto&&different){closeStream(store,g.id,now);s=null;}
    store.put(g.id,'stream-studio','signal',{room,lastEventAt:now,closed});
    if(!s?.active){
      // A manually closed session cannot reopen immediately from the same feed.
      if(s?.ended&&((input.room&&s.room===input.room)||(previous.lastEventAt&&now-previous.lastEventAt<quiet&&!different)))return {ok:true,suppressed:true};
      const actor=await administrator(g,cfg.actor),me=await g.members.fetchMe({force:true});
      const c=await guard(g,actor,me).get(cfg.channel,P.SendMessages);
      requireThat([T.GuildText,T.GuildAnnouncement].includes(c.type),403);
      s=openStream(store,g.id,now);s.auto=true;s.room=room;s.announcement='claimed';
      store.put(g.id,'stream-studio','session',s);
      try{
        await c.send({content:'🔴 Wykryto aktywność LIVE @'+cfg.handle+'! https://www.tiktok.com/@'+cfg.handle+'/live',allowedMentions:{parse:[]},flags:4});
        const current=streamState(store,g.id);if(current?.id===s.id)store.put(g.id,'stream-studio','session',{...current,announcement:'sent'});
        store.record(g.id,cfg.actor,'Wykryto aktywność LIVE',cfg.handle);
      }catch{
        const current=streamState(store,g.id);if(current?.id===s.id)store.put(g.id,'stream-studio','session',{...current,announcement:'uncertain'});
        store.record(g.id,cfg.actor,'Niepotwierdzone ogłoszenie LIVE',cfg.handle);
      }
    }
    return {ok:true};
  }finally{locks.delete(g.id);}
}
