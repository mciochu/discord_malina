// Only accept guild commands proven to belong to this application.
// A preview may look up the existing panel command, never register one.
export function commandScope() {
  const panel = new Map();
  return {
    async sync(guild, appId, preview, definition, extensions) {
      if (!guild.available) return;
      panel.delete(guild.id);
      const commands = await guild.commands.fetch();
      const old = commands.find((c) => c.name === definition.name);
      const valid = (c) =>
        c?.id &&
        c.name === definition.name &&
        c.applicationId === appId &&
        c.guildId === guild.id &&
        c.type === 1;
      let selected = old;
      if (!preview) {
        await extensions(commands);
        if (!old) selected = await guild.commands.create(definition);
        else if (valid(old) && old.description === 'Pobierz prywatny kod do panelu tego serwera')
          selected = await old.edit(definition);
      }
      if (valid(selected) && selected.description === definition.description)
        panel.set(guild.id, selected.id);
    },
    accepts(i, clientId) {
      return (
        !!clientId &&
        i.applicationId === clientId &&
        i.commandName === 'malina' &&
        !!i.commandId &&
        panel.get(i.guildId) === i.commandId
      );
    },
    forget(guildId) {
      panel.delete(guildId);
    },
  };
}

// Re-evaluate the guild flags before each registrar. An asynchronous first
// registration must not enable an unrelated second module.
export async function registerEnabled(host, guild, commands, registrars) {
  for (const [name, fn] of registrars) {
    if (host.preview !== false || !guild.available) return;
    if (host.configured(guild.id).some((item) => item.id === name && item.enabled === true))
      await fn(guild, commands);
  }
}
