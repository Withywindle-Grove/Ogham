// The GM sets the spell list of an approved character that has none (#2575;
// supabase/migrations/20270102001630_fix_2575_set_spell_list.sql). A local stack or the TEST project; invented names.
//   Purpose:
//   1. The GM's command adds the pick to the character's creation record and nothing else, as one Simple line under its
//      own name; the log's Undo takes the pick off and leaves the spell book as it was.
//   2. The character's player, another player and an outsider change nothing, by the command or by a direct write.
//   3. A character that has a list keeps it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import type { CharacterRef } from '../../src/modules/characters/commands.ts';
import { setSpellList } from '../../src/modules/characters/spellListSet.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}

const RECORD = { scores: { STR: 9 }, method: 'three-dice' };
const OFFERED = ['lamp-lore', 'marsh-rites'];

/** An approved character of Player A's, made before its class offered a choice of lists. */
async function hero(creation: Record<string, unknown> = RECORD): Promise<CharacterRef> {
  const row = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Sedge', owner_type: 'user', owner_user_id: world.playerA.id, level: 3, approval: 'approved', creation, spell_book: ['glimmer'] })
      .select('id')
      .single(),
  ) as { id: string };
  return { id: row.id, campaignId: world.campaignId, ownerType: 'user', ownerUserId: world.playerA.id, approval: 'approved', archived: false };
}
const saved = async (c: CharacterRef) => must(await world.admin.from('actors').select('creation, spell_book').eq('id', c.id).single());

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
});

describe('character.setSpellList', () => {
  it('1. the GM sets it, logged under its own name, and Undo takes it off', async () => {
    const c = await hero();
    expect(await as(world.gm, setSpellList, { character: c, list: 'marsh-rites', offered: OFFERED })).toMatchObject({ ok: true });
    expect(await saved(c)).toEqual({ creation: { ...RECORD, spellList: 'marsh-rites' }, spell_book: ['glimmer'] });
    const [line] = must(await world.playerA.db.from('events').select('id, type, level, actor_user_id').eq('target_id', c.id).eq('type', 'character.setSpellList'));
    expect(line).toMatchObject({ level: 'simple', actor_user_id: world.gm.id });
    expect(await as(world.gm, undoChange, { campaignId: world.campaignId, eventId: line!.id, authorUserId: world.gm.id })).toMatchObject({ ok: true });
    expect(await saved(c)).toEqual({ creation: RECORD, spell_book: ['glimmer'] });
  });

  it('2. nobody else sets it, by the command or by a direct write', async () => {
    const c = await hero();
    for (const person of [world.playerA, world.playerB, world.outsider]) {
      expect(await as(person, setSpellList, { character: c, list: 'marsh-rites', offered: OFFERED })).toMatchObject({ ok: false, reason: 'not-allowed' });
      const direct = await person.db.from('actors').update({ creation: { ...RECORD, spellList: 'marsh-rites' } }).eq('id', c.id).select('id');
      expect(direct.data ?? []).toEqual([]);
    }
    expect(await saved(c)).toEqual({ creation: RECORD, spell_book: ['glimmer'] });
  });

  it('3. a list already picked stays', async () => {
    const c = await hero({ ...RECORD, spellList: 'lamp-lore' });
    expect(await as(world.gm, setSpellList, { character: c, list: 'marsh-rites', offered: OFFERED })).toMatchObject({ ok: false, reason: 'failed' });
    expect((await saved(c)).creation).toEqual({ ...RECORD, spellList: 'lamp-lore' });
  });
});
