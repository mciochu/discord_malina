// Per guild, per application. Never adopt a foreign or unknown command.
export function slashRegistry(definition, legacyDescription) {
  const ids = new Map();
  function owned(c, g) {
    return (
      !!c?.id &&
      c.name === definition.name &&
      c.applicationId === g.client?.user?.id &&
      !!g.client?.user?.id &&
      c.guildId === g.id &&
      c.type === 1
    );
  }
  return {
    async register(g, commands) {
      ids.delete(g.id);
      if (!g.available || !g.client?.user?.id) return;
      const old = commands.find((c) => c.name === definition.name);
      if (old && (!owned(old, g) || ![definition.description, legacyDescription].includes(old.description)))
        return;
      const next = !old
        ? await g.commands.create(definition)
        : old.equals?.(definition, true)
          ? old
          : await old.edit(definition);
      if (owned(next, g) && next.description === definition.description) ids.set(g.id, next.id);
    },
    accepts(i) {
      return (
        !!i.guild?.client?.user?.id &&
        i.applicationId === i.guild.client.user.id &&
        i.commandName === definition.name &&
        !!i.commandId &&
        ids.get(i.guildId) === i.commandId
      );
    },
    forget(guildId) {
      ids.delete(guildId);
    },
  };
}
