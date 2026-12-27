import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalog, retiredDrafts } from '../web/blueprints.js';
import { report, timetable, permissions, diff, snapshot, automod } from '../web/simulations.js';
import { drafts, previewData } from '../src/preview.js';
import { ModuleHost } from '../src/module-host.js';
import { scheduler } from '../src/scheduler.js';
import { allowed, legacy } from '../src/scope.js';
const g = '123456789012345678',
  other = '234567890123456789';
const defaults = (id) => Object.fromEntries(catalog[id].fields.map((f) => [f.key, f.value]));
test('preview masks all new modules and never claims jobs', async () => {
  const store = drafts();
  const modules = previewData({ id: g, modules: [] }, store).modules;
  const h = new ModuleHost({}, { settings: () => Object.fromEntries(modules.map((m) => [m.id, true])) });
  h.modules = modules;
  assert.deepEqual(
    h
      .configured(g)
      .filter((m) => m.enabled)
      .map((m) => m.id)
      .sort(),
    [...legacy].sort()
  );
  for (const m of modules.filter((m) => m.preview)) {
    if(m.id==='stream-studio')assert.ok(!catalog[m.id]);
    else assert.ok(catalog[m.id]);
    assert.equal(allowed('toggle', { id: m.id }), false);
    assert.equal(allowed(m.id, {}), false);
  }
  await scheduler({ isReady: () => true }, h, {
    claim() {
      throw Error('preview claim');
    },
  })();
  store.close();
});
test('all drafts persist separately, validate keys and produce review without inventory', () => {
  const store = drafts();
  for (const module of Object.keys(catalog)) {
    const values = defaults(module);
    assert.ok(report(module, values, { name: 'test' }).length, module);
    assert.throws(() => store.save(g, { module, version: 0, values: { ...values, activate: true } }));
    store.save(g, { module, version: 0, values });
    assert.deepEqual(store.read(g)[module].values, values);
    assert.throws(() => store.save(g, { module, version: 0, values }), { status: 409 });
  }
  assert.deepEqual(store.read(other), {});
  store.close();
});
test('invalid references, types and out of range values fail closed', () => {
  const store = drafts();
  for (const [module, invalid] of [
    ['onboarding', { roles: [other] }],
    ['post', { channel: g }],
    ['automation', { start: '2026-02-31 13:15' }],
    ['automation', { retries: 5 }],
    ['poll', { multiple: 1 }],
    ['gaming', { mods: 'x'.repeat(1400) }],
  ]) {
    assert.throws(() =>
      store.save(
        g,
        { module, version: 0, values: { ...defaults(module), ...invalid } },
        { channels: [{ id: g, type: 'GuildVoice' }], roles: [] }
      )
    );
  }
  store.close();
});
test('role overwrites, exceptions, missing data and implicit view dependencies', () => {
  const inv = {
    server: { id: g },
    roles: [
      { id: g, permissions: ['ViewChannel', 'SendMessages'] },
      { id: 'r', permissions: [] },
    ],
  };
  const channel = {
    overwrites: [
      { id: g, type: 0, allow: '0', deny: '1024' },
      { id: 'r', type: 0, allow: '1024', deny: '0' },
      { id: 'x', type: 1, allow: '0', deny: '1024' },
    ],
  };
  assert.equal(permissions(inv, [], channel).result.SendMessages, false);
  assert.equal(permissions(inv, ['r'], channel).result.SendMessages, true);
  assert.equal(permissions(inv, ['r'], channel, 'x').result.SendMessages, false);
  assert.equal(permissions(inv, [], {}).complete, false);
});
test('schedule treats DST folds, gaps and weekends explicitly', () => {
  const next = (start) => timetable({ zone: 'Europe/Warsaw', start, repeat: 'W dni robocze' });
  assert.match(timetable({ zone: 'Europe/Warsaw', start: '2026-03-29 02:30' })[0], /nie istnieje/);
  assert.match(timetable({ zone: 'Europe/Warsaw', start: '2026-10-25 02:30' })[0], /dwuznaczna/);
  assert.match(next('2026-03-27 21:00')[1], /03-30 19:00 UTC/);
});
test('archives omit private data, detect duplicates and cross-guild comparisons', () => {
  const a = snapshot(
    {
      server: { id: g },
      channels: [{ id: other, name: 'ok', position: 1, type: 'GuildText', topic: 'omit' }],
    },
    defaults('archive')
  );
  assert.ok(!JSON.stringify(a).includes('omit'));
  assert.throws(() => diff(a, { ...a, guild: other }));
  assert.throws(() => diff(a, { ...a, channels: a.channels.concat(a.channels) }));
  assert.equal(diff(a, a).length, 0);
  assert.equal(diff({ ...a, channels: [] }, a).length, 1);
});
test('AutoMod sandbox respects exclusions and thresholds', () => {
  const v = { ...defaults('automod'), keywords: 'TEST', links: true, except: ['r'] };
  assert.equal(automod(v, 'test https://example.test', 7).length, 4);
  assert.deepEqual(automod(v, 'test', 7, ['r']), ['Wyjątek dla roli']);
});

test('removed games are not registered or writable, remaining activities are available',()=>{
 const store=drafts();
 const view=previewData({id:g,modules:[]},store);
 assert.ok(!view.modules.some(m=>m.id==='economy'));
 for(const module of ['economy','adventures','community','gaming']) {
   assert.equal(Object.hasOwn(catalog,module),false);
   assert.throws(()=>store.save(g,{module,version:0,values:{}}),{status:400});
 }
 assert.ok(!catalog.gaming && !catalog.community && catalog.genshin && catalog.activity && catalog.poll && catalog.contest);
 assert.ok(!view.modules.some(m=>m.id==='community'));
 assert.ok(!catalog.seasons&&!catalog.music&&!catalog.obs);
 assert.equal(catalog['activity-logs'].section,'Historia i kopie');
 assert.equal(catalog['activity-responses'].section,'Interakcje');
 assert.ok(!catalog['stream-studio']);
 assert.throws(()=>store.save(g,{module:'stream-studio',version:0,values:{}}),{status:400});
 store.close();
});

test('legacy Gaming drafts stay stored but cannot be exposed or edited',t=>{
  const dir=mkdtempSync(join(tmpdir(),'malina-forms-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'drafts.sqlite');
  drafts(path).close();
  const db=new DatabaseSync(path);
  const old=db.prepare('INSERT INTO drafts VALUES (?,?,3,?,1)');
  for (const id of ['economy','adventures','community','gaming','music','seasons','obs','stream-studio'])old.run(g,id,JSON.stringify({mode:'Bingo',awards:'test'}));
  db.close();
  const saved=drafts(path);
  t.after(()=>saved.close());
  assert.deepEqual(saved.read(g),{});
  for(const module of ['community','gaming','music','seasons','obs','stream-studio']) assert.throws(()=>saved.save(g,{module,version:3,values:{}}),{status:400});
  const check=new DatabaseSync(path);
  assert.equal(check.prepare('SELECT count(*) AS n FROM drafts').get().n,8);
  check.close();
});

test('split activity drafts preserve old fields and inherit only existing values',t=>{
 const dir=mkdtempSync(join(tmpdir(),'malina-forms-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'drafts.sqlite');drafts(path).close();
 const db=new DatabaseSync(path);db.prepare('INSERT INTO drafts VALUES (?,?,3,?,1)').run(g,'activity',JSON.stringify({...defaults('activity'),xp:42,raid:27,trigger:'hej',reply:'cześć'}));db.close();
 const saved=drafts(path);t.after(()=>saved.close());
 const read=saved.read(g);assert.equal(read.activity.values.xp,42);assert.equal(read['activity-logs'].version,0);assert.equal(read['activity-logs'].values.raid,27);assert.equal(read['activity-responses'].values.reply,'cześć');
 saved.save(g,{module:'activity',version:3,values:{...read.activity.values,xp:43}},{roles:[],channels:[]});
 assert.equal(saved.read(g)['activity-logs'].values.raid,27);
 saved.save(g,{module:'activity-logs',version:0,values:{...read['activity-logs'].values,raid:30}},{roles:[],channels:[]});
 assert.equal(saved.read(g)['activity-logs'].values.raid,30);assert.equal(saved.read(g)['activity-responses'].values.reply,'cześć');
 const check=new DatabaseSync(path);assert.equal(JSON.parse(check.prepare('SELECT body FROM drafts WHERE guild=? AND module=?').get(g,'activity').body).raid,27);check.close();
});

test('retired mock drafts are neither visible nor writable; archived source rows remain',t=>{
 const dir=mkdtempSync(join(tmpdir(),'malina-retired-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'drafts.sqlite');drafts(path).close();
 const db=new DatabaseSync(path);const old=db.prepare('INSERT INTO drafts VALUES (?,?,3,?,1)');
 for(const id of Object.keys(retiredDrafts))old.run(g,id,JSON.stringify({historic:true,name:'zachowaj'}));
 db.close();const saved=drafts(path);t.after(()=>saved.close());
 assert.deepEqual(saved.read(g),{});
 for(const id of Object.keys(retiredDrafts)){
   assert.equal(Object.hasOwn(catalog,id),false);
   assert.throws(()=>saved.save(g,{module:id,version:3,values:{}}),{status:400});
 }
 const verify=new DatabaseSync(path);
 assert.equal(verify.prepare('SELECT count(*) AS n FROM drafts').get().n,Object.keys(retiredDrafts).length);
 assert.equal(JSON.parse(verify.prepare('SELECT body FROM drafts WHERE module=?').get('layout').body).name,'zachowaj');
 verify.close();
});
