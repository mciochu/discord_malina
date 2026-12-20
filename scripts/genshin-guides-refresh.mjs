import { REST, Routes } from 'discord.js';
import { rooms, communityGuild, categoryId } from '../web/genshin-channels.js';
import { guide } from '../src/genshin-community.js';
const mode = process.argv[2];
if (!['plan', 'apply'].includes(mode)) throw Error('Use plan/apply');
const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN.trim());
const me = await rest.get(Routes.user());
const channels = await rest.get(Routes.guildChannels(communityGuild));
const changes = [
  [
    'uid',
    '1584222380971139194',
    'Wpisz sam UID (potwierdź przyciskiem) lub użyj formularza. Paszport: /genshin paszport. Dane zapisywane dobrowolnie.',
  ],
  [
    'genshin',
    '1584222383101841503',
    'Quiz dnia — kliknij odpowiedź lub wpisz 1/2/3 podczas otwartej rundy. /genshin menu • postacie, losowanie drużyny i kalkulatory.',
  ],
  [
    'pomoc',
    '1584222386704613408',
    'Poproś o pomoc przez formularz. Region, poziom świata, 2–4 graczy. /genshin pomoc • lista zgłoszeń.',
  ],
  [
    'flex',
    '1584222390089683069',
    'FLEX: wybierz postać z wizytówki i pokaż broń, artefakty, CV oraz statystyki. /genshin flex • /genshin porownaj.',
  ],
  [
    'kody',
    '1584222392727769243',
    'Kody zatwierdzone przez administrację: /genshin kody. Daty ważności, odbiór nagród, ręczne zarządzanie bez automatycznych postów.',
  ],
  [
    'nowosci',
    '1584222397588840661',
    'Kalendarz zatwierdzonych wydarzeń: /genshin wydarzenia. Oficjalne źródła: /genshin nowosci. Bez automatycznych postów.',
  ],
  [
    'coop',
    '1584222399799500842',
    'Utwórz drużynę 2–4 osób przez formularz lub /genshin coop. Ustaw region i poziom świata w paszporcie, aby dołączyć.',
  ],
];
for (const [key, message, oldTopic] of changes) {
  const room = rooms.find((r) => r.key === key),
    c = channels.find((c) => c.id === room.id);
  if (!c || c.parent_id !== categoryId || c.type !== 0) throw Error('Channel mismatch');
  const old = await rest.get(Routes.channelMessage(room.id, message));
  if (
    old.author.id !== me.id ||
    !old.embeds?.some((e) => e.footer?.text === 'Malina • Centrum Genshin • przewodnik v1')
  )
    throw Error('Not our guide');
  if (oldTopic && ![oldTopic, room.topic].includes(c.topic)) throw Error('Topic modified independently');
  const { embeds, components } = guide(room);
  if (mode === 'apply') {
    await rest.patch(Routes.channelMessage(room.id, message), {
      body: { embeds, components: components.map((c) => c.toJSON()), allowed_mentions: { parse: [] } },
    });
    if (oldTopic && c.topic !== room.topic)
      await rest.patch(Routes.channel(room.id), {
        body: { topic: room.topic },
        reason: 'Malina: ułatwienie korzystania z quizu',
      });
  }
  console.log(
    key,
    mode === 'apply' ? 'updated' : 'verified',
    message,
    components.map((c) => c.toJSON().components.length)
  );
}
