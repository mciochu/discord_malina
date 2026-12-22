import { language, setLanguage, t, label as L, clock, moment } from './live-language.js';
import { player } from './live-player.js';
const root = document.querySelector('#root'),
  toast = document.querySelector('#toast');
const params = new URLSearchParams(location.search),
  admin = location.pathname === '/live',
  overlay = location.pathname === '/overlay',
  publicPage = location.pathname === '/song-request',
  kind = params.get('kind');
const fragment = location.hash.slice(1);
let guild = params.get('guild'),
  room = params.get('id'),
  token = overlay ? fragment : sessionStorage.getItem('ticket:' + room),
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
  drawn = false;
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
const endpoint = '/api/live/' + (admin ? 'admin' : overlay ? 'overlay' : publicPage ? 'public' : 'guest');
async function api(op, args = {}, signal) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
    body: JSON.stringify(publicPage ? { op, ...args } : { guild, room, op, token, kind, ...args }),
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
    if (op === 'request') {
      const feedback = result.pending
        ? t('Wysłano do zatwierdzenia', 'Sent for approval')
        : result.position === 0
          ? t('Dodano do odtwarzacza', 'Added to the player')
          : L('queued') + ' · ' + t('pozycja ', 'position ') + result.position;
      notify(feedback);
    } else if (result.added !== undefined)
      notify(
        t('Dodano ', 'Added ') +
          result.added +
          ' · ' +
          t('pominięto ', 'skipped ') +
          (result.skipped || 0) +
          (result.truncated ? ' · 200 max' : '')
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
    network,
    langBtn()
  );
}
function request() {
  const q = input('', t('Tytuł lub link YouTube', 'Song title or YouTube link'));
  q.maxLength = 256;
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
    nav = node('nav', '', ...pages.map((id) => button(L(id), () => navigate(id), 'nav')));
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
    Array.from(nav.children).forEach((el, i) => el.classList.toggle('selected', pages[i] === tab));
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
            t('Długość do ', 'Duration up to ') + clock(state.maxSeconds),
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
  const stat = document.querySelector('#metrics');
  if (stat)
    stat.replaceChildren(
      ...Object.entries({
        [t('Słuchacze', 'Listeners')]: state.listeners,
        [L('queue')]: total(),
        [t('Widzowie', 'Viewers')]: c.viewers,
        [t('Opóźnienie czatu', 'Chat delay')]: c.delay == null ? '—' : c.delay + ' ms',
      }).map(([k, v]) => node('div', 'metric', small(k), node('strong', '', v)))
    );
  const health = document.querySelector('#health');
  if (health)
    health.replaceChildren(
      badge(L(c.state)),
      c.probe ? p('TikTok · ' + c.probe + ' ms') : nullNode(),
      c.next ? p(t('Kolejna próba ', 'Retry at ') + moment(c.next)) : nullNode()
    );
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
  const retry = document.querySelector('#tiktok-retry');
  if (retry)
    retry.disabled = ['connected', 'checking', 'connecting'].includes(c.state) || c.euler?.next > Date.now();
  const logs = document.querySelector('#logs');
  if (logs) logs.replaceChildren(...state.diag.map((d) => node('div', 'statline', L(d.code), moment(d.at))));
}
function nullNode() {
  return document.createTextNode('');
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
      slot('health', 'row'),
      row(
        button(L('player'), () => navigate('player'), 'primary'),
        button(L('settings'), () => navigate('settings'))
      )
    ),
    slot('metrics', 'metrics'),
    !state.keys.youtube || !c.monitor
      ? box(
          title(t('Uruchom studio', 'Set up your studio')),
          !state.keys.youtube &&
            p(
              t(
                'Dodaj klucz YouTube Data API v3 w ustawieniach, aby przyjmować utwory.',
                'Add your YouTube Data API v3 key in Settings to accept tracks.'
              )
            ),
          !c.monitor &&
            p(
              t(
                'Włącz monitorowanie wybranego profilu TikTok w ustawieniach.',
                'Enable monitoring for your TikTok account in Settings.'
              )
            ),
          button(L('settings'), () => navigate('settings'))
        )
      : null,
    box(
      row(title('Discord'), badge(c.discord ? 'ON' : 'OFF')),
      p(
        c.discord
          ? meta.channels.find((x) => x.id === c.channel)?.name || '—'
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
      compact ? button(t('Otwórz', 'Open'), () => navigate('chat'), 'ghost') : slot('health', 'row')
    ),
    slot('chat', 'messages' + (compact ? ' compact' : '')),
    !compact &&
      state.config.monitor &&
      Object.assign(
        button(t('Połącz ponownie', 'Reconnect'), () => act('retry')),
        { id: 'tiktok-retry' }
      )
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
function songRows(items, type) {
  if (!items.length) return [p(t('Brak utworów', 'No tracks yet'))];
  let eta = 0;
  return items.map((x, i) => {
    const actions = row(),
      q = type === 'queue';
    if (admin && q) {
      const move = (index) => act('move', { id: x.id, index });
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
    const sourceName = { tiktok: 'TikTok', web: 'WWW', discord: 'Discord', playlist: L('playlist') }[
      x.source
    ];
    const sub = [x.artist, x.name, sourceName, x.ended && moment(x.ended)].filter(Boolean).join(' · ');
    const item = node(
      'div',
      'song',
      q && node('span', 'rank', String(i + 1)),
      thumb(x),
      node('div', 'details', node('strong', '', x.title), p(sub)),
      node('div', 'duration', clock(x.duration), q && node('small', '', '~' + clock(eta))),
      actions.childElementCount > 0 && actions
    );
    if (q) item.querySelector('small').dataset.eta = eta;
    if (q && admin) {
      item.draggable = true;
      item.ondragstart = (e) => e.dataTransfer.setData('text/plain', x.id);
      item.ondragover = (e) => e.preventDefault();
      item.ondrop = (e) => {
        e.preventDefault();
        const id = e.dataTransfer.getData('text/plain');
        if (items.some((t) => t.id === id)) act('move', { id, index: i });
      };
    }
    eta += x.duration;
    return item;
  });
}
function music() {
  return node(
    'div',
    'stack',
    box(
      row(title(L('queue')), slot('count', 'badge')),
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
    const el = input(
      array ? v.join(', ') : bool ? '' : v,
      '',
      bool ? 'checkbox' : typeof v === 'number' ? 'number' : k === 'color' ? 'color' : 'text'
    );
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
  const f = form([
    'profile',
    'monitor',
    'tiktok',
    'web',
    'commands',
    'region',
    'autoplay',
    'discord',
    'plain',
    'links',
    'notice',
  ]);
  const ch = select([{ id: '', name: '—' }, ...meta.channels], state.config.channel);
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
      f.grid,
      field(t('Kanał Discord', 'Discord channel'), ch),
      field(t('Język bota i nakładek', 'Bot and overlay language'), lng),
      p(
        t(
          'Włącz Discord tylko na dedykowanym kanale. W ciągu 10 s Malina zacznie tam obsługiwać kolejkę i zarejestruje /malina-live.',
          'Only enable Discord in a dedicated channel. Within 10 s Malina will handle requests there and register /malina-live.'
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
function moderation() {
  const f = form([
    'maxSeconds',
    'maxQueue',
    'maxUser',
    'cooldown',
    'duplicates',
    'approval',
    'modSkip',
    'moderators',
    'voting',
    'votes',
    'blockSongs',
    'blockChannels',
    'blockUsers',
  ]);
  return node(
    'div',
    'stack',
    box(
      title(L('moderation')),
      p(
        t(
          'Administratorzy Discorda zarządzają studiem. Moderatorzy muzyki mogą sterować kolejką na kanale. Listy rozdzielaj przecinkami.',
          'Discord administrators manage the studio. Music moderators can control the queue in Discord. Separate entries with commas.'
        )
      ),
      f.grid,
      save(f.read)
    ),
    box(title(L('pending')), slot('pending'))
  );
}
function requestsView() {
  const controls = form(['web', 'approval', 'duplicates', 'voting']);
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
      copy(address()),
      link(t('Otwórz stronę słuchacza ↗', 'Open listener page ↗'), address(), true)
    ),
    box(
      title(t('Zamówienia słuchaczy', 'Listener requests')),
      controls.grid,
      p(
        t(
          'Słuchacz może zamówić ponownie grający utwór. Blokada dotyczy kopii, które już czekają w kolejce lub na akceptację. Prowadzący może dodać kolejne kopie.',
          'Listeners can request the current track again. The duplicate filter covers queued and pending requests. The host can add extra copies.'
        )
      ),
      save(controls.read)
    )
  );
}
function playlists() {
  const name = input('', t('Nazwa playlisty', 'Playlist name')),
    q = input('', t('Link do playlisty YouTube', 'YouTube playlist URL'));
  async function make(op) {
    const result = await act(op, { name: name.value, q: q.value });
    if (result) {
      listId = null;
      await loadLists(true);
      name.value = q.value = '';
    }
  }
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
      button(t('Importuj z YouTube', 'Import from YouTube'), () => make('import'), 'primary'),
      p(t('Do 200 pozycji z publicznej playlisty.', 'Up to 200 tracks from a public playlist.'))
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
      row(
        button(t('Dodaj do kolejki', 'Enqueue'), () => act('enqueueList', { id: l.id }), 'primary'),
        button(L('remove'), async () => {
          if (confirm(L('remove') + ' ' + l.name + '?') && (await act('deleteList', { id: l.id })))
            await loadLists();
        })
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
  const f = form(['color', 'opacity', 'scale']);
  const sources = node('div', 'stack');
  const help = {
    now: t('Bieżący utwór i wykonawca.', 'Current song and artist.'),
    queue: t('Do pięciu kolejnych utworów.', 'Up to five upcoming songs.'),
    alert: t(
      'Alert pojawia się na 6,5 s po przyjęciu utworu.',
      'Appears for 6.5 s after a track is accepted.'
    ),
    chat: t('Sześć ostatnich wiadomości z transmisji TikTok.', 'The last six TikTok LIVE messages.'),
  };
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
      ...Object.entries({ now: '640 × 140', queue: '640 × 420', alert: '640 × 140', chat: '480 × 420' }).map(
        ([k, size]) => {
          const base =
            location.origin + '/overlay/' + mode.value + '/' + k + '/' + room + '/' + state.overlayTokens[k];
          const live = base + (bg.value ? '/green' : '');
          const test = base + (bg.value ? '/green-test' : '/test');
          return box(
            row(title(L(k)), badge(size)),
            p(help[k]),
            p(
              (mode.value === 'tiktok' ? 'TikTok LIVE Studio → Link' : 'OBS → Browser Source') +
                t(' • Wklej URL i wpisz wymiary ręcznie. ', ' • Paste URL and set size manually. ') +
                size
            ),
            copy(live),
            row(link(t('Podgląd', 'Preview'), live, true), link(t('Diagnostyka', 'Diagnostics'), test, true)),
            node('details', '', node('summary', '', t('Adres diagnostyczny', 'Diagnostic URL')), copy(test))
          );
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
      row(field(t('Źródło', 'Source'), mode), field(t('Tło', 'Background'), bg)),
      p(
        t(
          'Umieść źródło nad grą i wklej pełny, prywatny link HTTPS. Przy zielonym tle włącz filtr Chroma Key. Jeśli nic nie widać, wklej adres diagnostyczny do tego samego źródła. Po teście przywróć zwykły adres.',
          'Place the source above the game and paste the full private HTTPS URL. Use Chroma Key for green. For troubleshooting, use the diagnostic URL in the same source, then restore the normal one.'
        )
      ),
      button(
        'Test Overlay',
        async () => {
          if (await act('testOverlay'))
            notify(t('Test wszystkich nakładek przez 12 s', 'Testing all overlays for 12 s'));
        },
        'primary'
      ),
      p(
        t(
          'Test pokazuje przykładową piosenkę i czat na wszystkich źródłach przez 12 s. Widzowie też to zobaczą. Muzyka i kolejka pozostaną bez zmian.',
          'Test overlays show a sample song and chat for 12 s on all sources, visible to viewers. Playback and queue are unaffected.'
        )
      )
    ),
    sources,
    box(
      f.grid,
      row(
        save(f.read),
        button(t('Unieważnij linki', 'Revoke links'), async () => {
          if (
            confirm(t('Zresetować wszystkie nakładki?', 'Reset all overlays?')) &&
            (await act('settings', { version: viewVersion, config: {}, rotateOverlay: true }))
          )
            location.reload();
        })
      )
    ),
    box(
      title(t('Dźwięk streamera', 'Streamer audio')),
      p(
        t(
          'Użyj jednej karty Maliny w osobnej przeglądarce. Przechwytuj dźwięk tej aplikacji w OBS lub LIVE Studio i wyłącz dodatkowe przechwytywanie pulpitu. Głośność studia jest zapisywana osobno.',
          'Use one Malina tab in a separate browser. Capture that application in OBS or LIVE Studio and disable duplicate desktop audio capture. Studio volume is stored separately.'
        )
      ),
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
let alertTimer;
function displayOverlay(song) {
  document.body.className = 'overlay';
  setLanguage(state.lang);
  root.style.setProperty('--red', state.color);
  root.style.setProperty('--alpha', state.opacity / 100);
  root.style.fontSize = state.scale + '%';
  if (kind === 'alert' && !song) return;
  const items =
    kind === 'queue'
      ? state.queue
      : kind === 'chat'
        ? rows.slice(-6)
        : [song || state.current].filter(Boolean);
  if (!items.length) {
    root.replaceChildren();
    return;
  }
  root.replaceChildren(
    node(
      'section',
      'overlaybox ' + kind,
      small(L(kind)),
      ...items.map((x) =>
        kind === 'chat'
          ? node('div', 'comment', node('b', '', x.name), x.text)
          : node(
              'div',
              'song',
              thumb(x),
              node('div', 'details', node('strong', '', x.title), p(x.artist, ' · ', x.name)),
              clock(x.duration)
            )
      )
    )
  );
  if (kind === 'alert') {
    clearTimeout(alertTimer);
    alertTimer = setTimeout(() => root.replaceChildren(), 6500);
  }
}
function event({ type, data }) {
  if (type === 'backlog') rows = data;
  if (type === 'metrics' && state) {
    Object.assign(state, data);
    metrics();
  }
  if (type === 'chat') {
    rows = data.length ? [...rows, ...data].slice(-80) : [];
    if (overlay && state) displayOverlay();
    else chatRows();
  }
  if (type === 'alert' && state) displayOverlay(data);
  if (type !== 'state') return;
  state = data;
  if (!admin && !overlay && (!session.loggedIn || !state.web)) state.voting = false;
  if (overlay) {
    if (kind === 'chat') rows = data.chat;
    displayOverlay();
    return;
  }
  if (!drawn) mount();
  else refresh();
  network.textContent = '● ' + t('Połączono', 'Connected');
  network.classList.add('online');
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
      if (!admin && !overlay && !publicPage && ['join', 'missing', 'denied'].includes(e.message)) {
        sessionStorage.removeItem('ticket:' + room);
        token = null;
        if (drawn) return location.reload();
        return joinView();
      }
      if (['login', 'denied', 'missing'].includes(e.message)) {
        if (!overlay) gate(e.message);
        return;
      }
      if (!overlay && !drawn) fail(e);
    }
    if (network) {
      network.textContent = '○ ' + L('retry');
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
  if (overlay) {
    document.body.className = 'overlay';
    root.replaceChildren();
    if (room && token) return stream();
    return;
  }
  if (admin) {
    session = await (await fetch('/api/session')).json();
    if (!session.loggedIn) return gate('login');
    csrf = session.csrf;
    guild = guild || session.guilds[0]?.id;
    if (!guild) return gate('denied');
    meta = await api('init');
    room = meta.id;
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
