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
| [Żyjąca tawerna](src/modules/community.js) | Discord OFF | Odpowiedzi na interakcje | Guilds | [commands](test/commands.test.js) |
| [Moderacja](src/modules/moderation.js) | Discord OFF | ModerateMembers, KickMembers lub BanMembers według działania | Guilds | [suite](test/suite.test.js) |
| [Macierz uprawnień](src/modules/permissions.js) | Discord OFF | ManageRoles, hierarchia i lista dozwolonych zmian | Guilds | [preview](test/preview.test.js) |
| [Zarządzanie członkami](src/modules/members.js) | Discord OFF | ManageRoles, dodatkowo ViewAuditLog przy rolach czasowych | Guilds, GuildMembers przy wykrywaniu zmian ról | [leases](test/leases.test.js) |
| [Narzędzia społeczności](src/modules/servertools.js) | Discord OFF | ManageChannels, ManageRoles, MoveMembers według operacji | Guilds, GuildVoiceStates | [leases](test/leases.test.js) |
| [Edycja masowa](src/modules/bulk.js) | Discord OFF | ManageChannels na wszystkich celach | Guilds | [suite](test/suite.test.js) |
| [Szablony serwerów](src/modules/templates.js) | Discord OFF | ManageChannels | Guilds | [suite2](test/suite2.test.js) |
| [Kreator reguł](src/modules/rules.js) | Discord OFF | Kontrola skutku przy każdym wywołaniu | Guilds, GuildMembers dla wejść | [suite2](test/suite2.test.js) |
| [Genshin Impact](src/modules/genshin.js) | Discord OFF | SendMessages dla publikacji | Guilds | [lab](test/lab.test.js) |
| [Studio TikTok LIVE](src/modules/stream-studio.js) | Discord OFF | SendMessages dla alertów | Guilds | [creator](test/creator.test.js) |
| [Powitania i weryfikacja](src/modules/onboarding.js) | Discord OFF | SendMessages, EmbedLinks, ManageRoles dla przypisań | GuildMembers, GuildMessageReactions przy reakcjach | [replacement](test/replacement.test.js) |
| [Poziomy i aktywność](src/modules/activity.js) | Discord OFF | SendMessages, ReadMessageHistory, ManageRoles według działania | GuildMessages, GuildMessageReactions, GuildModeration, MessageContent tylko dla treści | [commands](test/commands.test.js) |
| [AutoMod Discorda](src/modules/automod.js) | Discord OFF | ManageGuild i zależności wybranej reakcji | Guilds | [replacement](test/replacement.test.js) |
| [Muzyka i Last.fm](src/modules/music.js) | Discord OFF | Connect, Speak, ViewChannel dla odtwarzacza | GuildVoiceStates | [replacement](test/replacement.test.js) |
| [Skarbiec i kolekcje](src/modules/economy.js) | Discord OFF | Odpowiedzi na interakcje | Guilds | [adventure](test/adventure.test.js) |

## Formularze WWW

Wszystkie formularze używają [definicji pól](web/blueprints.js), [walidatora](src/preview.js) i [testu przeglądarkowego](scripts/preview-smoke.mjs). Ekran i zapis szkicu nie stanowią potwierdzenia działania na Discordzie.

| Identyfikator | Sekcja | Narzędzie | Liczba pól |
|---|---|---|---|
| automation | Laboratorium | Harmonogram | 6 |
| rules | Laboratorium | Kreator reguł | 8 |
| bulk | Laboratorium | Edycja masowa | 3 |
| templates | Laboratorium | Szablony | 2 |
| archive | Archiwum | Kopie i odtwarzanie | 4 |
| moderation | Moderacja | Sprawy i odwołania | 7 |
| permissions | Uprawnienia | Macierz uprawnień | 4 |
| members | Moderacja | Członkowie | 5 |
| servertools | Społeczność | Pokoje i zgłoszenia | 9 |
| onboarding | Powitania | Wejście i weryfikacja | 14 |
| activity | Aktywność | Poziomy i aktywność | 14 |
| automod | AutoMod | Ochrona czatu | 7 |
| genshin | Genshin | Centrum Teyvatu | 12 |
| stream-studio | TikTok LIVE | Studio transmisji | 13 |
| community | Tawerna | Rozrywka | 7 |
| music | Muzyka | Muzyka i Last.fm | 6 |
| economy | Skarbiec | Ekonomia i kolekcje | 7 |
| gaming | Gaming | Wspólne granie | 8 |
| adventures | Przygody | RPG | 7 |
| poll | Wydarzenia | Ankiety | 5 |
| event | Wydarzenia | Wydarzenia | 8 |
| contest | Wydarzenia | Konkurs | 7 |
| emoji | Zasoby | Emoji | 3 |
| post | Zasoby | Szablon ogłoszenia | 8 |
| layout | Zasoby | Plan struktury | 6 |
| migration | Migracja | Przenoszenie funkcji | 7 |
| gpolicy | Zasoby | Ustawienia społeczności | 10 |
| discussion | Zasoby | Forum i wątki | 9 |
| rankplan | Zasoby | Hierarchia ról | 6 |
| calendar | Wydarzenia | Plan tygodnia | 11 |
| sources | Genshin | Źródła i kalendarz | 9 |
| coop | Genshin | Drużyny i pomoc | 7 |
| seasons | Przygody | Sezon i zadania | 8 |
| obs | TikTok LIVE | Nakładka OBS | 5 |
