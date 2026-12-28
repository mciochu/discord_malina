import { language, setLanguage, t, label as L, clock, moment } from './live-language.js';
import { player, queueMoveIntent } from './live-player.js';
const root = document.querySelector('#root'),
  toast = document.querySelector('#toast');
const params = new URLSearchParams(location.search),
  admin = location.pathname === '/live',
  publicPage = location.pathname === '/song-request';
const fragment = location.hash.slice(1);
let guild = params.get('guild'),
  room = params.get('id'),
  token = sessionStorage.getItem('ticket:' + room),
  tab = params.get('page') || 'overview';
let state,
  csrf,
  session,
  meta,
  deck,
  content,
  network,
  nav,
  rows = [],
  toaster,
  lists = [],
  listId,
  viewVersion,
  drawn = false,
  queueDrag = null;
const fullStudio = () => admin && meta?.mode !== 'moderator';
const pages = [
  'overview',
  'chat',
  'player',
  'requests',
  'lists',
  'moderation',
  'overlays',
  'stats',
  'settings',
];
if (!pages.includes(tab)) tab = 'overview';
const visiblePages = () => pages;
function node(tag, cls = '', ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids.filter((k) => k !== undefined && k !== null && k !== false));
  return e;
}
const p = (...x) => node('p', 'muted', ...x),
  row = (...x) => node('div', 'row', ...x),
  box = (...x) => node('section', 'box', ...x),
  title = (x) => node('h2', '', x),
  small = (x) => node('span', 'eyebrow', x);
function notify(msg) {
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(toaster);
  toaster = setTimeout(() => (toast.hidden = true), 4200);
}
function fail(e) {
  notify(L(e?.message === 'private' ? 'privateError' : e?.message || 'busy'));
}
function button(text, fn, cls = 'secondary', label = text) {
  const b = node('button', cls, text);
  b.type = 'button';
  b.title = label;
  b.setAttribute('aria-label', label);
  b.onclick = async () => {
    if (b.disabled) return;
    b.disabled = true;
    try {
      await fn();
    } catch (e) {
      fail(e);
    } finally {
      b.disabled = false;
    }
  };
  return b;
}
function link(text, url, newTab = false) {
  const a = node('a', 'secondary', text);
  a.href = url;
  if (newTab) {
    a.target = '_blank';
    a.rel = 'noopener';
  }
  return a;
}
function input(value = '', placeholder = '', type = 'text') {
  const e = node('input');
  e.type = type;
  e.value = value;
  e.placeholder = placeholder;
  e.autocomplete = 'off';
  if (placeholder) e.setAttribute('aria-label', placeholder);
  return e;
}
function select(items, value, change) {
  const e = node('select');
  for (const x of items) e.add(new Option(x.name, x.id, false, x.id === value));
  if (change) e.onchange = () => change(e.value);
  return e;
}
const field = (label, el) => node('label', 'field', label, el);
function url(path, q, hash = '') {
  return location.origin + '/' + path + '?' + new URLSearchParams(q) + (hash ? '#' + hash : '');
}
function address() {
  if (meta.publicPage) return location.origin + '/song-request';
  return url('listen', { id: room }, state.config.private ? state.invite : '');
}
function copy(value) {
  const el = input(value);
  el.readOnly = true;
  el.onclick = () => el.select();
  return node(
    'div',
    'copy',
    el,
    button(L('copy'), async () => {
      try {
        await navigator.clipboard.writeText(value);
        notify(L('copied'));
      } catch {
        el.select();
        document.execCommand('copy');
      }
    })
  );
}
const endpoint = '/api/live/' + (admin ? 'admin' : publicPage ? 'public' : 'guest');
async function api(op, args = {}, signal) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
    body: JSON.stringify(publicPage ? { op, ...args } : { guild, room, op, token, ...args }),
    signal,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw Error(err.error || { 401: 'login', 403: 'denied', 429: 'busy' }[res.status] || 'busy');
  }
  return op === 'stream' ? res : res.json();
}
async function act(op, params = {}) {
  try {
    const result = await api(op, params);
    if (op === 'request' && result.added === undefined) {
      const feedback = result.pending
        ? t('Wysłano do zatwierdzenia', 'Sent for approval')
        : result.position === 0
          ? t('Dodano do odtwarzacza', 'Added to the player')
          : L('queued') + ' · ' + t('pozycja ', 'position ') + result.position;
      notify(
        feedback +
          (!result.pending && result.position > 0 && typeof result.waitSeconds === 'number'
            ? ' · ' +
              (result.waitingPaused ? t('po wznowieniu ~', 'after resume ~') : '~') +
              clock(result.waitSeconds)
            : '')
      );
    } else if (op === 'vote') {
      notify(
        result.votePassed
          ? t('Utwór pominięty głosowaniem', 'Track skipped by vote')
          : t('Głos przyjęty', 'Vote counted') + ' · ' + result.votes + '/' + result.threshold
      );
    } else if (op === 'clearQueue') {
      notify(t('Usunięto z kolejki: ', 'Removed from queue: ') + result.cleared);
    } else if (op === 'skip') {
      notify(t('Pominięto utwór', 'Track skipped'));
    } else if (result.added !== undefined)
      notify(
        t('Dodano ', 'Added ') +
          result.added +
          ' · ' +
          t('pominięto ', 'skipped ') +
          (result.skipped || 0) +
          (result.blocked ? ' · ' + t('zablokowane: ', 'blocked: ') + result.blocked : '')
      );
    else if (['settings', 'keys', 'createList', 'saveList', 'deleteList', 'append', 'drop'].includes(op))
      notify(L('saved'));
    return result;
  } catch (e) {
    if (!admin && e.message === 'login') {
      state.voting = false;
      session = { loggedIn: false, oauth: true };
      csrf = null;
      mountAccount();
      refresh();
    }
    if (!admin && ['youtube', 'key'].includes(e.message))
      notify(t('Zamawianie jest chwilowo niedostępne.', 'Requests are temporarily unavailable.'));
    else fail(e);
    return null;
  }
}
function switchLang() {
  const lang = language === 'en' ? 'pl' : 'en';
  localStorage.setItem('malina-language', lang);
  location.reload();
}
const brand = () =>
  node('div', 'brand', node('i', 'mark'), node('strong', '', 'MALINA'), node('span', 'live', 'LIVE'));
const langBtn = () => button(language === 'pl' ? 'EN' : 'PL', switchLang, 'ghost', t('English', 'Polski'));
function header() {
  network = node('span', 'network');
  const server = select(session.guilds, guild, (id) => location.assign(url('live', { guild: id })));
  server.setAttribute('aria-label', 'Discord');
  return node(
    'header',
    '',
    link('‹', '/'),
    brand(),
    server,
    meta.publicPage && link('Song Request ↗', address(), true),
    small(fullStudio() ? t('Prowadzący', 'Host') : t('Moderator muzyki', 'Music moderator')),
    button(t('Wyloguj', 'Sign out'), logout, 'ghost'),
    network,
    langBtn()
  );
}
function request() {
  const q = input('', t('Tytuł lub link YouTube', 'Song title or YouTube link'));
  q.maxLength = 2048;
  const btn = button(
    t('+ Dodaj', '+ Request'),
    async () => {
      if (!q.value.trim()) return q.focus();
      if (await act('request', { q: q.value })) q.value = '';
    },
    'primary'
  );
  q.onkeydown = (e) => {
    if (e.key === 'Enter') btn.click();
  };
  return node('div', 'request', q, btn);
}
function navigate(id) {
  tab = id;
  history.replaceState(null, '', url('live', { guild, page: tab }));
  render();
}
async function logout() {
  const response = await fetch('/auth/logout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: '{}',
  });
  if (!response.ok && response.status !== 401) throw Error('busy');
  location.reload();
}
function mountAccount() {
  const account = document.querySelector('#account');
  account.replaceChildren();
  if (session.loggedIn)
    account.append(node('strong', '', session.username), button(t('Wyloguj', 'Sign out'), logout, 'ghost'));
  const prompt = document.querySelector('#sign-in');
  prompt.replaceChildren();
  if (session.oauth === false)
    prompt.append(p(t('Logowanie chwilowo niedostępne', 'Sign-in temporarily unavailable')));
  else {
    const sign = link(L('login'), '/auth/discord?next=song-request');
    sign.className = 'primary';
    prompt.append(
      node(
        'div',
        '',
        title(t('Zamów utwór', 'Request a song')),
        p(t('Po zalogowaniu dodasz utwór z YouTube.', 'Sign in to add a YouTube track.'))
      ),
      sign
    );
  }
}
function mount() {
  drawn = true;
  content = node('div', 'content');
  deck = player({ node, button, act, admin, get: () => state, notify });
  const requestBox = request();
  requestBox.id = 'request';
  const left = node('div', 'sticky', deck.box, requestBox);
  if (admin) {
    nav = node('nav', '', ...visiblePages().map((id) => button(L(id), () => navigate(id), 'nav')));
    root.replaceChildren(header(), nav, node('div', 'layout', left, content));
  } else {
    network = node('span', 'network');
    left.append(slot('sign-in', 'request sign-in'), slot('rules', 'muted'));
    const jump = link('', '#queue');
    jump.id = 'jump';
    const audienceTitle = row(title(state.name), jump);
    audienceTitle.classList.add('audience-title');
    root.replaceChildren(
      node('header', 'audience', brand(), audienceTitle, network, slot('account', 'row'), langBtn()),
      node('div', 'layout listener', left, content)
    );
    mountAccount();
  }
  render();
}
function render() {
  if (admin) {
    Array.from(nav.children).forEach((el, i) => el.classList.toggle('selected', visiblePages()[i] === tab));
    viewVersion = state.version;
  } else tab = 'player';
  const sections = {
    overview,
    chat: () => chatBox(false),
    player: music,
    requests: requestsView,
    lists: playlists,
    moderation,
    settings,
    overlays,
    stats,
  };
  content.replaceChildren(sections[tab]());
  refresh();
}
const total = () => state.queue.length + Number(!!state.current);
function refresh() {
  deck.update();
  document.querySelector('#request').hidden = !admin && (!state.web || !session.loggedIn);
  if (!admin) {
    document.querySelector('#jump').textContent = L('queue') + ' · ' + total() + ' ↓';
    document.querySelector('#sign-in').hidden = !state.web || session.loggedIn;
    document.querySelector('#rules').textContent = !state.web
      ? t('Prowadzący wstrzymał zamówienia ze strony.', 'Web requests are paused.')
      : !publicPage
        ? ''
        : [
            t('Limit widzów: ', 'Viewer limit: ') + clock(state.maxSeconds),
            t(
              'Administratorzy Discorda i wyznaczeni moderatorzy bez limitu długości',
              'Discord administrators and assigned moderators exempt from duration limit'
            ),
            t('Limit na osobę ', 'Per person ') + state.maxUser,
            state.cooldown && t('Odstęp ', 'Cooldown ') + state.cooldown + ' s',
            state.approval && L('pending'),
          ]
            .filter(Boolean)
            .join(' · ');
  }
  const dest = document.querySelector('#upcoming');
  if (dest) {
    dest.parentElement.id = 'queue';
    document.querySelector('#count').textContent = total();
    const now = document.querySelector('#current');
    now.hidden = !state.current;
    now.replaceChildren();
    if (state.current)
      now.append(
        row(
          small(state.playing ? '▶  ' + L('now') : t('Ⅱ  Wstrzymano', 'Ⅱ  Paused')),
          admin &&
            button(
              t('+ Dodaj ponownie', '+ Queue again'),
              () => act('request', { q: state.current.video }),
              'secondary'
            )
        ),
        ...songRows([state.current], 'current')
      );
    document.querySelector('#waiting').textContent = state.queue.length;
    const clear = document.querySelector('#clear-queue');
    if (clear) clear.hidden = !state.queue.length;
    dest.replaceChildren(
      ...(state.queue.length
        ? songRows(state.queue, 'queue')
        : [
            p(
              state.current
                ? t('Nikt jeszcze nie dodał kolejnego utworu.', 'No more tracks queued.')
                : L('idle')
            ),
          ])
    );
  }
  const hist = document.querySelector('#history');
  if (hist) hist.replaceChildren(...songRows(state.history, 'history'));
  const review = document.querySelector('#pending');
  if (review) review.replaceChildren(...songRows(state.pending, 'pending'));
  metrics();
  chatRows();
}
function badge(x) {
  return node('span', 'badge', x);
}
function metrics() {
  if (!admin) return;
  const c = state.connection;
  if (network) {
    network.textContent = '● TikTok · ' + L(c.state);
    network.classList.toggle('online', c.state === 'connected');
  }
  const stat = document.querySelector('#metrics');
  if (stat)
    stat.replaceChildren(
      ...Object.entries({
        [t('Słuchacze', 'Listeners')]: state.listeners,
        [L('queue')]: total(),
        [t('Widzowie', 'Viewers')]: c.viewerQuality === 'last-known' && Number.isSafeInteger(c.viewers)
          ? c.viewers + ' (' + t('ostatni pomiar', 'last known') + ')'
          : c.viewerQuality === 'fresh' && Number.isSafeInteger(c.viewers) ? c.viewers : '—',
        [t('Opóźnienie czatu', 'Chat delay')]: c.delay == null ? '—' : c.delay + ' ms',
      }).map(([k, v]) => node('div', 'metric', small(k), node('strong', '', v)))
    );
  const health = document.querySelector('#health');
  if (health) {
    const on = c.state === 'connected';
    const pending = ['checking', 'connecting'].includes(c.state);
    const status = badge(L(c.state));
    if (on) status.classList.add('chat-online');
    const line = row(status);
    if (c.automatic && !on && !pending) {
      line.append(p(t('Autołączenie włączone', 'Auto-connect enabled')));
      if (c.next > Date.now() && c.state !== 'offline' && c.state !== 'ended')
        line.append(p(t('Ponowna próba po ', 'Retry after ') + moment(c.next)));
    }
    health.replaceChildren(line);
    const controls = document.querySelector('#chat-controls');
    const action = !state.config.profile ? 'profile' : c.automatic ? 'stop' : 'start';
    if (controls.dataset.action !== action) {
      controls.dataset.action = action;
      const btn =
        action === 'profile'
          ? button(t('Ustaw profil TikTok', 'Set TikTok profile'), () => navigate('settings'), 'primary')
          : action === 'start'
            ? button(t('Włącz autołączenie', 'Enable auto-connect'), () => act('connectChat'), 'primary')
            : button(t('Wyłącz autołączenie', 'Disable auto-connect'), () => act('disconnectChat'));
      btn.id = 'chat-action';
      btn.setAttribute('aria-pressed', String(!!c.automatic));
      controls.replaceChildren(btn);
    }
  }
  const list = document.querySelector('#stats');
  if (list)
    list.replaceChildren(
      ...Object.entries(state.stats).map(([k, v]) => node('div', 'statline', L(k), node('b', '', v)))
    );
  const euler = document.querySelector('#euler');
  if (euler && c.euler) {
    const periods = [
      t('Ostatnia minuta', 'Last minute'),
      t('Ostatnia godzina', 'Last hour'),
      t('Ostatnie 24 godziny', 'Last 24 hours'),
    ];
    euler.replaceChildren(
      ...periods.map((title, i) =>
        node('div', 'statline', title, node('b', '', c.euler.usage[i] + ' / ' + c.euler.caps[i]))
      )
    );
    if (c.euler.next > Date.now())
      euler.append(
        p(
          t('Nowe połączenia od ', 'New connections from ') +
            new Date(c.euler.next).toLocaleString(language === 'en' ? 'en-GB' : 'pl-PL')
        )
      );
  }
  const logs = document.querySelector('#logs');
  if (logs) logs.replaceChildren(...state.diag.map((d) => node('div', 'statline', L(d.code), moment(d.at))));
}
function slot(id, cls = '') {
  const e = node('div', cls);
  e.id = id;
  return e;
}
function overview() {
  const c = state.config;
  return node(
    'div',
    'stack',
    node(
      'section',
      'hero',
      small('TikTok LIVE'),
      node('h1', '', c.profile ? '@' + c.profile : state.name),
      slot('health', 'stack'),
      slot('chat-controls', 'row'),
      row(
        button(L('player'), () => navigate('player'), 'primary'),
        button(L('settings'), () => navigate('settings'))
      )
    ),
    slot('metrics', 'metrics'),
    fullStudio() && !state.keys?.youtube
      ? box(
          title(t('Uruchom studio', 'Set up your studio')),
          !state.keys.youtube &&
            p(
              t(
                'Dodaj klucz YouTube Data API v3 w ustawieniach, aby przyjmować utwory.',
                'Add your YouTube Data API v3 key in Settings to accept tracks.'
              )
            ),
          button(L('settings'), () => navigate('settings'))
        )
      : null,
    box(
      row(title('Discord'), badge(c.discord ? 'ON' : 'OFF')),
      p(
        c.discord
          ? meta.channels?.find((x) => x.id === c.channel)?.name ||
              t('Skonfigurowany kanał', 'Configured channel')
          : t(
              'Zamówienia i powiadomienia na Discordzie są wyłączone.',
              'Discord requests and announcements are off.'
            )
      )
    ),
    chatBox(true)
  );
}
function chatBox(compact) {
  return box(
    row(
      title(L('chat')),
      compact
        ? button(t('Otwórz', 'Open'), () => navigate('chat'), 'ghost')
        : small('@' + (state.config.profile || 'TikTok'))
    ),
    !compact && slot('health', 'stack'),
    !compact && slot('chat-controls', 'row'),
    slot('chat', 'messages' + (compact ? ' compact' : ''))
  );
}
function chatRows() {
  const el = document.querySelector('#chat');
  if (!el) return;
  const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 50;
  el.replaceChildren(
    ...(rows.length
      ? rows
          .slice(el.classList.contains('compact') ? -5 : -80)
          .map((x) =>
            node(
              'div',
              'comment',
              node('time', '', moment(x.at)),
              x.mod && badge('MOD'),
              node('b', '', x.name),
              x.text
            )
          )
      : [p(t('Brak komentarzy', 'No comments yet'))])
  );
  if (bottom) el.scrollTop = el.scrollHeight;
}
function thumb(track) {
  const img = node('img', 'thumb');
  img.onerror = () => img.replaceWith(node('span', 'thumb no-cover', '♫'));
  img.src = 'https://i.ytimg.com/vi/' + track.video + '/mqdefault.jpg';
  img.alt = '';
  img.loading = 'lazy';
  return img;
}
// Links belong only to the public queue and the operator's player, never the overlays.
function trackLink(track, type, content, cover = false) {
  if (
    !(publicPage || (admin && tab === 'player')) ||
    !['current', 'queue'].includes(type) ||
    !/^[A-Za-z0-9_-]{11}$/.test(track.video || '')
  )
    return content;
  const a = node('a', cover ? 'thumb track-cover-link' : 'track-title-link', content);
  a.href = 'https://www.youtube.com/watch?v=' + track.video;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.draggable = false;
  a.title = t('Otwórz na YouTube w nowej karcie', 'Open on YouTube in a new tab');
  a.setAttribute('aria-label', a.title + ': ' + track.title);
  if (cover) {
    // The title is the single keyboard focus target; the cover is also clickable.
    a.tabIndex = -1;
    content.draggable = false;
  }
  return a;
}
// Preserve the ordered render snapshot, not an index from a later SSE frame.
function moveFrom(snapshot, id, targetId) {
  const intent = queueMoveIntent(snapshot, state, id, targetId);
  if (intent?.stale) {
    notify(t('Kolejka się zmieniła. Przesuń utwór ponownie.', 'Queue changed. Move the track again.'));
    return;
  }
  if (intent) return act('move', intent);
}
function songRows(items, type) {
  if (!items.length) return [p(t('Brak utworów', 'No tracks yet'))];
  const snapshot = type === 'queue' && admin
    ? state.queueTag ? { queueTag: state.queueTag } : { ids: items.map(x => x.id) }
    : null;
  let eta = 0;
  return items.map((x, i) => {
    const actions = row(),
      q = type === 'queue';
    if (admin && q) {
      const move = (index) => moveFrom(snapshot, x.id, items[index]?.id);
      if (i) actions.append(button('↑', () => move(i - 1), 'icon', t('Wyżej', 'Move up')));
      if (i < items.length - 1)
        actions.append(button('↓', () => move(i + 1), 'icon', t('Niżej', 'Move down')));
      actions.append(button('×', () => act('remove', { id: x.id }), 'icon', L('remove')));
    } else if (type === 'pending')
      actions.append(
        button('✓', () => act('approve', { id: x.id }), 'primary', t('Zatwierdź', 'Approve')),
        button('×', () => act('reject', { id: x.id }), 'icon', t('Odrzuć', 'Reject'))
      );
    else if (type === 'history')
      actions.append(button('+', () => act('request', { q: x.video }), 'icon', t('Powtórz', 'Replay')));
    else if (type === 'list')
      actions.append(
        button(
          '×',
          async () => {
            if (await act('drop', { id: listId, index: i, video: x.video })) await loadLists();
          },
          'icon',
          L('remove')
        )
      );
    if (admin && ['queue', 'current', 'pending', 'history'].includes(type))
      actions.append(
        button(
          '⊘',
          () => blockMenu(x),
          'icon block-action',
          t('Blokuj utwór, kanał lub użytkownika', 'Block track, channel or user')
        )
      );
    const sourceName = { tiktok: 'TikTok', web: 'WWW', discord: 'Discord', playlist: L('playlist') }[
      x.source
    ];
    const requester = x.source !== 'playlist' && x.name;
    const sub = [
      x.artist,
      !requester && sourceName,
      x.skip && t('Pominięto', 'Skipped'),
      x.ended && moment(x.ended),
    ]
      .filter(Boolean)
      .join(' · ');
    const byline = requester
      ? node(
          'p',
          'requester-line',
          node('span', 'requester-label', t('Dodał: ', 'Added by: ')),
          node('span', 'requester-name', x.name),
          sourceName ? node('span', 'requester-source', ' · ' + sourceName) : null
        )
      : null;
    if (byline) byline.title = t('Dodał: ', 'Added by: ') + x.name + (sourceName ? ' · ' + sourceName : '');
    const item = node(
      'div',
      'song',
      q && node('span', 'rank', String(i + 1)),
      trackLink(x, type, thumb(x), true),
      node('div', 'details', node('strong', '', trackLink(x, type, x.title)), p(sub), byline),
      node('div', 'duration', clock(x.duration), q && node('small', '', '~' + clock(eta))),
      actions.childElementCount > 0 && actions
    );
    if (q) {
      const wait = item.querySelector('small');
      wait.dataset.eta = eta;
      wait.title = t(
        'Szacowany czas do rozpoczęcia przy obecnej kolejce',
        'Estimated time until start with the current queue'
      );
    }
    if (q && admin) {
      item.draggable = true;
      item.ondragstart = (e) => {
        queueDrag = { id: x.id, snapshot };
        e.dataTransfer.setData('text/plain', x.id);
      };
      item.ondragend = () => { queueDrag = null; };
      item.ondragover = (e) => { if (queueDrag) e.preventDefault(); };
      item.ondrop = (e) => {
        e.preventDefault();
        const id = e.dataTransfer.getData('text/plain');
        const drag = queueDrag;
        queueDrag = null;
        if (drag?.id === id) {
          // The target may be a fresh row after an SSE update. Its position
          // is safe only while the original queue has not changed.
          moveFrom(drag.snapshot, id, x.id);
        }
      };
    }
    eta += x.duration;
    return item;
  });
}
function music() {
  const clear =
    admin &&
    button(
      t('Wyczyść kolejkę', 'Clear queue'),
      async () => {
        const queueTag = state.queueTag,
          ids = state.queue.map((x) => x.id);
        if (!ids.length) return;
        if (
          confirm(
            t(
              'Usunąć wszystkie oczekujące utwory (' +
                ids.length +
                ')? Aktualny utwór, historia i zamówienia do akceptacji pozostaną.',
              'Remove all waiting tracks (' +
                ids.length +
                ')? Current track, history and pending approvals will stay.'
            )
          )
        )
          await act('clearQueue', queueTag ? { queueTag } : { ids });
      },
      'secondary danger'
    );
  if (clear) clear.id = 'clear-queue';
  return node(
    'div',
    'stack',
    box(
      row(title(L('queue')), slot('count', 'badge'), clear),
      slot('current', 'current'),
      row(small(t('Następne', 'Up next')), slot('waiting', 'badge')),
      slot('upcoming')
    ),
    admin && box(title(L('pending')), slot('pending')),
    admin && box(title(L('history')), slot('history'))
  );
}
function form(keys) {
  const fields = {},
    grid = node('div', 'fields');
  for (const k of keys) {
    const v = state.config[k],
      bool = typeof v === 'boolean',
      array = Array.isArray(v);
    const el =
      k === 'font'
        ? select(
            [
              { id: 'classic', name: t('Klasyczna', 'Classic') },
              { id: 'modern', name: t('Nowoczesna', 'Modern') },
              { id: 'mono', name: t('Monospace', 'Monospace') },
            ],
            v
          )
        : input(
            array ? v.join(', ') : bool ? '' : v,
            '',
            bool ? 'checkbox' : typeof v === 'number' ? 'number' : k === 'color' ? 'color' : 'text'
          );
    const bounds = {
      motionSpeed: [50, 200],
      rounding: [0, 24],
      spacing: [0, 12],
      alertSeconds: [4, 15],
      scale: [50, 200],
      opacity: [10, 100],
      maxUser: [1, 50],
      votes: [1, 100],
    };
    if (bounds[k]) {
      el.min = bounds[k][0];
      el.max = bounds[k][1];
      el.step = 1;
    }
    if (bool) el.checked = v;
    if (k === 'profile') el.placeholder = '@dretwyandrzej';
    if (array) el.placeholder = t('Oddziel przecinkami', 'Comma-separated');
    fields[k] = () =>
      bool
        ? el.checked
        : array
          ? el.value
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean)
          : typeof v === 'number'
            ? Number(el.value)
            : el.value;
    const wrap = field(L(k), el);
    if (bool) wrap.classList.add('switch');
    grid.append(wrap);
  }
  return { grid, read: () => Object.fromEntries(keys.map((k) => [k, fields[k]()])) };
}
function save(read, extra = () => ({})) {
  return button(
    L('save'),
    async () => {
      const result = await act('settings', { version: viewVersion, config: read(), ...extra() });
      if (result) location.reload();
    },
    'primary'
  );
}
function settings() {
  if (!fullStudio()) {
    const f = form(['profile', 'tiktok', 'autoChat', 'web', 'commands', 'region', 'autoplay']);
    const lng = select(
      [
        { id: 'pl', name: 'Polski' },
        { id: 'en', name: 'English' },
      ],
      state.config.lang
    );
    return node(
      'div',
      'stack',
      box(
        title(L('settings')),
        f.grid,
        field(t('Język bota i nakładek', 'Bot and overlay language'), lng),
        save(() => ({ ...f.read(), lang: lng.value })),
        p(
          t(
            'Klucze API, integracja kanału Discord oraz nadawanie uprawnień pozostają u prowadzącego.',
            'API keys, Discord channel integration and access grants remain with the host.'
          )
        )
      )
    );
  }
  const f = form([
    'profile',
    'tiktok',
    'autoChat',
    'web',
    'commands',
    'region',
    'autoplay',
    'discord',
    'plain',
    'links',
  ]);
  const ch = select([{ id: '', name: '—' }, ...meta.channels], state.config.channel);
  const overlap = p();
  overlap.setAttribute('role','status');
  function routingWarning() {
    const selected = f.read();
    overlap.hidden = !selected.discord || !ch.value;
    overlap.textContent = meta.sharedChannels?.includes(ch.value)
      ? t('Ten kanał służy również do rozmów. Tytuły, linki i skróty bez ! nie zostaną przechwycone przez Song Request. Użyj komendy z !, np. !sr, !queue lub !now.', 'This is also a conversation channel. Song Request will ignore bare titles, links and shortcuts; use an explicit ! command such as !sr, !queue or !now.')
      : meta.sharedChannels == null
        ? t('Nie udało się sprawdzić, czy kanał jest współdzielony. W kanałach rozmów aktywne są tylko komendy z !.', 'Could not verify whether the channel is shared. In conversation channels only explicit ! commands are active.')
        : '';
    if (!overlap.textContent) overlap.hidden = true;
  }
  ch.addEventListener('change', routingWarning);
  f.grid.addEventListener('change', routingWarning);
  routingWarning();
  const lng = select(
    [
      { id: 'pl', name: 'Polski' },
      { id: 'en', name: 'English' },
    ],
    state.config.lang
  );
  const secrets = ['youtube', 'euler'].map((k) => {
    const val = input('', state.keys[k] ? '••••••••' : t('Wklej klucz', 'Paste your key'), 'password');
    const name = k === 'youtube' ? 'YouTube Data API v3' : 'Euler Stream';
    return node(
      'div',
      'stack',
      row(title(name), badge(state.keys[k] ? '✓' : '—')),
      node(
        'div',
        'copy',
        val,
        button(L('save'), async () => {
          if (val.value.trim() && (await act('keys', { [k]: val.value.trim() }))) location.reload();
        })
      ),
      row(
        link(
          t('Pobierz klucz', 'Get a key'),
          k === 'youtube'
            ? 'https://console.cloud.google.com/apis/library/youtube.googleapis.com'
            : 'https://www.eulerstream.com/',
          true
        ),
        state.keys[k] &&
          button(
            L('remove'),
            async () => {
              if (confirm(L('remove') + ' ' + name + '?') && (await act('keys', { [k]: '' })))
                location.reload();
            },
            'ghost'
          )
      )
    );
  });
  return node(
    'div',
    'stack',
    box(
      title(L('settings')),
      p(t('Profil i automatyczne łączenie są wspólne z głównymi ustawieniami Maliny. Opcja TikTok poniżej dotyczy zamawiania piosenek.','Profile and automatic connection are shared with Malina settings. TikTok switch below is for song requests.')),
      f.grid,
      field(t('Kanał Discord', 'Discord channel'), ch),
      overlap,
      field(t('Język bota i nakładek', 'Bot and overlay language'), lng),
      p(
        t(
          'Najlepiej wybierz dedykowany kanał. W kanałach rozmów komendy z ! i pytania o link do Song Request pozostają dostępne. W ciągu 10 s Malina obsłuży kolejkę i zarejestruje /malina-live.',
          'Prefer a dedicated channel. In conversation channels explicit ! commands and Song Request link questions remain available. Within 10 s Malina will handle the queue and register /malina-live.'
        )
      ),
      save(() => ({ ...f.read(), channel: ch.value, lang: lng.value }))
    ),
    box(
      ...secrets,
      p(
        t(
          'Klucze są przypisane do serwera. Euler może wymagać klucza po wyczerpaniu limitu.',
          'Keys are assigned to this server. Euler may require a key when the shared limit runs out.'
        )
      )
    )
  );
}
// A single explicit Save applies the selected accounts. A failed directory
// fetch must never remove the existing staff. Names are display-only.
function staffPicker() {
  const ownerMode = meta.mode === 'owner';
  const keys = ownerMode ? ['hosts', 'moderators', 'tiktokModerators'] : ['moderators', 'tiktokModerators'];
  const original = Object.fromEntries(keys.map((k) => [k, [...(state.config[k] || [])]]));
  const selected = Object.fromEntries(keys.map((k) => [k, new Set(original[k])]));
  const hosts = selected.hosts || new Set(state.config.hosts || []);
  const discord = new Map(),
    tiktok = new Map();
  let next = null,
    searchOnly = false,
    loading = false,
    failed = false;
  let allLoaded = false;
  const search = input('', t('Szukaj po nazwie lub nicku…', 'Search name or nickname…'), 'search');
  search.maxLength = 80;
  const results = node('div', 'staff-results');
  const current = node('div', 'staff-selected');
  const status = node('p', 'muted staff-status');
  status.setAttribute('aria-live', 'polite');
  const ttResults = node('div', 'staff-results');
  const total = node('span', 'staff-count');
  const more = button(t('Pokaż więcej', 'Show more'), () => load(false), 'secondary');
  const retry = button(t('Odśwież listę', 'Refresh list'), () => load(true), 'secondary');
  const remote = button(
    t('Szukaj na serwerze', 'Search server'),
    () => load(true, search.value.trim().replace(/^@/, '')),
    'secondary'
  );
  const dirty = () =>
    keys.some(
      (k) => selected[k].size !== original[k].length || original[k].some((id) => !selected[k].has(id))
    );
  const saveAccess = button(
    t('Zapisz dostęp', 'Save access'),
    async () => {
      // Use the latest queue version only when permission lists haven't been
      // edited elsewhere. Server settings also enforce compare-and-swap.
      if (keys.some((k) => JSON.stringify(state.config[k] || []) !== JSON.stringify(original[k]))) {
        notify(
          t(
            'Lista dostępu zmieniła się. Odśwież panel przed zapisem.',
            'Access changed. Reload before saving.'
          )
        );
        return;
      }
      const config = Object.fromEntries(keys.map((k) => [k, [...selected[k]]]));
      if (await act('settings', { version: state.version, config })) location.reload();
    },
    'primary'
  );
  function avatar(person, platform) {
    const frame = node(
      'span',
      'staff-avatar',
      (person.name || person.username || '?').slice(0, 2).toUpperCase()
    );
    if (
      platform === 'discord' &&
      typeof person.avatar === 'string' &&
      /^https:\/\/cdn\.discordapp\.com\//.test(person.avatar)
    ) {
      const img = node('img');
      img.alt = '';
      img.loading = 'lazy';
      img.src = person.avatar;
      img.onerror = () => img.remove();
      frame.append(img);
    }
    return frame;
  }
  function personLabel(person, platform) {
    const details = node(
      'span',
      'staff-person-details',
      node('strong', '', person.name || t('Zapisane konto', 'Saved account'))
    );
    if (person.username && person.username !== person.name)
      details.append(node('span', 'muted', '@' + person.username));
    if (person.unresolved)
      details.append(
        node('span', 'muted', t('Konto zapisane · …', 'Saved account · …') + person.id.slice(-5))
      );
    return node('div', 'staff-person', avatar(person, platform), details);
  }
  function find(id, platform) {
    return (
      (platform === 'discord' ? discord : tiktok).get(id) || {
        id,
        name: t('Zapisane konto', 'Saved account'),
        unresolved: true,
      }
    );
  }
  function toggle(key, id) {
    const set = selected[key];
    if (!set) return;
    if (set.has(id)) set.delete(id);
    else {
      if (set.size >= 100) {
        notify(t('Maksymalnie 100 osób w grupie.', 'Maximum 100 people per group.'));
        return;
      }
      if (key === 'hosts') selected.moderators.delete(id);
      if (key === 'moderators' && ownerMode) hosts.delete(id);
      set.add(id);
    }
    update();
  }
  function selectedGroup(key, heading, description, platform) {
    const set = key === 'hosts' ? hosts : selected[key];
    return node(
      'div',
      'staff-group',
      row(node('h3', '', heading), node('span', 'staff-count', String(set.size))),
      p(description),
      set.size
        ? node(
            'div',
            'staff-assigned',
            ...[...set].map((id) => {
              const person = find(id, platform);
              return node(
                'div',
                'staff-entry',
                personLabel(person, platform),
                selected[key] &&
                  button(
                    t('Usuń', 'Remove'),
                    () => toggle(key, id),
                    'staff-remove',
                    t('Usuń ', 'Remove ') + person.name
                  )
              );
            })
          )
        : p(t('Nie wybrano nikogo.', 'No accounts selected.'))
    );
  }
  function pickButton(key, person, label) {
    const checked = selected[key]?.has(person.id);
    const b = button(
      (checked ? '✓ ' : '+ ') + label,
      () => toggle(key, person.id),
      'staff-pick' + (checked ? ' chosen' : '')
    );
    b.setAttribute('aria-pressed', String(!!checked));
    return b;
  }
  function update() {
    current.replaceChildren(
      selectedGroup(
        'hosts',
        t('Prowadzący', 'Hosts'),
        t(
          'Pełne studio dla wskazanych administratorów Discorda; pozostałe wskazane konta mają dostęp do odtwarzacza.',
          'Full studio for designated Discord administrators; other designated accounts have player access.'
        ),
        'discord'
      ),
      selectedGroup(
        'moderators',
        t('Moderatorzy Discord', 'Discord moderators'),
        t(
          'Sterowanie kolejką, odtwarzaniem i akceptacją zamówień. Bez konfiguracji studia.',
          'Queue, playback and approvals. No studio settings.'
        ),
        'discord'
      ),
      selectedGroup(
        'tiktokModerators',
        t('Moderatorzy TikTok', 'TikTok moderators'),
        t(
          'Tylko pomijanie utworów na czacie LIVE, jeśli funkcja jest włączona.',
          'Track skipping in LIVE chat only, when enabled.'
        ),
        'tiktok'
      )
    );
    const foldName = (x) =>
      String(x || '')
        .toLocaleLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ł/g, 'l');
    const q = foldName(search.value.trim().replace(/^@/, ''));
    const matching = [...discord.values()]
      .filter((x) => !q || [x.name, x.username].some((s) => foldName(s).includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name, language));
    total.textContent = String(matching.length);
    results.replaceChildren(
      ...matching.map((person) =>
        node(
          'div',
          'staff-entry',
          personLabel(person, 'discord'),
          node(
            'div',
            'staff-actions',
            person.owner
              ? node('span', 'staff-role', t('Właściciel · stały dostęp', 'Owner · permanent access'))
              : !ownerMode && hosts.has(person.id)
                ? node('span', 'staff-role', t('Prowadzący', 'Host'))
                : [
                    ownerMode && pickButton('hosts', person, t('Prowadzący', 'Host')),
                    pickButton('moderators', person, t('Moderator', 'Moderator')),
                  ]
                    .filter(Boolean)
                    .reduce(
                      (wrap, b) => {
                        wrap.append(b);
                        return wrap;
                      },
                      node('div', 'staff-buttons')
                    )
          )
        )
      )
    );
    if (!matching.length && !loading) results.append(p(t('Brak pasujących osób.', 'No matching members.')));
    ttResults.replaceChildren(
      ...[...tiktok.values()].map((person) =>
        node(
          'div',
          'staff-entry',
          personLabel(person, 'tiktok'),
          pickButton('tiktokModerators', person, t('Moderator', 'Moderator'))
        )
      )
    );
    if (!tiktok.size)
      ttResults.append(
        p(
          t(
            'Połącz czat TikToka. Gdy moderator napisze wiadomość, pojawi się tutaj.',
            'Connect TikTok chat. When a moderator posts, they will appear here.'
          )
        )
      );
    status.textContent = loading
      ? t('Pobieranie członków…', 'Loading members…')
      : failed
        ? t(
            'Lista chwilowo niedostępna. Zapisane osoby pozostają bez zmian.',
            'Directory unavailable. Saved accounts remain unchanged.'
          )
        : searchOnly
          ? t('Discord wymaga wyszukania osoby po nazwie.', 'Discord requires searching by name.')
          : allLoaded
            ? t('Lista członków serwera jest gotowa.', 'Server member list is ready.')
            : t('Załaduj więcej osób lub wyszukaj po nazwie.', 'Load more members or search by name.');
    more.hidden = !next || loading;
    retry.disabled = loading;
    remote.hidden = !search.value.trim() || allLoaded;
    saveAccess.disabled = !dirty();
    saveAccess.textContent = dirty()
      ? t('Zapisz zmiany dostępu', 'Save access changes')
      : t('Zapisz dostęp', 'Save access');
  }
  async function load(reset = false, query = '') {
    if (loading) return;
    loading = true;
    failed = false;
    update();
    try {
      const result = await api('staffDirectory', { query, after: reset ? '' : next || '' });
      // Keep previously resolved labels for selected staff across searches.
      if (reset && !query) discord.clear();
      for (const person of result.members || []) discord.set(person.id, person);
      tiktok.clear();
      for (const person of result.tiktok || []) tiktok.set(person.id, person);
      searchOnly = !!result.searchOnly;
      if (!query) {
        next = result.next;
        allLoaded = !searchOnly && !next;
      }
    } catch {
      failed = true;
    } finally {
      loading = false;
      update();
    }
  }
  search.oninput = update;
  search.onkeydown = (e) => {
    if (e.key === 'Enter' && !allLoaded && search.value.trim()) {
      e.preventDefault();
      load(true, search.value.trim().replace(/^@/, ''));
    }
  };
  const panel = box(
    row(
      title(t('Dostęp do Song Request', 'Song Request access')),
      node('span', 'staff-role', t('Tylko wybrane osoby', 'Selected accounts only'))
    ),
    p(
      t(
        'Wybierz osoby z listy. Uprawnienia zostaną zmienione dopiero po zapisaniu. Właściciel serwera zachowuje dostęp.',
        'Choose accounts from the list. Access changes only after saving. The server owner retains access.'
      )
    ),
    current,
    node(
      'div',
      'staff-browser',
      row(node('h3', '', t('Dodaj z Discorda', 'Add from Discord')), total, retry),
      node('div', 'staff-search', search, remote),
      status,
      results,
      more
    ),
    node(
      'div',
      'staff-browser',
      row(
        node('h3', '', t('Dodaj z czatu TikTok', 'Add from TikTok chat')),
        button(t('Odśwież', 'Refresh'), () => load(true), 'secondary')
      ),
      p(
        t(
          'Lista obejmuje konta ze zweryfikowaną odznaką moderatora rozpoznane podczas pracy Maliny.',
          'Accounts with verified moderator status observed while Malina is running.'
        )
      ),
      ttResults
    ),
    node(
      'div',
      'staff-save',
      p(
        t(
          'Zmiany dotyczą wyłącznie sterowania muzyką, nie ról na Discordzie.',
          'Changes affect music access only, not Discord roles.'
        )
      ),
      saveAccess
    )
  );
  panel.id = 'staff-access';
  results.id = 'discord-staff-list';
  ttResults.id = 'tiktok-staff-list';
  saveAccess.id = 'save-staff';
  current.id = 'selected-staff';
  update();
  load(true);
  return panel;
}
const blockText = {
  song: () => t('Zablokowane utwory', 'Blocked tracks'),
  channel: () => t('Zablokowane kanały YouTube', 'Blocked YouTube channels'),
  user: () => t('Zablokowani użytkownicy', 'Blocked users'),
};
async function applyBlock(kind, args) {
  const result = await act('blockRule', { kind, action: 'add', ...args });
  if (result)
    notify(t('Dodano blokadę. Usunięte zamówienia: ', 'Blocked. Removed requests: ') + result.removed);
  return result;
}
function blockMenu(track) {
  const dialog = node('dialog', 'block-dialog');
  const close = () => dialog.close();
  const options = [
    ['song', track.title],
    ['channel', track.artist],
    ...(track.source !== 'playlist' && track.name ? [['user', track.name]] : []),
  ];
  dialog.append(
    row(title(t('Co zablokować?', 'What to block?')), button('×', close, 'icon', t('Zamknij', 'Close'))),
    p(
      t(
        'Blokada dotyczy przyszłych zamówień i usuwa pasujące oczekujące utwory. Aktualny utwór nie zostanie przerwany.',
        'Blocks future requests and removes matching waiting tracks. The current track is not interrupted.'
      )
    ),
    ...options.map(([kind, label]) =>
      node(
        'div',
        'block-choice',
        node(
          'div',
          'staff-person-details',
          node(
            'strong',
            '',
            {
              song: t('Utwór', 'Track'),
              channel: t('Kanał YouTube', 'YouTube channel'),
              user: t('Użytkownik', 'User'),
            }[kind]
          ),
          p(label)
        ),
        button(
          t('Zablokuj', 'Block'),
          async () => {
            if (!confirm(t('Zablokować: ', 'Block: ') + label + '?')) return;
            if (await applyBlock(kind, { trackId: track.id })) close();
          },
          'secondary danger'
        )
      )
    )
  );
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
function blockLists() {
  let entries = state.blocks || { song: [], channel: [], user: [] },
    tracks = [],
    members = [],
    loading = false;
  const container = node('div', 'block-sections');
  const message = node('p', 'muted');
  message.setAttribute('aria-live', 'polite');
  const lookupStatus = node('p', 'muted');
  const controls = {};
  function trackOptions(kind) {
    const map = new Map();
    for (const x of tracks) {
      if (kind === 'user' && !x.hasOwner) continue;
      const key = kind === 'song' ? x.video : kind === 'channel' ? x.channel : x.id;
      if (!key || map.has(key)) continue;
      const name =
        kind === 'song'
          ? x.title + ' · ' + x.artist
          : kind === 'channel'
            ? x.artist
            : x.name + ' · ' + ({ web: 'WWW', discord: 'Discord', tiktok: 'TikTok' }[x.source] || x.source);
      map.set(key, { id: x.id, name });
    }
    return [...map.values()];
  }
  function update() {
    for (const kind of Object.keys(blockText)) {
      const ui = controls[kind],
        values = entries[kind] || [],
        selected = ui.track.value;
      ui.count.textContent = String(values.length);
      ui.list.replaceChildren(
        ...values.map((x) =>
          node(
            'div',
            'staff-entry',
            node(
              'div',
              'staff-person-details',
              node('strong', '', x.label),
              p(x.detail || (x.label !== x.value ? x.value : ''))
            ),
            button(
              t('Odblokuj', 'Unblock'),
              async () => {
                if (!confirm(t('Usunąć blokadę: ', 'Remove block: ') + x.label + '?')) return;
                const result = await act('blockRule', { kind, action: 'remove', value: x.value });
                if (result) {
                  entries = result.entries;
                  update();
                  notify(t('Usunięto blokadę', 'Block removed'));
                }
              },
              'staff-remove'
            )
          )
        )
      );
      if (!values.length) ui.list.append(p(t('Brak blokad.', 'No blocks.')));
      const choices = trackOptions(kind);
      ui.track.replaceChildren(
        new Option(t('Wybierz z kolejki lub historii…', 'Choose from queue or history…'), ''),
        ...choices.map((x) => new Option(x.name, x.id, false, x.id === selected))
      );
      if (!choices.some((x) => x.id === selected)) ui.track.value = '';
      ui.track.disabled = !choices.length;
      ui.fromTrack.disabled = !ui.track.value;
    }
  }
  function section(kind, description, placeholder) {
    const list = node('div', 'block-entries'),
      count = node('span', 'staff-count');
    const track = select(
      [{ id: '', name: t('Wybierz z kolejki lub historii…', 'Choose from queue or history…') }],
      ''
    );
    const fromTrack = button(t('Zablokuj wybrane', 'Block selected'), async () => {
      if (!track.value) return;
      if (!confirm(t('Zablokować: ', 'Block: ') + track.selectedOptions[0].text + '?')) return;
      const result = await applyBlock(kind, { trackId: track.value });
      if (result) {
        entries = result.entries;
        update();
      }
    });
    track.onchange = () => (fromTrack.disabled = !track.value);
    const direct = input('', placeholder);
    direct.maxLength = kind === 'user' ? 100 : 256;
    const add = button(t('Dodaj blokadę', 'Add block'), async () => {
      if (!direct.value.trim()) return direct.focus();
      if (!confirm(t('Zablokować: ', 'Block: ') + direct.value.trim() + '?')) return;
      const result = await applyBlock(kind, { value: direct.value });
      if (result) {
        entries = result.entries;
        direct.value = '';
        update();
      }
    });
    direct.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        add.click();
      }
    };
    controls[kind] = { list, count, track, fromTrack };
    const children = [
      row(node('h3', '', blockText[kind]()), count),
      p(description),
      node('div', 'block-form', direct, add),
      node('div', 'block-form', track, fromTrack),
    ];
    if (kind === 'user' && fullStudio()) {
      const search = input('', t('Szukaj członka Discorda…', 'Search Discord member…'), 'search');
      search.maxLength = 80;
      const people = select(
        [{ id: '', name: t('Wybierz użytkownika Discorda…', 'Choose Discord member…') }],
        ''
      );
      const blockPerson = button(t('Zablokuj osobę', 'Block person'), async () => {
        const person = members.find((x) => x.id === people.value);
        if (!person) return;
        if (!confirm(t('Zablokować zamówienia osoby: ', 'Block requests from: ') + person.name + '?')) return;
        const result = await applyBlock('user', { value: 'discord:' + person.id, label: person.name });
        if (result) {
          entries = result.entries;
          update();
        }
      });
      people.id = 'block-discord-person';
      blockPerson.id = 'block-discord-add';
      blockPerson.disabled = true;
      const filter = () => {
        const q = search.value.toLowerCase().trim().replace(/^@/, '');
        const options = members.filter(
          (x) =>
            !q ||
            [x.name, x.username].some((n) =>
              String(n || '')
                .toLowerCase()
                .includes(q)
            )
        );
        people.replaceChildren(
          new Option(t('Wybierz użytkownika Discorda…', 'Choose Discord member…'), ''),
          ...options.map((x) => new Option(x.name + (x.username ? ' (@' + x.username + ')' : ''), x.id))
        );
        blockPerson.disabled = true;
      };
      search.oninput = filter;
      people.onchange = () => (blockPerson.disabled = !people.value);
      let next = '';
      const more = button(t('Więcej osób', 'More members'), () => loadMembers('', next));
      const loadMembers = async (query = '', after = '') => {
        try {
          const data = await api('staffDirectory', { query, after });
          const map = new Map(members.map((x) => [x.id, x]));
          for (const person of data.members || []) map.set(person.id, person);
          members = [...map.values()].sort((a, b) => a.name.localeCompare(b.name, language));
          if (!query) next = data.next || '';
          more.hidden = !next;
          filter();
          lookupStatus.textContent = data.searchOnly
            ? t('Wpisz nick i kliknij Szukaj.', 'Enter a name and click Search.')
            : '';
        } catch {
          lookupStatus.textContent = t(
            'Nie udało się pobrać członków. Spróbuj ponownie.',
            'Could not load members. Try again.'
          );
        }
      };
      more.hidden = true;
      const fetchPeople = button(t('Pobierz listę', 'Load members'), async () => {
        await loadMembers();
        fetchPeople.textContent = t('Odśwież', 'Refresh');
      });
      fetchPeople.id = 'block-load-members';
      const searchRemote = button(t('Szukaj', 'Search'), () =>
        loadMembers(search.value.trim().replace(/^@/, ''))
      );
      search.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          searchRemote.click();
        }
      };
      children.splice(
        2,
        0,
        node(
          'div',
          'block-member',
          row(node('strong', '', t('Wybierz z Discorda', 'Choose from Discord')), fetchPeople),
          node('div', 'block-form', search, searchRemote),
          node('div', 'block-form', people, blockPerson),
          more,
          lookupStatus
        )
      );
    }
    const group = node('div', 'staff-group block-group', ...children, node('div', 'block-entries', list));
    group.dataset.kind = kind;
    direct.classList.add('block-direct');
    add.classList.add('block-add');
    track.classList.add('block-track');
    fromTrack.classList.add('block-from-track');
    return group;
  }
  container.append(
    section(
      'song',
      t(
        'Wklej link do konkretnego filmu lub wybierz go z kolejki/historii.',
        'Paste a video link or choose a queued or recent track.'
      ),
      t('Link do filmu YouTube', 'YouTube video link')
    ),
    section(
      'channel',
      t(
        'Blokuje wszystkie filmy danego kanału. Wybierz twórcę z historii lub wpisz dokładną nazwę kanału.',
        'Blocks all tracks from that channel. Select a creator or enter the exact channel name.'
      ),
      t('Dokładna nazwa kanału lub link /channel/…', 'Exact channel name or /channel/… link')
    ),
    section(
      'user',
      fullStudio()
        ? t(
            'Blokuje zamawianie muzyki. Wybierz konto Discord, osobę z historii lub wpisz dokładny nick TikTok.',
            'Blocks music requests. Choose a Discord account, a recent requester or enter the exact TikTok name.'
          )
        : t(
            'Wybierz osobę z kolejki lub historii albo wpisz dokładny nick.',
            'Choose a requester from queue or history, or enter an exact name.'
          ),
      t('Dokładny nick (np. TikTok)', 'Exact nickname (e.g. TikTok)')
    )
  );
  async function load() {
    if (loading) return;
    loading = true;
    message.textContent = t('Pobieranie kolejki i historii…', 'Loading queue and history…');
    try {
      const data = await api('blockDirectory');
      entries = data.entries;
      tracks = data.tracks;
      update();
      message.textContent = '';
    } catch {
      message.textContent = t(
        'Nie udało się pobrać historii. Istniejące blokady są nadal aktywne.',
        'Could not load history. Existing blocks remain active.'
      );
    } finally {
      loading = false;
    }
  }
  const panel = box(
    row(title(t('Blokady Song Request', 'Song Request blocks')), button(t('Odśwież', 'Refresh'), load)),
    p(
      t(
        'Każdą blokadę możesz usunąć osobno. Dodanie blokady działa od razu; nie musisz zapisywać zasad kolejki.',
        'Remove each block individually. Blocks take effect immediately; no queue rules save is needed.'
      )
    ),
    message,
    container
  );
  panel.id = 'blocklists';
  update();
  load();
  return panel;
}
function moderation() {
  const f = form([
    'maxSeconds',
    'maxQueue',
    'maxUser',
    'cooldown',
    'duplicates',
    'approval',
    ...(fullStudio() ? ['modSkip'] : []),
    'voting',
    'votes',
  ]);
  return node(
    'div',
    'stack',
    fullStudio() && staffPicker(),
    box(
      title(t('Zasady kolejki', 'Queue rules')),
      p(t('Limity, zatwierdzanie i blokady zamówień.', 'Request limits, approvals and restrictions.')),
      f.grid,
      save(f.read)
    ),
    blockLists(),
    box(title(L('pending')), slot('pending'))
  );
}
function requestsView() {
  const controls = form(['web', 'approval', 'duplicates', 'voting', 'votes', 'maxUser', 'cooldown']);
  return node(
    'div',
    'stack',
    box(
      row(title('Song Request'), badge(state.web ? t('Otwarte', 'Open') : t('Wstrzymane', 'Paused'))),
      p(
        meta.publicPage
          ? t(
              'Każdy z linkiem zobaczy odtwarzacz i kolejkę. Żeby dodać utwór, wystarczy zalogować się przez Discord.',
              'Anyone with the link can see the player and queue. Sign in with Discord to request music.'
            )
          : t(
              'Ten odsłuch korzysta z osobnego zaproszenia.',
              'Listening here requires a separate invitation.'
            )
      ),
      (fullStudio() || meta.publicPage || !state.config.private) && copy(address()),
      (fullStudio() || meta.publicPage || !state.config.private) &&
        link(t('Otwórz stronę słuchacza ↗', 'Open listener page ↗'), address(), true)
    ),
    box(
      title(t('Zamówienia słuchaczy', 'Listener requests')),
      controls.grid,
      p(
        t(
          'Słuchacz może zamówić ponownie grający utwór. Blokada dotyczy kopii, które już czekają w kolejce lub na akceptację. Prowadzący może dodać kolejne kopie. Limit i głosy są wspólne dla tego samego konta Discord używanego na stronie i czacie.',
          'Listeners can request the current track again. The duplicate filter covers queued and pending requests. The host can add extra copies. Limits and votes are shared for the same Discord account on the website and Discord chat.'
        )
      ),
      save(controls.read)
    )
  );
}
function playlists() {
  const name = input(
      '',
      t('Nazwa playlisty (opcjonalna przy imporcie)', 'Playlist name (optional for import)')
    ),
    q = input('', t('Link do playlisty YouTube', 'YouTube playlist URL'));
  name.id = 'playlist-name';
  name.maxLength = 54;
  q.id = 'playlist-url';
  q.maxLength = 2048;
  const status = p();
  status.id = 'playlist-import-status';
  status.setAttribute('role', 'status');
  async function make(op) {
    if (op === 'import')
      status.textContent = t('Pobieram całą playlistę z YouTube…', 'Importing the whole YouTube playlist…');
    const result = await act(op, { name: name.value, q: q.value });
    if (op === 'import')
      status.textContent = result
        ? t('Zaimportowano: ', 'Imported: ') +
          result.added +
          t(' · niedostępne: ', ' · unavailable: ') +
          (result.skipped || 0)
        : t(
            'Nie potwierdzono importu. Sprawdź komunikat i zapisane playlisty.',
            'Import not confirmed. Check the message and saved playlists.'
          );
    if (result) {
      listId = null;
      await loadLists(true);
      name.value = q.value = '';
    }
  }
  const importButton = button(
    t('Importuj z YouTube', 'Import from YouTube'),
    () => make('import'),
    'primary'
  );
  importButton.id = 'playlist-import';
  const view = node(
    'div',
    'stack',
    box(
      title(L('lists')),
      name,
      row(
        button(t('Pusta lista', 'New list'), () => make('createList')),
        button(t('Zapisz kolejkę', 'Save queue'), () => make('saveList'))
      ),
      q,
      importButton,
      p(
        t(
          'Wklej link do publicznej playlisty YouTube lub playlisty dostępnej dla osób mających link. Pobieramy wszystkie dostępne pozycje w kolejności (do 1000). Nazwa może zostać pobrana automatycznie.',
          'Paste a public or unlisted YouTube playlist URL. All available tracks are imported in order (up to 1000). The name can be filled automatically.'
        )
      ),
      status
    ),
    slot('library', 'stack')
  );
  setTimeout(() => loadLists().catch(fail), 0);
  return view;
}
async function loadLists(last = false) {
  const response = await api('lists');
  lists = response.lists;
  viewVersion = response.version;
  const el = document.querySelector('#library');
  if (!el) return;
  const l = (last ? lists.at(-1) : lists.find((x) => x.id === listId)) || lists[0];
  if (!l) {
    el.replaceChildren();
    return;
  }
  listId = l.id;
  const pick = select(lists, l.id, (id) => {
    listId = id;
    loadLists().catch(fail);
  });
  const fallback = select(
    [{ id: '', name: '—' }, ...lists.filter((x) => x.tracks.length)],
    state.config.fallback
  );
  const q = input('', t('Link lub tytuł', 'URL or title'));
  el.replaceChildren(
    box(
      field(t('Gdy kolejka jest pusta', 'When the queue is empty'), fallback),
      save(() => ({ fallback: fallback.value }))
    ),
    box(
      pick,
      p(t('Utwory: ', 'Tracks: ') + l.tracks.length),
      row(
        button(
          t('Dodaj całą playlistę do kolejki', 'Enqueue entire playlist'),
          async () => {
            if (!l.tracks.length) return fail(Error('empty'));
            if (
              !confirm(
                t(
                  'Dodać wszystkie ' + l.tracks.length + ' utworów na koniec kolejki, w tym powtórki?',
                  'Add all ' + l.tracks.length + ' tracks to the end of the queue, including repeats?'
                )
              )
            )
              return;
            const result = await act('enqueueList', { id: l.id, whole: true });
            if (result) navigate('player');
          },
          'primary'
        ),
        button(L('remove'), async () => {
          if (confirm(L('remove') + ' ' + l.name + '?') && (await act('deleteList', { id: l.id })))
            await loadLists();
        })
      ),
      p(
        t(
          'Cała lista trafia na koniec kolejki w oryginalnej kolejności. Blokady i dostępność YouTube nadal obowiązują. Limit kolejki dla widzów pozostaje bez zmian.',
          'The entire list goes to the end of the queue in its original order. Block rules and YouTube availability still apply. The viewer queue limit is unchanged.'
        )
      ),
      node(
        'div',
        'copy',
        q,
        button(
          '+',
          async () => {
            if (await act('append', { id: l.id, q: q.value })) await loadLists();
          },
          'secondary',
          t('Dodaj', 'Add')
        )
      ),
      ...songRows(l.tracks, 'list')
    )
  );
}
function overlays() {
  const f = form([
    'color',
    'opacity',
    'scale',
    'font',
    'rounding',
    'spacing',
    'compact',
    'motion',
    'motionSpeed',
    'alertSeconds',
    'showProgress',
    'showSource',
    'showEta',
  ]);
  const sources = node('div', 'stack');
  const mode = select(
    [
      { id: 'tiktok', name: 'TikTok LIVE Studio' },
      { id: 'obs', name: 'OBS Browser Source' },
    ],
    'tiktok',
    refreshLinks
  );
  const bg = select(
    [
      { id: '', name: t('Przezroczyste', 'Transparent') },
      { id: 'green', name: 'Chroma Key • #00FF00' },
    ],
    '',
    refreshLinks
  );
  function refreshLinks() {
    sources.replaceChildren(
      ...Object.entries({ now: '640 × 180', queue: '640 × 420', alert: '640 × 180', chat: '480 × 420' }).map(
        ([k, size]) => {
          const base =
            location.origin + '/overlay/' + mode.value + '/' + k + '/' + room + '/' + state.overlayTokens[k];
          const live = base + (bg.value ? '/green' : '');
          return box(row(title(L(k)), badge(size)), copy(live));
        }
      )
    );
  }
  refreshLinks();
  return node(
    'div',
    'stack',
    box(
      title('OBS • TikTok LIVE Studio'),
      row(field(t('Źródło', 'Source'), mode), field(t('Tło', 'Background'), bg))
    ),
    sources,
    node(
      'details',
      'box',
      node('summary', '', t('Wygląd i ustawienia', 'Appearance and settings')),
      f.grid,
      row(
        save(f.read),
        fullStudio() &&
          button(t('Unieważnij linki', 'Revoke links'), async () => {
            if (
              confirm(t('Zresetować wszystkie nakładki?', 'Reset all overlays?')) &&
              (await act('settings', { version: viewVersion, config: {}, rotateOverlay: true }))
            )
              location.reload();
          })
      )
    ),
    node(
      'details',
      'box',
      node('summary', '', t('Dźwięk streamera', 'Streamer audio')),
      p(
        t(
          'Nakładki są bezgłośne. Dźwięk przechwyć z jednej karty przeglądarki.',
          'Overlays are silent. Capture audio from one browser tab.'
        )
      ),
      (fullStudio() || meta.publicPage || !state.config.private) &&
        link(t('Otwórz osobny odsłuch', 'Open separate player'), address(), true)
    )
  );
}
function stats() {
  return node(
    'div',
    'stack',
    slot('metrics', 'metrics'),
    box(
      title('Euler Stream'),
      slot('euler'),
      p(
        t(
          'Próby połączenia z tego VPS na wspólnym kluczu i limity ochronne Maliny. Komentarze i zamówienia nie zwiększają licznika. Dostawca może uwzględniać też inne aplikacje.',
          'Connection attempts from this VPS using the same key and local safeguards. Comments and requests do not increase the count. The provider may also count other apps.'
        )
      )
    ),
    box(title(L('stats')), slot('stats')),
    box(title(t('Diagnostyka', 'Diagnostics')), slot('logs'))
  );
}
function event({ type, data }) {
  if (type === 'backlog') rows = data;
  if (type === 'metrics' && state) {
    Object.assign(state, data);
    metrics();
  }
  if (type === 'chat') {
    rows = data.length ? [...rows, ...data].slice(-80) : [];
    chatRows();
  }
  if (type !== 'state') return;
  state = data;
  if (!admin && (!session.loggedIn || !state.web)) state.voting = false;
  if (!drawn) mount();
  else refresh();
  network.textContent = admin
    ? '● TikTok · ' + L(state.connection.state)
    : '● ' + t('Połączono', 'Connected');
  network.classList.toggle('online', !admin || state.connection.state === 'connected');
}
async function stream() {
  let wait = 750;
  while (true) {
    try {
      const res = await api('stream');
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let pending = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        pending += value;
        const chunks = pending.split('\n\n');
        pending = chunks.pop();
        for (const chunk of chunks)
          if (chunk.startsWith('data: ')) {
            event(JSON.parse(chunk.slice(6)));
            wait = 750;
          }
      }
    } catch (e) {
      if (!admin && !publicPage && ['join', 'missing', 'denied'].includes(e.message)) {
        sessionStorage.removeItem('ticket:' + room);
        token = null;
        if (drawn) return location.reload();
        return joinView();
      }
      if (['login', 'denied', 'missing'].includes(e.message)) {
        gate(e.message);
        return;
      }
      if (!drawn) fail(e);
    }
    if (network) {
      network.textContent = '○ ' + t('Łączenie z panelem…', 'Reconnecting to panel…');
      const health = document.querySelector('#health');
      if (health) {
        health.replaceChildren(badge(t('Status czatu niedostępny', 'Chat status unavailable')));
        const controls = document.querySelector('#chat-controls');
        controls.replaceChildren();
        delete controls.dataset.action;
      }
      network.classList.remove('online');
    }
    await new Promise((resolve) => setTimeout(resolve, wait));
    wait = Math.min(wait * 2, 12000);
  }
}
function gate(why) {
  deck?.destroy();
  root.replaceChildren(
    node(
      'div',
      'gate',
      brand(),
      box(
        title(L(why)),
        admin &&
          link(t('Zaloguj się do sterowania muzyką', 'Sign in to music controls'), '/auth/discord?next=live'),
        link('Song Request', '/song-request'),
        link(t('Panel Maliny', 'Open Malina'), '/'),
        langBtn()
      )
    )
  );
}
function joinView() {
  const code = input('', t('Kod, jeśli wymagany', 'Code if required'), 'password');
  code.maxLength = 64;
  const join = button(
    t('Włącz odsłuch', 'Start listening'),
    async () => {
      const data = await api('join', { code: code.value, invite: fragment });
      token = data.token;
      sessionStorage.setItem('ticket:' + room, token);
      stream();
    },
    'primary'
  );
  code.onkeydown = (e) => {
    if (e.key === 'Enter') join.click();
  };
  root.replaceChildren(
    node(
      'div',
      'gate',
      row(brand(), langBtn()),
      box(
        title(t('Wspólny odsłuch', 'Listen together')),
        code,
        join,
        p(
          t(
            'Każdy słucha z własnego odtwarzacza YouTube. Reklamy i buforowanie mogą chwilowo zmienić synchronizację.',
            'Each listener uses a separate YouTube player. Ads and buffering can temporarily affect sync.'
          )
        )
      )
    )
  );
}
async function start() {
  setLanguage(language);
  if (admin) {
    session = await (await fetch('/api/live/access')).json();
    if (!session.loggedIn) return gate('login');
    csrf = session.csrf;
    guild = guild || session.guilds[0]?.id;
    if (!guild) return gate('denied');
    meta = await api('init');
    room = meta.id;
    if (!fullStudio() && !params.has('page')) tab = 'player';
  } else {
    document.title = 'Song Request · Malina LIVE';
    session = await fetch('/api/live/me')
      .then((r) => (r.ok ? r.json() : { loggedIn: false, oauth: false }))
      .catch(() => ({ loggedIn: false, oauth: false }));
    csrf = session.csrf;
    if (publicPage) {
      if (params.get('login') === 'failed')
        notify(t('Logowanie przerwane. Spróbuj ponownie.', 'Sign-in cancelled. Please try again.'));
      if (location.search || (location.hash && location.hash !== '#queue'))
        history.replaceState(null, '', '/song-request');
    } else if (!token) return joinView();
  }
  return stream();
}
start().catch((e) => gate(e.message));
