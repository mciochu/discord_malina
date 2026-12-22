export function normalize(type, e, now = Date.now()) {
  const u = e.user ?? {},
    ident = e.userIdentity ?? u.userIdentity ?? {},
    c = e.common ?? {};
  const name = String(u.displayId || u.uniqueId || u.nickname || '').slice(0, 64);
  const id = String(u.id || u.userId || name).slice(0, 72);
  const raw = Number(c.createTime || e.createTime);
  const at = raw > 1e12 ? raw : raw * 1000;
  const text = String(e.content ?? e.comment ?? '').slice(0, 350);
  return {
    type,
    name,
    id,
    mod: !!(ident.isModeratorOfAnchor || ident.isAnchor || u.isModerator || u.isAdmin),
    text,
    eventId:
      c.msgId && c.msgId !== '0' ? String(c.msgId) : [id, at || Math.floor(now / 1500), text].join('|'),
    at: now,
    delay: at > 0 && at <= now + 2000 ? Math.max(0, now - at) : null,
    viewers: Number(e.total ?? e.viewerCount) || 0,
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
  let timer,
    client,
    stopped = false,
    attempt = 0,
    generation = 0;
  function clear() {
    clearTimeout(timer);
    generation++;
    const prev = client;
    client = null;
    try {
      Promise.resolve(prev?.disconnect()).catch(() => {});
    } catch {}
  }
  function schedule(state, wait) {
    clear();
    if (stopped) return;
    status({ state, next: Date.now() + wait });
    timer = setTimeout(run, Math.min(wait, 2147483647));
    timer.unref();
  }
  async function run() {
    const gen = ++generation;
    const quota = budget?.snapshot();
    if (quota?.next > Date.now())
      return schedule(quota.blocked ? 'limited' : 'saving', Math.max(1000, quota.next - Date.now() + 500));
    const active = () => !stopped && gen === generation;
    const retry = () =>
      schedule(
        'retry',
        Math.min(300000, 3000 * 2 ** Math.min(7, attempt++)) + Math.floor(Math.random() * 1500)
      );
    try {
      status({ state: 'checking' });
      const { makeConnection } = await load();
      if (!active()) return;
      const conn = (client = makeConnection(profile, key, () => active() && (!budget || budget.reserve())));
      let connected = false,
        startedAt = 0;
      conn.on('error', () => {});
      conn.on('streamEnd', () => {
        if (active()) schedule('ended', 60000);
      });
      conn.on('disconnected', () => {
        if (active() && connected) {
          if (Date.now() - startedAt > 120000) attempt = 0;
          retry();
        }
      });
      for (const type of ['chat', 'gift', 'like', 'follow', 'share', 'member', 'roomUser', 'subscribe'])
        conn.on(type, (e) => {
          if (active() && connected) receive(normalize(type, e));
        });
      timer = setTimeout(() => {
        if (active()) retry();
      }, 35000);
      timer.unref();
      const start = Date.now();
      const live = await conn.fetchIsLive();
      if (!active()) return;
      status({ state: live ? 'connecting' : 'offline', probe: Date.now() - start });
      if (!live) {
        attempt = 0;
        return schedule('offline', 60000);
      }
      const info = await conn.connect();
      if (!active()) {
        await conn.disconnect();
        return;
      }
      clearTimeout(timer);
      startedAt = Date.now();
      connected = true;
      status({
        state: 'connected',
        broadcast: String(info.roomId || conn.roomId || ''),
        connectedAt: Date.now(),
      });
    } catch (e) {
      if (!active()) return;
      const kind = e.constructor.name;
      if (kind === 'UserOfflineError') return schedule('offline', 60000);
      if (/RateLimit/.test(kind) || /rate.limit/i.test(e.message)) {
        // Connector 2.6 exposes retryAfter in ms and resetTime as epoch ms.
        const at = Date.now();
        const delay = Number.isFinite(e.retryAfter) && e.retryAfter > 0 ? e.retryAfter : 0;
        const reset = Number.isFinite(e.resetTime) && e.resetTime > at ? e.resetTime - at : 0;
        const wait = Math.max(30000, delay, reset) + 1000;
        const until = at + (delay || reset ? wait : /day/i.test(e.message) ? 3600000 : 300000);
        budget?.block(until);
        return schedule('limited', until - at);
      }
      const limit = budget?.snapshot();
      if (limit?.next > Date.now())
        return schedule(limit.blocked ? 'limited' : 'saving', Math.max(1000, limit.next - Date.now() + 500));
      retry();
    }
  }
  run();
  return () => {
    stopped = true;
    clear();
  };
}
