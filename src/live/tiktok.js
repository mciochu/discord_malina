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
export function watch({ profile, key, status, receive, load = () => import('./provider/tiktok.js') }) {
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
    timer = setTimeout(run, wait);
    timer.unref();
  }
  async function run() {
    const gen = ++generation;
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
      const conn = (client = makeConnection(profile, key));
      let connected = false;
      conn.on('error', () => {});
      conn.on('streamEnd', () => {
        if (active()) schedule('ended', 60000);
      });
      conn.on('disconnected', () => {
        if (active() && connected) retry();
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
      attempt = 0;
      connected = true;
      status({
        state: 'connected',
        broadcast: String(info.roomId || conn.roomId || ''),
        connectedAt: Date.now(),
      });
    } catch (e) {
      if (!active()) return;
      const kind = e.constructor.name;
      if (kind === 'UserOfflineError') schedule('offline', 60000);
      else if (/RateLimit/.test(kind) || /rate.limit/i.test(e.message))
        schedule('limited', /day/i.test(e.message) ? 3600000 : 300000);
      else retry();
    }
  }
  run();
  return () => {
    stopped = true;
    clear();
  };
}
