import { t, label as L, clock } from './live-language.js';
// Used by both keyboard row controls and drag/drop in the operator UI.
export function queueMoveIntent(snapshot, state, id, targetId) {
  const match = snapshot?.queueTag
    ? snapshot.queueTag === state.queueTag
    : Array.isArray(snapshot?.ids) && snapshot.ids.length === state.queue.length &&
      state.queue.every((x, i) => x.id === snapshot.ids[i]);
  if (!match) return { stale: true };
  const index = state.queue.findIndex(x => x.id === targetId);
  if (index < 0 || targetId === id || !state.queue.some(x => x.id === id)) return null;
  return { ...snapshot, id, index };
}
export function player({ node: n, button: btn, act, admin, get, notify }) {
  let yt,
    ready = false,
    started = false,
    loading = false,
    disposed = false,
    generation = 0,
    script = null,
    loaded = '',
    waiting = false,
    blocked = false,
    error = false,
    lastSeek = 0,
    offset = 0,
    best = Infinity,
    dragging = false,
    seek = null,
    manual = false,
    previous = false,
    votedId = '';
  const profile = admin ? 'streamer' : 'listener',
    key = 'malina-volume-' + profile;
  const stage = n('div', 'stage'),
    initialMount = n('div'),
    empty = n('div', 'cover', 'YouTube');
  let mount = initialMount;
  stage.append(mount, empty);
  const listenKey = 'malina-listen-' + profile;
  started = localStorage.getItem(listenKey) === '1';
  const title = n('h2', 'track'),
    artist = n('p', 'muted'),
    sync = n('span', 'sync'),
    elapsed = n('time'),
    length = n('time');
  const bar = n('input', 'timeline'),
    vol = n('input', 'volume');
  bar.type = vol.type = 'range';
  bar.disabled = !admin;
  bar.step = '0.1';
  bar.setAttribute('aria-label', t('Przewiń', 'Seek'));
  vol.setAttribute('aria-label', L('volume'));
  const muteKey = 'malina-muted-' + profile;
  const defaultVolume = admin ? 70 : 60;
  vol.value = localStorage.getItem(key) ?? defaultVolume;
  // Keep the user's local preference independently of the current YouTube video.
  let muted = localStorage.getItem(muteKey) === '1';
  const silent = () => muted || +vol.value === 0;
  function showMute() {
    const label = silent() ? t('Włącz dźwięk', 'Unmute') : L('mute');
    mute.textContent = silent() ? '×))' : '◖))';
    mute.title = label;
    mute.setAttribute('aria-label', label);
    mute.setAttribute('aria-pressed', String(silent()));
  }
  function volume() {
    if (!ready) return;
    if (silent()) yt.mute();
    yt.setVolume(+vol.value);
    if (!silent()) yt.unMute();
  }
  vol.oninput = () => {
    localStorage.setItem(key, vol.value);
    showMute();
    volume();
  };
  const mute = btn(
    '',
    () => {
      muted = !silent();
      if (!muted && +vol.value === 0) {
        vol.value = defaultVolume;
        localStorage.setItem(key, vol.value);
      }
      localStorage.setItem(muteKey, muted ? '1' : '0');
      showMute();
      volume();
    },
    'icon',
    L('mute')
  );
  mute.classList.add('mute-toggle');
  showMute();
  const pos = () => {
    const r = get();
    return Math.max(
      0,
      Math.min(
        r.current?.duration || 0,
        r.offset + (r.playing ? Math.max(0, Date.now() + offset - r.anchor) / 1000 : 0)
      )
    );
  };
  async function measure() {
    try {
      const before = Date.now(),
        response = await fetch('/api/live/time', { cache: 'no-store' }),
        { server } = await response.json(),
        after = Date.now();
      if (after - before < best + 30) {
        offset = server - (before + after) / 2;
        best = after - before;
      } else best += 20;
    } catch {}
  }
  function listeningButton() {
    const label = started ? t('Wyłącz odsłuch', 'Stop listening') : L('listen');
    listen.textContent = label;
    listen.title = label;
    listen.setAttribute('aria-label', label);
    listen.setAttribute('aria-pressed', String(started));
    listen.classList.toggle('listening-on', started);
    listen.disabled = false;
    listen.hidden = false;
  }
  function releasePlayer() {
    generation++;
    const old = yt;
    yt = undefined;
    ready = loading = false;
    loaded = '';
    waiting = blocked = error = manual = previous = false;
    old?.destroy();
    mount = n('div');
    stage.replaceChildren(mount, empty);
    stage.classList.remove('loaded');
  }
  function correct(force = false) {
    const r = get();
    if (disposed || !r || !started) return;
    if (!r.current) {
      // Retain the same authorized iframe and the user's listening choice while idle.
      if (ready && loaded) {
        loaded = '';
        waiting = blocked = error = manual = previous = false;
        yt.stopVideo();
      }
      empty.textContent = 'YouTube';
      empty.hidden = false;
      sync.textContent = t('Odsłuch włączony · czekam na utwór', 'Listening on · waiting for a track');
      return;
    }
    if (!ready) {
      ensurePlayer();
      return;
    }
    empty.hidden = true;
    const id = r.current.id,
      at = pos();
    if (loaded !== id) {
      loaded = id;
      error = blocked = false;
      waiting = true;
      manual = false;
      lastSeek = Date.now();
      if (silent()) yt.mute();
      yt[r.playing ? 'loadVideoById' : 'cueVideoById']({ videoId: r.current.video, startSeconds: at });
      previous = r.playing;
      volume();
      return;
    }
    if (error || blocked) return;
    const state = yt.getPlayerState();
    if (r.playing !== previous || force) {
      previous = r.playing;
      if (r.playing) {
        manual = false;
        yt.playVideo();
      } else yt.pauseVideo();
    }
    if (state === 3 || state === -1 || (waiting && !force)) {
      if (Date.now() - lastSeek > 14000) {
        sync.textContent = t('Sprawdź odtwarzacz YouTube · Synchronizuj', 'Check the YouTube player · Sync');
      } else sync.textContent = t('Buforowanie…', 'Buffering…');
      return;
    }
    if (state === 0) {
      sync.textContent = t('Koniec nagrania', 'Video ended');
      return;
    }
    if (state === 2 && r.playing && !force) {
      manual = true;
      sync.textContent = t('Pauza lokalna · Synchronizuj', 'Locally paused · Sync');
      return;
    }
    if (state === 1 && !r.playing) yt.pauseVideo();
    if (yt.getVideoData?.()?.video_id && yt.getVideoData().video_id !== r.current.video) return;
    // Seek only in the requested content when its duration agrees with Data API.
    if (yt.getDuration?.() > 0 && Math.abs(yt.getDuration() - r.current.duration) > 3) {
      sync.textContent = t('Oczekiwanie na utwór', 'Waiting for track');
      return;
    }
    const drift = Math.abs((yt.getCurrentTime() || 0) - at);
    sync.textContent = (drift < 0.8 ? '● ' : '↔ ') + drift.toFixed(2) + ' s';
    if (state === 5 && !r.playing && drift > 0.75 && Date.now() - lastSeek > 3500) {
      lastSeek = Date.now();
      if (silent()) yt.mute();
      yt.cueVideoById({ videoId: r.current.video, startSeconds: at });
      volume();
      return;
    }
    if ((force || (drift > 0.75 && Date.now() - lastSeek > 3500)) && !manual && state !== 5) {
      yt.seekTo(at, true);
      lastSeek = Date.now();
      if (!r.playing) yt.pauseVideo();
    }
  }
  function load() {
    if (disposed || !started || yt || loading || !window.YT?.Player) return;
    if (!get()?.current) return;
    loading = true;
    const token = ++generation;
    const active = () => !disposed && generation === token && started;
    try {
      yt = new window.YT.Player(mount, {
        videoId: get().current.video,
        width: '100%',
        height: '100%',
        host: 'https://www.youtube-nocookie.com',
        playerVars: {
          start: Math.floor(pos()),
          origin: location.origin,
          playsinline: 1,
          controls: 1,
          autoplay: 0,
        },
        events: {
          onReady() {
            if (!active()) return;
            ready = true;
            loading = false;
            volume();
            correct();
          },
          onStateChange(e) {
            if (!active()) return;
            if (ready && silent() && [1, 2, 5].includes(e.data)) yt.mute();
            waiting = e.data === 3 || e.data === -1;
            if (e.data === 1) blocked = manual = false;
          },
          onAutoplayBlocked() {
            if (!active()) return;
            blocked = true;
            sync.textContent = t(
              'Przeglądarka zablokowała dźwięk · Synchronizuj',
              'Browser blocked playback · Sync'
            );
          },
          onError(e) {
            if (!active()) return;
            error = true;
            sync.textContent = 'YouTube ' + e.data + ' · ' + L('unavailable');
          },
        },
      });
    } catch {
      releasePlayer();
      error = true;
      sync.textContent = L('unavailable');
    }
  }
  function ensurePlayer() {
    if (disposed || !started || loading || yt || error || !get()?.current) return;
    if (window.YT?.Player) return load();
    if (script) return;
    window.onYouTubeIframeAPIReady = load;
    script = n('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      script?.remove();
      script = null;
      error = true;
      sync.textContent = L('unavailable');
      notify(L('unavailable'));
    };
    document.head.append(script);
  }
  function start() {
    if (disposed) return;
    started = true;
    localStorage.setItem(listenKey, '1');
    listeningButton();
    if (ready) {
      if (error || blocked) loaded = '';
      error = blocked = manual = false;
      correct(true);
    } else {
      error = false;
      if (window.YT?.Player && !loading) load();
      else ensurePlayer();
    }
    update();
  }
  function stop() {
    started = false;
    localStorage.setItem(listenKey, '0');
    releasePlayer();
    old = undefined;
    listeningButton();
    update();
  }
  const listen = btn(L('listen'), () => (started ? stop() : start()), 'primary'),
    play = btn(
      '▶',
      () => {
        return act(get().playing ? 'pause' : 'play', { id: get().current?.id || '' });
      },
      'round',
      L('play')
    );
  listen.classList.add('listen-toggle');
  listeningButton();
  const skip = btn('▷❙', () => act('skip', { id: get().current.id }), 'icon', L('skip'));
  const vote = btn(
    '',
    async () => {
      const id = get().current?.id;
      if (!id || votedId === id) return;
      const result = await act('vote', { id });
      if (result) {
        votedId = id;
        update();
      }
    },
    'secondary'
  );
  const controls = n('div', 'row controls', ...(admin ? [play, skip] : []), listen, vote);
  const resync = btn(
    L('sync'),
    () => {
      measure();
      if (started) start();
    },
    'ghost'
  );
  const mix = n('div', 'row mix', mute, vol, resync, sync);
  const heading = n('div', 'eyebrow');
  const box = n(
    'section',
    'box deck',
    heading,
    stage,
    title,
    artist,
    n('div', 'row progress', elapsed, bar, length),
    controls,
    mix
  );
  function beginSeek() {
    const song = get()?.current;
    seek = admin && song ? { id: song.id, duration: song.duration } : null;
    dragging = !!seek;
  }
  function cancelSeek() {
    dragging = false;
    seek = null;
  }
  bar.onpointerdown = beginSeek;
  bar.onkeydown = (e) => {
    if (!e.repeat && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key))
      beginSeek();
  };
  bar.oninput = () => {
    if (!seek) beginSeek();
    if (seek) elapsed.textContent = clock(+bar.value);
  };
  bar.onchange = () => {
    const snapshot = seek;
    const song = get()?.current;
    const seconds = +bar.value;
    cancelSeek();
    if (!snapshot) return;
    if (song?.id !== snapshot.id || song.duration !== snapshot.duration) {
      notify(t('Utwór się zmienił. Przewiń ponownie.', 'Track changed. Seek again.'));
      return;
    }
    if (Number.isFinite(seconds) && seconds >= 0 && seconds < snapshot.duration)
      act('seek', { id: snapshot.id, duration: snapshot.duration, seconds });
  };
  // A press on an unchanged slider may produce no change event. Release
  // the gesture after the native event so the clock keeps updating.
  function endSeekGesture() {
    const snapshot = seek;
    setTimeout(() => { if (seek === snapshot) cancelSeek(); }, 0);
  }
  bar.onpointerup = endSeekGesture;
  bar.onkeyup = endSeekGesture;
  bar.onpointercancel = cancelSeek;
  bar.onblur = cancelSeek;
  let old, job;
  function update() {
    const s = get(),
      song = s.current;
    heading.textContent =
      'YouTube  /  ' + (!song ? L('player') : s.playing ? L('now') : t('Wstrzymano', 'Paused'));
    if (!song) {
      empty.textContent = 'YouTube';
      empty.hidden = false;
      stage.classList.remove('loaded');
    } else if (!started && old !== song.id) {
      const img = n('img');
      img.onerror = () => {
        if (empty.contains(img)) empty.textContent = 'YouTube';
      };
      img.src = 'https://i.ytimg.com/vi/' + song.video + '/hqdefault.jpg';
      img.alt = '';
      empty.replaceChildren(img);
      empty.hidden = false;
    } else if (started) empty.hidden = true;
    old = song?.id;
    title.textContent = song?.title || L('idle');
    artist.textContent = song
      ? [song.artist, song.name].filter(Boolean).join(' · ')
      : admin
        ? t('Dodaj link lub tytuł z YouTube', 'Add a YouTube link or title')
        : t('Tu pojawi się pierwszy utwór.', 'The first track will appear here.');
    bar.max = Math.max(0, (song?.duration || 0) - 0.1);
    bar.disabled = !admin || !song;
    length.textContent = clock(song?.duration);
    play.textContent = s.playing ? 'Ⅱ' : '▶';
    play.setAttribute('aria-label', L(s.playing ? 'pause' : 'play'));
    play.disabled = !song && !s.queue.length && !s.config?.fallback;
    skip.disabled = !song;
    resync.disabled = !song || !started;
    showMute();
    listeningButton();
    vote.hidden = !s.voting || !song;
    vote.textContent =
      (song?.id === votedId ? t('Głos oddany', 'Voted') : L('vote')) + ' ' + s.votes + '/' + s.threshold;
    vote.setAttribute('aria-pressed', String(!!song && song.id === votedId));
    vote.setAttribute('aria-disabled', String(!!song && song.id === votedId));
    if (!started) sync.textContent = t('Odsłuch wyłączony', 'Listening off');
    else if (!ready && song && !error) sync.textContent = t('Uruchamianie odsłuchu…', 'Starting playback…');
    correct();
  }
  measure();
  job = setInterval(() => {
    if (!dragging && get()) {
      elapsed.textContent = clock(pos());
      bar.value = pos();
      const left = Math.max(0, (get().current?.duration || 0) - pos());
      for (const item of document.querySelectorAll('[data-eta]'))
        item.textContent =
          (get().current && !get().playing ? 'Ⅱ ~' : '~') + clock(left + Number(item.dataset.eta));
    }
  }, 200);
  const align = setInterval(() => correct(), 850),
    timer = setInterval(measure, 30000);
  function visible() {
    if (!document.hidden) {
      measure();
      correct();
    }
  }
  document.addEventListener('visibilitychange', visible);
  return {
    box,
    update,
    pos,
    destroy() {
      clearInterval(job);
      clearInterval(align);
      clearInterval(timer);
      disposed = true;
      document.removeEventListener('visibilitychange', visible);
      releasePlayer();
    },
  };
}
