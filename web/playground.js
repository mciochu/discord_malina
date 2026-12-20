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
    const uid = data(),
      left = data('70 / 140 / 130 / 1800 / 100'),
      right = data('75 / 155 / 110 / 1700 / 200');
    const current = data(0, 'number'),
      goal = data(160, 'number'),
      minutes = data(8, 'number'),
      pulls = data(0, 'number'),
      cap = data(90, 'number'),
      guaranteed = data('', 'checkbox');
    const mats = data('Materiał / 4 / 10', 'area'),
      search = data(),
      cards = el('div', 'draft-grid');
    const compare = tryIt('Porównaj statystyki', () => show(...compareBuilds(left.value, right.value)));
    const query = async (value) => {
      cards.replaceChildren();
      let r;
      try {
        r = await ctx.call('profile', { uid: value });
      } catch (e) {
        if ([401, 403].includes(e.status)) throw e;
        show(
          e.status === 429
            ? 'Limit zapytań. Spróbuj później.'
            : 'Dane niedostępne. Sprawdź UID, widoczność profilu i połączenie z Enka.'
        );
        return;
      }
      if (!value) {
        const hits = r.rows.filter((c) =>
          [c.name, c.element, c.weapon].join(' ').toLowerCase().includes(search.value.trim().toLowerCase())
        );
        show(
          'Katalog Enka • ' + new Date(r.updated).toLocaleDateString('pl-PL') + ' • wyniki: ' + hits.length,
          ...hits.map((c) => c.name + ' • ' + c.element + ' • ' + c.weapon.replace('WEAPON_', ''))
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
        r.showcase.length ? 'Postacie z publicznej wizytówki' : 'Brak publicznych buildów.'
      );
      for (const a of r.showcase) {
        const stats = [a.crit, a.damage, a.er, a.atk, a.em].join(' / ');
        cards.append(
          box(
            title(a.name),
            note('Poziom ' + (a.level ?? '—')),
            note(stats),
            ...a.equipment.map((i) =>
              el(
                'details',
                '',
                el('summary', '', i.name + ' • ' + (i.level ?? '—')),
                note(i.stats.map((x) => x.name + ' ' + x.value).join(' • '))
              )
            ),
            row(
              button('Do A', () => (left.value = stats)),
              button('Do B', () => (right.value = stats))
            )
          )
        );
      }
    };
    return panel(
      'Narzędzia gracza',
      note(
        'Wyszukiwanie UID wysyła numer do Enka.Network i pobiera dane publiczne. UID nie trafia do szkicu. Podaj tylko swój numer lub numer udostępniony za zgodą gracza.'
      ),
      row(
        field('Publiczny UID', uid),
        button('Pobierz profil', () =>
          /^[1-9]\d{8,9}$/.test(uid.value) ? query(uid.value) : show('Wpisz poprawny UID.')
        )
      ),
      row(
        field('Postać, żywioł lub broń • nazwa angielska', search),
        button('Przeszukaj katalog', () => query(''))
      ),
      cards,
      title('Porównanie buildów'),
      note('CR / CD / ER / ATK / EM. Wartości początkowe są przykładowe.'),
      field('Build A', left),
      field('Build B', right),
      compare,
      title('Kalkulatory'),
      note(
        'Wpisz bieżące parametry z gry. Licznik bannera dotyczy progu rzadkości. Wynik nie przewiduje losowania.'
      ),
      row(field('Żywica teraz', current), field('Cel', goal), field('Minuty na 1 pkt', minutes)),
      tryIt('Policz regenerację', () => {
        const n = resinTime(current.valueAsNumber, goal.valueAsNumber, minutes.valueAsNumber);
        show(Math.floor(n / 60) + ' godz. ' + (n % 60) + ' min od pełnego cyklu');
      }),
      row(field('Losowania od ostatniej nagrody', pulls), field('Próg bannera', cap)),
      el('label', 'draft-check', guaranteed, 'Mam gwarancję wybranego celu'),
      tryIt('Policz do progu', () => {
        const p = pity(pulls.valueAsNumber, cap.valueAsNumber, guaranteed.checked);
        show(
          'Do progu: ' + p.toRarity,
          p.toTarget
            ? 'Przy podanej gwarancji do celu maks. ' + p.toTarget
            : 'Brak potwierdzonej gwarancji celu'
        );
      }),
      field('Materiały i talenty • nazwa / posiadane / wymagane', mats),
      tryIt('Podlicz braki', () => show(...materials(mats.value)))
    );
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
  if (['community', 'contest', 'poll'].includes(id)) {
    const input = data('A\nB\nC\nD', 'area');
    return panel(
      'Losowanie próbne',
      note('Wpisuj wyłącznie chętne osoby. Wynik jest lokalny.'),
      field('Po jednej osobie w wierszu', input),
      tryIt('Losuj', (v) => show(...draw(input.value, v.winners || 1))),
      id === 'community' ? tryIt('Losuj zadanie', (v) => show(...draw(v.prompts, 1))) : null
    );
  }
  return null;
}
