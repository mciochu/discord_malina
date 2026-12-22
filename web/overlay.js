(function () {
  'use strict';
  var query = {};
  location.search.slice(1).split('&').forEach(function (part) {
    var p = part.split('=');
    try { query[decodeURIComponent(p[0])] = decodeURIComponent(p.slice(1).join('=').replace(/\+/g, ' ')); } catch (_) {}
  });
  var kind = ['now', 'queue', 'alert', 'chat'].indexOf(query.kind) >= 0 ? query.kind : 'now';
  var room = query.id || '', token = query.token || location.hash.slice(1);
  var test = query.test === '1', root = document.getElementById('root'), status = document.getElementById('status');
  var state = null, transport = '', message = '', socket, retry, pollTimer, alertTimer, stopped = false, retryAt = 0;
  var demo = { title: 'Malina LIVE – sample song', artist: 'Overlay test', name: 'Viewer', duration: 180 };
  var payload = { room: room, token: token, kind: kind, op: 'snapshot' };
  if (query.bg === 'green') document.body.className = 'green';
  function el(tag, cls, text) {
    var e = document.createElement(tag); if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text; return e;
  }
  function report(msg) {
    message = msg; status.hidden = !test;
    if (test) status.textContent = 'Malina LIVE | ' + kind + ' | ' + msg + ' | ' +
      (transport || 'no transport') + ' | ' + window.innerWidth + ' × ' + window.innerHeight;
  }
  window.addEventListener('resize', function () { report(message); });
  function clock(n) { n = Math.max(0, Math.floor(Number(n) || 0)); return Math.floor(n / 60) + ':' + ('0' + n % 60).slice(-2); }
  function draw() {
    clearTimeout(alertTimer);
    var s = state || {}, pl = s.lang === 'pl';
    var labels = pl ? { now: 'Teraz gra', queue: 'Kolejka', alert: 'Nowe zamówienie', chat: 'Czat LIVE' } :
      { now: 'Now playing', queue: 'Up next', alert: 'New request', chat: 'LIVE chat' };
    var items = kind === 'chat' ? (s.chat || []) : kind === 'queue' ? (s.queue || []) :
      kind === 'alert' ? (s.alert && s.alert.song && s.alert.at + 6500 > (s.server || Date.now()) ? [s.alert.song] : []) :
      (s.current ? [s.current] : []);
    if (!items.length && test) items = kind === 'chat' ? [{ name: 'Viewer', text: 'Overlay is visible!' }] : [demo];
    root.textContent = '';
    if (!items.length) return;
    var box = el('section', 'overlaybox ' + kind), color = /^#[0-9a-f]{6}$/i.test(s.color || '') ? s.color : '#e34b65';
    var alpha = typeof s.opacity === 'number' ? Math.min(1, Math.max(0, s.opacity / 100)) : .9;
    box.style.backgroundColor = 'rgba(20,16,24,' + alpha + ')';
    box.style.borderLeftColor = color;
    box.style.fontSize = (typeof s.scale === 'number' ? s.scale : 100) + '%';
    var label = el('div', 'label', labels[kind]); label.style.color = color; box.appendChild(label);
    items.slice(0, 6).forEach(function (item) {
      if (kind === 'chat') {
        var line = el('div', 'comment'), name = el('b', '', item.name || '');
        name.style.color = color; line.appendChild(name); line.appendChild(document.createTextNode('  ' + (item.text || ''))); box.appendChild(line);
      } else {
        var row = el('div', 'song'), placeholder = el('div', 'thumb'), image = placeholder;
        if (/^[A-Za-z0-9_-]{11}$/.test(item.video || '')) {
          var img = el('img', 'thumb'); img.alt = ''; img.src = 'https://i.ytimg.com/vi/' + item.video + '/mqdefault.jpg';
          img.onerror = function () { if (img.parentNode) img.parentNode.replaceChild(placeholder, img); }; image = img;
        }
        row.appendChild(image);
        var details = el('div', 'details');
        details.appendChild(el('strong', '', item.title || ''));
        details.appendChild(el('span', '', (item.artist || '') + (item.name ? ' · ' + item.name : '')));
        row.appendChild(details); row.appendChild(el('span', 'duration', clock(item.duration))); box.appendChild(row);
      }
    });
    root.appendChild(box);
    if (kind === 'alert' && !test && s.alert) {
      alertTimer = setTimeout(function () { root.textContent = ''; }, Math.max(0, s.alert.at + 6500 - (s.server || Date.now())));
    }
  }
  function receive(event) {
    if (event.type === 'state') { state = event.data; draw(); report('Connected'); }
    else if (event.type === 'chat' && state && kind === 'chat') {
      state.chat = event.data.length ? (state.chat || []).concat(event.data).slice(-6) : []; draw();
    }
  }
  function fallback() {
    if (stopped || pollTimer) return;
    transport = 'HTTPS polling'; report('Connecting'); retryAt = Date.now() + 60000;
    function next() {
      pollTimer = null;
      if (stopped) return;
      if (window.WebSocket && location.protocol === 'https:' && Date.now() >= retryAt) return connect();
      var xhr = new XMLHttpRequest();
      xhr.open('GET', '/api/live/overlay?room=' + encodeURIComponent(room) + '&kind=' + encodeURIComponent(kind), true);
      xhr.timeout = 8000; xhr.setRequestHeader('Authorization', 'Bearer ' + token);
      function finish() { pollTimer = setTimeout(next, 4000); }
      xhr.onload = function () {
        if (xhr.status === 200) { try { receive({ type: 'state', data: JSON.parse(xhr.responseText) }); } catch (_) { report('Invalid response'); } }
        else { state = null; draw(); report(xhr.status === 400 || xhr.status === 403 ? 'Invalid or revoked link' : 'HTTP ' + xhr.status); }
        finish();
      };
      xhr.onerror = xhr.ontimeout = function () { state = null; draw(); report('Reconnecting'); finish(); };
      xhr.send();
    }
    next();
  }
  function connect() {
    if (!window.WebSocket || location.protocol !== 'https:') return fallback();
    try {
      socket = new WebSocket('wss://' + location.host + '/api/live/overlay-ws');
      transport = 'WSS'; report('Connecting');
      retry = setTimeout(function () { socket.close(); }, 6000);
      socket.onopen = function () { socket.send(JSON.stringify(payload)); };
      socket.onmessage = function (e) {
        try {
          var event = JSON.parse(e.data); clearTimeout(retry); receive(event);
        } catch (_) {}
      };
      socket.onerror = function () { socket.close(); };
      socket.onclose = function () {
        clearTimeout(retry);
        if (!stopped) { state = null; draw(); fallback(); }
      };
    } catch (_) { fallback(); }
  }
  if (!room || !token) {
    draw(); report(test ? 'Demo only – no live connection' : 'Missing link'); return;
  }
  draw(); connect();
  window.addEventListener('beforeunload', function () {
    stopped = true; clearTimeout(retry); clearTimeout(pollTimer); if (socket) socket.close();
  });
}());
