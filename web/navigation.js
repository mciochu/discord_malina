// One canonical navigation map for the dashboard, shortcuts and old internal links.
import { catalog, retiredDrafts } from './blueprints.js';
export const navGroups = [
  ['Serwer',['Przegląd','Kanały','Role i uprawnienia','Ustawienia']],
  ['Administracja',['Ogłoszenia i wydarzenia','Historia i kopie','Bezpieczeństwo','Moderacja']],
  ['Społeczność',['Powitania','Aktywność','Interakcje']],
  ['Studio twórcy',['Genshin','TikTok LIVE','Malina LIVE']],
];
export const sections=navGroups.flatMap(([,items])=>items).filter(x=>x!=='Malina LIVE');
export const aliases=Object.freeze({
  Role:'Role i uprawnienia', Uprawnienia:'Role i uprawnienia',
  Ogłoszenia:'Ogłoszenia i wydarzenia', Wydarzenia:'Ogłoszenia i wydarzenia',
  Historia:'Historia i kopie', Archiwum:'Historia i kopie',
  Moduły:'Ustawienia', Migracja:'Ustawienia', Laboratorium:'Ustawienia', Zasoby:'Ustawienia', Muzyka:'Ustawienia',
  AutoMod:'Moderacja', Społeczność:'Moderacja',
});
export const moduleSection=Object.freeze({
  inventory:'Przegląd', changes:'Historia i kopie', announcements:'Ogłoszenia i wydarzenia',
  channels:'Kanały', structure:'Kanały', roles:'Role i uprawnienia', permissions:'Role i uprawnienia',
  settings:'Ustawienia', archive:'Historia i kopie', automation:'Ogłoszenia i wydarzenia',
  moderation:'Moderacja', members:'Moderacja', servertools:'Moderacja', bulk:'Kanały',templates:'Kanały',rules:'Ustawienia',
  genshin:'Genshin',onboarding:'Powitania',activity:'Aktywność',automod:'Moderacja','stream-studio':'TikTok LIVE',
});
export function resolveSection(name,id){
  if(id&&Object.hasOwn(catalog,id))return {section:catalog[id].section,draft:id};
  if(id&&Object.hasOwn(retiredDrafts,id))return {section:retiredDrafts[id].section,draft:undefined};
  const section=sections.includes(name)?name:aliases[name]||'Przegląd';
  return {section,draft:undefined};
}
export function readRoute(hash){
  try{const [name,id]=String(hash||'').replace(/^#\/?/,'').split('/').map(decodeURIComponent);return resolveSection(name,id);}
  catch{return resolveSection('Przegląd');}
}
export function routeHash(section,draft){
  return '#'+encodeURIComponent(section)+(draft&&Object.hasOwn(catalog,draft)?'/'+encodeURIComponent(draft):'');
}
