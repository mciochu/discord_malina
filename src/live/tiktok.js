export function normalize(type, e, now = Date.now()) {
  const u = e.user ?? {},
    ident = e.userIdentity ?? u.userIdentity ?? {},
    c = e.common ?? {};
  const name = String(u.displayId || u.uniqueId || u.nickname || '').slice(0, 64);
  const id = String(u.id || u.userId || name).slice(0, 72);
  const rawAccount = u.id || u.userId;
  const accountId =
    typeof rawAccount === 'string' || Number.isSafeInteger(rawAccount) ? String(rawAccount) : '';
  const raw = Number(c.createTime || e.createTime);
  const at = raw > 1e12 ? raw : raw * 1000;
  const logText = String(e.content ?? e.comment ?? '');
  const text = logText.slice(0, 350);
  return {
    type,
    name,
    id,
    accountId: /^\d{1,32}$/.test(accountId) ? accountId : '',
    mod: !!(ident.isModeratorOfAnchor || ident.isAnchor || u.isModerator || u.isAdmin),
    text,
    logText,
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
  // Each invocation is one deliberate attempt. Only the connection deadline uses a timer.
  let timer,
    client,
    stopped = false,
    connected = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    const prev = client;
    client = null;
    try {
      Promise.resolve(prev?.disconnect()).catch(() => {});
    } catch {}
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
      const conn = (client = makeConnection(profile, key, () => !stopped && (!budget || budget.reserve())));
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
      if (!live) return finish('offline', { probe, live: false });
      const quota = budget?.snapshot();
      if (quota?.next > Date.now())
        return finish(quota.blocked ? 'limited' : 'saving', { next: quota.next, probe, live: true });
      status({ state: 'connecting', probe, live: true });
      const info = await conn.connect();
      if (stopped) {
        await conn.disconnect();
        return;
      }
      clearTimeout(timer);
      connected = true;
      status({
        state: 'connected',
        live: true,
        broadcast: String(info.roomId || conn.roomId || ''),
        connectedAt: Date.now(),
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
        budget?.block(until);
        return finish('limited', { next: until });
      }
      const limit = budget?.snapshot();
      if (limit?.next > Date.now()) return finish(limit.blocked ? 'limited' : 'saving', { next: limit.next });
      finish('failed');
    }
  }
  run();
  return stop;
}
