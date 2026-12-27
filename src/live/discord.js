import { songRequestPanel, replySongRequest, songRequestError, canPostSongRequest } from '../song-request.js';
import { songRequestQuestion } from '../../web/natural.js';
import { address } from '../../web/brain.js';
import { communityGuild } from '../../web/genshin-channels.js';
import { Expiring } from '../policy.js';
import http from 'node:http';
import { PermissionFlagsBits as P } from 'discord.js';
import { slashRegistry } from '../slash-registry.js';
import { parse } from './room.js';
const definition = {
  name: 'malina-live',
  description: 'Malina LIVE • YouTube',
  options: ['request', 'queue', 'now', 'song-request', 'skip', 'vote', 'pause', 'play'].map((name) => ({
    name,
    type: 1,
    description: 'Malina LIVE • ' + name,
    ...(name === 'request'
      ? {
          options: [
            {
              type: 3,
              name: 'song',
              description: 'YouTube URL or title / Link lub tytuł',
              required: true,
              max_length: 256,
            },
          ],
        }
      : {}),
  })),
};
export function localCall(guild, b) {
  return new Promise((ok, fail) => {
    const req = http.request(
      {
        socketPath: '/run/malina-live/panel.sock',
        method: 'POST',
        path: '/discord',
        agent: false,
        headers: { 'Content-Type': 'application/json' },
      },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (x) => (data += x));
        res.on('error', fail);
        res.on('end', () => {
          try {
            ok(JSON.parse(data));
          } catch (e) {
            fail(e);
          }
        });
      }
    );
    req.setTimeout(18000, () => req.destroy(Error('timeout')));
    req.on('error', fail);
    req.end(JSON.stringify({ guild, b }));
  });
}
export function reply(result, op, lang) {
  const t = (pl, en) => (lang === 'pl' ? pl : en);
  const title = (s) => s?.title.replace(/[*_~\x60@<>\\]/g, '').slice(0, 125) || t('Cisza', 'Idle');
  const msg = { allowedMentions: { parse: [] }, components: [] };
  if (result.error) {
    const reason = {
      blocked: t('Zablokowany utwór lub użytkownik.', 'Blocked track or user.'),
      duplicate: t('Utwór już jest w kolejce.', 'Already queued.'),
      cooldown: t('Odczekaj przed kolejnym zamówieniem.', 'Please wait before the next request.'),
      limit: t('Masz już maksymalną liczbę piosenek.', 'You reached your song limit.'),
      full: t('Kolejka jest pełna.', 'Queue is full.'),
      long: t('Ten utwór jest za długi.', 'Track is too long.'),
      url: t('Wklej link z YouTube.', 'Use a YouTube URL.'),
      unavailable: t('Nie można odtworzyć tego nagrania.', 'Video unavailable.'),
      stale: t('Utwór się zmienił.', 'The track changed.'),
      voted: t('Twój głos już jest policzony.', 'Your vote already counts.'),
      denied: t('Brak uprawnień.', 'Access denied.'),
      key: t('Brak klucza YouTube w studiu.', 'YouTube key missing in the studio.'),
    };
    return {
      ...msg,
      content:
        reason[result.error] || t('Nie udało się. Spróbuj później.', 'Request failed. Please try later.'),
    };
  }
  const { now, queue, link, mod, voting } = result;
  const line = t('Teraz', 'Now') + ' • ' + title(now);
  msg.content =
    op === 'room'
      ? link || t('Poproś prowadzącego o link do odsłuchu.', 'Ask the host for a listening link.')
      : op === 'request'
        ? (result.pending ? t('Do zatwierdzenia', 'Awaiting approval') : t('Dodano', 'Added')) +
          ' • ' +
          title(result.song)
        : op === 'queue'
          ? [line, ...queue.map((x, i) => i + 1 + '. ' + title(x))].join('\n')
          : line;
  if (result.votes && voting) msg.content += ' · ' + result.votes + '/' + result.threshold;
  const btn = (label, action, id, style = 2) => ({
    type: 2,
    style,
    label,
    custom_id: 'ml:' + action + ':' + (id || ''),
  });
  const buttons = [btn(t('Kolejka', 'Queue'), 'queue')];
  if (link) buttons.push({ type: 2, style: 5, label: 'Song Request', url: link });
  if (now && (mod || voting))
    buttons.push(btn(mod ? t('Pomiń', 'Skip') : t('Głos', 'Vote'), mod ? 'skip' : 'vote', now.id, 4));
  if (now && mod)
    buttons.push(btn(t('Pauza', 'Pause'), 'pause', now.id), btn(t('Wznów', 'Resume'), 'play', now.id, 1));
  msg.components.push({ type: 1, components: buttons });
  if (mod && queue.length)
    msg.components.push({
      type: 1,
      components: [btn(t('Usuń pierwszy', 'Remove first'), 'remove', queue[0].id)],
    });
  return msg;
}
const allowed = (ch) =>
  ch?.type === 0 &&
  ch.permissionsFor(ch.guild.members.me)?.has([P.ViewChannel, P.SendMessages, P.ReadMessageHistory]);
const rankLabels={ranked:'Rozmowni · wiadomości po filtrze',lives:'Stali bywalcy · aktywne LIVE',likes:'Wspierający · zdarzenia polubień',gifts:'Wspierający · zdarzenia prezentów',shares:'Wspierający · zdarzenia udostępnień'};
const rankPeriod={day:'Dzisiaj',week:'Ostatnie 7 dni',month:'Ostatnie 30 dni',all:'Cały okres'};
const safeRankName=(value)=>String(value||'Widz TikToka').replace(/[\p{Cc}\p{Cf}*_~`@<>\\[\]#|]/gu,'').trim().slice(0,64)||'Widz TikToka';
export function rankingCardPayload(board){
  if(!rankLabels[board?.metric]||!rankPeriod[board?.period]||!Array.isArray(board?.entries))throw Error('invalid board');
  const podium=['🥇','🥈','🥉'];
  const description=board.entries.slice(0,10).map((u,i)=>{
    const value=u[board.metric];
    if(!Number.isSafeInteger(value)||value<0)throw Error('invalid ranking value');
    const trend=Number.isSafeInteger(u.trend)&&u.trend!==0?(u.trend>0?' · ↑ '+u.trend:' · ↓ '+Math.abs(u.trend)):'';
    return (podium[i]||'**'+(i+1)+'.**')+' '+safeRankName(u.name)+' — **'+value.toLocaleString('pl-PL')+'**'+trend;
  }).join('\n')||'Brak zarejestrowanej aktywności w tym okresie.';
  return {embeds:[{title:'Malina • Ranking widzów TikTok',description:'**'+rankLabels[board.metric]+'** · '+rankPeriod[board.period]+'\n\n'+description,color:0x9d1c45,footer:{text:'Malina LIVE · TOP 10 • zdarzenia, nie wartość prezentów'+(board.comparable?' • porównanie okresów kalendarzowych':'')}}],allowedMentions:{parse:[]}};
}
export async function syncRankingCard(guild,client,call=localCall){
  const job=await call(guild.id,{op:'ranking-card',action:'poll'});
  if(!job||job.idle||job.error||!job.token||!job.board)return;
  const ack=(action,extra={})=>call(guild.id,{op:'ranking-card',action,token:job.token,...extra});
  try{
    if(!/^\d{17,20}$/.test(job.channel||'')||!job.token)throw Error('invalid job');
    const ch=await guild.channels.fetch(job.channel,{force:true});
    if(!ch||ch.guild?.id!==guild.id||!allowed(ch)||!ch.permissionsFor(guild.members.me)?.has(P.EmbedLinks))throw Error('channel unavailable');
    const payload=rankingCardPayload(job.board);
    let id=job.message;
    if(id){
      if(!/^\d{17,20}$/.test(id))throw Error('invalid message');
      const current=await ch.messages.fetch(id);
      const old=current?.embeds?.[0], wanted=payload.embeds[0];
      if(current?.author?.id!==client.user?.id||current.channelId!==ch.id||old?.title!==wanted.title||!old?.footer?.text?.startsWith('Malina LIVE · TOP 10'))throw Error('not our ranking card');
      if(old.description!==wanted.description||old.footer.text!==wanted.footer.text||old.color!==wanted.color)await current.edit(payload);
    }else{
      const sent=await ch.send(payload);
      id=sent?.id;
      if(!/^\d{17,20}$/.test(id||''))throw Error('uncertain send');
    }
    await ack('ack',{message:id});
  }catch{await ack('fail').catch(()=>{});}
}
export function discordLive(client, call = localCall, rankGuild = null) {
  const registry = slashRegistry(definition, definition.description),
    registered = new Set(),
    notices = new Set(),
    panelLimits = new Expiring(2000);
  let map = new Map(),
    busy = false,
    closed = false,
    timer, rankTimer, rankingBusy=false;
  async function rankingSync(){
    if(!rankGuild||rankingBusy||closed)return;
    const guild=client.guilds.cache.get(rankGuild);if(!guild?.available)return;
    rankingBusy=true;try{await syncRankingCard(guild,client,call);}catch{}finally{rankingBusy=false;}
  }
  async function sync() {
    if (busy || closed) return;
    busy = true;
    const next = new Map();
    try {
      for (const guild of client.guilds.cache.values()) {
        if (!guild.available) continue;
        const rooms = await call(guild.id, { op: 'config' });
        if (!Array.isArray(rooms) || closed) continue;
        if (rooms.length && !registered.has(guild.id)) {
          try {
            await registry.register(guild, await guild.commands.fetch());
            registered.add(guild.id);
          } catch {
            console.warn('Malina LIVE slash registration unavailable');
          }
        }
        for (const c of rooms) {
          const ch = guild.channels.cache.get(c.channel);
          if (!allowed(ch)) continue;
          next.set(c.channel, { ...c, guild: guild.id });
          if (c.notice && !notices.has(c.room + c.notice.at)) {
            notices.add(c.room + c.notice.at);
            await ch.send({
              content: '🔴 TikTok LIVE · https://www.tiktok.com/@' + c.notice.profile + '/live',
              allowedMentions: { parse: [] },
            });
            await call(guild.id, { op: 'ack', room: c.room, channel: c.channel, at: c.notice.at });
          }
        }
      }
    } catch {
      console.warn('Malina LIVE bridge unavailable');
    } finally {
      map = next;
      busy = false;
    }
  }
  async function deliver(c, member, user, b, send) {
    const result = await call(c.guild, {
      ...b,
      room: c.room,
      channel: c.channel,
      user: user.id,
      name: user.username,
      admin: !!member?.permissions.has(P.Administrator),
      owner: member?.guild?.ownerId === user.id,
    });
    if (result.error === 'disabled') return;
    await send(reply(result, b.op, c.lang));
  }
  return {
    start() {
      sync();
      timer = setInterval(sync, 10000);
      timer.unref();
      if(rankGuild){rankingSync();rankTimer=setInterval(rankingSync,60000);rankTimer.unref();}
    },
    sync,
    close() {
      closed = true;
      clearInterval(timer);
      clearInterval(rankTimer);
      map.clear();
    },
    async message(m) {
      const c = map.get(m.channelId);
      if (!c || m.guildId !== c.guild || m.author.bot || m.webhookId || !allowed(m.channel)) return false;
      // A question about the viewer page must never become a YouTube title.
      if (
        c.guild === communityGuild &&
        !m.system &&
        !m.author.system &&
        !m.member?.isCommunicationDisabled?.() &&
        songRequestQuestion(address(m.content, client.user?.id).text)
      ) {
        try {
          panelLimits.hit('u:' + m.author.id, 3, 30000);
          panelLimits.hit('c:' + m.channelId, 8, 30000);
          if (m.channel.permissionsFor(m.channel.guild.members.me)?.has(P.EmbedLinks))
            await m.reply(songRequestPanel());
        } catch {}
        return true;
      }
      const b = parse(m.content, c, true);
      if (!b) return false;
      await deliver(c, m.member, m.author, b, (data) =>
        m.reply({ ...data, allowedMentions: { parse: [], repliedUser: false } })
      );
      return true;
    },
    async interaction(i) {
      // The legacy viewer shortcut needs no configured room or queue IPC.
      // All other LIVE commands remain bound to their configured channel.
      if (
        i.guildId === communityGuild &&
        i.applicationId === client.user?.id &&
        i.isChatInputCommand() &&
        i.commandName === definition.name &&
        i.options.getSubcommand(false) === 'song-request'
      ) {
        if (i.user?.bot || i.member?.isCommunicationDisabled?.()) {
          await i.reply({ content: 'Nie można teraz użyć tej komendy.', flags: 64 });
          return true;
        }
        try {
          panelLimits.hit('u:' + i.user.id, 3, 30000);
          panelLimits.hit('c:' + i.channelId, 8, 30000);
        } catch {
          await i.reply({ content: 'Panel był niedawno wyświetlany. Spróbuj za chwilę.', flags: 64 });
          return true;
        }
        try {
          await replySongRequest(i, canPostSongRequest);
        } catch (e) {
          songRequestError(e);
        }
        return true;
      }
      const c = map.get(i.channelId);
      if (
        !c ||
        c.guild !== i.guildId ||
        i.applicationId !== client.user.id ||
        !i.inCachedGuild() ||
        !allowed(i.channel)
      )
        return false;
      let b;
      if (i.isButton() && i.customId.startsWith('ml:') && i.message.author.id === client.user.id) {
        const [, op, id] = i.customId.split(':');
        b = { op, id };
      } else if (i.isChatInputCommand() && registry.accepts(i))
        b = { op: i.options.getSubcommand(), q: i.options.getString('song') };
      else return false;
      if (b.op === 'song-request') b.op = 'room';
      if (b.op === 'room' && c.guild === communityGuild) {
        try {
          panelLimits.hit('u:' + i.user.id, 3, 30000);
          panelLimits.hit('c:' + i.channelId, 8, 30000);
        } catch {
          await i.reply({ content: 'Panel był niedawno wyświetlany. Spróbuj za chwilę.', flags: 64 });
          return true;
        }
        if (i.channel.permissionsFor(i.channel.guild.members.me)?.has(P.EmbedLinks))
          await i.reply(songRequestPanel());
        else await i.reply({ content: 'Brak uprawnienia do osadzania linków w tym kanale.', flags: 64 });
        return true;
      }
      await i.deferReply({ flags: 64 });
      await deliver(c, i.member, i.user, b, (data) => i.editReply(data));
      return true;
    },
  };
}
