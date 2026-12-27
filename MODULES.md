# Malina • katalog modułów

Generowany poleceniem `node scripts/catalog.mjs` z manifestu i definicji formularzy. Stan rzeczywistej konfiguracji zależy od wybranego serwera. Kolumna uprawnień opisuje możliwe operacje bota i nie jest listą uprawnień do nadania. Do zapisania szkicu nie potrzeba żadnego nowego uprawnienia bota.

Tylko administrator lub właściciel może otworzyć panel. Rozszerzenia są wyłączone w serwerowej kontroli dostępu. Wycofanie szkicu odbywa się przez wczytanie poprzedniej wersji i ponowny zapis. Wyłączenie starego modułu wymaga oddzielnej decyzji administratora. Przed zmianą stanu rozszerzenia obowiązuje [rejestr odbioru](ACCEPTANCE.md).

| Moduł i kod | Stan w panelu | Uprawnienia zależne od czynności | Zdarzenia i intencje | Przykładowy test |
|---|---|---|---|---|
| [Przegląd serwera](src/modules/inventory.js) | Zastane ustawienia | Widoczność zasobów | Guilds | [inventory](test/inventory.test.js) |
| [Zdarzenia serwera](src/modules/changes.js) | Zastane ustawienia | Odczyt zdarzeń | Guilds | [operations](test/operations.test.js) |
| [Ogłoszenia](src/modules/announcements.js) | Zastane ustawienia | ViewChannel, SendMessages, EmbedLinks przy embedach | Guilds | [operations](test/operations.test.js) |
| [Edycja kanałów](src/modules/channels.js) | Zastane ustawienia | ManageChannels | Guilds | [management](test/management.test.js) |
| [Układ serwera](src/modules/structure.js) | Zastane ustawienia | ManageChannels, ManageRoles dla nadpisań | Guilds | [management](test/management.test.js) |
| [Zarządzanie rolami](src/modules/roles.js) | Zastane ustawienia | ManageRoles i hierarchia | Guilds | [management](test/management.test.js) |
| [Ustawienia serwera](src/modules/settings.js) | Zastane ustawienia | ManageGuild | Guilds | [management](test/management.test.js) |
| [Harmonogram](src/modules/automation.js) | Discord OFF | Według operacji docelowej | Guilds | [suite2](test/suite2.test.js) |
| [Archiwum struktury](src/modules/archive.js) | Discord OFF | Odczyt widocznych metadanych | Guilds | [preview](test/preview.test.js) |
| [Moderacja](src/modules/moderation.js) | Discord OFF | ModerateMembers, KickMembers lub BanMembers według działania | Guilds | [suite](test/suite.test.js) |
| [Macierz uprawnień](src/modules/permissions.js) | Discord OFF | ManageRoles, hierarchia i lista dozwolonych zmian | Guilds | [preview](test/preview.test.js) |
| [Zarządzanie członkami](src/modules/members.js) | Discord OFF | ManageRoles, dodatkowo ViewAuditLog przy rolach czasowych | Guilds, GuildMembers przy wykrywaniu zmian ról | [leases](test/leases.test.js) |
| [Zgłoszenia i role społeczności](src/modules/servertools.js) | Discord OFF | ManageChannels, ManageRoles według operacji | Guilds, GuildMembers dla powitań | [leases](test/leases.test.js) |
| [Edycja masowa](src/modules/bulk.js) | Discord OFF | ManageChannels na wszystkich celach | Guilds | [suite](test/suite.test.js) |
| [Szablony serwerów](src/modules/templates.js) | Discord OFF | ManageChannels | Guilds | [suite2](test/suite2.test.js) |
| [Kreator reguł](src/modules/rules.js) | Discord OFF | Kontrola skutku przy każdym wywołaniu | Guilds, GuildMembers dla wejść | [suite2](test/suite2.test.js) |
| [Genshin Impact](src/modules/genshin.js) | Discord OFF | SendMessages dla publikacji | Guilds | [lab](test/lab.test.js) |
| [Studio TikTok LIVE](src/modules/stream-studio.js) | Wspólna integracja TikTok | SendMessages dla alertów | Guilds | [creator](test/creator.test.js) |
| [Powitania i weryfikacja](src/modules/onboarding.js) | Discord OFF | SendMessages, EmbedLinks, ManageRoles dla przypisań | GuildMembers, GuildMessageReactions przy reakcjach | [replacement](test/replacement.test.js) |
| [Poziomy i aktywność](src/modules/activity.js) | Discord OFF | SendMessages, ReadMessageHistory, ManageRoles według działania | GuildMessages, GuildMessageReactions, GuildModeration, MessageContent tylko dla treści | [commands](test/commands.test.js) |
| [AutoMod Discorda](src/modules/automod.js) | Discord OFF | ManageGuild i zależności wybranej reakcji | Guilds | [replacement](test/replacement.test.js) |

## Formularze WWW

Wszystkie formularze używają [definicji pól](web/blueprints.js), [walidatora](src/preview.js) i [testu przeglądarkowego](scripts/preview-smoke.mjs). Ekran i zapis szkicu nie stanowią potwierdzenia działania na Discordzie.

| Identyfikator | Sekcja | Narzędzie | Liczba pól |
|---|---|---|---|
| automation | Ogłoszenia i wydarzenia | Harmonogram | 6 |
| rules | Ustawienia | Kreator reguł | 8 |
| bulk | Kanały | Edycja masowa | 3 |
| templates | Kanały | Szablony | 2 |
| archive | Historia i kopie | Kopie i odtwarzanie | 4 |
| moderation | Moderacja | Sprawy i odwołania | 7 |
| permissions | Role i uprawnienia | Macierz uprawnień | 4 |
| members | Moderacja | Członkowie | 5 |
| servertools | Moderacja | Prywatne zgłoszenia | 5 |
| onboarding | Powitania | Wejście i weryfikacja | 14 |
| activity | Aktywność | Poziomy i aktywność | 7 |
| activity-logs | Historia i kopie | Logi zdarzeń i alerty | 5 |
| activity-responses | Interakcje | Autoresponder | 2 |
| automod | Moderacja | Ochrona czatu | 7 |
| genshin | Genshin | Centrum Teyvatu | 12 |
| poll | Ogłoszenia i wydarzenia | Ankiety | 5 |
| contest | Ogłoszenia i wydarzenia | Konkurs | 7 |
| post | Ogłoszenia i wydarzenia | Szablon ogłoszenia | 8 |
| migration | Ustawienia | Przenoszenie funkcji | 7 |
| discussion | Kanały | Forum i wątki | 9 |
| sources | Genshin | Źródła i kalendarz | 9 |

## Wycofane prototypy

Poniższych prototypów nie można otworzyć ani zapisać. Dotychczasowe dane pozostają w archiwalnych rekordach SQLite.

- `stream-studio` — Zastąpiono działającą wspólną integracją i statystykami transmisji.
- `emoji` — Wyłącznie lokalny test nazwy i pliku; brak bezpiecznej operacji importu.
- `gpolicy` — Dubluje działające ustawienia serwera, pozostałe pola nie są obsługiwane.
- `rankplan` — Dubluje tworzenie i wygląd ról; zmiana hierarchii nie jest zaimplementowana.
- `layout` — Tworzenie, edycja, przenoszenie i kolejność kanałów mają rzeczywiste kontrolki.
- `coop` — Dubluje działające zgłoszenia i drużyny Genshin w bocie.
- `calendar` — Ręczna symulacja tygodnia, dubluje docelowy harmonogram.
- `event` — Próbna lista uczestników bez rzeczywistych wydarzeń Discord.
