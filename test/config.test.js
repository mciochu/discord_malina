import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConfig } from '../src/config.js';
test('rejects missing token', () => assert.throws(() => readConfig({}), /DISCORD_TOKEN/));
test('rejects blank token', () => assert.throws(() => readConfig({DISCORD_TOKEN: ' '})));
test('reads token from environment', () => assert.deepEqual(readConfig({DISCORD_TOKEN:'example-only'}), {token:'example-only'}));
