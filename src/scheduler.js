import { PermissionFlagsBits as P, ChannelType as T } from 'discord.js';
import { administrator } from './operations.js';
import { guard } from './management.js';
import { requireThat } from './policy.js';

export function scheduler(client, host, store, dispatch) {
  let running = false;
  return async function tick() {
    if (host.preview || running || !client.isReady()) return;
    running = true;
    try {
      for (let n=0;n<5;n++) {
        const job=store.claim();
        if (!job) break;
        let sending=false;
        try {
          if(job.data.kind==='temporaryRole'){
            const g=client.guilds.cache.get(job.guild);
            requireThat(g?.available,403);
            const me=await g.members.fetchMe({force:true});
            const r=await g.roles.fetch(job.data.role,{force:true});
            const member=await g.members.fetch({user:job.data.member,force:true}).catch(()=>null);
            if(r&&member&&member.roles.cache.has(r.id)){
              requireThat(!r.managed&&r.id!==g.id&&me.permissions.has(P.ManageRoles)&&me.roles.highest.comparePositionTo(r)>0&&member.manageable,403);
              sending=true;
              await member.roles.remove(r,'Malina • wygaśnięcie roli tymczasowej');
            }
            store.finish(job.id,'sent');
            store.record(job.guild,job.actor,'Zakończono rolę tymczasową',job.data.member);
            continue;
          }
          if(job.data.kind==='action'){
            requireThat(dispatch&&['channels','templates'].includes(job.data.op),403);
            sending=true;
            await dispatch({op:job.data.op,guild:job.guild,actor:job.actor,input:job.data.input,internal:true});
            store.finish(job.id,'sent');
            store.record(job.guild,job.actor,'Zakończono zadanie administracyjne',job.id);
            break;
          }
          const g=client.guilds.cache.get(job.guild);
          requireThat(g?.available && host.configured(job.guild).some(m=>m.id==='automation' && m.enabled),403);
          const member=await administrator(g,job.actor);
          const me=await g.members.fetchMe({force:true});
          const c=await guard(g,member,me).get(job.data.channel,P.SendMessages);
          requireThat([T.GuildText,T.GuildAnnouncement].includes(c.type),403);
          sending=true;
          await c.send({content:job.data.content,allowedMentions:{parse:[]},flags:4});
          store.finish(job.id,'sent');
          store.record(g.id,job.actor,'Opublikowano zaplanowane ogłoszenie','#'+c.name);
        } catch (error) {
          if(job.data.kind==='temporaryRole'&&store.retryRole(job.id)){
            store.record(job.guild,job.actor,'Ponowienie wygaszenia roli',job.data.member);
            continue;
          }
          if(job.data.kind==='temporaryRole'){
            store.finish(job.id,'failed');
            store.record(job.guild,job.actor,'Rola tymczasowa: wymagana interwencja',job.data.member);
            continue;
          }
          store.finish(job.id,sending && ![400,403,404,409,429].includes(error?.status)?'uncertain':'failed');
          store.record(job.guild,job.actor,sending?'Niepotwierdzona publikacja':'Zaplanowane ogłoszenie odrzucone',job.id);
        }
      }
    } finally { running=false; }
  };
}
