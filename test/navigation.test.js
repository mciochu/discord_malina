import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,retiredDrafts} from '../web/blueprints.js';
import {sections,navGroups,aliases,moduleSection,resolveSection,readRoute,routeHash} from '../web/navigation.js';
test('exact canonical 13 dashboard sections and one external LIVE link',()=>{
  assert.deepEqual(sections,['Przegląd','Kanały','Role i uprawnienia','Ustawienia','Ogłoszenia i wydarzenia','Historia i kopie','Bezpieczeństwo','Moderacja','Powitania','Aktywność','Interakcje','Genshin','TikTok LIVE']);
  assert.equal(new Set(sections).size,13);
  assert.equal(navGroups.flatMap(([,items])=>items).filter(x=>x==='Malina LIVE').length,1);
  assert.ok(Object.values(moduleSection).every(x=>sections.includes(x)));
  assert.ok(Object.values(catalog).every(d=>sections.includes(d.section)));
  assert.ok(!Object.hasOwn(moduleSection,'music'));
});
test('existing links, drafts, saved sections and encoded browser hashes resolve without hidden tabs',()=>{
  for(const [old,section] of Object.entries(aliases))assert.equal(resolveSection(old).section,section);
  for(const [id,d] of Object.entries(catalog)){
    assert.deepEqual(resolveSection('Zasoby',id),{section:d.section,draft:id});
    assert.deepEqual(readRoute(routeHash(d.section,id)),{section:d.section,draft:id});
  }
  assert.deepEqual(readRoute('#Laboratorium/templates'),{section:'Kanały',draft:'templates'});
  assert.deepEqual(readRoute('#Muzyka/music'),{section:'Ustawienia',draft:undefined});
  assert.deepEqual(readRoute('#Aktywność/seasons'),{section:'Aktywność',draft:undefined});
  assert.deepEqual(readRoute('#TikTok%20LIVE/obs'),{section:'TikTok LIVE',draft:undefined});
  assert.deepEqual(readRoute('#TikTok%20LIVE/stream-studio'),{section:'TikTok LIVE',draft:undefined});
  assert.equal(readRoute('#%bad').section,'Przegląd');
  assert.equal(resolveSection('nonsense').section,'Przegląd');
  assert.equal(catalog['activity-logs'].section,'Historia i kopie');
  assert.equal(catalog['activity-responses'].section,'Interakcje');
  for(const [id,d] of Object.entries(retiredDrafts))assert.deepEqual(resolveSection('Zasoby',id),{section:d.section,draft:undefined});
  assert.equal(catalog.servertools.section,'Moderacja');
  assert.ok(!catalog.servertools.fields.some(f=>['voice','category','capacity','empty'].includes(f.key)));
});
