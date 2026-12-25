// The read of what comes with a sent hook (#1728): the rules themselves are the shared scenarios'
// (src/testing/scenarios/sentHooks.scenario.ts), on both databases. Invented content only.
import { describe, expect, it } from 'vitest';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { loadSentHooks } from './sentHooks.ts';

describe('the givers and the ends of sent hooks', () => {
  // Purpose: when either half couldn't be read the whole read says so, so no screen shows a hook as having no giver, or
  // as not ended, only because the network failed.
  it.each(['hook_send_givers', 'hook_send_ends'] as const)('says it could not read them when %s fails', async (table) => {
    const world = createFakeDb();
    expect(await loadSentHooks(world.db, 'campaign-1')).toEqual({ givers: new Map(), ended: new Set() });
    world.failTable(table, 'Failed to fetch');
    expect(await loadSentHooks(world.db, 'campaign-1')).toBeNull();
  });
});
