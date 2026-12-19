import { readFileSync, writeFileSync } from 'node:fs';
import { canAdmin, Failure, requireThat, snowflake } from './policy.js';

const api = 'https://discord.com/api/v10';
export function discordAuth({ clientId, origin, secret, secretPath = 'oauth.secret', request = fetch }) {
  if (!secret) {
    try {
      secret = readFileSync(secretPath, 'utf8').trim();
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
  const redirect_uri = origin + '/auth/callback';
  const scope = 'identify guilds';

  async function send(path, options, denied = 401) {
    const response = await request(api + path, {
      ...options,
      redirect: 'error',
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok)
      throw new Failure(response.status === 429 ? 429 : response.status >= 500 ? 502 : denied);
    return response.json();
  }
  const basic = (value) => 'Basic ' + Buffer.from(clientId + ':' + value).toString('base64');
  const get = (path, token) => send(path, { headers: { Authorization: 'Bearer ' + token } });
  const token = (form, value = secret) =>
    send(
      '/oauth2/token',
      { method: 'POST', headers: { Authorization: basic(value) }, body: new URLSearchParams(form) },
      400
    );
  async function guilds(access) {
    const result = [];
    let after = '0';
    for (let i = 0; i < 3; i++) {
      const rows = await get('/users/@me/guilds?limit=200&after=' + after, access);
      requireThat(Array.isArray(rows), 502);
      for (const row of rows)
        if (snowflake(row.id) && canAdmin(row)) result.push({ id: row.id, name: row.name });
      if (rows.length < 200) break;
      after = rows.at(-1).id;
      requireThat(snowflake(after), 502);
    }
    return result;
  }
  return {
    ready: () => !!secret,
    authorize(state) {
      requireThat(secret, 503);
      return (
        'https://discord.com/oauth2/authorize?' +
        new URLSearchParams({ response_type: 'code', client_id: clientId, redirect_uri, scope, state })
      );
    },
    async exchange(code) {
      requireThat(secret && code && code.length <= 512);
      const data = await token({ grant_type: 'authorization_code', code, redirect_uri });
      requireThat(
        data.access_token &&
          scope.split(' ').every((s) => data.scope?.split(' ').includes(s)) &&
          Number.isFinite(data.expires_in) &&
          data.expires_in > 60,
        403
      );
      const user = await get('/users/@me', data.access_token);
      requireThat(snowflake(user.id) && !user.bot, 403);
      return {
        actor: user.id,
        username: user.username,
        access: data.access_token,
        ttl: Math.min(data.expires_in - 30, 3600),
      };
    },
    guilds,
    async setup(value) {
      requireThat(!secret, 409);
      requireThat(typeof value === 'string' && /^[a-zA-Z0-9_-]{20,128}$/.test(value));
      const data = await token({ grant_type: 'client_credentials', scope: 'identify' }, value);
      requireThat(data.access_token, 400);
      requireThat(!secret, 409);
      writeFileSync(secretPath, value, { mode: 0o600, flag: 'wx' });
      secret = value;
    },
    async revoke(access) {
      if (!access) return;
      await request(api + '/oauth2/token/revoke', {
        method: 'POST',
        headers: { Authorization: basic(secret) },
        body: new URLSearchParams({ token: access, token_type_hint: 'access_token' }),
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      });
    },
  };
}
