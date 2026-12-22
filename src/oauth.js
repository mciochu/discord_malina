import { readFileSync } from 'node:fs';
import { SESSION_SECONDS } from './sessions.js';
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
  const scope = (listenerOnly) => (listenerOnly ? 'identify' : 'identify guilds');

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
  const token = (form) =>
    send(
      '/oauth2/token',
      { method: 'POST', headers: { Authorization: basic(secret) }, body: new URLSearchParams(form) },
      400
    );
  function validateToken(data, listenerOnly) {
    requireThat(
      typeof data.access_token === 'string' &&
        data.access_token.length > 0 &&
        scope(listenerOnly)
          .split(' ')
          .every((s) => data.scope?.split(' ').includes(s)) &&
        Number.isFinite(data.expires_in) &&
        data.expires_in > 60,
      403
    );
  }
  function credentials(data) {
    return {
      access: data.access_token,
      refresh: typeof data.refresh_token === 'string' ? data.refresh_token : null,
      accessUntil: Date.now() + (data.expires_in - 30) * 1000,
    };
  }
  async function guilds(access, membership = false) {
    const result = [];
    let after = '0';
    for (let i = 0; i < 3; i++) {
      const rows = await get('/users/@me/guilds?limit=200&after=' + after, access);
      requireThat(Array.isArray(rows), 502);
      for (const row of rows)
        if (snowflake(row.id) && (membership || canAdmin(row)))
          result.push({
            id: row.id,
            name: row.name,
            ...(membership ? { owner: row.owner === true, admin: canAdmin(row) } : {}),
          });
      if (rows.length < 200) break;
      after = rows.at(-1).id;
      requireThat(snowflake(after), 502);
    }
    return result;
  }
  return {
    ready: () => !!secret,
    authorize(state, listenerOnly = false) {
      requireThat(secret, 503);
      return (
        'https://discord.com/oauth2/authorize?' +
        new URLSearchParams({
          response_type: 'code',
          client_id: clientId,
          redirect_uri,
          scope: scope(listenerOnly),
          state,
        })
      );
    },
    async exchange(code, listenerOnly = false) {
      requireThat(secret && code && code.length <= 512);
      const data = await token({ grant_type: 'authorization_code', code, redirect_uri });
      validateToken(data, listenerOnly);
      const user = await get('/users/@me', data.access_token);
      requireThat(snowflake(user.id) && !user.bot, 403);
      return {
        actor: user.id,
        username: user.username,
        ...credentials(data),
        ttl: data.refresh_token ? SESSION_SECONDS : Math.min(data.expires_in - 30, 3600),
      };
    },
    async refresh(refresh, listenerOnly = false) {
      requireThat(secret && refresh, 401);
      let data;
      try {
        data = await token({ grant_type: 'refresh_token', refresh_token: refresh });
      } catch (e) {
        if (e instanceof Failure && e.status === 400) throw new Failure(401);
        throw e;
      }
      try {
        validateToken(data, listenerOnly);
      } catch {
        throw new Failure(401);
      }
      return { ...credentials(data), refresh: data.refresh_token || refresh };
    },
    guilds,
    async revoke(access, hint = 'access_token') {
      if (!access) return;
      await request(api + '/oauth2/token/revoke', {
        method: 'POST',
        headers: { Authorization: basic(secret) },
        body: new URLSearchParams({ token: access, token_type_hint: hint }),
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      });
    },
  };
}
