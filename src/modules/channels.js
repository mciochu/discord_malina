import { exact, requireThat } from '../policy.js';
export async function action({ channel, input, actor }) {
  exact(input, ['channel', 'topic', 'slowmode', 'previousTopic', 'previousSlowmode']);
  requireThat(
    typeof input.topic === 'string' &&
      input.topic.length <= 1024 &&
      Number.isInteger(input.slowmode) &&
      input.slowmode >= 0 &&
      input.slowmode <= 21600
  );
  requireThat(
    (channel.topic ?? '') === input.previousTopic && channel.rateLimitPerUser === input.previousSlowmode,
    409
  );
  await channel.edit({
    topic: input.topic || null,
    rateLimitPerUser: input.slowmode,
    reason: 'Malina • ' + actor,
  });
  return 'Zmieniono ustawienia kanału';
}
