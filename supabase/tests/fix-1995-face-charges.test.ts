// Ticket #1995 (hard rule 5; dg-7): an unidentified item's own charges are the GM's until the charges or the true name
// are told. Migration …_fix_1995_face_charges.sql. Tests on what the database sends, never on what a screen
// draws. A local slot or CI's local database; invented names only (the Ring of the Low Tide, a Dull ring, a Salt rod).
//
// Purposes, each a test below:
//   As a player, not allowed: neither the holder's nor another player's read of an unidentified ring's line, its log lines
//     or the campaign library's face of its entry says how many charges it has or whether it recharges; the block is there
//     and empty (the holder reads "Charges: ?", dg-7). The GM's read of the entry has it all.
//   As a player, allowed: an identified item's line and entry carry its charges, as before.
//   In a setting that hides charges: telling the charges, or everything, brings them back whole; telling the name does,
//     with the count still hidden; hiding again takes them off once neither fact is told, and not before; no log line a
//     player reads holds them then.
//   In a setting that shows charges: the count is the GM's while the item is unidentified (its player's own add too), and
//     its holder can use one; the name tells it, set or not; hidden again, the count, the roll's words and the roll go to
//     the GM, and the Undo of the hiding brings them back.
//   There too: the Undo of a tell waits for the Undo of a count rolled since; a line dropped and put back unidentified
//     brings no words of the roll.
//   An item whose charges the pack keeps the GM's (`gmOnly`): its name told, the line still says nothing of them; its
//     charges told, only their unit, and hiding the name leaves them told.
//   An entry that goes, or loses its charges, leaves them to the GM alone, and a tell brings them to the line; the charges
//     only an identified line holds are kept for the GM as its name is hidden.
//   A patch on an unidentified item's charges reaches no player until its charges are told on a line of it.
//   The clean-up of lines made before the fix (the migration's block replayed): the line and its log lines keep an empty
//     block; a line whose entry is gone keeps its charges for the GM alone; a line, and a log line, with its charges told
//     keeps them; an identified line's stay; the seen stamp moves. A line whose entry has other charges by now, or none,
//     keeps its own for the GM too, and where the entry has none its name or its charges bring them back; run twice,
//     nothing more changes. The Undo of a tell made before the fix waits for a count rolled since; with
//     nothing after it, it goes through and leaves the block empty.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { recordRoll } from '../../src/core/rolls.ts';
import type { Db } from '../../src/core/supabase.ts';
import { latestChange, undoChange } from '../../src/core/undo.ts';
import { setCharges, useCharge } from '../../src/modules/inventory/charges.ts';
import type { FactId } from '../../src/modules/inventory/hiddenFacts.ts';
import { addItem, removeItem, tellItem, untellItem, type CarrierRef, type InventoryLine } from '../../src/modules/inventory/inventory.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { saveHomebrewEntry } from '../../src/modules/library/homebrew.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const MIGRATION = Object.values(
  import.meta.glob<string>('../migrations/*_fix_1995_face_charges.sql', { query: '?raw', import: 'default', eager: true }),
)[0];

const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const RING = { initial: '7d9+2', rechargeable: false, unit: 'swell', units: 'swells' };
/** What of the ring's charges no player may read: its dice (the "+", so no random id holds them), its unit and whether it recharges. */
const SECRET = /7d9\+2|swell|rechargeable/;

/** One campaign: its world and its pack, in a setting that hides charges from their holder, or shows them. */
interface Table {
  world: World;
  packId: string;
  entries: Map<string, string>;
}
async function table(hidden: boolean): Promise<Table> {
  const world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: hidden ? 'Low Tide Rules' : 'High Tide Rules' },
      rulesSets: [
        {
          id: 'tide-rules',
          name: 'Tide rules',
          itemCategories: [
            { id: 'ring', name: 'Rings', singular: 'Ring', unidentified: true },
            { id: 'rod', name: 'Rods', singular: 'Rod' },
          ],
          magicItems: { charges: { hidden } },
        },
      ],
      items: [
        { id: 'low-tide', name: 'Ring of the Low Tide', category: 'ring', appearsAs: 'Dull ring', charges: RING },
        { id: 'kept-tide', name: 'Ring of the Kept Tide', category: 'ring', appearsAs: 'Pale ring', charges: RING, gmOnly: ['charges'] },
        { id: 'salt-rod', name: 'Salt rod', category: 'rod', charges: { initial: '3d5' } },
      ],
      patches: [
        { id: 'spring-tide', name: 'Spring tide', match: { kind: 'item', ids: ['low-tide'] }, change: { ' charges.initial': '8d11' } },
        { id: 'neap-tide', name: 'Neap tide', match: { kind: 'item', ids: ['low-tide'] }, change: { charges: { initial: '9d11' } } },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  const packId = await ok(as(world.gm, importPack, { pack: read.pack }));
  await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId }));
  const rows = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId).eq('kind', 'item')) as { id: string; pack_entry_id: string }[];
  return { world, packId, entries: new Map(rows.map((r) => [r.pack_entry_id, r.id])) };
}

let hiding: Table;
let showing: Table;
beforeAll(async () => {
  hiding = await table(true);
  showing = await table(false);
}, 300_000);
afterAll(async () => {
  for (const t of [hiding, showing]) {
    if (!t) continue;
    await t.world.admin.from('packs').delete().eq('id', t.packId);
    await tearDownWorld(t.world);
  }
}, 120_000);

const wren = (t: Table): CarrierRef => ({ campaignId: t.world.campaignId, actorId: t.world.wrenId, locationId: null, ownerUserId: t.world.playerA.id, archived: false });
const refOf = (t: Table, line: InventoryLine) => ({ id: line.id, carrier: wren(t) });
async function add(t: Table, id: string) {
  return ok(
    as(t.world.gm, addItem, {
      carrier: wren(t),
      item: { libraryEntryId: t.entries.get(id)!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 },
      qty: 1,
      howGot: 'found',
    }),
  );
}
const lineRow = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0]!;
const chargesOn = async (t: Table, id: string) => ((await lineRow(t.world.playerA, id)).item_data as { charges?: unknown }).charges;
const logOf = async (person: Person, id: string) => JSON.stringify(must(await person.db.from('events').select('before, after').eq('target_id', id)));
const entryOf = async (t: Table, person: Person, id: string) => ((await loadCampaignEntries(asDb(person), t.world.campaignId)) ?? []).find((e) => e.packEntryId === id);
const tell = (t: Table, line: InventoryLine, fact: FactId | 'everything') => ok(as(t.world.gm, tellItem, { line: refOf(t, line), fact }));
const untell = (t: Table, line: InventoryLine, fact: FactId[]) => ok(as(t.world.gm, untellItem, { line: refOf(t, line), fact }));
const count = (t: Table, line: InventoryLine) => ok(as(t.world.gm, setCharges, { line: refOf(t, line), value: 5, hidden: true }));
/** The GM's Undo of their latest change of this type. */
async function undoLatest(t: Table, type: string) {
  const { gm, campaignId } = t.world;
  const eventId = await latestChange(asDb(gm), campaignId, type, gm.id, null);
  if (!eventId) throw new Error(`no ${type} line`);
  await ok(as(gm, undoChange, { campaignId, eventId, authorUserId: gm.id }));
}

describe('#1995: an unidentified item keeps its charges from players', () => {
  it('as a player, not allowed: the line, its log and the library’s face say only that it has charges', async () => {
    for (const t of [hiding, showing]) {
      const ring = await add(t, 'low-tide');
      for (const person of [t.world.playerA, t.world.playerB]) {
        const line = await lineRow(person, ring.id);
        expect(line).toMatchObject({ identified: false, name: 'Dull ring' });
        expect((line.item_data as { charges?: unknown }).charges).toEqual({});
        expect(await logOf(person, ring.id)).not.toMatch(SECRET);
        const face = await entryOf(t, person, 'low-tide');
        expect(face).toMatchObject({ name: 'Dull ring', data: { charges: {} } });
        expect(JSON.stringify(face)).not.toMatch(SECRET);
      }
      expect((await entryOf(t, t.world.gm, 'low-tide'))?.data).toMatchObject({ charges: RING });
    }
  });

  it('as a player, allowed: an identified item carries its charges on its line and its entry', async () => {
    const rod = await add(hiding, 'salt-rod');
    expect(await chargesOn(hiding, rod.id)).toEqual({ initial: '3d5' });
    expect((await entryOf(hiding, hiding.world.playerB, 'salt-rod'))?.data).toMatchObject({ charges: { initial: '3d5' } });
  });

  it('charges hidden: a tell of the charges, or of everything, brings them back whole with the count', async () => {
    for (const fact of ['charges', 'everything'] as const) {
      const ring = await add(hiding, 'low-tide');
      await count(hiding, ring);
      expect(await chargesOn(hiding, ring.id)).toEqual({});
      await tell(hiding, ring, fact);
      expect(await lineRow(hiding.world.playerA, ring.id)).toMatchObject({ identified: fact === 'everything', charges_hidden: false, charges_left: 5 });
      expect(await chargesOn(hiding, ring.id)).toEqual(RING);
    }
  });

  it('charges hidden: the name brings the charges’ words and not the count; they go only once neither fact is told', async () => {
    const ring = await add(hiding, 'low-tide');
    await count(hiding, ring);
    await tell(hiding, ring, 'name');
    expect(await lineRow(hiding.world.playerA, ring.id)).toMatchObject({ identified: true, charges_hidden: true, charges_left: null });
    expect(await chargesOn(hiding, ring.id)).toEqual(RING);
    await tell(hiding, ring, 'charges');
    await untell(hiding, ring, ['name', 'magic']);
    expect(await chargesOn(hiding, ring.id)).toEqual(RING);
    await untell(hiding, ring, ['charges']);
    expect(await lineRow(hiding.world.playerA, ring.id)).toMatchObject({ identified: false, charges_hidden: true, charges_left: null });
    expect(await chargesOn(hiding, ring.id)).toEqual({});
    for (const person of [hiding.world.playerA, hiding.world.playerB]) expect(await logOf(person, ring.id)).not.toMatch(SECRET);
  });

  it('charges shown: the count is the GM’s while it is unidentified, its holder can use one, and the name tells it', async () => {
    const counted = await add(showing, 'low-tide');
    expect(await lineRow(showing.world.playerA, counted.id)).toMatchObject({ charges_hidden: true, charges_left: null });
    await ok(as(showing.world.playerA, useCharge, { line: refOf(showing, counted), hidden: true }));
    await count(showing, counted);
    expect(await lineRow(showing.world.playerA, counted.id)).toMatchObject({ charges_hidden: true, charges_left: null, charges_used: 1 });
    await tell(showing, counted, 'name');
    expect(await lineRow(showing.world.playerA, counted.id)).toMatchObject({ identified: true, charges_hidden: false, charges_left: 4 });
    // An identified item with charges starts as its setting says.
    const rod = await add(showing, 'salt-rod');
    expect(await lineRow(showing.world.playerA, rod.id)).toMatchObject({ charges_hidden: false, charges_left: null });
  });

  it('charges shown, no count set: the name, or everything, is told all the same, and its holder rolls it', async () => {
    for (const fact of ['name', 'everything'] as const) {
      const ring = await add(showing, 'low-tide');
      await tell(showing, ring, fact);
      expect(await lineRow(showing.world.playerA, ring.id), fact).toMatchObject({ identified: true, charges_hidden: false, charges_left: null });
      expect(await chargesOn(showing, ring.id), fact).toEqual(RING);
      await ok(as(showing.world.playerA, setCharges, { line: refOf(showing, ring), value: 9, hidden: false, roll: '7d9+2 → 9' }));
      expect(await lineRow(showing.world.playerA, ring.id), fact).toMatchObject({ charges_left: 9, last_roll: '7d9+2 → 9' });
    }
  });

  it('charges shown: the name hidden again takes the count and its roll’s words, kept for the GM; told again, the count is back', async () => {
    const { gm, playerA, playerB } = showing.world;
    const ring = await add(showing, 'low-tide');
    await tell(showing, ring, 'name');
    await ok(as(playerA, setCharges, { line: refOf(showing, ring), value: 9, hidden: false, roll: '7d9+2 → 9' }));
    await untell(showing, ring, ['name', 'magic']);
    const hidden = { identified: false, charges_hidden: true, charges_left: null, last_roll: null, item_data: { charges: {} } };
    expect(await lineRow(playerA, ring.id)).toMatchObject(hidden);
    const kept = async () => must(await gm.db.from('inventory_line_secrets').select('charges_total, last_roll').eq('id', ring.id));
    expect(await kept()).toEqual([{ charges_total: 9, last_roll: '7d9+2 → 9' }]);
    for (const person of [playerA, playerB]) expect(await logOf(person, ring.id)).not.toMatch(SECRET);
    // The GM's Undo of the hiding puts the line back as it was, and takes the kept copy off.
    await undoLatest(showing, 'inventory.untell');
    expect(await lineRow(playerA, ring.id)).toMatchObject({ identified: true, charges_hidden: false, charges_left: 9, last_roll: '7d9+2 → 9' });
    expect(await kept()).toEqual([{ charges_total: null, last_roll: null }]);
    await untell(showing, ring, ['name', 'magic']);
    expect(await lineRow(playerA, ring.id)).toMatchObject(hidden);
    await tell(showing, ring, 'name');
    expect(await lineRow(playerA, ring.id)).toMatchObject({ identified: true, charges_hidden: false, charges_left: 9 });
  });

  it('charges shown: the roll its holder entered is the GM’s once the name is hidden again; a roll in other words is not', async () => {
    const { gm, playerA, playerB, campaignId } = showing.world;
    const ring = await add(showing, 'low-tide');
    await tell(showing, ring, 'name');
    const roll = (expression: string, result: number) => ok(as(playerA, recordRoll, { campaignId, expression, result, purpose: 'charges', gmOnly: false }));
    await roll('7d9+2', 11);
    await roll('7d9+2', 12);
    await ok(as(playerA, setCharges, { line: refOf(showing, ring), value: 11, hidden: false, roll: '7d9+2 → 11' }));
    const results = async (person: Person) => (must(await person.db.from('rolls').select('result').eq('campaign_id', campaignId)) as { result: number }[]).map((r) => r.result).sort();
    expect(await results(playerB)).toEqual([11, 12]);
    await untell(showing, ring, ['name', 'magic']);
    for (const person of [playerA, playerB]) expect(await results(person)).toEqual([12]);
    expect(await results(gm)).toEqual([11, 12]);
  });

  it('charges shown: the Undo of a tell waits for the Undo of a count rolled since, then hides all of it', async () => {
    const { gm, playerA, campaignId } = showing.world;
    const ring = await add(showing, 'low-tide');
    await tell(showing, ring, 'name');
    await ok(as(playerA, setCharges, { line: refOf(showing, ring), value: 9, hidden: false, roll: '7d9+2 → 9' }));
    await expect(undoLatest(showing, 'inventory.tell')).rejects.toThrow("That's changed since. Undo the later change first.");
    expect(await lineRow(playerA, ring.id)).toMatchObject({ identified: true, charges_left: 9 });
    const rolled = await latestChange(asDb(gm), campaignId, 'inventory.setCharges', playerA.id, null);
    await ok(as(gm, undoChange, { campaignId, eventId: rolled!, authorUserId: playerA.id }));
    await undoLatest(showing, 'inventory.tell');
    expect(await lineRow(playerA, ring.id)).toMatchObject({ identified: false, charges_hidden: true, charges_left: null, last_roll: null, item_data: { charges: {} } });
  });

  it('charges shown: a line dropped after its roll and put back unidentified brings no words of the roll', async () => {
    const { playerA, playerB } = showing.world;
    const ring = await add(showing, 'low-tide');
    await tell(showing, ring, 'name');
    await ok(as(playerA, setCharges, { line: refOf(showing, ring), value: 9, hidden: false, roll: '7d9+2 → 9' }));
    await ok(as(showing.world.gm, removeItem, { line: refOf(showing, ring), qty: 1, of: 1 }));
    await undoLatest(showing, 'inventory.remove');
    for (const person of [playerA, playerB]) {
      const line = await lineRow(person, ring.id);
      // Put back as told, it carries its charges; put back as its face, nothing of them.
      if (line.identified) expect(line.item_data).toMatchObject({ charges: RING });
      else expect(JSON.stringify(line)).not.toMatch(SECRET);
    }
  });

  it('charges shown: a ring its player adds hides its count too', async () => {
    const { playerA } = showing.world;
    const item = { libraryEntryId: showing.entries.get('low-tide')!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 };
    const ring = await ok(as(playerA, addItem, { carrier: wren(showing), item, qty: 1, howGot: 'found' }));
    expect(await lineRow(playerA, ring.id)).toMatchObject({ identified: false, charges_hidden: true, charges_left: null, item_data: { charges: {} } });
  });

  it('charges the pack keeps the GM’s: the name told, the line says nothing of them; the charges told, only their unit', async () => {
    const ring = await add(showing, 'kept-tide');
    expect(await chargesOn(showing, ring.id)).toBeUndefined();
    await tell(showing, ring, 'name');
    expect(await chargesOn(showing, ring.id)).toBeUndefined();
    expect(JSON.stringify(await lineRow(showing.world.playerA, ring.id))).not.toMatch(SECRET);
    await count(showing, ring);
    await tell(showing, ring, 'charges');
    expect(await chargesOn(showing, ring.id)).toEqual({ unit: 'swell', units: 'swells' });
    // The name did not bring them, so hiding it leaves them told.
    await untell(showing, ring, ['name', 'magic']);
    expect(await lineRow(showing.world.playerA, ring.id)).toMatchObject({ identified: false, charges_hidden: false, charges_left: 5 });
  });

  it('an entry that goes leaves its charges to the GM alone; a tell of the charges brings them to the line', async () => {
    const { world, packId } = hiding;
    must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'item', pack_entry_id: 'ebb-tide', name: 'Ring of the Ebb', data: { id: 'ebb-tide', name: 'Ring of the Ebb', category: 'ring', appearsAs: 'Thin ring', charges: RING } }).select('id'));
    const entry = must(await world.admin.from('library_entries').select('id').eq('pack_id', packId).eq('pack_entry_id', 'ebb-tide').single());
    hiding.entries.set('ebb-tide', entry.id as string);
    const ring = await add(hiding, 'ebb-tide');
    await count(hiding, ring);
    must(await world.admin.from('library_entries').delete().eq('id', entry.id).select('id'));
    expect(must(await world.gm.db.from('inventory_line_secrets').select('charges, charges_total').eq('id', ring.id))).toEqual([{ charges: RING, charges_total: 5 }]);
    expect(must(await world.playerA.db.from('inventory_line_secrets').select('id'))).toEqual([]);
    expect(await chargesOn(hiding, ring.id)).toEqual({});
    await tell(hiding, ring, 'charges');
    expect(await chargesOn(hiding, ring.id)).toEqual(RING);
  });

  it('an entry that loses its charges leaves them to the GM alone; an identified line’s own go to the GM as its name is hidden', async () => {
    const { world, packId } = hiding;
    const data = { id: 'slack-tide', name: 'Ring of the Slack', category: 'ring', appearsAs: 'Slack ring' };
    const entry = must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'item', pack_entry_id: data.id, name: data.name, data: { ...data, charges: RING } }).select('id').single()).id as string;
    hiding.entries.set(data.id, entry);
    const hidden = await add(hiding, data.id);
    const known = await add(hiding, data.id);
    await tell(hiding, known, 'name');
    must(await world.admin.from('library_entries').update({ data }).eq('id', entry).select('id'));
    const kept = async (line: InventoryLine) => (must(await world.gm.db.from('inventory_line_secrets').select('charges').eq('id', line.id))[0] as { charges: unknown } | undefined)?.charges ?? null;
    expect([await kept(hidden), await kept(known)]).toEqual([RING, null]);
    expect(await chargesOn(hiding, known.id)).toEqual(RING);
    await untell(hiding, known, ['name', 'magic']);
    expect([await kept(known), await chargesOn(hiding, known.id)]).toEqual([RING, {}]);
    for (const line of [hidden, known]) {
      await tell(hiding, line, 'name');
      expect(await chargesOn(hiding, line.id)).toEqual(RING);
    }
  });
});

describe('#1995: a patch on an unidentified item’s charges is the GM’s until they are told', () => {
  it('no player’s library holds it before a tell; every player’s does after', async () => {
    // A world of its own: a tell on any line of the ring opens the patch to the campaign.
    const fresh = await table(true);
    try {
      const ring = await add(fresh, 'low-tide');
      // A patch on one of their steps, and one on the whole block, which the line holds empty.
      const seen = async (person: Person) => [await entryOf(fresh, person, 'spring-tide'), await entryOf(fresh, person, 'neap-tide')].map((e) => e !== undefined);
      expect(await seen(fresh.world.gm)).toEqual([true, true]);
      for (const person of [fresh.world.playerA, fresh.world.playerB]) expect(await seen(person)).toEqual([false, false]);
      await count(fresh, ring);
      await tell(fresh, ring, 'charges');
      for (const person of [fresh.world.playerA, fresh.world.playerB]) expect(await seen(person)).toEqual([true, true]);
    } finally {
      await fresh.world.admin.from('packs').delete().eq('id', fresh.packId);
      await tearDownWorld(fresh.world);
    }
  }, 300_000);
});

describe('#1995: the clean-up of lines made before the fix', () => {
  /** The migration's clean-up, to run again. */
  function cleanUpBlock(): string {
    expect(MIGRATION).toBeDefined();
    const cleanUp = MIGRATION!.slice(MIGRATION!.indexOf('-- The clean-up (#1995)'), MIGRATION!.indexOf('-- The clean-up ends.'));
    expect(cleanUp).toMatch(/^-- The clean-up \(#1995\)\r?\ndo \$cleanup\$/);
    return cleanUp;
  }

  it('keeps for the GM the charges of a line whose entry has others or none by now, and a tell brings the lost ones back', async () => {
    const { world, packId } = hiding;
    const own = { initial: '7d9+2', rechargeable: false };
    const made = async (id: string) => {
      const data = { id, name: `Ring of ${id}`, category: 'ring', appearsAs: 'Odd ring', charges: RING };
      const row = must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'item', pack_entry_id: id, name: data.name, data }).select('id').single());
      hiding.entries.set(id, row.id as string);
      return { line: await add(hiding, id), entry: row.id as string, data };
    };
    const same = await made('same-tide');
    const other = await made('other-tide');
    const bare = await made('bare-tide');
    for (const { line } of [same, other, bare]) await count(hiding, line);
    // As the lines were before the fix, each with the dice of its making; two of the entries have changed since.
    const change = async (ring: typeof other, charges: unknown) => {
      const { id, name, category, appearsAs } = ring.data;
      must(await world.admin.from('library_entries').update({ data: { id, name, category, appearsAs, ...(charges ? { charges } : {}) } }).eq('id', ring.entry).select('id'));
    };
    const ids = [same, other, bare].map(({ line }) => `'${line.id}'`).join(', ');
    runSql(
      sqlTarget(),
      `do $old$ begin
       alter table public.inventory_lines disable trigger user;
       update public.inventory_lines set item_data = jsonb_set(item_data, '{charges}', '${JSON.stringify(own)}') where id in (${ids});
       alter table public.inventory_lines enable trigger user;
       end $old$;`,
    );
    await change(other, { initial: '4d13' });
    await change(bare, null);
    const kept = async () =>
      Object.fromEntries((must(await world.gm.db.from('inventory_line_secrets').select('id, charges, charges_total').in('id', [same.line.id, other.line.id, bare.line.id])) as unknown as { id: string; charges: unknown; charges_total: number }[]).map((r) => [r.id, [r.charges, r.charges_total]]));
    const expected = { [same.line.id]: [null, 5], [other.line.id]: [own, 5], [bare.line.id]: [own, 5] };
    // Run twice, nothing more changes.
    for (const time of ['once', 'twice']) {
      runSql(sqlTarget(), cleanUpBlock());
      expect(await kept(), time).toEqual(expected);
      for (const { line } of [same, other, bare]) expect(await chargesOn(hiding, line.id), time).toEqual({});
    }
    // The entry's own charges win where it has some; else the line's, with its name or its charges, and they go again.
    await tell(hiding, other.line, 'charges');
    expect(await chargesOn(hiding, other.line.id)).toEqual({ initial: '4d13' });
    for (const fact of ['name', 'charges'] as const) {
      await tell(hiding, bare.line, fact);
      expect(await chargesOn(hiding, bare.line.id), fact).toEqual(own);
      await untell(hiding, bare.line, ['name', 'charges', 'magic']);
      expect(await chargesOn(hiding, bare.line.id), fact).toEqual({});
      expect(await logOf(world.playerB, bare.line.id), fact).not.toMatch(SECRET);
    }
  }, 120_000);

  it('the Undo of a tell made before the fix waits for a count rolled since', async () => {
    const { world } = showing;
    const ring = await add(showing, 'low-tide');
    await tell(showing, ring, 'name');
    await ok(as(world.playerA, setCharges, { line: refOf(showing, ring), value: 9, hidden: false, roll: '7d9+2 → 9' }));
    // Such a tell changed nothing of the count: it says so on neither side of its log line.
    runSql(
      sqlTarget(),
      `update public.events set before = before - 'charges_hidden' - 'charges_left', after = after - 'charges_hidden' - 'charges_left'
       where target_id = '${ring.id}' and type = 'inventory.tell' and target_table = 'inventory_lines'`,
    );
    await expect(undoLatest(showing, 'inventory.tell')).rejects.toThrow("That's changed since. Undo the later change first.");
    expect(await lineRow(world.playerA, ring.id)).toMatchObject({ identified: true, charges_left: 9 });
  });

  it('the Undo of a tell made before the fix goes through when nothing follows it, and leaves the block empty', async () => {
    const { world } = showing;
    const ring = await add(showing, 'low-tide');
    await tell(showing, ring, 'name');
    // As such a tell stood: the count shown before it and after, and a log line that says nothing of the item's charges.
    runSql(
      sqlTarget(),
      `do $old$ begin
       alter table public.inventory_lines disable trigger user;
       update public.inventory_lines set charges_left = 5, revealed_fields = array_remove(revealed_fields, 'charges') where id = '${ring.id}';
       alter table public.inventory_lines enable trigger user;
       update public.events set before = before - 'charges_hidden' - 'charges_left' - 'item_data',
         after = (after - 'charges_hidden' - 'charges_left' - 'item_data') || (select jsonb_build_object('revealed_fields', l.revealed_fields) from public.inventory_lines l where l.id = '${ring.id}')
       where target_id = '${ring.id}' and type = 'inventory.tell' and target_table = 'inventory_lines';
       end $old$;`,
    );
    await undoLatest(showing, 'inventory.tell');
    expect(await lineRow(world.playerA, ring.id)).toMatchObject({ identified: false, charges_left: 5, item_data: { charges: {} } });
    const before = JSON.stringify(must(await world.playerA.db.from('inventory_lines').select('*').eq('id', ring.id)));
    expect(before).not.toMatch(SECRET);
  });

  it('replays the block: unidentified lines and their log lines keep an empty block, told and identified ones keep theirs', async () => {
    const cleanUp = cleanUpBlock();
    const { world } = hiding;
    const old = await add(hiding, 'low-tide');
    const orphan = await add(hiding, 'low-tide');
    const told = await add(hiding, 'low-tide');
    await count(hiding, told);
    await tell(hiding, told, 'charges');
    const known = await add(hiding, 'low-tide');
    await tell(hiding, known, 'name');
    // Another ring, on no line, so nothing of it is told.
    const save = (kind: 'item' | 'patch', data: Record<string, unknown>) => ok(as(world.gm, saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Low Tide', kind, data }));
    await save('item', { id: 'dry-tide', name: 'Ring of the Dry Tide', category: 'ring', appearsAs: 'Dry ring', charges: RING });
    await save('patch', { id: 'dry-mark', name: 'Dry mark', match: { kind: 'item', ids: ['dry-tide'] }, change: { 'charges.initial': '7d9+2' } });
    const patchId = must(await world.admin.from('library_entries').select('id').eq('pack_entry_id', 'dry-mark').single()).id as string;
    // As the app stored them before the fix: the dice on the line and on its log line (`old` and `orphan`; the orphan's
    // entry is gone). A second log line of `old` holds only the column that changed.
    const ids = `'${old.id}', '${orphan.id}'`;
    runSql(
      sqlTarget(),
      `do $old$ begin
       alter table public.inventory_lines disable trigger user;
       update public.inventory_lines set item_data = jsonb_set(item_data, '{charges}', '{"initial":"7d9+2","rechargeable":false}') where id in (${ids});
       update public.inventory_lines set source_entry_id = 'gone-tide', library_entry_id = null where id = '${orphan.id}';
       alter table public.inventory_lines enable trigger user;
       update public.events set after = jsonb_set(after, '{item_data,charges}', '{"initial":"7d9+2"}') where target_id in (${ids}) and after ? 'item_data';
       -- A count its holder rolled, with the roll's words on the line, on its log line and in the roll's own row; and one
       -- not set yet (the orphan's), shown.
       alter table public.inventory_lines disable trigger user;
       update public.inventory_lines set charges_hidden = false, charges_left = 9, last_roll = '7d9+2 → 9' where id = '${old.id}';
       update public.inventory_lines set charges_hidden = false where id = '${orphan.id}';
       alter table public.inventory_lines enable trigger user;
       insert into public.rolls (campaign_id, expression, result, purpose, entered_by) values
         ('${world.campaignId}', '7d9+2', 9, 'charges', '${world.playerA.id}'), ('${world.campaignId}', '3d5', 9, 'charges', '${world.playerA.id}');
       insert into public.events (campaign_id, actor_user_id, type, level, target_table, target_id, before, after, audience)
         select campaign_id, actor_user_id, 'inventory.setCharges', 'simple', target_table, target_id,
           '{"charges_left": null, "last_roll": null}', '{"charges_left": 9, "last_roll": "7d9+2 → 9"}', audience
         from public.events where target_id = '${old.id}' limit 1;
       -- A homebrew patch on an unidentified ring's charges, its log line everyone's.
       update public.events set audience = 'all' where target_id = '${patchId}';
       insert into public.events (campaign_id, actor_user_id, type, level, target_table, target_id, before, after, audience)
         select campaign_id, actor_user_id, 'inventory.change', 'verbose', target_table, target_id,
           '{"item_data": {"charges": {"initial": "7d9+2"}}}', '{"item_data": {"charges": {"initial": "7d9+2"}, "slot": "worn"}}', audience
         from public.events where target_id = '${old.id}' limit 1;
       end $old$;`,
    );
    expect(await logOf(world.playerA, old.id)).toMatch(SECRET);
    expect(await logOf(world.playerB, patchId)).toMatch(SECRET);
    const rolls = async (person: Person) => (must(await person.db.from('rolls').select('expression').eq('campaign_id', world.campaignId)) as { expression: string }[]).map((r) => r.expression).sort();
    expect(await rolls(world.playerB)).toEqual(['3d5', '7d9+2']);
    const rev = () => runSql(sqlTarget(), `select seen_rev from public.campaign_rules_revs where campaign_id = '${world.campaignId}'`);
    const before = rev();
    runSql(sqlTarget(), cleanUp);
    expect(rev()).not.toEqual(before);
    for (const id of [old.id, orphan.id]) {
      expect(await chargesOn(hiding, id)).toEqual({});
      for (const person of [world.playerA, world.playerB]) expect(await logOf(person, id)).not.toMatch(SECRET);
    }
    // The roll's words go to the GM, and its own row; the count stays shown, and one not set is the GM's to set.
    expect(await lineRow(world.playerA, old.id)).toMatchObject({ charges_hidden: false, charges_left: 9, last_roll: null });
    expect(await lineRow(world.playerA, orphan.id)).toMatchObject({ charges_hidden: true, charges_left: null });
    expect(await logOf(world.playerA, old.id)).toContain('"charges_left":9');
    expect(await rolls(world.playerB)).toEqual(['3d5']);
    expect(await rolls(world.gm)).toEqual(['3d5', '7d9+2']);
    expect(await logOf(world.playerB, patchId)).toEqual('[]');
    expect(await logOf(world.gm, patchId)).toMatch(SECRET);
    const kept = must(await world.gm.db.from('inventory_line_secrets').select('id, charges, last_roll').in('id', [old.id, orphan.id])) as unknown as { id: string; charges: unknown }[];
    expect(kept).toHaveLength(2);
    expect(kept).toEqual(expect.arrayContaining([{ id: orphan.id, charges: { initial: '7d9+2', rechargeable: false }, last_roll: null }, { id: old.id, charges: null, last_roll: '7d9+2 → 9' }]));
    expect(must(await world.playerA.db.from('inventory_line_secrets').select('id'))).toEqual([]);
    for (const id of [told.id, known.id]) {
      expect(await chargesOn(hiding, id)).toEqual(RING);
      expect(await logOf(world.gm, id)).toMatch(SECRET);
    }
  });
});
