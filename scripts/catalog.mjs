import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { catalog, retiredDrafts } from '../web/blueprints.js';
import { legacy } from '../src/scope.js';

const references = {
  inventory: ['Widoczność zasobów', 'Guilds', 'inventory'],
  changes: ['Odczyt zdarzeń', 'Guilds', 'operations'],
  announcements: ['ViewChannel, SendMessages, EmbedLinks przy embedach', 'Guilds', 'operations'],
  channels: ['ManageChannels', 'Guilds', 'management'],
  structure: ['ManageChannels, ManageRoles dla nadpisań', 'Guilds', 'management'],
  roles: ['ManageRoles i hierarchia', 'Guilds', 'management'],
  settings: ['ManageGuild', 'Guilds', 'management'],
  automation: ['Według operacji docelowej', 'Guilds', 'suite2'],
  archive: ['Odczyt widocznych metadanych', 'Guilds', 'preview'],
  moderation: ['ModerateMembers, KickMembers lub BanMembers według działania', 'Guilds', 'suite'],
  permissions: ['ManageRoles, hierarchia i lista dozwolonych zmian', 'Guilds', 'preview'],
  members: [
    'ManageRoles, dodatkowo ViewAuditLog przy rolach czasowych',
    'Guilds, GuildMembers przy wykrywaniu zmian ról',
    'leases',
  ],
  servertools: [
    'ManageChannels, ManageRoles według operacji',
    'Guilds, GuildMembers dla powitań',
    'leases',
  ],
  bulk: ['ManageChannels na wszystkich celach', 'Guilds', 'suite'],
  templates: ['ManageChannels', 'Guilds', 'suite2'],
  rules: ['Kontrola skutku przy każdym wywołaniu', 'Guilds, GuildMembers dla wejść', 'suite2'],
  genshin: ['SendMessages dla publikacji', 'Guilds', 'lab'],
  'stream-studio': ['SendMessages dla alertów', 'Guilds', 'creator'],
  onboarding: [
    'SendMessages, EmbedLinks, ManageRoles dla przypisań',
    'GuildMembers, GuildMessageReactions przy reakcjach',
    'replacement',
  ],
  activity: [
    'SendMessages, ReadMessageHistory, ManageRoles według działania',
    'GuildMessages, GuildMessageReactions, GuildModeration, MessageContent tylko dla treści',
    'commands',
  ],
  automod: ['ManageGuild i zależności wybranej reakcji', 'Guilds', 'replacement'],
};
export function renderCatalog() {
  const manifest = JSON.parse(readFileSync(new URL('../src/modules/manifest.json', import.meta.url)));
  const path = (p, name) => {
    if (!existsSync(new URL('../' + p, import.meta.url))) throw Error(p);
    return '[' + name + '](' + p + ')';
  };
  const rows = manifest.map((m) => {
    if (!legacy.includes(m.id) && ((!catalog[m.id]&&m.id!=='stream-studio') || m.defaultOn !== false))
      throw Error('Missing safe preview ' + m.id);
    const [rights, intents, test] = references[m.id];
    return (
      '| ' +
      path('src/modules/' + m.id + '.js', m.name) +
      ' | ' +
      (legacy.includes(m.id) ? 'Zastane ustawienia' : m.id==='stream-studio' ? 'Wspólna integracja TikTok' : 'Discord OFF') +
      ' | ' +
      rights +
      ' | ' +
      intents +
      ' | ' +
      path('test/' + test + '.test.js', test) +
      ' |'
    );
  });
  return [
    '# Malina • katalog modułów',
    '',
    'Generowany poleceniem `node scripts/catalog.mjs` z manifestu i definicji formularzy. Stan rzeczywistej konfiguracji zależy od wybranego serwera. Kolumna uprawnień opisuje możliwe operacje bota i nie jest listą uprawnień do nadania. Do zapisania szkicu nie potrzeba żadnego nowego uprawnienia bota.',
    '',
    'Tylko administrator lub właściciel może otworzyć panel. Rozszerzenia są wyłączone w serwerowej kontroli dostępu. Wycofanie szkicu odbywa się przez wczytanie poprzedniej wersji i ponowny zapis. Wyłączenie starego modułu wymaga oddzielnej decyzji administratora. Przed zmianą stanu rozszerzenia obowiązuje [rejestr odbioru](ACCEPTANCE.md).',
    '',
    '| Moduł i kod | Stan w panelu | Uprawnienia zależne od czynności | Zdarzenia i intencje | Przykładowy test |',
    '|---|---|---|---|---|',
    ...rows,
    '',
    '## Formularze WWW',
    '',
    'Wszystkie formularze używają [definicji pól](web/blueprints.js), [walidatora](src/preview.js) i [testu przeglądarkowego](scripts/preview-smoke.mjs). Ekran i zapis szkicu nie stanowią potwierdzenia działania na Discordzie.',
    '',
    '| Identyfikator | Sekcja | Narzędzie | Liczba pól |',
    '|---|---|---|---|',
    ...Object.entries(catalog).map(
      ([id, d]) => '| ' + id + ' | ' + d.section + ' | ' + d.name + ' | ' + d.fields.length + ' |'
    ),
    '',
    '## Wycofane prototypy',
    '',
    'Poniższych prototypów nie można otworzyć ani zapisać. Dotychczasowe dane pozostają w archiwalnych rekordach SQLite.',
    '',
    ...Object.entries(retiredDrafts).map(([id,d])=>'- `'+id+'` — '+d.reason),

    '',
  ].join('\n');
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  writeFileSync(new URL('../MODULES.md', import.meta.url), renderCatalog());
