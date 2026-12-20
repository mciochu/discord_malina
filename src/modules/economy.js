import {exact,requireThat} from '../policy.js';
import {validateEconomy,draft} from '../economy.js';
export async function action({guild,input,store,host}){
  const g=guild.id;
  if(input.action==='draft'){
    exact(input,['action','value']);validateEconomy(input.value);store.put(g,'economy','draft',input.value);return 'Zapisano szkic ekonomii';
  }
  exact(input,['action']);requireThat(host.configured(g).some(x=>x.id==='economy'&&x.enabled),403);
  if(input.action==='activate'){const cfg=draft(store,g);validateEconomy(cfg);store.put(g,'economy','config',cfg);return 'Aktywowano ekonomię';}
  requireThat(input.action==='deactivate');store.remove(g,'economy','config');return 'Wyłączono ekonomię';
}
