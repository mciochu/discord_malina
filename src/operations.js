import {allowed} from './scope.js';
import {observedLive} from './stream-signal.js';
import {draft as economyDraft,config as economyConfig} from './economy.js';
import {migrationPlan,seedDrafts} from './replacement-plan.js';
import {audioStatus} from './audio.js';
import {configDefault as automodDefault} from './modules/automod.js';
import {draft as activityDraft,active as activityActive} from './activity.js';
import {drafts as onboardingDraft,current as onboardingCurrent} from './onboarding.js';
import {applyFeed,studioView} from './stream-studio.js';
import {activeCodes} from './genshin.js';
import { randomUUID } from 'node:crypto';
import { auditPermissions, reversePatch } from './safety-audit.js';
import { ChannelType, PermissionFlagsBits as P } from 'discord.js';
import { Failure, Expiring, exact, requireThat, snowflake } from './policy.js';
import { guard, editableRole } from './management.js';
import { inspect } from './inventory.js';

export async function administrator(guild, actor) {
  requireThat(guild?.available && snowflake(actor), 403);
  const member = await guild.members.fetch({ user: actor, force: true }).catch(() => null);
  requireThat(
    member && !member.user.bot && (guild.ownerId === actor || member.permissions.has(P.Administrator)),
    403
  );
  return member;
}

export function operations(client, host, store, onToggle = async () => {}) {
  const limits = new Expiring();
  const locks = new Set();
  return async (request) => {
    requireThat(client.isReady(), 503);
    let { op, guild: id, actor, input } = request;
    if(host.preview){
      if(op==='toggle')requireThat(host.modules.some(m=>m.id===input?.id));
      requireThat(allowed(op,input),403);
    }
    if (op === 'guilds') {
      requireThat(Array.isArray(input) && input.length <= 500 && input.every(snowflake));
      return { ids: input.filter((id) => client.guilds.cache.get(id)?.available), clientId: client.user.id };
    }
    if(op==='stream-feed'||op==='stream-feed-state'||op==='stream-signal'){
      requireThat(snowflake(id)&&id===process.env.MALINA_STREAM_GUILD&&client.guilds.cache.get(id)?.available&&host.configured(id).some(m=>m.id==='stream-studio'&&m.enabled),403);
      if(op==='stream-feed-state'){
        const s=studioView(store,id);
        return {session:s?.active?s.id:null,seq:s?.seq||0,poll:s?.poll?.active?s.poll.id:null,autoLive:!!store.get(id,'stream-studio','config')?.autoLive};
      }
      if(op==='stream-signal')return observedLive(client.guilds.cache.get(id),store,input);
      return applyFeed(store,id,input);
    }
    requireThat(snowflake(id) && snowflake(actor), 403);
    const guild = client.guilds.cache.get(id);
    requireThat(guild?.available, 403);
    limits.hit(actor, 35);
    const roles = await guild.roles.fetch();
    const member = await administrator(guild, actor);
    if (op === 'view' || op === 'refresh') {
      if (op === 'refresh') {
        limits.hit('refresh:' + id, 8);
        host.invalidate(id);
      }
      const modules = host.list(id);
      const inv = modules.find((m) => m.id === 'inventory');
      let inventory = null;
      if (inv?.enabled) {
        inventory = host.results.get(id + ':inventory')?.value;
        if (!inventory) {
          inventory = await inspect(client, id);
          host.results.set(id + ':inventory', { time: Date.now(), state: 'ok', value: inventory });
        }
      }
      return {
        id,
        name: guild.name,
        memberCount: guild.memberCount,
        modules,
        inventory: inventory
          ? {
              ...inventory,
              roles: inventory.roles.map((r) => ({
                ...r,
                editable: r.editable && editableRole(roles.get(r.id), guild, member),
              })),
            }
          : null,
        history: store.history(id),
        audit: auditPermissions(inventory),
        suite: {
          jobs: store.jobs(id),
          economy:{draft:economyDraft(store,id),active:economyConfig(store,id)},
          migration:migrationPlan(inventory),
          music:{draft:store.get(id,'music','draft')||{requestChannel:null},active:store.get(id,'music','config'),queue:store.get(id,'music','queue')||[],lastfm:!!process.env.MALINA_LASTFM_KEY,audioConfigured:!!process.env.MALINA_AUDIO_DIR,audio:audioStatus(id)},
          automod:{draft:store.get(id,'automod','draft')||automodDefault(),rules:store.get(id,'automod','rules')||{}},
          activity:{draft:activityDraft(store,id),active:activityActive(store,id),messageEvents:process.env.MALINA_ENABLE_MESSAGE_EVENTS==='1',messageContent:process.env.MALINA_ENABLE_MESSAGE_CONTENT==='1',giveaways:store.list(id,'activity-giveaways',100).map(({key,data})=>({key,prize:data.prize,ends:data.ends,state:data.state,participants:data.participants??Object.keys(data.entries||{}).length,winners:data.winners||[]}))},
          onboarding:{draft:onboardingDraft(store,id),active:onboardingCurrent(store,id),memberIntent:process.env.MALINA_ENABLE_MEMBER_INTENT==='1'},
          genshin:{codes:activeCodes(store,id),queue:store.list(id,'genshin-queue',100).filter(x=>x.data.expires>Date.now()).sort((a,b)=>a.data.created-b.data.created)},
          stream:{access:store.get(id,'stream-studio','access'),config:store.get(id,'stream-studio','config'),suggestedHandle:null,signal:store.get(id,'stream-studio','signal'),session:studioView(store,id),relayConfigured:id===process.env.MALINA_STREAM_GUILD},
          snapshots: store.list(id,'snapshots',20).map(({key,data,updated})=>({key,name:data.name,updated})),
          undo: store.list(id,'undo',30).map(({key,data,updated})=>({key,op:data.op,target:data.target,updated})),
          community: store.get(id,'community','settings') || {},
          servertools:store.get(id,'servertools','config')||{},
          welcomeAvailable:process.env.MALINA_ENABLE_MEMBER_INTENT==='1',
          rules:store.list(id,'rules',20).map(({key,data})=>({key,...data})),
          health: {uptime:Math.floor(process.uptime()), ping:Number.isFinite(client.ws?.ping)?client.ws.ping:null, memory:Math.round(process.memoryUsage().rss/1048576)}
        },
        administrator: guild.members.me?.permissions.has(P.Administrator) ?? false,
      };
    }
    if(op==='migration-seed'){exact(input,[]);const inventory=await inspect(client,id);requireThat(seedDrafts(store,id,inventory),409);store.record(id,actor,'Zapisano szkice migracji','Bez zmian na Discordzie');return {ok:true};}
    if(op==='automod-list'){exact(input,[]);const me=await guild.members.fetchMe({force:true});guard(guild,member,me).scope(P.ManageGuild);const rules=await guild.autoModerationRules.fetch();return {rules:[...rules.values()].map(r=>({id:r.id,name:r.name,enabled:r.enabled,type:r.triggerType,owned:r.creatorId===client.user.id}))};}
    if(op==='stream-state'){exact(input,[]);requireThat(host.configured(id).some(m=>m.id==='stream-studio'&&m.enabled),403);return {session:studioView(store,id)};}
    if(op==='job-cancel'){
      exact(input,['id']);requireThat(typeof input.id==='string'&&store.cancel(id,input.id),409);
      store.record(id,actor,'Anulowano zadanie',input.id);return {ok:true};
    }
    if (op === 'member-lookup') {
      exact(input,['id']);
      requireThat(snowflake(input.id));
      const target=await guild.members.fetch({user:input.id,force:true}).catch(()=>null);
      requireThat(target,404);
      return {id:target.id,name:target.displayName,bot:target.user.bot,roles:[...target.roles.cache.keys()],timeout:target.communicationDisabledUntilTimestamp,warnings:store.get(id,'warnings',target.id)||[]};
    }
    if (op === 'discord-audit') {
      exact(input,[]);
      const me=await guild.members.fetchMe({force:true});
      guard(guild,member,me).scope(P.ViewAuditLog);
      const log=await guild.fetchAuditLogs({limit:50});
      return {rows:[...log.entries.values()].map(e=>({id:e.id,actor:e.executorId,target:e.targetId,action:e.action,time:e.createdTimestamp}))};
    }
    if (op === 'audit-page') {
      exact(input,['before','query']);
      requireThat(Number.isSafeInteger(input.before) && input.before>0 && typeof input.query==='string' && input.query.length<=100);
      return { rows:store.auditPage(id,input.before,input.query) };
    }
    if (op === 'snapshot-download') {
      exact(input,['id']);
      const row=typeof input.id==='string' && store.get(id,'snapshots',input.id);
      requireThat(row,404);
      return row;
    }
    if(op==='templates'&&input?.action==='apply')requireThat(request.internal===true,403);
    let undoKey=null;
    if (op === 'undo') {
      exact(input,['id']);
      requireThat(typeof input.id==='string');
      const saved=store.get(id,'undo',input.id);
      requireThat(saved,404);
      undoKey=input.id;
      op=saved.op;
      input=saved.input;
    }
    requireThat(!locks.has(id), 409);
    locks.add(id);
    try {
      if (op === 'toggle') {
        exact(input, ['id', 'enabled']);
        requireThat(typeof input.enabled === 'boolean' && host.modules.some((m) => m.id === input.id));
        store.toggle(id, actor, input.id, input.enabled);
        if (input.id === 'inventory') host.invalidate(id);
        if(input.enabled && ['genshin','stream-studio'].includes(input.id)) await onToggle(guild);
        return { ok: true };
      }
      const draftOnly=['onboarding','activity','automod','music','economy'].includes(op)&&input?.action==='draft';
      const m = host.configured(id).find((m) => m.kind === 'action' && m.id === op && (m.enabled||draftOnly));
      requireThat(m && host.configured(id).some((x) => x.id === 'inventory' && x.enabled), 403);
      requireThat(input && typeof input === 'object' && !Array.isArray(input));
      limits.hit('action:' + id, 8);
      const me = await guild.members.fetchMe({ force: true });
      requireThat(!member.isCommunicationDisabled(), 403);
      const access = guard(guild, member, me);
      let channel;
      let target = guild.name ?? id;
      if (op === 'announcements' || op === 'channels') {
        channel = await access.get(input.channel, op === 'announcements' ? P.SendMessages : P.ManageChannels);
        if (op === 'announcements' && Object.hasOwn(input,'embed')) await access.get(input.channel,P.EmbedLinks);
        if (op === 'announcements')
          requireThat([ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type), 403);
        target = '#' + channel.name;
      } else if (op === 'roles' || op === 'structure') {
        const subject = input.role ?? input.channel;
        if (snowflake(subject))
          target =
            (op === 'roles' ? roles.get(subject) : guild.channels.cache?.get(subject))?.name ?? subject;
        else if (input.action === 'create' && typeof input.name === 'string')
          target = input.name.slice(0, 100);
      } else requireThat(['settings','automation','archive','community','moderation','permissions','members','servertools','bulk','templates','rules','genshin','stream-studio','onboarding','activity','automod','music','economy'].includes(op), 403);
      if (['moderation','members'].includes(op) && snowflake(input.member)) target=input.member;
      if (op==='permissions' && snowflake(input.role)) target=roles.get(input.role)?.name ?? input.role;
      store.record(id, actor, 'Zlecono • ' + m.name, target);
      try {
        const result = await m.handler({ channel, input, actor, guild, member, me, roles, access, store, client, host });
        const reverse=reversePatch(op,input);
        if (undoKey) store.remove(id,'undo',undoKey);
        else if (reverse) {
          const old=store.list(id,'undo',500);
          if(old.length>=100) store.remove(id,'undo',old.at(-1).key);
          store.put(id,'undo',randomUUID(),{...reverse,target},100);
        }
        store.record(id, actor, typeof result === 'string' ? result : result.label, target);
        return result.created ? { ok: true, created: result.created } : { ok: true };
      } catch (error) {
        store.record(id, actor, 'Nie potwierdzono • ' + m.name, target);
        throw error instanceof Failure ? error : new Failure(502);
      } finally {
        host.invalidate(id);
      }
    } finally {
      locks.delete(id);
    }
  };
}
