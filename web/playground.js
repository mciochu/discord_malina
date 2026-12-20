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
  return null;
}
