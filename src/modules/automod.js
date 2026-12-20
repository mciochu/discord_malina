import {exact,requireThat,snowflake} from '../policy.js';
import {PermissionFlagsBits as P,AutoModerationRuleTriggerType as Trigger,AutoModerationRuleEventType as Event,AutoModerationActionType as Action} from 'discord.js';
export const configDefault=()=>({keywords:[],mentionLimit:5,block:true,alertChannel:null,exemptRoles:[],exemptChannels:[]});
export function validateConfig(x){
  exact(x,['keywords','mentionLimit','block','alertChannel','exemptRoles','exemptChannels']);
  requireThat(Array.isArray(x.keywords)&&x.keywords.length<=100&&x.keywords.every(k=>typeof k==='string'&&k.trim()&&k.length<=60)&&Number.isInteger(x.mentionLimit)&&x.mentionLimit>=1&&x.mentionLimit<=50&&typeof x.block==='boolean');
  requireThat(x.alertChannel===null||snowflake(x.alertChannel));
  requireThat(x.block||x.alertChannel);
  requireThat(Array.isArray(x.exemptRoles)&&x.exemptRoles.length<=20&&x.exemptRoles.every(snowflake)&&Array.isArray(x.exemptChannels)&&x.exemptChannels.length<=20&&x.exemptChannels.every(snowflake));
}
export function ruleOptions(x,kind){
  validateConfig(x);requireThat(['keywords','mentions'].includes(kind));
  requireThat(kind!=='keywords'||x.keywords.length>0);
  const actions=[];if(x.block)actions.push({type:Action.BlockMessage});
  if(x.alertChannel)actions.push({type:Action.SendAlertMessage,metadata:{channel:x.alertChannel}});
  return {name:'Malina • '+(kind==='keywords'?'Słowa kluczowe':'Nadmiar wzmianek'),eventType:Event.MessageSend,triggerType:kind==='keywords'?Trigger.Keyword:Trigger.MentionSpam,triggerMetadata:kind==='keywords'?{keywordFilter:x.keywords}:{mentionTotalLimit:x.mentionLimit,mentionRaidProtectionEnabled:true},actions,enabled:false,exemptRoles:x.exemptRoles,exemptChannels:x.exemptChannels};
}
export async function action({guild,input,actor,store,access,roles,me,client,host}){
  const g=guild.id;
  if(input.action==='draft'){
    exact(input,['action','value']);validateConfig(input.value);store.put(g,'automod','draft',input.value);return 'Zapisano szkic AutoMod';
  }
  requireThat(host.configured(g).some(m=>m.id==='automod'&&m.enabled),403);access.scope(P.ManageGuild);
  const ids=store.get(g,'automod','rules')||{};
  if(input.action==='prepare'){
    exact(input,['action','kind']);const x=store.get(g,'automod','draft')||configDefault(),opts=ruleOptions(x,input.kind);
    if(x.alertChannel){
      const c=await access.get(x.alertChannel,P.SendMessages);requireThat(!c.permissionsFor(guild.roles.everyone)?.has(P.ViewChannel),403);
    }
    for(const id of x.exemptRoles)requireThat(roles.has(id)&&id!==g,403);
    for(const id of x.exemptChannels)await access.get(id,P.ViewChannel);
    let r;
    if(ids[input.kind]){
      const old=await guild.autoModerationRules.fetch(ids[input.kind]);
      requireThat(old?.creatorId===client.user.id&&!old.enabled,409);
      const {triggerType,...patch}=opts;r=await old.edit({...patch,reason:'Malina • przygotowanie '+actor});
    }else{
      const existing=await guild.autoModerationRules.fetch();
      if(input.kind==='mentions')requireThat(!existing.some(rule=>rule.triggerType===Trigger.MentionSpam),409);
      r=await guild.autoModerationRules.create({...opts,reason:'Malina • przygotowanie '+actor});
    }
    ids[input.kind]=r.id;store.put(g,'automod','rules',ids);
    return 'Przygotowano wyłączoną regułę AutoMod';
  }
  exact(input,['action','kind']);requireThat(['enable','disable'].includes(input.action)&&['keywords','mentions'].includes(input.kind)&&ids[input.kind]);
  const old=await guild.autoModerationRules.fetch(ids[input.kind]);
  requireThat(old?.creatorId===client.user.id,403);
  await old.edit({enabled:input.action==='enable',reason:'Malina • '+actor});
  return input.action==='enable'?'Włączono regułę AutoMod':'Wyłączono regułę AutoMod';
}
