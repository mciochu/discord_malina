export function readConfig(env = process.env) {
  const token = env.DISCORD_TOKEN?.trim();
  if (!token) throw new Error('DISCORD_TOKEN is missing. Configure the local .env file.');
  return { token };
}
