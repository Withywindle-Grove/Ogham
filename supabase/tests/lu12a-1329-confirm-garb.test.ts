// The level-up loop, LU12a (#1329; supabase/migrations/20261217180000_lu12a_1329_confirm_garb.sql). TEST project only;
// invented names (Odo, the Heron Mother, a reed mantle, a marsh lamp). In plain words:
//   1. A level that reaches a garb tier puts the garb in the character's pack, one line each, found (free), in the
//      level's own request; the record keeps it; the same request sent again gives back the record and no second line.
//   2. The level's Undo (the owner's, and the GM's from the log) takes the garb out with the level, the delete keeping a
//      full copy linked to the line's making (deletion exception 5, Francis 17 Dec 2026); both leave the same state.
//   3. Once the garb is used (worn, here), the level's Undo is refused whole, with a plain reason.
//   4. An item that no patron's garb names, or an id of the wrong shape, is refused, and nothing changes.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { confirmLevel, type LevellingCharacter } from '../../src/modules/characters/levelUpData.ts';
import { equipItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let packId = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I, requestId?: string) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input, requestId ? { requestId } : {});
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const said = (done: { ok: true } | { ok: false; message: string }) => (done.ok ? 'done' : done.message);
const READY = { rollLeft: false, choicesLeft: 0, needsMet: true };

const packFile = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Heron shrines', version: '1', kind: 'homebrew' },
  patrons: [{ id: 'heron-mother', name: 'The Heron Mother', holyGarb: [{ atSpellLevel: 2, text: 'A reed mantle', itemIds: ['reed-mantle'] }] }],
  // Neither is for sale: the mantle is the Heron Mother's garb, the lamp no patron's.
  items: [
    { id: 'reed-mantle', name: 'Reed mantle', category: 'clothing', forSale: false },
    { id: 'marsh-lamp', name: 'Marsh lamp', category: 'treasure', forSale: false },
  ],
});

type Table = { campaignId: string; odo: LevellingCharacter; mantle: string; lamp: string };

/** A fresh campaign with the pack: Odo (player B's, a level 3 caster with no gear, who follows the Heron Mother). */
async function freshTable(): Promise<Table> {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Heron Fen', created_by: world.gm.id }).select().single());
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaign.id, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaign.id, user_id: world.playerB.id, base_role: 'player' },
      ])
      .select(),
  );
  await ok(as(world.gm, attachPack, { campaignId: campaign.id as string, packId }));
  const odo = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: campaign.id, kind: 'pc', name: 'Odo', owner_type: 'user', owner_user_id: world.playerB.id, approval: 'approved', status: 'active', level: 3, classes: [{ classRef: 'hedge-caster', level: 3, xp: 5000 }], hp_max: 8, hp_current: 8, spell_book: [], creation: { patron: { id: 'heron-mother', name: 'The Heron Mother' } }, expertise: {} })
      .select('id, campaign_id, owner_user_id')
      .single(),
  ) as { id: string; campaign_id: string; owner_user_id: string | null };
  const entries = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId).eq('kind', 'item')) as { id: string; pack_entry_id: string }[];
  const id = (entry: string) => entries.find((e) => e.pack_entry_id === entry)!.id;
  return { campaignId: campaign.id as string, odo: { id: odo.id, campaignId: odo.campaign_id, ownerUserId: odo.owner_user_id }, mantle: id('reed-mantle'), lamp: id('marsh-lamp') };
}
const take = (t: Table, garb: string[], requestId?: string) => as(world.playerB, confirmLevel, { character: t.odo, classIndex: 0, level: 4, hpGain: 3, left: READY, garb }, requestId);
const stateOf = async (t: Table) => ({
  level: must(await world.admin.from('actors').select('level').eq('id', t.odo.id).single()).level,
  garb: (must(await world.admin.from('inventory_lines').select('name, qty, how_got').eq('actor_id', t.odo.id)) as { name: string }[]),
});
const levelLine = async (t: Table) =>
  must(await world.admin.from('events').select('id').eq('campaign_id', t.campaignId).eq('type', 'level.confirm').eq('target_table', 'actors').is('reverts_event_id', null).limit(1))[0]!.id as string;
const undo = (person: Person, t: Table, eventId: string) => as(person, undoChange, { campaignId: t.campaignId, eventId, authorUserId: world.playerB.id });

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(packFile);
  if (!read.ok) throw new Error(read.message);
  packId = await ok(as(world.gm, importPack, { pack: read.pack }));
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe("1. a level's garb goes in the pack with it (lu-27)", () => {
  // Purpose (lu-26, lu-27): the garb is one free line in the level's own request, kept on the record; the same request
  // sent again gives back the record and no second line.
  it('puts the garb in the pack in the level’s request, once', async () => {
    const t = await freshTable();
    const requestId = crypto.randomUUID();
    const record = await ok(take(t, [t.mantle], requestId));
    expect(record.picks).toEqual({ garb: [t.mantle] });
    expect(await stateOf(t)).toEqual({ level: 4, garb: [{ name: 'Reed mantle', qty: 1, how_got: 'found' }] });
    const made = must(await world.admin.from('events').select('target_table, type').eq('request_id', requestId).is('before', null)) as { target_table: string; type: string }[];
    expect(made.map((e) => e.target_table).sort()).toEqual(['inventory_lines', 'level_ups']);
    expect(new Set(made.map((e) => e.type))).toEqual(new Set(['level.confirm']));
    const again = await ok(take(t, [t.mantle], requestId));
    expect(again.id).toBe(record.id);
    expect((await stateOf(t)).garb).toHaveLength(1);
  });
});

describe("2. the level's Undo takes the garb back out (deletion exception 5)", () => {
  // Purpose (lu-31, lu-32; Francis, 17 Dec 2026): the owner's Undo and the GM's from the log each take the garb out with
  // the level, the delete keeping a full copy linked to the line's making; both leave the same state.
  it("the owner's Undo and the GM's each take it out with the level", async () => {
    const after: unknown[] = [];
    for (const who of [world.playerB, world.gm]) {
      const t = await freshTable();
      await ok(take(t, [t.mantle]));
      await ok(undo(who, t, await levelLine(t)));
      after.push(await stateOf(t));
      const made = must(await world.admin.from('events').select('id').eq('campaign_id', t.campaignId).eq('target_table', 'inventory_lines').is('before', null))[0]!.id;
      const gone = must(await world.admin.from('events').select('reverts_event_id, before').eq('campaign_id', t.campaignId).eq('target_table', 'inventory_lines').is('after', null)) as { reverts_event_id: string; before: { name: string } }[];
      expect(gone).toHaveLength(1);
      expect(gone[0]!.reverts_event_id).toBe(made);
      expect(gone[0]!.before.name).toBe('Reed mantle');
      expect(must(await world.admin.from('level_ups').select('undone').eq('actor_id', t.odo.id))).toEqual([{ undone: true }]);
    }
    expect(after).toEqual([
      { level: 3, garb: [] },
      { level: 3, garb: [] },
    ]);
  });

  // Purpose (deletion exception 5): garb worn since can't be taken back, so the level's Undo is refused, and nothing is
  // undone.
  it("refuses the level's Undo once the garb is worn", async () => {
    const t = await freshTable();
    await ok(take(t, [t.mantle]));
    const line = must(await world.admin.from('inventory_lines').select('id, version').eq('actor_id', t.odo.id).single()) as { id: string; version: number };
    const carrier: CarrierRef = { campaignId: t.campaignId, actorId: t.odo.id, locationId: null, ownerUserId: world.playerB.id, archived: false };
    await ok(as(world.playerB, equipItem, { line: { id: line.id, carrier, version: line.version }, equipped: true }));
    expect(said(await undo(world.playerB, t, await levelLine(t)))).toBe('The garb has been used since. Put it back first.');
    expect(said(await undo(world.gm, t, await levelLine(t)))).toBe('The garb has been used since. Put it back first.');
    expect(await stateOf(t)).toEqual({ level: 4, garb: [{ name: 'Reed mantle', qty: 1, how_got: 'found' }] });
  });
});

describe('3. only a patron’s garb (hard rule 3)', () => {
  // Purpose: an item no patron's garb names, or an id of the wrong shape, refuses the whole level.
  it("refuses an item that is no patron's garb, and a garb list that doesn't fit", async () => {
    const t = await freshTable();
    expect(said(await take(t, [t.lamp]))).toBe("That item isn't in this campaign's setting rules.");
    expect(said(await take(t, ['reed-mantle']))).toBe("The level's picks don't fit.");
    expect(await stateOf(t)).toEqual({ level: 3, garb: [] });
  });
});
