// Dies (#1828), what only the real database shows: the same request twice at once, a retired campaign, and the log's Undo
// of `character.die` beside a later change. The rules both sides share are in src/testing/scenarios/characterDies.scenario.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { setHp } from '../../src/modules/characters/hp.ts';
import { toCharacterRef, type CharacterRef } from '../../src/modules/characters/commands.ts';
import { characterDies } from '../../src/modules/characters/dies.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I, requestId?: string) {
  const db = person.db as unknown as Db;
  return runCommand(registry, db, await loadCurrentUser(db), command, input, requestId ? { requestId } : undefined);
}

async function fresh(name: string): Promise<CharacterRef> {
  const made = await world.admin
    .from('actors')
    .insert({ campaign_id: world.campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', hp_max: 6, hp_current: 6 })
    .select()
    .single();
  return toCharacterRef(must(made));
}

const row = async (id: string) => must(await world.admin.from('actors').select('status, hp_current').eq('id', id).single());
const deaths = async (id: string) => must(await world.admin.from('events').select('id').eq('target_id', id).eq('type', 'character.die'));

describe('character.die on the real database', () => {
  // Purpose: a tap sent twice at the same moment is one death with one line, and both are answered as done.
  it('the same request twice at once is one death', async () => {
    const character = await fresh('Osk the Ferryman');
    const requestId = crypto.randomUUID();
    const both = await Promise.all([as(world.gm, characterDies, { character }, requestId), as(world.gm, characterDies, { character }, requestId)]);
    expect(both.map((r) => r.ok)).toEqual([true, true]);
    expect(await deaths(character.id)).toHaveLength(1);
  });

  // Purpose: the log's Undo takes back the death alone; a change made to the character since stays.
  it('Undo from the log puts the status back and keeps what was changed since', async () => {
    const character = await fresh('Tamsin Quill');
    expect((await as(world.gm, characterDies, { character })).ok).toBe(true);
    expect((await as(world.gm, setHp, { character, hpCurrent: 0 })).ok).toBe(true);
    const [death] = await deaths(character.id);
    const undone = await as(world.gm, undoChange, { campaignId: world.campaignId, eventId: death!.id, authorUserId: world.gm.id });
    expect(undone.ok).toBe(true);
    expect(await row(character.id)).toEqual({ status: 'active', hp_current: 0 });
  });

  // Purpose: nobody dies in a retired campaign, as nothing else changes in it.
  it('a retired campaign refuses it', async () => {
    const character = await fresh('Hob Marsh');
    must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', world.campaignId).select('id'));
    try {
      const died = await as(world.gm, characterDies, { character });
      expect(died).toMatchObject({ ok: false, message: 'This campaign is retired, so nothing in it can change.' });
      expect((await row(character.id)).status).toBe('active');
    } finally {
      must(await world.admin.from('campaigns').update({ retired_at: null }).eq('id', world.campaignId).select('id'));
    }
  });
});
