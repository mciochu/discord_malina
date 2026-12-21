import { gameFactStats } from './brain-game-facts.js';
import { topicStats } from './brain-topics.js';
import { input, select } from './common.js';
import { brainStats, planDialogue, chooseReply, address } from './brain.js';
import { helpPlan, helpAnswer, helpStats } from './brain-help.js';
import { faqStats } from './brain-faq.js';
import { purposes, examples, recognize, choice, character } from './natural.js';
import { basicCard, buildCard, uidPreview, embed } from './natural-cards.js';

const demo = {
  nickname: 'Aster',
  ar: 58,
  world: 8,
  achievements: 843,
  showcase: [
    {
      id: 1,
      name: 'Furina',
      element: 'Water',
      level: 90,
      crit: 68,
      damage: 171,
      er: 165,
      atk: 1267,
      def: 721,
      hp: 36120,
      em: 60,
      constellations: 1,
      sorted: true,
      talents: [{ level: 6 }, { level: 9 }, { level: 10 }],
      equipment: [
        { type: 'weapon', name: 'Fleuve Cendre Ferryman', level: 90, refinement: 5, stats: [] },
        {
          type: 'artifact',
          name: 'Golden Song’s Variation',
          setName: 'Golden Troupe',
          level: 21,
          slot: 'EQUIP_BRACER',
          main: { name: 'FIGHT_PROP_HP', value: 4780 },
          stats: [
            { name: 'FIGHT_PROP_CRITICAL', value: 7.8 },
            { name: 'FIGHT_PROP_CRITICAL_HURT', value: 14.8 },
          ],
        },
      ],
    },
    {
      id: 2,
      name: 'Neuvillette',
      element: 'Water',
      level: 90,
      crit: 56,
      damage: 190,
      er: 130,
      atk: 1177,
      hp: 38002,
      def: 726,
      em: 43,
      constellations: 0,
      equipment: [],
    },
    {
      id: 3,
      name: 'Amber',
      element: 'Fire',
      level: 80,
      crit: 53,
      damage: 155,
      er: 120,
      atk: 1755,
      hp: 15800,
      def: 512,
      em: 123,
      constellations: 3,
      equipment: [],
    },
  ],
};
const opts = ['Electro', 'Cryo', 'Geo'];
const poll = { id: 'mock', active: true, options: ['Bossy', 'Domeny'] };
export function simulate(key, text, active = false, catalog = demo.showcase) {
  const hit = recognize(key, text, {
    quizAnswer:
      key === 'genshin' && active
        ? choice(text, opts) || { a: 1, b: 2, c: 3 }[text.trim().toLowerCase()]
        : null,
    poll: active ? poll : null,
  });
  if (!hit) return null;
  const person = hit.name ? character(hit.type === 'element' ? catalog : demo.showcase, hit.name) : null;
  const sample = (data, buttons = []) => ({ data, buttons });
  switch (hit.type) {
    case 'uid':
      return sample(uidPreview(demo, hit.uid), [
        'To moje konto',
        'Pełny profil',
        'Mój profil',
        'Moje postacie',
        'Zobacz build prywatnie ▾',
      ]);
    case 'flex':
      if (!person && character(catalog, hit.name))
        return sample(basicCard({ type: 'flexList' }), ['Wybierz postać ▾']);
      return person
        ? sample(buildCard(demo, person), hit.uid ? ['Profil'] : ['Profil', 'Porównaj', 'Zgłoś na stream'])
        : hit.implicit
          ? null
          : sample(embed('Postać', 'Postać spoza przykładowego katalogu.'));
    case 'quiz':
      return sample(
        embed(
          '✦ Quiz dnia  ·  Średni',
          'Jaki żywioł aktywuje Hyperbloom na rdzeniu Dendro?\n\n1. Electro\n2. Cryo\n3. Geo',
          [{ name: 'Uczestnicy  ·  0', value: 'Czekamy na pierwszego podróżnika.' }]
        ),
        [...opts, 'Mój wynik', 'Ranking']
      );
    case 'answer':
      return sample(
        embed('Aktualizacja karty quizu', 'Odpowiedź ' + hit.index + ' przyjęta. Wynik pozostaje prywatny.'),
        ['Mój wynik', 'Ranking']
      );
    case 'vote':
      return sample(embed('Aktualizacja głosowania', 'Głos na „' + poll.options[hit.index - 1] + '”.'));
    case 'codes':
      return sample(embed('Kody i nagrody', 'Brak zatwierdzonych kodów na liście.'), ['Odbierz nagrodę']);
    case 'banners':
    case 'news':
    case 'events':
    case 'deadline':
      return sample(
        embed(
          {
            banners: 'Banery',
            news: 'Wieści z Teyvatu',
            events: 'Trwające wydarzenia',
            deadline: 'Terminy wydarzeń',
          }[hit.type],
          'Brak wpisów z podanym źródłem. Sprawdź najnowsze komunikaty HoYoverse.'
        ),
        ['Ogłoszenia HoYoverse', 'Kalendarz']
      );
    default: {
      const buttons = {
        party: [key === 'pomoc' ? 'Poproś o pomoc' : 'Otwórz rekrutację'],
        compare: ['Wybierz dwie postacie ▾'],
        flexList: ['Wybierz postać ▾'],
        team: ['Losuj ponownie', 'Własna lista'],
        challenge: ['Gram / rezygnuję'],
        profile: ['Mój profil', 'Moje postacie'],
        characters: ['Mój profil', 'Moje postacie'],
        redeem: ['Odbierz w HoYoverse'],
        pity: !hit.cap && hit.have < 90 ? (hit.have < 80 ? ['Postać', 'Broń'] : ['Postać']) : [],
        poll: active ? ['1', '2'] : [],
      };
      if (hit.have === null || hit.goal === null) buttons[hit.type] = ['Uzupełnij'];
      return sample(
        basicCard(hit, {
          text,
          person,
          team: ['Furina', 'Amber', 'Kaeya', 'Lisa'],
          ranking: '1. Aster  ·  12 pkt',
          challenge: 'Pokonajcie bossa bez używania potraw.',
          poll: active ? 'Co gramy?\n1. Bossy\n2. Domeny' : null,
        }),
        buttons[hit.type]
      );
    }
  }
}

export function naturalView(ctx) {
  const { el, server, field, box, row, block, title, note, pill, button, toast, call } = ctx;
  const config = server.natural;
  const room = select(Object.entries(purposes), 'genshin');
  room.id = 'natural-room';
  const text = input(examples.genshin[0], 'text', {
    maxLength: 240,
    id: 'natural-input',
    autocomplete: 'off',
  });
  const state = input(false, 'checkbox');
  const mode = el('label', 'nat-toggle', state, el('span'));
  const hints = el('div', 'nat-hints'),
    out = el('div', 'nat-out');
  out.setAttribute('aria-live', 'polite');
  let variant = 0;
  const render = () => {
    const k = room.value;
    let canVary = false;
    let mock = simulate(k, text.value, state.checked, server.enka?.rows);
    const addressed = address(text.value);
    const help = !mock && helpPlan(addressed.text, { room: k, direct: addressed.direct });
    if (help) mock = { data: embed('Malina', helpAnswer(help, { random: () => 0 }).text), buttons: [] };
    if (!mock && k === 'genshin' && addressed.direct) {
      const p = planDialogue(address(text.value).text, {}, k, server.enka?.rows ?? []);
      canVary = !p.action && !p.reply && p.intent !== 'joke';
      mock = {
        data: embed(
          'Malina',
          p.reply ?? (p.action ? 'Uruchomię: ' + p.action.type : chooseReply(p.intent, null, () => variant))
        ),
        buttons: [],
      };
    }
    const isBrain =
      !!help ||
      (k === 'genshin' &&
        address(text.value).direct &&
        !simulate(k, text.value, state.checked, server.enka?.rows));
    const enabled = isBrain
      ? !!(
          config?.brain !== false &&
          (help
            ? config?.channels[k] && (k === 'stream' ? config.stream : config.genshin)
            : config?.channels.genshin && config.genshin)
        )
      : config &&
        server.natural.channels[k] &&
        (k === 'stream' ? server.natural.stream : server.natural.genshin);
    const status = enabled ? 'Kanał aktywny' : 'Tylko symulacja';
    if (!mock) {
      out.replaceChildren(pill('Brak reakcji', false), note('Malina zostawi tę wiadomość bez odpowiedzi.'));
      return;
    }
    const { data, buttons } = mock;
    const plain = (x) => x.replaceAll('**', '');
    const avatar = el('img', 'nat-avatar');
    avatar.alt = '';
    avatar.src = '/assets/malina.png';
    const msg = el(
      'article',
      'nat-card',
      el('strong', 'nat-title', data.title),
      el('p', '', plain(data.description)),
      el(
        'div',
        'nat-fields',
        ...data.fields.map((f) =>
          el(
            'div',
            f.inline ? '' : 'nat-full',
            el('strong', '', f.name),
            el('div', '', ...f.value.split('**').map((v, i) => (i % 2 ? el('strong', '', v) : v)))
          )
        )
      ),
      data.footer ? el('small', '', data.footer.text) : null
    );
    msg.dataset.color = String(data.color);
    out.replaceChildren(
      row(avatar, el('strong', '', 'Malina'), el('span', 'nat-badge', 'APP'), pill(status, !!enabled)),
      msg,
      el('div', 'nat-buttons', ...buttons.map((x) => el('span', '', x))),
      canVary
        ? button(
            'Inny wariant odpowiedzi',
            () => {
              variant = (variant + 0.38196601125) % 1;
              render();
            },
            'secondary'
          )
        : null
    );
  };
  const change = () => {
    variant = 0;
    const key = room.value;
    state.checked = key === 'stream';
    mode.hidden = !['stream', 'genshin'].includes(key);
    mode.lastChild.textContent =
      key === 'stream' ? 'Trwa ankieta „Bossy / Domeny”' : 'Trwa quiz „Electro / Cryo / Geo”';
    text.value = examples[key][0];
    hints.replaceChildren(
      ...(key === 'genshin'
        ? [
            ...examples[key],
            'Nie rozumiem tego bota',
            'Malina, co potrafisz?',
            'Malina, nudzi mi się',
            'Malina, opowiedz żart',
            'Malina, dogryź mi',
            'Malina, wyzywam cię na pojedynek',
            'Malina, lubisz anime?',
            'Malina, jakie materiały potrzebuje Furina?',
            'Malina, ile gwiazdek ma broń The Catch?',
            'Malina, co oznacza snapshot?',
            'Malina, czy uczysz się z rozmów?',
            'Co to jest pity?',
          ]
        : [
            ...examples[key],
            'Nie rozumiem tego bota',
            ...(key === 'uid'
              ? ['Czy UID to hasło?', 'Gdzie znajdę UID?']
              : key === 'flex'
                ? ['Co oznacza CV?']
                : key === 'coop'
                  ? ['Czy muszę mieć UID do drużyny?']
                  : []),
          ]
      ).map((x) =>
        button(
          x,
          () => {
            text.value = x;
            variant = 0;
            render();
          },
          'secondary'
        )
      )
    );
    render();
  };
  room.onchange = change;
  text.oninput = state.onchange = () => {
    variant = 0;
    render();
  };
  change();
  const catalog = server.enka;
  const syncStatus =
    catalog &&
    (catalog.offline
      ? 'Kopia lokalna · ponowna próba za kilka minut'
      : catalog.checked
        ? 'Sprawdzono ' +
          new Date(catalog.checked).toLocaleString('pl-PL', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'Sprawdzanie aktualizacji…');
  const simulation = box(
    row(title('Symulator czatu'), pill('Bez publikacji', false)),
    note(
      'Wpisz wiadomość lub wybierz przykład. Dane graczy i aktywności są fikcyjne. Tekst zostaje w przeglądarce.'
    ),
    field('Przeznaczenie kanału', room),
    field('Wiadomość na Discordzie', text),
    mode,
    out,
    hints,
    ...(catalog
      ? [
          el(
            'div',
            'nat-catalog',
            row(el('strong', '', 'Enka.Network'), pill(syncStatus, !!catalog.checked && !catalog.offline)),
            note(
              catalog.rows.length +
                ' postaci  ·  ' +
                catalog.weapons +
                ' broni  ·  ' +
                catalog.sets +
                ' zestawów artefaktów'
            ),
            note('Malina sprawdza katalog co godzinę i po wykryciu brakujących danych.')
          ),
        ]
      : [])
  );
  if (!config)
    return block(
      simulation,
      box(title('Konfiguracja niedostępna'), note('Sprawdź połączenie z usługą komend dla tego serwera.'))
    );
  const channels = server.inventory.channels.filter(
    (c) => c.type === 'GuildText' && c.send && c.view && c.history
  );
  const items = [['', 'Bez kanału'], ...channels.map((c) => [c.id, '# ' + c.name])];
  const options = Object.fromEntries(
    Object.entries(purposes).map(([k]) => [k, select(items, config.channels[k])])
  );
  const genshin = input(config.genshin, 'checkbox'),
    stream = input(config.stream, 'checkbox'),
    brain = input(config.brain !== false, 'checkbox'),
    brainChannel = select([['', 'Domyślnie kanał Genshin'], ...items.slice(1)], config.brainChannel ?? '');
  const group = (s, control) => el('label', 'nat-toggle', control, el('strong', '', s));
  const values = () => ({
    version: server.natural.version,
    genshin: genshin.checked,
    stream: stream.checked,
    brain: brain.checked,
    brainChannel: brainChannel.value,
    channels: Object.fromEntries(Object.entries(options).map(([k, v]) => [k, v.value])),
  });
  const save = button(
    'Zastosuj na Discordzie',
    async () => {
      const next = values(),
        ids = Object.values(next.channels).filter(Boolean);
      if (new Set(ids).size !== ids.length)
        return toast('Wybierz różne kanały dla każdego zastosowania.', true);
      if (next.brainChannel && ids.includes(next.brainChannel) && next.brainChannel !== next.channels.genshin)
        return toast('Wybierz osobny kanał rozmowy lub Genshin.', true);
      if (next.stream && !next.channels.stream) return toast('Wybierz kanał ankiet.', true);
      const saved = await call('natural', next);
      server.natural = saved;
      panel.dataset.dirty = String(JSON.stringify(values()) !== JSON.stringify(saved));
      render();
      toast('Zapisano ustawienia czatu. Komendy nadal działają.');
    },
    'primary'
  );
  const panel = box(
    title('Kanały na Discordzie'),
    note('Zmiany działają od zapisu. Wyłączenie odpowiedzi na tekst zachowuje komendy i przyciski kart.'),
    group('Naturalne interakcje Genshin', genshin),
    el(
      'div',
      'nat-map',
      ...Object.entries(purposes)
        .filter(([k]) => k !== 'stream')
        .map(([k, label]) => field(label, options[k]))
    ),
    group('Malina Brain – rozmowa lokalna', brain),
    field('Kanał rozmowy z Maliną', brainChannel),
    note(
      brainStats.intents +
        ' intencji · ' +
        brainStats.examples +
        ' przykładów · ' +
        gameFactStats.questions +
        ' sformułowań pytań o dane gry i ' +
        topicStats.questions +
        ' pytań o ' +
        topicStats.topics +
        ' pojęć. ' +
        brainStats.replies +
        ' gotowych odpowiedzi rozmownych + ' +
        brainStats.composed +
        ' unikalnych kombinacji w ' +
        brainStats.composedTopics +
        ' sytuacjach. ' +
        helpStats.topics +
        ' tematów pomocy · ' +
        helpStats.replies +
        ' wyjaśnień, w tym ' +
        faqStats.questions +
        ' szczegółowych pytań FAQ. Dowcipy z osobnej lokalnej bazy. Na osobnym kanale Brain każdy rozmówca ma własne dwuminutowe okno rozmowy. Inni użytkownicy go nie przerywają. Na Genshinie, przy osobnym kanale Brain, można oznaczyć Malinę lub odpowiedzieć na jej wiadomość; nie rozpoczyna tam luźnych rozmów bez wywołania. Bez osobnego kanału Brain obowiązuje 45-sekundowe wspólne okno. Kontekst wygasa do 2 minut; brak zapisu rozmów.'
    ),
    group('Głosowania streamera', stream),
    field(purposes.stream, options.stream),
    note('Bez automatycznych ogłoszeń, publikacji kodów i ingerencji w inne boty.'),
    save
  );
  panel.addEventListener('change', () => (panel.dataset.dirty = 'true'));
  return el('div', 'nat-layout', simulation, panel);
}
