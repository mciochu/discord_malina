import { exact, requireThat } from '../policy.js';
export async function action({ channel, input }) {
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
