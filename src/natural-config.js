import http from 'node:http';
import { chmodSync } from 'node:fs';
import { exact, requireThat, snowflake, readBody, Failure, Expiring } from './policy.js';
import { communityGuild, rooms } from '../web/genshin-channels.js';
import { purposes } from '../web/natural.js';

export const socketPath = '/run/malina-natural/control.sock';
export const defaults = () => ({
  version: 0,
  genshin: true,
  stream: false,
  brain: true,
  brainChannel: '',
  channels: { ...Object.fromEntries(rooms.map((r) => [r.key, r.id])), stream: '' },
});
export function validateMapping(input, canUse) {
  exact(input, ['version', 'genshin', 'stream', 'channels', 'brain', 'brainChannel']);
  requireThat(
    typeof input.genshin === 'boolean' &&
      typeof input.stream === 'boolean' &&
      typeof input.brain === 'boolean' &&
      typeof input.brainChannel === 'string' &&
      Number.isSafeInteger(input.version) &&
      input.version >= 0
  );
  exact(input.channels, Object.keys(purposes));
  const ids = Object.values(input.channels).filter((id) => id !== '');
  requireThat(new Set(ids).size === ids.length && (!input.stream || input.channels.stream));
  if (input.brainChannel) {
    requireThat(!ids.includes(input.brainChannel) || input.brainChannel === input.channels.genshin);
    requireThat(snowflake(input.brainChannel) && canUse(input.brainChannel), 409);
  }
  for (const id of ids) requireThat(snowflake(id) && canUse(id), 409);
}
export function configService(store, guild, canUse, onChange) {
  requireThat(guild === communityGuild);
  const read = () => ({ ...defaults(), ...store.get(guild, 'natural-settings', 'live') });
  onChange(read());
  return ({ guild: g, actor, input }) => {
    requireThat(g === guild && snowflake(actor), 403);
    if (input === null) return read();
    validateMapping(input, canUse);
    const saved = store.atomic(() => {
      requireThat(read().version === input.version, 409);
      const next = { ...input, version: input.version + 1 };
      store.put(guild, 'natural-settings', 'live', next);
      store.record(guild, actor, 'Interakcje na czacie', 'v' + next.version);
      return next;
    });
    onChange(saved);
    return saved;
  };
}
// Discord REST pagination; no privileged gateway intent or membership writes.
export function memberDirectory(guild) {
  return async ({ query, after }) => {
    const limit = 100;
    let found;
    try {
      found = query
        ? await guild.members.search({ query, limit, cache: false })
        : await guild.members.list({ limit, after: after || undefined, cache: false });
    } catch (e) {
      if (!query && [403, 50001, 50013].includes(Number(e.status ?? e.code)))
        return { members: [], next: null, searchOnly: true };
      throw e;
    }
    const rows = [...found.values()];
    return {
      members: rows
        .filter((m) => m?.user && !m.user.bot && snowflake(m.id))
        .map((m) => ({
          id: m.id,
          name: String(m.displayName || m.user.username || '').slice(0, 100),
          username: String(m.user.username || '').slice(0, 100),
          avatar: m.displayAvatarURL({ size: 64, extension: 'webp' }),
          admin: m.permissions.has('Administrator') || m.id === guild.ownerId,
          owner: m.id === guild.ownerId,
        })),
      next: !query && rows.length === limit ? rows.at(-1).id : null,
      searchOnly: false,
    };
  };
}
// One narrowly scoped Unix socket. Both processes keep their own credentials and databases.
export async function listenConfig(
  service,
  path = socketPath,
  authorize = async () => false,
  directory = null
) {
  const limits = new Expiring(500);
  const server = http.createServer({ requestTimeout: 3000, maxHeaderSize: 1024 }, async (req, res) => {
    try {
      requireThat(req.method === 'POST' && ['/mapping', '/members'].includes(req.url), 404);
      const body = await readBody(req, 2048);
      exact(body, ['guild', 'actor', 'input']);
      requireThat(snowflake(body.actor) && body.guild === communityGuild, 403);
      if (req.url === '/members') {
        requireThat(typeof directory === 'function', 503);
        limits.hit('members:' + body.actor, 20);
        limits.hit('members:guild', 60);
        requireThat(await authorize(body.actor), 403);
        exact(body.input, ['query', 'after']);
        const { query, after } = body.input;
        requireThat(
          typeof query === 'string' &&
            query.length <= 80 &&
            !/[\x00-\x1f]/.test(query) &&
            (after === '' || snowflake(after))
        );
        requireThat(!query || !after);
        return res.end(JSON.stringify(await directory({ query: query.trim(), after })));
      }
      if (body.input !== null) requireThat(await authorize(body.actor), 403);
      res.end(JSON.stringify(service(body)));
    } catch (e) {
      res.writeHead(e instanceof Failure ? e.status : 503);
      res.end('{}');
    }
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(path, ok));
  chmodSync(path, 0o660);
  return server;
}
export function requestMapping(data, path = socketPath) {
  return requestControl(data, path, '/mapping');
}
export function requestMembers(data, path = socketPath) {
  return requestControl(data, path, '/members');
}
function requestControl(data, path, endpoint) {
  return new Promise((ok, fail) => {
    const req = http.request(
      {
        socketPath: path,
        path: endpoint,
        method: 'POST',
        agent: false,
        headers: { 'Content-Type': 'application/json' },
      },
      (res) => {
        let value = '';
        res.on('data', (part) => {
          value += part;
          if (value.length > 160000) req.destroy(new Error('Control response too large'));
        });
        res.on('error', fail);
        res.on('end', () => {
          if (res.statusCode !== 200) return fail(new Failure(res.statusCode));
          try {
            ok(JSON.parse(value));
          } catch (e) {
            fail(e);
          }
        });
      }
    );
    req.setTimeout(3000, () => req.destroy(new Error('Mapping timeout')));
    req.on('error', fail);
    req.end(JSON.stringify(data));
  });
}
