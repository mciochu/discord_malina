import { randomBytes, createHash } from 'node:crypto';
export const snowflake = (value) => typeof value === 'string' && /^[1-9]\d{16,19}$/.test(value);
export const random = () => randomBytes(32).toString('base64url');
export class Failure extends Error {
  constructor(status) {
    super('Request refused');
    this.status = status;
  }
}
export function requireThat(ok, status = 400) {
  if (!ok) throw new Failure(status);
}
export function canAdmin(guild) {
  return (
    guild?.owner === true ||
    (typeof guild?.permissions === 'string' &&
      /^\d{1,32}$/.test(guild.permissions) &&
      (BigInt(guild.permissions) & 8n) !== 0n)
  );
}
export function exact(value, fields) {
  requireThat(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).length === fields.length &&
      fields.every((f) => Object.hasOwn(value, f))
  );
}
export async function readBody(req, limit = 8192) {
  requireThat(req.headers['content-type'] === 'application/json', 415);
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    requireThat(bytes <= limit, 413);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    throw new Failure(400);
  }
}
export class Expiring {
  constructor(max = 2000) {
    this.items = new Map();
    this.max = max;
  }
  get(key) {
    const row = this.items.get(key);
    if (row?.until > Date.now()) return row.value;
    this.items.delete(key);
  }
  take(key) {
    const result = this.get(key);
    this.items.delete(key);
    return result;
  }
  prune() {
    for (const key of this.items.keys()) this.get(key);
  }
  set(key, value, ttl) {
    if (this.items.size >= this.max) this.prune();
    requireThat(this.items.has(key) || this.items.size < this.max, 429);
    this.items.set(key, { value, until: Date.now() + ttl });
  }
  hit(key, max, ttl = 60000) {
    let count = this.get(key);
    if (!count) this.set(key, (count = { n: 0 }), ttl);
    requireThat(++count.n <= max, 429);
  }
}
const digest = (key) => createHash('sha256').update(key).digest('hex');
export class LoginCodes {
  codes = new Expiring(500);
  active = new Expiring(500);
  issue(identity) {
    const code = randomBytes(12).toString('hex');
    const key = digest(code);
    const owner = identity.actor + ':' + identity.guild;
    this.codes.take(this.active.take(owner));
    this.codes.set(key, identity, 90000);
    this.active.set(owner, key, 90000);
    return code;
  }
  redeem(code) {
    requireThat(typeof code === 'string' && /^[a-f0-9]{24}$/.test(code));
    const identity = this.codes.take(digest(code));
    requireThat(identity, 401);
    return identity;
  }
}
