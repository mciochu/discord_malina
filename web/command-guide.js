import { genshinCommand, streamCommand, viewerStreamActions, examples } from './command-catalog.js';
export function commandGuide(ctx, isGenshin) {
  const { el, box, title, note, server } = ctx;
  const command = isGenshin ? genshinCommand : streamCommand;
  const groups = isGenshin
    ? [['Dla wszystkich graczy', command.options]]
    : [
        ['Dla wszystkich widzów', command.options.filter((c) => viewerStreamActions.includes(c.name))],
        [
          'Dla streamera i administratorów',
          command.options.filter((c) => !viewerStreamActions.includes(c.name)),
        ],
      ];
  const blocks = groups.map(([label, commands]) =>
    el(
      'details',
      'command-help',
      el('summary', '', label + ' • ' + commands.length + ' komend'),
      ...commands.map((c) =>
        el(
          'div',
          'command-guide-row',
          el(
            'code',
            '',
            '/' + command.name + ' ' + c.name + (examples[c.name] ? ' ' + examples[c.name] : '')
          ),
          note(c.description)
        )
      )
    )
  );
  return box(
    title('Komendy Discord • /' + command.name),
    note(
      server.preview
        ? 'Tryb szkiców nie uruchamia automatyzacji. W społeczności Genshin działa /genshin menu oraz przyciski kanałów. Quiz dnia, losowanie drużyny, wyszukiwanie postaci, karty FLEX i rekrutacje mogą być publiczne na właściwych kanałach. Quiz obsługuje przyciski i krótkie odpowiedzi tekstowe. Paszport, rekrutacje, kalendarz i zatwierdzone kody działają w oddzielnej bazie komend; szkice WWW nie są stosowane na żywo.'
        : 'Po włączeniu modułu Discord podpowiada komendy i ich parametry.'
    ),
    note(
      isGenshin
        ? 'Każdy członek może korzystać z Genshina. UID jest potrzebny tylko do profilu, FLEX i kolejki ocen kont. Rekrutacje nie wymagają wcześniejszej rejestracji.'
        : 'Widzowie głosują. W trybie samych komend zarządzają administratorzy; przypisanie roli streamera ze szkicu nie jest jeszcze stosowane.'
    ),
    ...blocks
  );
}
