import { randomUUID } from 'node:crypto';
import { noticeMetadata } from './notices.js';
export function roomMetadata(info, now=Date.now()) {
  const d=info?.data||info||{};
  return noticeMetadata({title:d.title,category:d.game_tag_detail?.name||d.game_tag?.name||d.category?.name||(typeof d.category==='string'?d.category:'')||d.game_tag_detail?.game_name,
    cover:d.cover,avatar:d.owner?.avatar_thumb,followers:d.owner?.follow_info?.follower_count,
    start:d.live_start_time??d.start_time},now);
}
export function trustedHandle(value) {
  return typeof value==='string'&&/^[A-Za-z0-9._]{2,24}$/.test(value)&&!value.endsWith('.')?value.toLowerCase():'';
}
export function trustedAvatar(value) {
  if(typeof value!=='string'||value.length>1800||/[\s\x00-\x1f\x7f]/.test(value))return '';
  try{
    const u=new URL(value);
    return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname!=='/'&&
      /(^|\.)(tiktokcdn(?:-[a-z]{2})?\.com)$/i.test(u.hostname)?u.href:'';
  }catch{return '';}
}
function viewerAvatar(u) {
  const values=[u.avatarThumb,u.avatarMedium,u.avatarLarge,u.avatar_thumb,u.avatar_medium,u.avatar_large,u.profilePictureUrl,u.avatarUrl];
  for(const value of values){
    const urls=typeof value==='string'?[value]:value?.urlList||value?.url_list||[];
    if(!Array.isArray(urls))continue;
    for(const url of urls.slice(0,5)){const valid=trustedAvatar(url);if(valid)return valid;}
  }
  return '';
}
export function normalize(type, e, now = Date.now()) {
  const u = e.user ?? {},
    ident = e.userIdentity ?? u.userIdentity ?? {},
    c = e.common ?? {};
  const name = String(u.displayId || u.uniqueId || u.nickname || '').slice(0, 64);
  const id = String(u.id || u.userId || name).slice(0, 72);
  const rawAccount = u.id || u.userId;
  const accountId =
    typeof rawAccount === 'string' || typeof rawAccount === 'bigint' || Number.isSafeInteger(rawAccount) ? String(rawAccount) : '';
  const raw = Number(c.createTime || e.createTime);
  const at = raw > 1e12 ? raw : raw * 1000;
  const providerAt=Number.isSafeInteger(at)&&at>0&&at<=now+2000?at:null;
  const messageId=c.msgId;
  const trustedId=(typeof messageId==='string'||typeof messageId==='bigint'||Number.isSafeInteger(messageId))&&/^[A-Za-z0-9._:-]{1,128}$/.test(String(messageId))&&String(messageId)!=='0'?String(messageId):null;
  const eventId=trustedId||'observed:'+randomUUID();
  const logText = String(e.content ?? e.comment ?? '');
  const text = logText.slice(0, 350);
  const rawViewers = e.total ?? e.viewerCount;
  const numericViewers = typeof rawViewers === 'number' || (typeof rawViewers === 'string' && /^\d+$/.test(rawViewers));
  const viewerNumber = numericViewers ? Number(rawViewers) : null;
  const viewerObserved = Number.isSafeInteger(viewerNumber) && viewerNumber >= 0 && viewerNumber <= 1000000000;
  return {
    type,
    name,
    handle: trustedHandle(u.uniqueId)||trustedHandle(u.displayId),
    avatarUrl: viewerAvatar(u),
    id,
    accountId: /^\d{1,32}$/.test(accountId) ? accountId : '',
    mod: !!(ident.isModeratorOfAnchor || ident.isAnchor || u.isModerator || u.isAdmin),
    text,
    logText,
    eventId,
    eventIdSource:trustedId?'provider':'observed',
    at: now,providerAt,
    delay: providerAt===null?null:Math.max(0,now-providerAt),
    viewers: type === 'roomUser' ? (viewerObserved ? viewerNumber : null) : Number(e.total ?? e.viewerCount) || 0,
    metrics: Object.fromEntries(Object.entries({likeCount:e.likeCount,totalLikes:e.totalLikeCount,giftId:e.giftId,repeatCount:e.repeatCount,diamondCount:e.diamondCount,repeatEnd:typeof e.repeatEnd==='boolean'?+e.repeatEnd:undefined,shareCount:e.shareCount}).filter(([,v])=>Number.isSafeInteger(v)&&v>=0)),
    ...(type==='roomUser'?{viewerObserved}:{}),
  };
}
export function watch({
  profile,
  key,
  status,
  receive,
  budget,
  load = () => import('./provider/tiktok.js'),
}) {
  // One bounded attempt; the engine schedules retries. Probing never permits signing.
  let timer,
    watchdog,
    socket,
    drained,
    lastTransport = 0,
    pingAt = 0,
    signingAllowed = false,
    signed = false,
    client,
    stopped = false,
    connected = false;
  function stop() {
    if (stopped) return drained;
    stopped = true;
    clearTimeout(timer);
    clearInterval(watchdog);
    const prev = client;
    client = socket = null;
    try {
      drained = Promise.resolve(prev?.disconnect()).catch(() => {});
    } catch {
      drained = Promise.resolve();
    }
    return drained;
  }
  function activity() {
    lastTransport = Date.now();
    pingAt = 0;
  }
  function finish(state, details = {}) {
    if (stopped) return;
    stop();
    status({ state, ...details });
  }
  async function run() {
    try {
      status({ state: 'checking' });
      timer = setTimeout(() => finish('failed'), 35000);
      timer.unref();
      const { makeConnection } = await load();
      if (stopped) return;
      const conn = (client = makeConnection(profile, key, () => {
        if (stopped || !signingAllowed || signed) return false;
        if (budget && !budget.reserve()) return false;
        signed = true;
        return true;
      }));
      conn.on('websocketConnected', (ws) => {
        if (stopped) return;
        socket = ws;
        activity();
        ws.on('pong', activity);
      });
      conn.on('websocketData', activity);
      // The connector also emits nonfatal parsing errors; only a closed transport ends the session.
      conn.on('error', () => {});
      conn.on('streamEnd', () => finish('ended', { live: false }));
      conn.on('disconnected', () => {
        if (connected) finish('lost');
      });
      for (const type of ['chat', 'gift', 'like', 'follow', 'share', 'member', 'roomUser', 'subscribe'])
        conn.on(type, (e) => {
          if (!stopped && connected) receive(normalize(type, e));
        });
      const start = Date.now();
      const live = await conn.fetchIsLive();
      if (stopped) return;
      const probe = Date.now() - start;
      if (live === false) return finish('offline', { probe, live: false });
      if (live !== true) return finish('failed', { probe });
      const quota = budget?.snapshot();
      if (quota?.next > Date.now())
        return finish(quota.blocked ? 'limited' : 'saving', { next: quota.next, probe, live: true });
      status({ state: 'connecting', probe, live: true });
      signingAllowed = true;
      const info = await conn.connect();
      if (stopped) {
        await conn.disconnect();
        return;
      }
      clearTimeout(timer);
      connected = true;
      activity();
      // Real transport frames/pongs, not comments: a quiet chat is not a dead chat.
      // Keep the connector's own heartbeat; only probe a silent socket.
      watchdog = setInterval(() => {
        if (stopped) return;
        if (conn.state?.isConnected === false) return finish('lost');
        if (!socket || typeof socket.ping !== 'function') return;
        const at = Date.now();
        if (pingAt && at - pingAt >= 30000) return finish('lost');
        if (pingAt || at - lastTransport < 120000) return;
        pingAt = at;
        try {
          socket.ping(undefined, undefined, (e) => {
            if (e && !stopped) finish('lost');
          });
        } catch {
          finish('lost');
        }
      }, 30000);
      watchdog.unref();
      status({
        state: 'connected',
        live: true,
        broadcast: String(info.roomId || conn.roomId || ''),
        connectedAt: Date.now(),
        liveMetadata:roomMetadata(info.roomInfo||conn.roomInfo),
      });
    } catch (e) {
      if (stopped) return;
      const kind = e?.constructor?.name || '';
      if (kind === 'UserOfflineError') return finish('offline', { live: false });
      if (/RateLimit/.test(kind) || /rate.limit/i.test(e?.message)) {
        const at = Date.now();
        const delay = Number.isFinite(e.retryAfter) && e.retryAfter > 0 ? e.retryAfter : 0;
        const reset = Number.isFinite(e.resetTime) && e.resetTime > at ? e.resetTime - at : 0;
        const wait = Math.max(30000, delay, reset) + 1000;
        const until = at + (delay || reset ? wait : /day/i.test(e.message) ? 3600000 : 300000);
        if (signed) budget?.block(until);
        return finish(signed ? 'limited' : 'failed', { next: until });
      }
      const limit = budget?.snapshot();
      if (limit?.next > Date.now()) return finish(limit.blocked ? 'limited' : 'saving', { next: limit.next });
      finish('failed');
    }
  }
  run();
  return stop;
}
