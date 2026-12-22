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
    if (/test/.test(path[6])) query.test = '1';
  }
  var compat = path[2] === 'tiktok' || query.mode === 'tiktok';
  var kind = ['now', 'queue', 'alert', 'chat'].indexOf(query.kind) >= 0 ? query.kind : 'now';
  var room = query.id || '',
    token = query.token || location.hash.slice(1);
  var test = query.test === '1',
    root = document.getElementById('root'),
    status = document.getElementById('status');
  var state = null,
    transport = '',
    message = '',
    socket,
    retry,
    pollTimer,
    alertTimer,
    stopped = false,
    retryAt = 0;
  var demo = { title: 'Malina LIVE • Test Overlay', artist: 'Demo', name: 'Malina', duration: 180 };
  var clearDemo,
    start = Date.now(),
    heartbeat;
  function progress() {
    var bar = document.getElementById('progress');
    if (!bar) return;
    var sec = (Date.now() - start) / 1000;
    bar.style.width = (100 * ((sec + 42) % 180)) / 180 + '%';
    document.getElementById('elapsed').textContent = clock((sec + 42) % 180) + ' / 3:00';
  }
  var payload = { room: room, token: token, kind: kind, op: 'snapshot' };
  if (query.bg === 'green') document.body.className = 'green';
  if (compat) document.body.className += ' compat';
  function fit() {
    var box = root.firstChild;
    if (!box) return;
    var width = window.innerWidth,
      height = window.innerHeight - (test ? status.offsetHeight + 6 : 0);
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
    status.hidden = !test;
    if (test)
      status.textContent =
        'TEST • Malina LIVE | ' +
        (compat ? 'TikTok' : 'OBS') +
        ' | ' +
        kind +
        ' | ' +
        msg +
        ' | ' +
        (transport || 'no transport') +
        ' | ' +
        window.innerWidth +
        ' × ' +
        window.innerHeight;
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
    clearInterval(heartbeat);
    var s = state || {},
      pl = s.lang === 'pl';
    var labels = pl
      ? { now: 'Teraz gra', queue: 'Kolejka', alert: 'Nowe zamówienie', chat: 'Czat LIVE' }
      : { now: 'Now playing', queue: 'Up next', alert: 'New request', chat: 'LIVE chat' };
    var items =
      kind === 'chat'
        ? s.chat || []
        : kind === 'queue'
          ? s.queue || []
          : kind === 'alert'
            ? s.alert && s.alert.song && s.alert.at + 6500 > (s.server || Date.now())
              ? [s.alert.song]
              : []
            : s.current
              ? [s.current]
              : [];
    if (test) items = kind === 'chat' ? [{ name: 'Viewer', text: 'Overlay is visible!' }] : [demo];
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
    items.slice(0, 6).forEach(function (item) {
      if (kind === 'chat') {
        var line = el('div', 'comment'),
          name = el('b', '', item.name || '');
        name.style.color = color;
        line.appendChild(name);
        line.appendChild(document.createTextNode('  ' + (item.text || '')));
        box.appendChild(line);
      } else if (!item.duration && !item.video) {
        box.appendChild(el('div', 'comment', item.title));
      } else {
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
        row.appendChild(image);
        var details = el('div', 'details');
        details.appendChild(el('strong', '', item.title || ''));
        details.appendChild(el('span', '', (item.artist || '') + (item.name ? ' · ' + item.name : '')));
        row.appendChild(details);
        var duration = el('span', 'duration', clock(item.duration));
        var simulate = (s.demo || test) && kind === 'now';
        if (simulate) duration.id = 'elapsed';
        row.appendChild(duration);
        box.appendChild(row);
        if (simulate) {
          var track = el('div', 'track'),
            bar = el('div', 'bar');
          bar.id = 'progress';
          bar.style.backgroundColor = color;
          track.appendChild(bar);
          box.appendChild(track);
        }
      }
    });
    root.appendChild(box);
    clearInterval(heartbeat);
    if (document.getElementById('progress')) {
      progress();
      heartbeat = setInterval(progress, 500);
    }
    fit();
    if (kind === 'alert' && !test && !s.demo && s.alert) {
      alertTimer = setTimeout(
        function () {
          root.textContent = '';
        },
        Math.max(0, s.alert.at + 6500 - (s.server || Date.now()))
      );
    }
  }
  function receive(event) {
    if (event.type === 'alert' && state && kind === 'alert' && !state.demo) {
      state.server = Date.now();
      state.alert = { song: event.data, at: state.server };
      draw();
    }
    if (event.type === 'state') {
      clearTimeout(clearDemo);
      state = event.data;
      if (state.demo && !test) {
        clearDemo = setTimeout(
          function () {
            if (state && state.demo) {
              state = null;
              draw();
            }
          },
          Math.max(0, state.demoUntil - state.server) + 250
        );
      }
      draw();
      report('Connected');
    } else if (event.type === 'chat' && state && kind === 'chat' && !state.demo) {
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
    test = true;
    draw();
    report(!room && !token ? 'Demo only – no live connection' : 'Missing link');
    return;
  }
  draw();
  connect();
  window.addEventListener('beforeunload', function () {
    stopped = true;
    clearTimeout(retry);
    clearTimeout(pollTimer);
    clearTimeout(clearDemo);
    clearInterval(heartbeat);
    clearTimeout(alertTimer);
    if (socket) socket.close();
  });
})();
