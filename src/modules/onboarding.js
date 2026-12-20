import {exact,requireThat} from '../policy.js';
import {drafts,current,validateSection,validateLive,publishPanel,isEnabled} from '../onboarding.js';
export async function action({guild,input,actor,member,me,access,store,host}){
  const id=guild.id;
  if(input.action==='draft'){
    exact(input,['action','section','value']);validateSection(input.section,input.value);
    store.put(id,'onboarding','draft',{...drafts(store,id),[input.section]:input.value});
    return 'Zapisano szkic onboardingu — bez zmian na Discordzie';
  }
  requireThat(isEnabled(host,id),403);
  if(input.action==='activate'){
    exact(input,['action']);const config=drafts(store,id);
    await validateLive(guild,config,member,me);
    store.put(id,'onboarding','active',{config,actor,panels:{}});
    return 'Aktywowano konfigurację onboardingu';
  }
  if(input.action==='deactivate'){
    exact(input,['action']);store.remove(id,'onboarding','active');return 'Wyłączono onboarding';
  }
  exact(input,['action','kind']);requireThat(input.action==='publish'&&current(store,id),409);
  const created=await publishPanel(guild,input.kind,store,access);
  return {label:'Opublikowano panel onboardingu',created};
}
