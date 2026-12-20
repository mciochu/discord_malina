import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { EmbedBuilder, MessageFlags } from 'discord.js';
import { enka, profileLookup } from '../src/enka-profile.js';
import { validateIndex, catalogView } from '../src/enka-catalog.js';
import { createCatalogSync } from '../src/enka-sync.js';
import { offerUid } from '../src/genshin-tools.js';
import { handleCommunityComponent } from '../src/genshin-community.js';
import { uidPreview, buildCard, compareCard } from '../web/natural-cards.js';
import { character, searchCharacters, catalogLine } from '../web/natural.js';
import { communityGuild, rooms } from '../web/genshin-channels.js';

const seed = JSON.parse(readFileSync(new URL('../src/enka-index.json', import.meta.url)));
const uid = '712345678';
const actor = '123456789012345678',
  other = '223456789012345678';
const channelId = rooms.find((x) => x.key === 'uid').id;
const playerInfo = {
  nickname: '@Everyone',
  signature: 'private data',
  showAvatarInfoList: [
    { avatarId: 10000125, level: 90 },
    { avatarId: 10000002, level: 89 },
    { avatarId: 10000005, level: 80 },
  ],
};
const weapon = {
  itemId: 15509,
  weapon: { level: 90, affixMap: { 1: 1 } },
  flat: {
    itemType: 'ITEM_WEAPON',
    nameTextMapHash: '2918525435',
    weaponStats: [{ appendPropId: 'FIGHT_PROP_BASE_ATTACK', statValue: 608 }],
  },
};
const artifact = {
  itemId: 1234,
  reliquary: { level: 21 },
  flat: {
    itemType: 'ITEM_RELIQUARY',
    equipType: 'EQUIP_RING',
    icon: 'UI_RelicIcon_15019_4',
    setNameTextMapHash: '4144068739',
    reliquaryMainstat: { mainPropId: 'FIGHT_PROP_ICE_ADD_HURT', statValue: 46.6 },
    reliquarySubstats: [
      { appendPropId: 'FIGHT_PROP_CRITICAL', statValue: 7.8 },
      { appendPropId: 'FIGHT_PROP_CRITICAL_HURT', statValue: 14.8 },
    ],
  },
};
const detail = {
  uid,
  playerInfo,
  avatarInfoList: [
    {
      avatarId: 10000005,
      skillDepotId: 502,
      propMap: { 4001: { ival: '88' } },
      fightPropMap: { 2000: 10000, 28: 0 },
    },
    {
      avatarId: 10000002,
      costumeId: 200201,
      skillLevelMap: { 10018: 7, 10019: 8, 10024: 9, 99999: 1 },
      talentIdList: [1, 2],
      equipList: [weapon, artifact],
    },
    { avatarId: 10000002 },
  ],
};
const sample = (data = detail) =>
  profileLookup({ uid }, async (url) => {
    assert.equal(url, 'https://enka.network/api/uid/' + uid);
    return Response.json(data);
  });
const checkCard = (card) => {
  const json = JSON.stringify(new EmbedBuilder(card).toJSON());
  assert.doesNotMatch(
    json,
    /\bID \d+|\b1000\d{4}\b|FIGHT_PROP_|EQUIP_|WEAPON_|undefined|null%|\bNaN\b|@Everyone/i
  );
  assert.ok(card.fields.every((x) => x.value.length <= 1024 && x.name.length <= 256));
  return json;
};
test('GI snapshot resolves every character variant, weapon and artifact set without ID labels', () => {
  validateIndex(seed);
  const c = catalogView(seed, 0);
  assert.ok(c.rows.length >= 128);
  assert.equal(c.rows.length, new Set(c.rows.map((a) => a.id)).size);
  for (const a of Object.values(c.avatars)) {
    assert.ok(/\p{L}/u.test(a.name));
    assert.ok(a.icon?.startsWith('UI_AvatarIcon_'));
    assert.doesNotMatch(catalogLine(a), /WEAPON_|\bID\b/);
  }
  assert.equal(c.avatars[10000125].name, 'Columbina');
  assert.equal(c.avatars[10000117].element, null);
  assert.equal(c.avatars['10000117-11702'].element, 'Fire');
  assert.equal(c.avatars['10000005-502'].element, 'Fire');
  assert.equal(character(c.rows, 'Podróżniczka').name, 'Lumine');
  assert.equal(character(c.rows, 'Ayakę').name, 'Kamisato Ayaka');
  assert.equal(character(c.rows, 'Neuvillette’a').name, 'Neuvillette');
  assert.equal(character(c.rows, 'Fur'), undefined);
  assert.equal(character([{ name: 'Nova' }], 'Novę').name, 'Nova');
  assert.ok(searchCharacters(c.rows, 'hydro').some((c) => c.name === 'Furina'));
  assert.ok(searchCharacters(c.rows, 'łuk').some((c) => c.name === 'Amber'));
  for (const item of [11503, 15509, 13501, 12431, 14502, 14511]) assert.match(c.weapons[item], /\p{L}/u);
});
test('public roster has its own order, shows visible levels and never fabricates hidden builds', async () => {
  const p = await sample();
  assert.deepEqual(
    p.roster.map((x) => x.name),
    ['Columbina', 'Kamisato Ayaka', 'Aether']
  );
  assert.deepEqual(
    p.showcase.map((x) => x.name),
    ['Kamisato Ayaka', 'Aether']
  );
  assert.equal(p.showcase[0].level, 89);
  assert.equal(p.showcase[1].level, 88);
  assert.equal(p.showcase[1].em, 0);
  assert.equal(p.showcase[1].damage, null);
  assert.equal(p.showcase[1].element, 'Fire');
  assert.doesNotMatch(JSON.stringify(p), /private data/);
  const hidden = await sample({ playerInfo });
  assert.equal(hidden.showcase.length, 0);
  assert.match(checkCard(uidPreview(hidden, uid)), /Columbina.*Hydro.*90/);
  assert.doesNotMatch(checkCard(uidPreview(hidden, uid)), /C0/);
  const blank = await sample({ playerInfo: {} });
  assert.match(checkCard(uidPreview(blank, uid)), /Brak postaci/);
});
test('gear uses stable IDs, ordered talents, costume portrait, artifact level and readable stats', async () => {
  const p = await sample(),
    [a, b] = p.showcase;
  assert.deepEqual(
    a.talents.map((x) => x.level),
    [9, 7, 8]
  );
  assert.match(a.icon, /AyakaCostume/);
  const json = checkCard(buildCard(p, a));
  for (const term of [
    'Thundering Pulse',
    'Shimenawa',
    '+20',
    'R2',
    'C2',
    'Bazowy ATK 608',
    'Cryo 46.6%',
    '30.4 CV',
    '9 / 7 / 8',
  ])
    assert.ok(json.includes(term), term);
  checkCard(buildCard(p, b));
  assert.match(checkCard(compareCard(a, b)), /Thundering Pulse/);
  const direct = await sample({
    playerInfo: {},
    avatarInfoList: [
      {
        avatarId: 10000149,
        equipList: [{ ...artifact, flat: { ...artifact.flat, icon: null, setId: 15019 } }],
      },
    ],
  });
  assert.match(checkCard(buildCard(direct, direct.showcase[0])), /Anastasya.*Shimenawa/);
});
test('unknown content, hidden entries and broken metadata never leak raw IDs or invented stats', async () => {
  const fixture = {
    playerInfo: {},
    avatarInfoList: [
      {
        avatarId: 10009999,
        equipList: [
          { ...weapon, itemId: 99999 },
          { ...artifact, flat: { ...artifact.flat, icon: '?' } },
        ],
      },
    ],
  };
  const f = async (url) =>
    url.startsWith('https://enka.network/')
      ? Response.json(fixture)
      : new Response('offline', { status: 503 });
  const p = await profileLookup({ uid }, f);
  assert.match(checkCard(uidPreview(p, uid)), /Postać spoza katalogu/);
  assert.match(checkCard(buildCard(p, p.showcase[0])), /Broń spoza katalogu/);
  await assert.rejects(sample({ playerInfo, uid: '723456789' }), { status: 502 });
  await assert.rejects(sample({ uid }), { status: 404 });
});
test('UID menu opens the requested public profile privately for another viewer, without claiming it', async () => {
  const p = await sample(),
    store = { get: () => ({ uid: '799999999' }), put: () => assert.fail('save') };
  const lookup = async (x) => {
    assert.equal(x.uid, uid);
    return p;
  };
  let message, reply, flags, denied;
  await offerUid(
    {
      guildId: communityGuild,
      channelId,
      author: { id: actor },
      content: 'Malina, pokaż profil ' + uid + '!',
      reply: async (payload) => (message = payload),
    },
    store,
    lookup
  );
  const select = message.components[1].toJSON().components[0];
  assert.deepEqual(
    select.options.map((o) => o.label),
    ['Kamisato Ayaka', 'Aether']
  );
  const i = {
    guildId: communityGuild,
    channelId,
    user: { id: other },
    customId: select.custom_id,
    values: [select.options[0].value],
    isButton: () => false,
    isStringSelectMenu: () => true,
    deferReply: async (p) => {
      flags = p.flags;
    },
    editReply: async (p) => {
      reply = p;
    },
    reply: async (p) => {
      denied = p;
    },
    deferUpdate: async () => assert.fail('public edit'),
  };
  assert.ok(await handleCommunityComponent(i, store, lookup));
  assert.equal(flags, MessageFlags.Ephemeral);
  assert.match(checkCard(reply.embeds[0]), /Kamisato Ayaka/);
  assert.equal(denied, undefined);
  const next = reply.components[0].toJSON().components[0];
  await handleCommunityComponent({ ...i, customId: next.custom_id, user: { id: actor } }, store, lookup);
  assert.equal(denied.flags, MessageFlags.Ephemeral);
  let edits = 0;
  await handleCommunityComponent(
    { ...i, customId: next.custom_id, values: [next.options[1].value], deferUpdate: async () => edits++ },
    store,
    lookup
  );
  assert.equal(edits, 1);
  assert.match(checkCard(reply.embeds[0]), /Aether/);
});
test('concurrent profile queries are coalesced and honor Enka TTL and rate limits', async () => {
  let n = 0;
  const fetcher = async () =>
    ++n === 1 ? Response.json({ ...detail, ttl: 120 }) : new Response('', { status: 429 });
  const query = (now) => enka(uid, { fetcher, now });
  await Promise.all(Array.from({ length: 16 }, () => query(1)));
  await query(119999);
  assert.equal(n, 1);
  await assert.rejects(query(120002), { status: 429 });
  await assert.rejects(query(150000), { status: 429 });
  assert.equal(n, 2);
});

// Construct the wire format of a future patch, independently of live network and private data.
function patch() {
  const avatars = {},
    weapons = {},
    Sets = {},
    en = {};
  let n = 1;
  for (const [id, c] of Object.entries(seed.characters)) {
    en[++n] = id.startsWith('10000005') || id.startsWith('10000007') ? 'Traveler' : c.name;
    avatars[id] = {
      NameTextMapHash: n,
      Element: c.element,
      SideIconName: c.icon,
      SkillOrder: c.order,
      WeaponType: c.weapon,
    };
  }
  for (const [id, name] of Object.entries(seed.weapons)) {
    en[++n] = name;
    weapons[id] = { NameTextMapHash: n };
  }
  for (const [id, name] of Object.entries(seed.sets)) {
    en[++n] = name;
    Sets[id] = { Name: n };
  }
  avatars[10009876] = { NameTextMapHash: 90001, Element: 'Ice', SideIconName: '/ui/UI_AvatarIcon_New.png' };
  weapons[19999] = { NameTextMapHash: 90002 };
  Sets[29999] = { Name: 90003 };
  Object.assign(en, { 90001: 'Future Hero', 90002: 'Future Sword', 90003: 'Future Set' });
  return { avatars, locs: { en }, weapons, relics: { Sets } };
}
function updater(t) {
  const dir = mkdtempSync(join(tmpdir(), 'malina-catalog-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'index.json');
  const data = patch(),
    calls = [];
  const opts = { sha: 'a'.repeat(40), broken: false, mirror: false, time: Date.now() + 86400000 };
  const fetcher = async (url) => {
    calls.push(url);
    assert.ok(!url.includes(uid));
    if (url.includes('api.github.com')) return new Response(opts.sha);
    if (opts.mirror && !url.includes('jsdelivr')) throw Error('offline');
    const key = url.split('/').at(-1).split('.')[0];
    return Response.json(opts.broken ? {} : data[key]);
  };
  const make = () => createCatalogSync({ file, fetcher, clock: () => opts.time });
  return { make, opts, calls, file, data };
}
test('first miss discovers a new patch, many users share one refresh and it survives offline restart', async (t) => {
  const { make, opts, calls, file } = updater(t);
  const sync = make();
  const api = async () =>
    Response.json({
      playerInfo,
      avatarInfoList: [
        {
          avatarId: 10009876,
          equipList: [
            { ...weapon, itemId: 19999 },
            { ...artifact, flat: { ...artifact.flat, setId: 29999 } },
          ],
        },
      ],
    });
  const query = () => profileLookup({ uid }, api, sync);
  const profiles = await Promise.all(Array.from({ length: 12 }, query));
  for (const p of profiles)
    assert.match(checkCard(buildCard(p, p.showcase[0])), /Future Hero.*Future Sword.*Future Set/);
  assert.equal(calls.length, 5);
  assert.ok(calls.slice(1).every((u) => u.includes(opts.sha + '/store/gi/')));
  assert.doesNotMatch(readFileSync(file, 'utf8'), /private data|@Everyone|712345678|nickname|playerInfo/);
  const reboot = make();
  assert.equal(reboot.current().avatars[10009876].name, 'Future Hero');
  await reboot.refresh();
  assert.equal(calls.length, 6);
  opts.time += 3600001;
  opts.sha = 'b'.repeat(40);
  opts.broken = true;
  const before = readFileSync(file, 'utf8');
  assert.equal((await reboot.refresh()).weapons[19999], 'Future Sword');
  assert.equal(readFileSync(file, 'utf8'), before);
  assert.equal(reboot.status().offline, true);
  const attempts = calls.length;
  await reboot.refresh(true);
  assert.equal(calls.length, attempts);
  opts.broken = false;
  opts.time += 300001;
  await reboot.refresh();
  assert.ok(calls.length > attempts);
  assert.equal(reboot.status().offline, false);
});
test('automatic periodic update detects a changed revision, switches to mirror and keeps previous names', async (t) => {
  const { make, opts, calls, file, data } = updater(t);
  writeFileSync(file, 'invalid');
  const sync = make();
  assert.equal(sync.current().avatars[10000089].name, 'Furina');
  await sync.refresh();
  assert.equal(sync.status().checked, opts.time);
  assert.equal(sync.status().offline, false);
  const n = calls.length;
  await sync.refresh();
  assert.equal(calls.length, n);
  opts.sha = 'c'.repeat(40);
  opts.mirror = true;
  opts.time += 3600001;
  delete data.avatars[10009876];
  data.locs.en[90002] = 'Revised Sword';
  const after = await sync.refresh();
  assert.equal(after.weapons[19999], 'Revised Sword');
  assert.equal(after.avatars[10009876].name, 'Future Hero');
  assert.ok(calls.some((x) => x.includes('jsdelivr.net') && x.includes(opts.sha)));
});
