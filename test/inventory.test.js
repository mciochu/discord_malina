import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseGuild } from '../src/inventory.js';
const a = {id:'1'}, b = {id:'2'};
test('automatically selects sole guild', () => assert.equal(chooseGuild([a], null), a));
test('requires explicit selection for multiple guilds', () => assert.throws(() => chooseGuild([a,b], null), /DISCORD_GUILD_ID/));
test('selects only configured guild', () => assert.equal(chooseGuild([a,b], '2'), b));
test('rejects unknown guild', () => assert.throws(() => chooseGuild([a], '2')));
test('rejects empty guild collection', () => assert.throws(() => chooseGuild([], null)));
