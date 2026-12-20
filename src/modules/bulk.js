import {randomUUID} from 'node:crypto';
import {exact,requireThat,snowflake} from '../policy.js';
import {channelFields} from '../management.js';
export async function action({guild,input,actor,access,store,host}) {
  exact(input,['action','items','slowmode']);
  requireThat(input.action==='slowmode'&&Array.isArray(input.items)&&input.items.length>=1&&input.items.length<=20&&Number.isInteger(input.slowmode)&&input.slowmode>=0&&input.slowmode<=21600);
  requireThat(host.configured(guild.id).some(m=>m.id==='channels'&&m.enabled),403);
  const seen=new Set(),jobs=[];
  for(const item of input.items){
    exact(item,['channel','previous']);requireThat(snowflake(item.channel)&&!seen.has(item.channel));seen.add(item.channel);
    const c=await access.get(item.channel),current=channelFields(c);
    requireThat(Number.isInteger(current.slowmode)&&current.slowmode===item.previous,409);
    if(item.previous===input.slowmode)continue;
    jobs.push({id:randomUUID(),due:Date.now()+15000*(jobs.length+1),data:{kind:'action',op:'channels',input:{channel:c.id,previous:{slowmode:item.previous},changes:{slowmode:input.slowmode}}}});
  }
  requireThat(jobs.length);
  store.enqueueBatch(guild.id,actor,jobs);
  return 'Zaplanowano '+jobs.length+' zmian kanałów';
}
