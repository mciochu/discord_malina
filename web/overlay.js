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
  function draw() {
    clearTimeout(alertTimer);
    var s = state || {},
      pl = s.lang === 'pl';
    var labels = pl
      ? { now: 'Teraz gra', queue: 'Kolejka', alert: 'Nowe zamówienie', chat: 'Czat LIVE' }
      : { now: 'Now playing', queue: 'Queue', alert: 'New request', chat: 'LIVE chat' };
    var items =
      kind === 'chat'
        ? s.chat || []
        : kind === 'queue'
          ? [s.current].concat((s.queue || []).slice(0, 5))
          : kind === 'alert'
            ? s.alert && s.alert.song && s.alert.at + 6500 > (s.server || Date.now())
              ? [s.alert.song]
              : []
            : s.current
              ? [s.current]
              : [];
    if (kind === 'queue') while (items.length < 6) items.push(null);
    root.textContent = '';
    if (!items.length && compat && kind !== 'alert' && state) {
      items = [
        {
          title: pl ? 'Czekam na utwór' : 'Waiting for music',
          name: 'Malina LIVE',
          text: pl ? 'Czekam na czat' : 'Waiting for chat',
        },
      ];
    }
    if (!items.length) return;
    var box = el('section', 'overlaybox ' + kind),
      color = /^#[0-9a-f]{6}$/i.test(s.color || '') ? s.color : '#e34b65';
    var alpha = typeof s.opacity === 'number' ? Math.min(1, Math.max(0, s.opacity / 100)) : 0.9;
    box.style.backgroundColor = 'rgba(20,16,24,' + alpha + ')';
    box.style.borderLeftColor = color;
    box.style.fontSize = (typeof s.scale === 'number' ? s.scale : 100) + '%';
    var label = el('div', 'label', labels[kind]);
    label.style.color = color;
    box.appendChild(label);
    items.slice(0, 6).forEach(function (item, index) {
      if (kind === 'chat') {
        var line = el('div', 'comment'),
          name = el('b', '', item.name || '');
        name.style.color = color;
        line.appendChild(name);
        line.appendChild(document.createTextNode('  ' + (item.text || '')));
        box.appendChild(line);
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
        } else if (kind !== 'queue') row.appendChild(image);
        var details = el('div', 'details');
        details.appendChild(el('strong', '', item.title || (index ? '—' : pl ? 'Czekam na utwór' : 'Waiting for music')));
        details.appendChild(el('span', '', (item.artist || '') + (item.name ? ' · ' + item.name : '')));
        row.appendChild(details);
        var duration = el('span', 'duration', item.duration ? clock(item.duration) : '');
        row.appendChild(duration);
        box.appendChild(row);
      }
    });
    root.appendChild(box);
    fit();
    if (kind === 'alert' && s.alert) {
      alertTimer = setTimeout(
        function () {
          root.textContent = '';
        },
        Math.max(0, s.alert.at + 6500 - (s.server || Date.now()))
      );
    }
  }
  function receive(event) {
    if (event.type === 'alert' && state && kind === 'alert') {
      state.server = Date.now();
      state.alert = { song: event.data, at: state.server };
      draw();
    }
    if (event.type === 'state') {
      state = event.data;
      draw();
      report('Connected');
    } else if (event.type === 'chat' && state && kind === 'chat') {
      state.chat = event.data.length ? (state.chat || []).concat(event.data).slice(-6) : [];
      draw();
    }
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
  connect();
  window.addEventListener('beforeunload', function () {
    stopped = true;
    clearTimeout(retry);
    clearTimeout(pollTimer);
    clearTimeout(alertTimer);
    if (socket) socket.close();
  });
})();
