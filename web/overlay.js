(function () {
  'use strict';
  var query = Object.create(null);
  location.search
    .slice(1)
    .split('&')
    .forEach(function (part) {
      var p = part.split('=');
      try {
        query[decodeURIComponent(p[0])] = decodeURIComponent(p.slice(1).join('=').replace(/\+/g, ' '));
      } catch (_) {}
    });
  var path = location.pathname.split('/');
  if (path[2] === 'obs' || path[2] === 'tiktok') {
    query.kind = path[3];
    query.id = path[4];
    query.token = path[5];
    if (/green/.test(path[6])) query.bg = 'green';
  }
  var compat = path[2] === 'tiktok' || query.mode === 'tiktok';
  var kind = ['now', 'queue', 'alert', 'chat'].indexOf(query.kind) >= 0 ? query.kind : 'now';
  var room = query.id || '',
    token = query.token || location.hash.slice(1);
  var root = document.getElementById('root');
  var state = null,
    transport = '',
    message = '',
    socket,
    retry,
    pollTimer,
    alertTimer,
    stopped = false,
    retryAt = 0;
  var payload = { room: room, token: token, kind: kind, op: 'snapshot' };
  if (query.bg === 'green') document.body.className = 'green';
  if (compat) document.body.className += ' compat';
  function fit() {
    var box = root.firstChild;
    if (!box) return;
    var width = window.innerWidth,
      height = window.innerHeight;
    box.style.width = Math.max(360, width) + 'px';
    box.style.transform =
      'scale(' + Math.min(1, width / box.offsetWidth, Math.max(12, height) / box.offsetHeight) + ')';
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function report(msg) {
    message = msg;
    root.setAttribute('data-connection', msg === 'Connected' ? transport : msg);
    fit();
  }
  window.addEventListener('resize', function () {
    report(message);
  });
  function clock(n) {
    n = Math.max(0, Math.floor(Number(n) || 0));
    return Math.floor(n / 60) + ':' + ('0' + (n % 60)).slice(-2);
  }
  // Keep the viewport scaler separate from the animated surface. A snapshot
  // with the same visible content updates the clock, not the DOM.
  var signature = '',
    previousItems = [],
    rendered = false,
    offset = 0,
    lastAlert = '';
  var activeAlert = null,
    pendingAlerts = [],
    seenAlerts = [],
    alertSnapshot = false,
    displayUntil = 0;
  function alertKey(a) {
    return a && (a.id || trackKey(a.song) + ':' + a.at);
  }
  function alertDuration(s) {
    return Math.max(4, Math.min(15, Number(s.alertSeconds) || 7)) * 1000;
  }
  function nextAlert() {
    activeAlert = null;
    while (pendingAlerts.length) {
      var candidate = pendingAlerts.shift();
      if (serverNow() - candidate.at < 45000) {
        activeAlert = candidate;
        displayUntil = Date.now() + alertDuration(state || {});
        break;
      }
    }
  }
  function collectAlerts(s) {
    var events = (Array.isArray(s.alerts) ? s.alerts : s.alert ? [s.alert] : []).slice(-8);
    events.forEach(function (a) {
      if (!a || !a.song || typeof a.at !== 'number' || serverNow() - a.at >= 45000) return;
      var id = alertKey(a);
      if (seenAlerts.indexOf(id) >= 0) return;
      seenAlerts.push(id);
      // First snapshot: display only a fresh current alert, not old history.
      if (alertSnapshot || (s.alert && id === alertKey(s.alert))) pendingAlerts.push(a);
    });
    alertSnapshot = true;
    seenAlerts = seenAlerts.slice(-64);
    pendingAlerts = pendingAlerts.slice(-6);
    if (!activeAlert) nextAlert();
  }
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function motion(s, ms) {
    return s.motion === false || reduced
      ? 0
      : Math.round((ms * 100) / Math.max(50, Math.min(200, Number(s.motionSpeed) || 100)));
  }
  function animate(node, cls, ms, s) {
    var duration = motion(s, ms);
    if (!duration) return;
    node.className += ' ' + cls;
    node.style.animationDuration = duration + 'ms';
  }
  function trackKey(item) {
    return (item && (item.id || item.video || item.title)) || '';
  }
  function chatKey(item) {
    return item.id || [item.at, item.name, item.text].join(':');
  }
  function serverNow() {
    return Date.now() + offset;
  }
  function elapsed(s) {
    if (!s.current) return 0;
    return Math.max(
      0,
      Math.min(
        s.current.duration || 0,
        (Number(s.offset) || 0) +
          (s.playing ? Math.max(0, serverNow() - (Number(s.anchor) || serverNow())) / 1000 : 0)
      )
    );
  }
  function sourceName(source, pl) {
    return (
      { tiktok: 'TikTok', discord: 'Discord', web: 'WWW', playlist: pl ? 'Playlista' : 'Playlist' }[source] ||
      ''
    );
  }
  function updateClock() {
    if (!state || (kind !== 'now' && kind !== 'queue')) return;
    var s = state,
      pos = elapsed(s),
      duration = (s.current && s.current.duration) || 0;
    var fill = root.querySelector('.progress-fill'),
      time = root.querySelector('.progress-time');
    if (fill) fill.style.width = (duration ? (pos / duration) * 100 : 0) + '%';
    if (time)
      time.textContent =
        clock(pos) +
        ' / ' +
        clock(duration) +
        (!s.playing ? ' · ' + (s.lang === 'pl' ? 'Pauza' : 'Paused') : '');
    var left = Math.max(0, duration - pos),
      etas = root.querySelectorAll('[data-eta]');
    for (var i = 0; i < etas.length; i++) {
      etas[i].textContent =
        (s.current && !s.playing ? 'Ⅱ ' : '~') + clock(left + Number(etas[i].getAttribute('data-eta')));
    }
  }
  function draw() {
    var s = state || {},
      pl = s.lang === 'pl';
    var labels = pl
      ? { now: 'Teraz gra', queue: 'Kolejka', alert: 'Nowe zamówienie', chat: 'Czat LIVE' }
      : { now: 'Now playing', queue: 'Queue', alert: 'New request', chat: 'LIVE chat' };
    var alert = activeAlert,
      alertId = alertKey(alert);
    var items =
      kind === 'chat'
        ? (s.chat || []).slice(-6)
        : kind === 'queue'
          ? [s.current].concat((s.queue || []).slice(0, 5))
          : kind === 'alert'
            ? alert && alert.song
              ? [alert.song]
              : []
            : s.current
              ? [s.current]
              : [];
    if (kind === 'queue') while (items.length < 6) items.push(null);
    if (!items.length && compat && kind !== 'alert' && state)
      items = [
        {
          title: pl ? 'Czekam na utwór' : 'Waiting for music',
          name: 'Malina LIVE',
          text: pl ? 'Czekam na czat' : 'Waiting for chat',
        },
      ];
    var appearance = [
      s.lang,
      s.color,
      s.scale,
      s.opacity,
      s.motion,
      s.motionSpeed,
      s.font,
      s.rounding,
      s.spacing,
      s.compact,
      s.showProgress,
      s.showSource,
      s.showEta,
      s.alertSeconds,
    ];
    var nextSignature = JSON.stringify([
      appearance,
      items,
      kind === 'queue' || kind === 'now' ? s.playing : null,
      kind === 'alert' && items.length ? alertId : null,
    ]);
    if (signature === nextSignature) {
      updateClock();
      return;
    }
    signature = nextSignature;
    clearTimeout(alertTimer);
    root.textContent = '';
    if (!items.length) {
      previousItems = [];
      return;
    }
    var frame = el('div', 'overlayframe'),
      box = el('section', 'overlaybox ' + kind + (s.compact ? ' compact' : ''));
    frame.appendChild(box);
    var color = /^#[0-9a-f]{6}$/i.test(s.color || '') ? s.color : '#e34b65';
    var alpha = typeof s.opacity === 'number' ? Math.min(1, Math.max(0, s.opacity / 100)) : 0.9;
    box.style.backgroundColor = 'rgba(20,16,24,' + alpha + ')';
    box.style.borderLeftColor = color;
    box.style.fontSize = (typeof s.scale === 'number' ? s.scale : 100) + '%';
    box.style.borderRadius = Math.max(0, Math.min(24, s.rounding == null ? 10 : Number(s.rounding))) + 'px';
    box.style.padding = (s.compact ? 6 : 12) + 'px ' + (s.compact ? 10 : 16) + 'px';
    box.style.fontFamily =
      {
        classic: 'Arial, sans-serif',
        modern: 'Trebuchet MS, Arial, sans-serif',
        mono: 'Consolas, monospace',
      }[s.font] || 'Arial, sans-serif';
    var heading =
      kind === 'alert' && alert.type === 'skipped'
        ? pl
          ? alert.byVote
            ? 'Pominięto głosowaniem'
            : 'Pominięto utwór'
          : alert.byVote
            ? 'Skipped by vote'
            : 'Track skipped'
        : labels[kind];
    var label = el('div', 'label', heading);
    label.style.color = color;
    label.style.marginBottom =
      2 + Math.max(0, Math.min(12, s.spacing == null ? 6 : Number(s.spacing))) + 'px';
    box.appendChild(label);
    var moves = [],
      ids = items.map(kind === 'chat' ? chatKey : trackKey),
      eta = 0;
    var chat = kind === 'chat' ? el('div', 'chat-lines') : null;
    if (chat) box.appendChild(chat);
    items.slice(0, 6).forEach(function (item, index) {
      if (kind === 'chat') {
        var line = el('div', 'comment'),
          name = el('b', '', item.name || '');
        name.style.color = color;
        line.appendChild(name);
        line.appendChild(document.createTextNode('  ' + (item.text || '')));
        line.style.marginBottom = Math.max(0, Math.min(12, s.spacing == null ? 6 : Number(s.spacing))) + 'px';
        chat.appendChild(line);
        if (rendered && previousItems.indexOf(ids[index]) < 0) animate(line, 'motion-rise', 400, s);
      } else if (kind !== 'queue' && !item.duration && !item.video) {
        box.appendChild(el('div', 'comment', item.title));
      } else {
        item = item || {};
        var row = el('div', 'song'),
          placeholder = el('div', 'thumb'),
          image = placeholder;
        if (!compat && /^[A-Za-z0-9_-]{11}$/.test(item.video || '')) {
          var img = el('img', 'thumb');
          img.alt = '';
          img.src = 'https://i.ytimg.com/vi/' + item.video + '/mqdefault.jpg';
          img.onerror = function () {
            if (img.parentNode) img.parentNode.replaceChild(placeholder, img);
          };
          image = img;
        }
        if (kind === 'queue') {
          if (!index) {
            row.className += ' current';
            row.style.borderLeftColor = color;
          }
          row.appendChild(el('div', 'slot', index ? String(index) : s.playing ? '▶' : s.current ? 'Ⅱ' : '–'));
        }
        if (kind === 'queue' && !compat) {
          var cover = el('div', 'cover');
          if (item.title) cover.appendChild(image);
          row.appendChild(cover);
        } else if (kind !== 'queue' && !s.compact) row.appendChild(image);
        var details = el('div', 'details');
        details.appendChild(
          el('strong', '', item.title || (index ? '—' : pl ? 'Czekam na utwór' : 'Waiting for music'))
        );
        var sub = el('span', 'subtitle');
        var src = s.showSource !== false && sourceName(item.source, pl);
        if (src) {
          var sourceBadge = el('b', 'source-badge', src);
          sourceBadge.style.color = color;
          sub.appendChild(sourceBadge);
        }
        sub.appendChild(document.createTextNode([item.artist, item.name].filter(Boolean).join(' · ')));
        details.appendChild(sub);
        row.appendChild(details);
        var duration = el('span', 'duration', item.duration ? clock(item.duration) : '');
        if (kind === 'queue' && index && item.title && s.showEta !== false) {
          var wait = el('small', 'eta');
          wait.setAttribute('data-eta', String(eta));
          duration.appendChild(wait);
        }
        if (kind === 'queue' && index && item.duration) eta += item.duration;
        row.appendChild(duration);
        box.appendChild(row);
        if (kind === 'queue' && ids[index] && rendered) {
          var before = previousItems.indexOf(ids[index]);
          if (before >= 0 && before !== index) moves.push({ row: row, delta: before - index });
          else if (before < 0) animate(row, 'motion-rise', 420, s);
        }
        if (kind === 'now' && rendered && ids[index] !== previousItems[index])
          animate(row, 'motion-side', 480, s);
      }
    });
    if (kind === 'now' && s.current && s.showProgress !== false) {
      var progress = el('div', 'progress-track'),
        fill = el('div', 'progress-fill');
      fill.style.backgroundColor = color;
      progress.appendChild(fill);
      box.appendChild(progress);
      box.appendChild(el('div', 'progress-time'));
    }
    if (kind === 'alert' && alert.type !== 'skipped') {
      var meta = [];
      if (alert.position != null)
        meta.push(
          alert.position === 0
            ? pl
              ? 'Teraz gra'
              : 'Now playing'
            : (pl ? 'Pozycja #' : 'Position #') + alert.position
        );
      if (s.showEta !== false && alert.position > 0 && typeof alert.waitSeconds === 'number')
        meta.push(
          (alert.waitingPaused ? (pl ? 'Pauza · po wznowieniu ~' : 'Paused · after resume ~') : '~') +
            clock(alert.waitSeconds)
        );
      if (meta.length) box.appendChild(el('div', 'alert-meta', meta.join(' · ')));
    }
    root.appendChild(frame);
    fit();
    updateClock();
    var moveMs = motion(s, 420);
    if (moveMs && moves.length) {
      moves.forEach(function (m) {
        m.row.style.transform = 'translateY(' + m.delta * m.row.offsetHeight + 'px)';
      });
      // Force the initial transform before the transition starts, without
      // changing slot dimensions or restarting on heartbeat/poll snapshots.
      void frame.offsetHeight;
      moves.forEach(function (m) {
        m.row.style.transition = 'transform ' + moveMs + 'ms cubic-bezier(.2,.8,.2,1)';
        m.row.style.transform = 'translateY(0)';
      });
    }
    if (kind === 'alert' && alert) {
      if (lastAlert !== alertId) animate(box, 'motion-drop', 550, s);
      lastAlert = alertId;
      var remaining = Math.max(0, displayUntil - Date.now());
      var exit = motion(s, 350);
      alertTimer = setTimeout(
        function () {
          if (root.firstChild !== frame) return;
          box.className = box.className.replace(/ motion-drop/g, '');
          animate(box, 'motion-out', 350, s);
          alertTimer = setTimeout(function () {
            if (root.firstChild !== frame) return;
            nextAlert();
            draw();
          }, exit);
        },
        Math.max(0, remaining - exit)
      );
    }
    previousItems = ids;
    rendered = !!state;
  }
  function receive(event) {
    if (event.type === 'state') {
      state = event.data;
      if (typeof state.server === 'number') offset = state.server - Date.now();
      if (kind === 'alert') collectAlerts(state);
      draw();
      report('Connected');
    } else if (event.type === 'chat' && state && kind === 'chat') {
      var combined = event.data.length ? (state.chat || []).concat(event.data) : [];
      var unique = [];
      combined.forEach(function (item) {
        if (
          !unique.some(function (x) {
            return chatKey(x) === chatKey(item);
          })
        )
          unique.push(item);
      });
      state.chat = unique.slice(-6);
      draw();
    }
    // "alert" is a legacy duplicate of the state event. Ignoring it avoids
    // replaying an animation or extending its timeout after reconnect.
  }
  function fallback() {
    if (stopped || pollTimer) return;
    transport = 'HTTPS polling';
    report('Connecting');
    retryAt = Date.now() + 30000;
    function next() {
      pollTimer = null;
      if (stopped) return;
      if (window.WebSocket && location.protocol === 'https:' && Date.now() >= retryAt) return connect();
      var xhr = new XMLHttpRequest();
      xhr.open(
        'GET',
        '/api/live/overlay?room=' + encodeURIComponent(room) + '&kind=' + encodeURIComponent(kind),
        true
      );
      xhr.timeout = 8000;
      xhr.setRequestHeader('Authorization', 'Bearer ' + token);
      function finish() {
        if (!stopped) pollTimer = setTimeout(next, 4000);
      }
      xhr.onload = function () {
        if (xhr.status === 200) {
          try {
            receive({ type: 'state', data: JSON.parse(xhr.responseText) });
          } catch (_) {
            report('Invalid response');
          }
        } else if (xhr.status === 400 || xhr.status === 403) {
          state = null;
          activeAlert = null;
          pendingAlerts = [];
          draw();
          report('Invalid or revoked link');
          return;
        } else report('HTTP ' + xhr.status);
        finish();
      };
      xhr.onerror = xhr.ontimeout = function () {
        report('Reconnecting');
        finish();
      };
      xhr.send();
    }
    next();
  }
  function connect() {
    if (stopped) return;
    if (!window.WebSocket || location.protocol !== 'https:') return fallback();
    var ws;
    function lost() {
      if (socket !== ws) return;
      clearTimeout(retry);
      socket = null;
      ws.onclose = ws.onerror = ws.onmessage = ws.onopen = null;
      try {
        ws.close();
      } catch (_) {}
      if (!stopped) fallback();
    }
    try {
      ws = new WebSocket('wss://' + location.host + '/api/live/overlay-ws');
      socket = ws;
      transport = 'WSS';
      report('Connecting');
      retry = setTimeout(lost, 6000);
      ws.onopen = function () {
        try {
          ws.send(JSON.stringify(payload));
        } catch (_) {
          lost();
        }
      };
      ws.onmessage = function (e) {
        try {
          var event = JSON.parse(e.data);
          if (event.type !== 'heartbeat') receive(event);
          clearTimeout(retry);
          retry = setTimeout(lost, 40000);
        } catch (_) {
          lost();
        }
      };
      ws.onerror = ws.onclose = lost;
    } catch (_) {
      fallback();
    }
  }
  if (!/^[\w-]{36}$/.test(room) || !/^[\w-]{43}$/.test(token)) {
    root.textContent = '';
    return;
  }
  draw();
  var progressTimer = kind === 'now' || kind === 'queue' ? setInterval(updateClock, 250) : null;
  connect();
  window.addEventListener('beforeunload', function () {
    stopped = true;
    clearTimeout(retry);
    clearTimeout(pollTimer);
    clearTimeout(alertTimer);
    clearInterval(progressTimer);
    if (socket) socket.close();
  });
})();
