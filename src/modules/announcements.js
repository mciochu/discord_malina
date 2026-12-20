import { exact, requireThat } from '../policy.js';
export async function action({ channel, input }) {
  if(Object.hasOwn(input,'embed')){
    exact(input,['channel','embed']);exact(input.embed,['title','description','color']);
    const {title,description,color}=input.embed;
    requireThat(typeof title==='string'&&title.trim()&&title.length<=256&&typeof description==='string'&&description.trim()&&description.length<=4096&&Number.isInteger(color)&&color>=0&&color<=0xffffff);
    await channel.send({embeds:[{title:title.trim(),description:description.trim(),color}],allowedMentions:{parse:[]}});
    return 'Opublikowano ogłoszenie embed';
  }
  exact(input, ['channel', 'content']);
  requireThat(
    typeof input.content === 'string' && input.content.trim().length && input.content.length <= 2000
  );
  await channel.send({
    content: input.content.trim(),
    allowedMentions: { parse: [], users: [], roles: [], repliedUser: false },
    flags: 4,
  });
  return 'Opublikowano ogłoszenie';
}
