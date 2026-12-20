import { gearLines } from './natural-cards.js';
import { catalogLine, searchCharacters, elements } from './natural.js';
import { adventure, duelPlan, bingoBoard, settle } from './adventure.js';
import { election, playlist, attend, caseStep } from './events.js';
import { botMap } from './simulations.js';
import {
  migrationCheck,
  csvCheck,
  makeStudio,
  compareBuilds,
  resinTime,
  pity,
  materials,
  teams,
  bracket,
  draw,
} from './lab.js';
import { automod, snapshot, diff, lines } from './simulations.js';
export function download(data, name) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  link.href = url;
  link.download = name + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export function playground(ctx, id, get) {
  const { el, server, field, box, button, row, note, title } = ctx;
  const out = el('div', 'draft-report');
  out.setAttribute('aria-live', 'polite');
  out.hidden = true;
  const show = (...xs) => {
    out.hidden = false;
    out.replaceChildren(...xs.map((x) => el('p', '', x)));
  };
  const panel = (name, ...nodes) => {
    const a = box(title(name), ...nodes, out);
    a.resetResult = () => {
      out.hidden = true;
      out.replaceChildren();
    };
    return a;
  };
  const data = (v = '', type = 'text') => {
    const c = el(type === 'area' ? 'textarea' : 'input');
    if (type !== 'area') c.type = type;
    else c.rows = 5;
    c.value = v;
    return c;
  };
  const file = data('', 'file');
  const tryIt = (label, fn) =>
    button(label, async () => {
      try {
        await fn(get());
      } catch {
        show('Sprawdź dane wejściowe lub format pliku.');
      }
    });
  if (id === 'archive' && server.inventory) {
    file.accept = '.json';
    return panel(
      'Kopia lokalna',
      note('Wybierz ten sam zakres dla obu wersji. Pliki nie są wysyłane.'),
      button('Zapisz układ JSON', () => download(snapshot(server.inventory, get()), 'uklad')),
      field('Poprzedni układ', file),
      tryIt('Porównaj kopię', async (v) => {
        if (!file.files[0] || file.files[0].size > 512000) return show('Wybierz plik JSON do 500 KB.');
        const d = diff(snapshot(server.inventory, v), JSON.parse(await file.files[0].text()));
        show('Liczba różnic: ' + d.length, ...d.slice(0, 100));
      })
    );
  }
  if (id === 'emoji') {
    file.accept = '.png,.jpg,.jpeg,.gif';
    return panel(
      'Kontrola pliku',
      field('Obraz PNG, GIF lub JPEG', file),
      tryIt('Sprawdź lokalnie', async () => {
        const f = file.files[0];
        if (!f || f.size > 262144 || !['image/gif', 'image/jpeg', 'image/png'].includes(f.type))
          return show('Wybierz PNG, GIF lub JPEG do 256 KiB.');
        const image = await createImageBitmap(f);
        show(image.width + ' × ' + image.height + ' px • ' + f.size + ' B');
        image.close();
      })
    );
  }
  if (id === 'automod') {
    const message = data('', 'area'),
      count = data(1, 'number');
    return panel(
      'Test filtra',
      field('Przykładowa wiadomość', message),
      field('Wiadomości w ciągu 10 sekund', count),
      tryIt('Sprawdź próbkę', (v) => show(...automod(v, message.value, count.valueAsNumber)))
    );
  }
  if (id === 'rules') {
    const count = data(5, 'number'),
      failed = data('', 'checkbox');
    return panel(
      'Test warunku',
      field('Wartość próbna', count),
      el('label', 'draft-check', failed, 'Wystąpił błąd'),
      tryIt('Sprawdź warunek', (v) =>
        show(
          {
            Zawsze: true,
            'Po błędzie': failed.checked,
            'Bez awarii': !failed.checked,
            'Próg osiągnięty': count.valueAsNumber >= v.threshold,
          }[v.condition]
            ? 'Warunek spełniony • ' + v.action
            : 'Warunek niespełniony'
        )
      )
    );
  }
  if (id === 'migration' && server.inventory) {
    file.accept = '.json,.csv';
    const example = {
      schema: 1,
      guild: server.id,
      entries: Object.entries(botMap).map(([integration, feature]) => ({
        integration,
        feature: feature.split(' • ')[0],
        role: null,
        channel: null,
        confirmed: false,
      })),
    };
    return panel(
      'Porównaj eksport',
      note(
        'Analiza działa lokalnie. Pobierz wzór JSON i uzupełnij identyfikatory jako tekst. CSV sald i poziomów wymaga nagłówka user_id,xp,coins. Dane nie są przenoszone.'
      ),
      button('Pobierz wzór JSON', () => download(example, 'integracje')),
      field('Plik do analizy', file),
      tryIt('Sprawdź konflikty', async () => {
        const f = file.files[0];
        if (!f || f.size > 512000) return show('Wybierz plik do 500 KB.');
        const content = await f.text();
        if (f.name.toLowerCase().endsWith('.csv')) {
          const r = csvCheck(content);
          show('Liczba wierszy: ' + r.rows, 'Suma XP: ' + r.xp, 'Suma sald: ' + r.coins);
        } else show(...migrationCheck(JSON.parse(content), server.inventory));
      })
    );
  }
  if (id === 'genshin') {
    const uid = data();
    uid.placeholder = 'np. 612345678';
    uid.inputMode = 'numeric';
    const statsNames = [
      'Szansa na krytyk (CR, %)',
      'Obrażenia krytyczne (CD, %)',
      'Odnawianie energii (ER, %)',
      'Atak (ATK)',
      'Mistrzostwo żywiołów (EM)',
    ];
    const build = (values) =>
      values.map((v) => {
        const f = data(v, 'number');
        f.min = 0;
        f.step = 'any';
        f.required = true;
        return f;
      });
    const left = build([70, 140, 130, 1800, 100]),
      right = build([75, 155, 110, 1700, 200]);
    const serialize = (fields) => fields.map((f) => f.value).join(' / ');
    const fill = (fields, values) =>
      fields.forEach((f, i) => {
        f.value = values[i] ?? '';
      });
    const current = data(0, 'number'),
      goal = data(200, 'number'),
      minutes = data(8, 'number'),
      pulls = data(0, 'number'),
      cap = data(90, 'number'),
      guaranteed = data('', 'checkbox');
    const mats = data('Materiał / 4 / 10', 'area'),
      search = data(),
      cards = el('div', 'draft-grid');
    const localTool = (label, fn, result) =>
      button(label, () => {
        try {
          result.replaceChildren(...fn().map((line) => el('p', '', line)));
        } catch {
          result.replaceChildren(
            el('p', '', 'Sprawdź wszystkie pola: wpisz poprawne liczby lub uzupełnij wymagane wartości.')
          );
        }
        result.hidden = false;
      });
    const output = () => {
      const r = el('div', 'draft-report');
      r.hidden = true;
      r.setAttribute('aria-live', 'polite');
      return r;
    };
    const comparison = output(),
      resinResult = output(),
      pityResult = output(),
      materialResult = output();
    const compare = localTool(
      'Porównaj statystyki',
      () => compareBuilds(serialize(left), serialize(right)),
      comparison
    );
    let request = 0;
    const query = async (value) => {
      const current = ++request;
      cards.replaceChildren();
      let r;
      try {
        r = await ctx.call('profile', { uid: value });
        if (current !== request) return;
      } catch (e) {
        if (current !== request) return;
        if ([401, 403].includes(e.status)) throw e;
        show(
          e.status === 429
            ? 'Limit zapytań. Spróbuj później.'
            : 'Dane niedostępne. Sprawdź UID, widoczność profilu i połączenie z Enka.'
        );
        return;
      }
      if (!value) {
        const hits = searchCharacters(r.rows, search.value);
        show(
          'Katalog Enka • ' + new Date(r.updated).toLocaleDateString('pl-PL') + ' • wyniki: ' + hits.length,
          ...hits.map(catalogLine)
        );
        return;
      }
      show(
        r.nickname +
          ' • AR ' +
          (r.ar ?? '—') +
          ' • WL ' +
          (r.world ?? '—') +
          ' • osiągnięcia ' +
          (r.achievements ?? '—'),
        (r.roster ?? r.showcase).length ? 'Postacie z publicznej wizytówki' : 'Brak publicznych postaci.'
      );
      for (const person of r.roster ?? r.showcase) {
        const a = r.showcase.find((c) => c.id === person.id);
        const info = [
          elements[person.element],
          person.level && 'Poziom ' + person.level,
          person.constellations != null && 'C' + person.constellations,
        ]
          .filter(Boolean)
          .join('  ·  ');
        if (!a) {
          cards.append(box(title(person.name), note(info), note('Szczegóły buildu niedostępne.')));
          continue;
        }
        const stats = [a.crit, a.damage, a.er, a.atk, a.em];
        const fields = [
          title(a.name),
          note(info),
          note(
            ['CR', 'CD', 'ER', 'ATK', 'EM']
              .map((name, i) => name + ' ' + (stats[i] ?? '—') + (i < 3 && stats[i] != null ? '%' : ''))
              .join('  ·  ')
          ),
        ];
        if (a.talents?.length)
          fields.push(note('Talenty bazowe  ·  ' + a.talents.map((t) => t.level ?? '—').join(' / ')));
        for (const item of a.equipment) {
          const { slot, label, main, sub } = gearLines(item);
          fields.push(
            el(
              'details',
              '',
              el('summary', '', slot + '  ·  ' + label),
              note([main, sub].filter(Boolean).join('  ·  '))
            )
          );
        }
        if (stats.every(Number.isFinite))
          fields.push(
            row(
              button('Wstaw do buildu A', () => fill(left, stats.map(String))),
              button('Wstaw do buildu B', () => fill(right, stats.map(String)))
            )
          );
        cards.append(box(...fields));
      }
    };
    const profilePanel = panel(
      '1. Profil gracza i katalog postaci',
      note(
        'Wpisz UID z gry. Enka pokazuje publiczne postacie i udostępnione buildy. UID nie trafia do szkicu.'
      ),
      row(
        field('Publiczny UID', uid),
        button('Pobierz profil', () =>
          /^[1-9]\d{8,9}$/.test(uid.value.trim())
            ? query(uid.value.trim())
            : show('Wpisz poprawny UID (9 lub 10 cyfr).')
        )
      ),
      note(
        'Katalog aktualizuje się automatycznie. Wpisz nazwę postaci, żywioł lub rodzaj broni. UID nie jest potrzebny.'
      ),
      row(
        field('Nazwa postaci, żywioł lub broń', search),
        button('Przeszukaj katalog', () => query(''))
      ),
      cards
    );
    const builds = box(
      title('2. Porównanie dwóch buildów'),
      note(
        'Porównaj dwa zestawy statystyk tej samej postaci, np. przed i po zmianie artefaktu. Wpisz liczby z gry lub użyj przycisków Wstaw do buildu A/B przy pobranym profilu. Wartości startowe są przykładowe.'
      ),
      el(
        'div',
        'genshin-build-table',
        el('strong', '', 'Statystyka'),
        el('strong', '', 'Build A'),
        el('strong', '', 'Build B'),
        ...statsNames.flatMap((name, i) => [
          el('span', '', name),
          field('A – ' + name, left[i]),
          field('B – ' + name, right[i]),
        ])
      ),
      compare,
      comparison,
      note(
        'Różnice B minus A nie są symulacją DPS ani oceną najlepszego buildu. Wymagania zależą od postaci i drużyny.'
      )
    );
    const resin = box(
      title('3. Kalkulator żywicy'),
      note(
        'Wpisz aktualną liczbę Original Resin, docelową liczbę oraz czas regeneracji jednej jednostki. Przykład: 120 → 200 przy 8 min = 10 godz. 40 min.'
      ),
      row(field('Żywica teraz', current), field('Cel', goal), field('Minuty na 1 pkt', minutes)),
      localTool(
        'Policz regenerację',
        () => {
          const n = resinTime(current.valueAsNumber, goal.valueAsNumber, minutes.valueAsNumber);
          return ['Szacowany czas: ' + Math.floor(n / 60) + ' godz. ' + (n % 60) + ' min.'];
        },
        resinResult
      ),
      resinResult
    );
    const wish = box(
      title('4. Licznik pity (życzenia)'),
      note(
        'Wpisz liczbę losowań od ostatniej nagrody danej rzadkości na odpowiednim rodzaju banera. Próg wpisujesz zgodnie z zasadami banera. Zaznacz gwarancję tylko wtedy, gdy kolejna nagroda tej rzadkości rzeczywiście musi być wybranym celem.'
      ),
      row(field('Losowania od ostatniej nagrody', pulls), field('Próg bannera', cap)),
      el('label', 'draft-check', guaranteed, 'Mam gwarancję wybranego celu'),
      localTool(
        'Policz do progu',
        () => {
          const p = pity(pulls.valueAsNumber, cap.valueAsNumber, guaranteed.checked);
          return [
            'Do progu: ' + p.toRarity,
            p.toTarget
              ? 'Przy podanej gwarancji do celu maks. ' + p.toTarget
              : 'Brak potwierdzonej gwarancji celu',
            'To nie przewidywanie wyniku losowania.',
          ];
        },
        pityResult
      ),
      pityResult
    );
    const materialsPanel = box(
      title('5. Lista brakujących materiałów'),
      note(
        'W każdym wierszu wpisz nazwę materiału, ile masz i ile potrzebujesz. Przykład: Mora / 10000 / 25000. Kalkulator odejmuje posiadaną ilość od wymaganej.'
      ),
      field('Materiały i talenty • nazwa / posiadane / wymagane', mats),
      localTool('Podlicz braki', () => materials(mats.value), materialResult),
      materialResult
    );
    const tools = el('div', 'block genshin-tools', profilePanel, builds, resin, wish, materialsPanel);
    tools.id = 'genshin-player-tools';
    return tools;
  }
  if (id === 'stream-studio') {
    const studio = makeStudio(),
      room = data('100000001'),
      viewers = data(0, 'number'),
      likes = data(0, 'number'),
      label = data(),
      question = data(),
      consent = data('', 'checkbox');
    const alias = data('Widz 1'),
      choice = data(1, 'number'),
      pool = data('A\nB\nC\nD\nE', 'area');
    const summary = el('div', 'draft-report'),
      chart = el('div', 'metric-chart'),
      questions = el('div', 'draft-report');
    const start = Date.now();
    let now = start;
    function paint(s) {
      const v = get();
      summary.replaceChildren(
        el(
          'strong',
          '',
          { online: 'Na żywo', offline: 'Zakończono', unknown: 'Brak sygnału' }[s.status] +
            ' • ' +
            s.viewers +
            ' widzów • rekord ' +
            s.peak
        ),
        note('Polubienia ' + s.likes + ' / ' + v.likes + ' • znaczniki ' + s.markers.length),
        note('Głosy 1–5 • ' + s.counts.join(' / '))
      );
      chart.replaceChildren(
        ...s.series.map((x) => {
          const bar = el('meter');
          bar.value = x.viewers;
          bar.max = Math.max(1, s.peak);
          bar.title = String(x.viewers);
          return bar;
        })
      );
      questions.replaceChildren(note('Do decyzji: ' + s.pending), ...s.questions.map((x) => el('p', '', x)));
    }
    const run = (action, payload) => {
      now = Math.max(now, Date.now());
      paint(studio.run(action, payload, now));
    };
    paint(studio.inspect(now));
    return panel(
      'Próba transmisji',
      note('Dane przykładowe. Próba trwa do zmiany ekranu. Nie łączy się z TikTokiem ani Discordem.'),
      row(field('Numer pokoju', room), field('Widzowie', viewers), field('Łącznie polubień', likes)),
      row(
        tryIt('Dodaj pomiar', () =>
          run('pulse', { room: room.value, viewers: viewers.valueAsNumber, likes: likes.valueAsNumber })
        ),
        button('Przerwa 60 s', () => {
          now += 60000;
          paint(studio.inspect(now));
        }),
        tryIt('Zakończ próbę', () => run('end', { room: room.value }))
      ),
      summary,
      chart,
      row(
        field('Znacznik klipu', label),
        tryIt('Oznacz moment', () => run('mark', { label: label.value })),
        button('Eksport znaczników', () => download(studio.inspect(now).markers, 'klipy'))
      ),
      title('Pytania i głosowanie'),
      note('Przykładowe pytania czekają do 2 minut czasu próby. Bez archiwizacji czatu.'),
      field('Pytanie testowe', question),
      el('label', 'draft-check', consent, 'Zgoda na pokazanie pytania'),
      row(
        tryIt('Dodaj pytanie', () => {
          run('ask', { consent: consent.checked, text: question.value });
          question.value = '';
          consent.checked = false;
        }),
        tryIt('Zatwierdź pierwsze', () => run('approve')),
        tryIt('Odrzuć pierwsze', () => run('reject'))
      ),
      questions,
      row(
        field('Pseudonim testowy', alias),
        field('Opcja 1–5', choice),
        tryIt('Oddaj głos', () => run('vote', { alias: alias.value, choice: choice.valueAsNumber }))
      ),
      field('Pozycje do losowania • po jednej w wierszu', pool),
      tryIt('Losuj wyzwanie', (v) =>
        show(v.mode, ...draw(pool.value, v.mode === 'Skład czterech postaci' ? 4 : 1))
      )
    );
  }
  if (id === 'adventures') {
    let p = { coins: 0, xp: 0, cards: {} },
      now = Date.now();
    const summary = el('div', 'draft-report', 'Rozpocznij próbę, aby utworzyć tymczasowego bohatera.');
    function update() {
      const a = p.adventure;
      if (!a) return;
      summary.replaceChildren(
        el(
          'strong',
          '',
          a.element +
            ' • ranga ' +
            (1 + Math.floor(a.experience / 100)) +
            ' • ' +
            p.xp +
            ' XP • saldo ' +
            p.coins
        ),
        note(
          'Broń +' +
            a.weapon +
            ' • artefakt +' +
            a.artifact +
            ' • ruda ' +
            a.ore +
            ' • energia ' +
            a.energy +
            ' • karty ' +
            Object.values(p.cards).reduce((a, b) => a + b, 0)
        ),
        note(
          a.trip
            ? 'Koniec wyprawy za ' + Math.ceil(Math.max(0, a.trip.end - now) / 60000) + ' min'
            : a.fight
              ? 'Tura ' +
                (a.fight.turn + 1) +
                ' • HP ' +
                a.fight.hp +
                ' • przeciwnik ' +
                a.fight.enemy +
                ' • ładunek ' +
                a.fight.charge +
                '/3'
              : a.last || 'Gotowość do wyprawy'
        ),
        note([...a.badges, ...a.titles].join(' • ') || 'Bez odznak')
      );
    }
    function doStep(label, kind) {
      return button(label, () => {
        try {
          p = adventure(p, { kind, revision: p.adventure?.revision ?? 0, consent: true }, get(), now);
          update();
          out.hidden = true;
        } catch (e) {
          show(e.message);
        }
      });
    }
    return panel(
      'Próba RPG',
      note('Osobna symulacja bez zapisu. Czas możesz przewijać. Zmiana zakładki kończy próbę.'),
      summary,
      row(
        doStep('Rozpocznij próbę', 'join'),
        doStep('Wyrusz', 'travel'),
        button('Przewiń czas', () => {
          now = Math.max(now + 60000, p.adventure?.trip?.end ?? 0);
          update();
        }),
        doStep('Odbierz nagrodę', 'collect')
      ),
      row(
        doStep('Domena', 'domain'),
        doStep('Boss', 'boss'),
        doStep('Atak', 'strike'),
        doStep('Obrona', 'guard'),
        doStep('Zdolność', 'skill')
      ),
      row(doStep('Wykuj broń', 'forge'), doStep('Odbierz kartę', 'card'), doStep('Odbierz tytuł', 'title'))
    );
  }
  if (id === 'economy') {
    const price = data(100, 'number'),
      balance = data(150, 'number'),
      seller = data(0, 'number');
    return panel(
      'Rozliczenie jednej oferty',
      note('Próba dotyczy fikcyjnej waluty. Każde obliczenie zaczyna się od wpisanych sald.'),
      row(field('Cena', price), field('Saldo kupującego', balance), field('Saldo sprzedawcy', seller)),
      tryIt('Przelicz ofertę', (v) => {
        const result = settle(balance.valueAsNumber, seller.valueAsNumber, price.valueAsNumber, v.fee);
        show(
          'Kupujący • ' + result.buyer + ' ' + v.currency,
          'Sprzedawca • ' + result.seller + ' ' + v.currency,
          'Opłata • ' + result.charge + ' ' + v.currency
        );
      })
    );
  }
  if (id === 'event') {
    const user = data('Osoba 1');
    let state = { confirmed: [], waiting: [] };
    const update = (consent) =>
      tryIt(consent ? 'Zapisz uczestnika' : 'Wycofaj zapis', (v) => {
        state = attend(state, user.value, consent, v.limit);
        show('Na liście: ' + state.confirmed.join(', '), 'Rezerwa: ' + state.waiting.join(', '));
      });
    return panel(
      'Próba zapisów',
      note('Użyj pseudonimów testowych. Pierwsza osoba z rezerwy automatycznie zajmuje zwolnione miejsce.'),
      field('Uczestnik', user),
      row(update(true), update(false))
    );
  }
  if (id === 'moderation' || id === 'servertools') {
    let state = null;
    const phases = {
      open: 'Otwarte',
      claimed: 'W toku',
      closed: 'Zamknięte',
      appeal: 'W odwołaniu',
      reversed: 'Decyzja uchylona',
    };
    const step = (name, action, actor, staff = false) =>
      button(name, () => {
        try {
          state = caseStep(state, action, actor, staff, get().reopen);
          show(phases[state.phase] + ' • liczba kroków ' + state.log.length);
        } catch {
          show('Ten krok wymaga innego stanu sprawy lub opiekuna.');
        }
      });
    return panel(
      'Próbna sprawa',
      note('Role testowe obejmują zgłaszającego, opiekuna i niezależną osobę rozpatrującą odwołanie.'),
      row(
        step('Zgłoś', 'open', 'owner'),
        step('Przejmij', 'claim', 'staff', true),
        step('Zamknij', 'close', 'staff', true),
        step('Otwórz ponownie', 'reopen', 'owner')
      ),
      row(
        step('Odwołaj się', 'appeal', 'owner'),
        step('Utrzymaj decyzję', 'uphold', 'reviewer', true),
        step('Uchyl decyzję', 'reverse', 'reviewer', true),
        button('Nowa próba', () => {
          state = null;
          show('Wyczyszczono sprawę próbną.');
        })
      )
    );
  }
  if (id === 'music') {
    let play, source;
    const change = (name, action) =>
      tryIt(name, (v) => {
        const key = JSON.stringify([v.tracks, v.max]);
        if (key !== source) {
          play = playlist(lines(v.tracks), v.max);
          source = key;
        }
        const r = play(action);
        show(r.index + ' / ' + r.size + ' • ' + r.current + ' • ' + (r.paused ? 'pauza' : 'wybrany'));
      });
    return panel(
      'Próba kolejki',
      note('Symulacja sterowania bez odtwarzania dźwięku.'),
      row(change('Start / pauza', 'toggle'), change('Następny', 'next'), change('Zatrzymaj', 'stop'))
    );
  }
  if (id === 'poll') {
    let vote,
      key,
      now = 1;
    const user = data('Osoba 1'),
      choice = data('1');
    function update(v, action) {
      const source = JSON.stringify([v.question, v.choices, v.multiple, v.hours]);
      if (source !== key) {
        vote = election({ options: lines(v.choices), until: 1 + v.hours * 3600000, multiple: v.multiple });
        key = source;
        now = 1;
      }
      if (action === 'close') now += v.hours * 3600000;
      const r =
        action === 'close'
          ? vote.result(now)
          : vote.vote(
              user.value,
              action === 'withdraw' ? [] : choice.value.split(',').map((s) => Number(s) - 1),
              now
            );
      show(
        (r.closed ? 'Koniec' : 'W toku') + ' • głosujący ' + r.participants,
        ...r.order.map((x) => x.name + ' • ' + x.votes),
        r.closed && r.tie ? 'Remis' : ''
      );
    }
    return panel(
      'Próba głosowania',
      row(field('Uczestnik', user), field('Numery opcji po przecinku', choice)),
      row(
        tryIt('Zagłosuj', (v) => update(v, 'vote')),
        tryIt('Wycofaj głos', (v) => update(v, 'withdraw')),
        tryIt('Zamknij próbę', (v) => update(v, 'close')),
        button('Reset próby', () => {
          key = null;
          out.hidden = true;
        })
      )
    );
  }
  if (id === 'community') {
    const people = data('A\nB\nC\nD', 'area'),
      grid = el('div', 'bingo');
    const words = data(
      'Wspólny boss\nNowy rekord\nZagadka\nPowrót do bazy\nWyzwanie\nWybór widzów\nZdjęcie grupowe\nOstatnia runda\nNiespodzianka',
      'area'
    );
    return panel(
      'Tawerna na próbę',
      note('Lista wyłącznie dla chętnych. Wynik pozostaje na tym ekranie.'),
      field('Po jednej osobie w wierszu', people),
      row(
        tryIt('Losuj osobę', () => show(...draw(people.value, 1))),
        tryIt('Losuj zadanie', (v) => show(...draw(v.prompts, 1))),
        tryIt('Losuj parę', () => show(...draw(people.value, 2)))
      ),
      field('Bingo • 9 różnych haseł', words),
      tryIt('Ułóż planszę', () => {
        const rows = lines(words.value);
        if (rows.length !== 9) return show('Podaj 9 haseł.');
        const b = bingoBoard(draw(words.value, 9));
        grid.replaceChildren(
          ...b.cells.map((name, i) => {
            const k = button(name, () => {
              const r = b.toggle(i);
              k.setAttribute('aria-pressed', String(r.active));
              show('Zaznaczone: ' + r.count + ' / 9 • linie: ' + r.lines);
            });
            k.setAttribute('aria-pressed', 'false');
            return k;
          })
        );
        show('Zaznaczaj zrealizowane pola.');
      }),
      grid
    );
  }

  if (id === 'obs') {
    const view = el('div', 'obs-panel'),
      likes = data(0, 'number'),
      votes = data('0 / 0 / 0'),
      meter = el('progress');
    const paint = () => {
      const v = get();
      view.className = 'obs-panel ' + ({ Jasny: 'light', Grafitowy: 'graphite' }[v.palette] || 'red');
      meter.max = v.goal;
      meter.value = Math.max(0, likes.valueAsNumber || 0);
      view.replaceChildren(
        el('strong', '', v.name),
        el('span', '', v.challenge),
        meter,
        el('b', '', (likes.valueAsNumber || 0) + ' / ' + v.goal),
        v.showVotes ? el('span', '', 'Głosy • ' + votes.value) : el('span')
      );
    };
    likes.oninput = votes.oninput = paint;
    const pane = panel(
      'Widok do przechwycenia',
      note('Dane wpisujesz ręcznie. Przechwytuj wyłącznie nakładkę, aby chronić dane serwera.'),
      row(field('Polubienia', likes), field('Wyniki głosowania', votes)),
      view,
      button('Pokaż na pełnym ekranie', async () => {
        if (view.requestFullscreen) await view.requestFullscreen();
        else show('Pełny ekran niedostępny w tej przeglądarce.');
      })
    );
    pane.resetResult = paint;
    paint();
    return pane;
  }
  if (id === 'coop') {
    const queue = data('A / Europa / Pomoc / 1\nB / Europa / Pomoc / 3\nC / Azja / Domena / 2', 'area');
    return panel(
      'Próba dopasowania',
      note(
        'Użyj pseudonimów testowych. Dopasowanie wymaga tego samego regionu i celu oraz poziomu świata co najmniej tak wysokiego jak u gospodarza.'
      ),
      field('Gracz / region / cel / poziom świata', queue),
      tryIt('Dobierz chętnych', (v) => {
        const ids = new Set();
        for (const row of lines(queue.value)) {
          const [name, region, mode, world, ...extra] = row.split('/').map((x) => x.trim());
          if (!name || extra.length || !/^\d{1,2}$/.test(world) || +world > 10)
            return show('Nieprawidłowy wiersz.');
          if (region === v.region && mode === v.mode && Number(world) >= v.world) ids.add(name);
        }
        const names = [...ids];
        show(
          'Do grupy z gospodarzem • ' + (names.slice(0, v.size - 1).join(', ') || 'brak dopasowań'),
          'Rezerwa • ' + (names.slice(v.size - 1).join(', ') || 'brak')
        );
      })
    );
  }
  if (id === 'templates') {
    file.accept = '.json';
    return panel(
      'Przenośne szablony',
      note('Import wczytuje samą propozycję do edytora. Nie tworzy kanałów.'),
      button('Eksportuj wzór', () => download({ schema: 1, ...get() }, 'szablon')),
      field('Szablon JSON', file),
      tryIt('Wczytaj do edytora', async () => {
        const f = file.files[0];
        if (!f || f.size > 16000) return show('Wybierz szablon do 16 KB.');
        const x = JSON.parse(await f.text());
        if (
          x.schema !== 1 ||
          typeof x.name !== 'string' ||
          x.name.length > 128 ||
          typeof x.lines !== 'string' ||
          x.lines.length > 1200 ||
          lines(x.lines).some((l) => l.split('/').length !== 2)
        )
          return show('Niewłaściwa struktura szablonu.');
        ctx.navigate('Laboratorium', 'templates', { name: x.name, lines: x.lines });
      })
    );
  }
  if (id === 'post') {
    const card = el('div', 'embed-card');
    function render() {
      const v = get();
      card.replaceChildren(
        el('strong', '', v.title || 'Tytuł'),
        el('p', '', v.message || 'Wiadomość'),
        el('small', '', v.footer)
      );
      if (/^#[a-f0-9]{6}$/i.test(v.color)) card.style.borderColor = v.color;
    }
    const pane = panel(
      'Widok wiadomości',
      card,
      note('Zwykły tekst. Rzeczywiste formatowanie zależy od aplikacji Discord.')
    );
    pane.resetResult = render;
    render();
    return pane;
  }

  if (id === 'gaming') {
    const list = data('Ola / 10\nJan / 8\nAla / 7\nAda / 5', 'area');
    return panel(
      'Organizator meczu',
      field('Gracz / poziom • przykładowa lista', list),
      row(
        tryIt('Podziel drużyny', (v) =>
          show(
            ...teams(list.value, v.limit).map(
              (g, i) => 'Drużyna ' + (i + 1) + ' • ' + g.total + ' pkt • ' + g.members.join(', ')
            )
          )
        ),
        tryIt('Rozpisz ligę', (v) =>
          show(
            ...duelPlan(teams(list.value, v.limit).flatMap((g) => g.members)).map(
              (r, i) => 'Runda ' + (i + 1) + ' • ' + r.map((p) => p.join(' ↔ ')).join(', ')
            )
          )
        ),
        tryIt('Pierwsza runda', (v) =>
          show(
            ...bracket(teams(list.value, v.limit).flatMap((g) => g.members)).map(
              ([a, b]) => a + ' ↔ ' + (b || 'wolny los')
            )
          )
        )
      )
    );
  }
  if (id === 'contest') {
    const input = data('A\nB\nC\nD', 'area');
    return panel(
      'Losowanie próbne',
      note('Wpisuj wyłącznie chętne osoby. Wynik jest lokalny.'),
      field('Po jednej osobie w wierszu', input),
      tryIt('Losuj', (v) => show(...draw(input.value, v.winners || 1)))
    );
  }
  return null;
}
