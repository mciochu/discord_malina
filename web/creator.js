import {commandGuide} from './command-guide.js';
import {input,select} from './common.js';
export function creatorView(ctx,section){
  const {el,box,block,row,title,note,field,button,server,active,save,navigate,call}=ctx;
  const channels=(server.inventory?.channels||[]).filter(c=>c.view&&c.send&&['GuildText','GuildAnnouncement','GuildNews'].includes(c.type));
  const pickChannel=(term,current)=>select([['','Nie wybrano'],...channels.map(c=>[c.id,c.name])],current||channels.find(c=>c.name.toLowerCase().includes(term))?.id||'');
  const disabled=id=>box(title(section),note('Włącz odpowiedni moduł.'),button('Moduły',()=>navigate('Moduły')));
  if(section==='Genshin'){
    if(!active('genshin'))return disabled('genshin');
    const data=server.suite?.genshin||{codes:[],queue:[]};
    const code=input('','text',{maxLength:32}),reward=input('','text',{maxLength:100}),source=input('','url',{maxLength:500}),expires=input('','datetime-local'),channel=pickChannel('kody');
    return block(box(title('Kody promocyjne'),note('Tylko ręcznie zatwierdzone kody z oficjalnym źródłem. Nie testujemy ich na kontach graczy.'),
      field('Kod',code),field('Nagroda',reward),field('Oficjalne źródło',source),field('Termin wygaśnięcia (opcjonalny)',expires),
      button('Zapisz kod',()=>save('genshin',{action:'code-add',code:code.value.trim().toUpperCase(),reward:reward.value,source:source.value,expires:expires.value?new Date(expires.value).getTime():null},'Zapisano kod.'),'primary'),
      field('Kanał publikacji',channel),...data.codes.map(x=>row(block(el('strong','',x.code),note(x.reward)),button('Publikuj',()=>{if(channel.value&&confirm('Opublikować kod '+x.code+'?'))return save('genshin',{action:'code-publish',channel:channel.value,code:x.code},'Opublikowano.');}),button('Usuń',()=>{if(confirm('Usunąć kod?'))return save('genshin',{action:'code-delete',code:x.code},'Usunięto.');})))),
      box(title('Kolejka oceny kont'),note('Gracze zgłaszają się dobrowolnie przez /genshin kolejka.'),...data.queue.map((x,i)=>row(block(el('strong','',(i+1)+'. UID '+x.data.uid),note(x.data.description)),button('Zakończ',()=>save('genshin',{action:'queue-done',user:x.key},'Zakończono.')))),!data.queue.length?note('Brak zgłoszeń.'):null),
      commandGuide(ctx,true));
  }
  return null;
}
