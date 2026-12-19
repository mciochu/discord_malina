import { exact, requireThat } from '../policy.js';
import { ChannelType as T } from 'discord.js';
import { channelFields, validatePatch, integer, nameOK } from '../management.js';
export async function action({ channel, input, actor, guild }) {
  if (Object.hasOwn(input, 'changes')) {
    exact(input, ['channel', 'changes', 'previous']);
    const stage = channel.type === T.GuildStageVoice;
    const patch = validatePatch(input, channelFields(channel), {
      name: (v) => nameOK(v),
      topic: (v) =>
        typeof v === 'string' &&
        v.length <= ([T.GuildForum, T.GuildMedia].includes(channel.type) ? 4096 : 1024),
      slowmode: (v) => integer(v, 0, 21600),
      userLimit: (v) => integer(v, 0, stage ? 10000 : 99),
      bitrate: (v) => integer(v, 8000, stage ? 64000 : guild.maximumBitrate) && v % 1000 === 0,
    });
    const options = { reason: 'Malina • ' + actor };
    if ('name' in patch) options.name = patch.name;
    if ('topic' in patch) options.topic = patch.topic || null;
    if ('slowmode' in patch) options.rateLimitPerUser = patch.slowmode;
    if ('userLimit' in patch) options.userLimit = patch.userLimit;
    if ('bitrate' in patch) options.bitrate = patch.bitrate;
    await channel.edit(options);
    return channel.type === T.GuildCategory ? 'Zmieniono nazwę kategorii' : 'Zmieniono ustawienia kanału';
  }
  requireThat(channel.type === T.GuildText);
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
