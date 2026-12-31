// Ticket #2047 (hard rule 5; K22a): the face of an item that starts unidentified holds only the parts on its list
// (private.face_keys). Migration …_fix_2047_face_parts.sql. Tests on what the database sends, never on what a screen
// draws. A local slot or CI's local database; invented names only (the Ring of the Slack Water, a Thin ring).
//
// Purposes, each a test below:
//   As a player, not allowed: neither the line, its log lines nor the campaign library's face of an unidentified ring holds
//     what an optional rule changes on it, how it recharges, what it does in a line, a link to its creature or its table, or
//     a part the app has no word for. The GM's read of the entry has it all.
//   As a player, allowed: how the ring looks, weighs and is worn is on its face; each part on the list (the app's own copy, ITEM_FACE_KEYS, is the same list) reaches both
//     players, on the line and in the library, and an invented part beside them, a magic bonus and a bonus against a kind of
//     foe inside its weapon and armour do not, until the ring is told everything; an identified item's line and entry
//     carry every part, as before.
//   A tell of the charges brings how it recharges and nothing else; a tell of the name too, and the rest waits while its
//     curse is hidden; told everything, the line holds every part; one fact hidden again takes the rest off; the GM's Undo
//     of that puts them back.
//   A part the pack keeps the GM's (`gmOnly`), how it recharges here, reaches no line, told or not.
//   The GM's timed recharges find an unidentified ring, by the GM's read of the Scene and by the read of its own; a player's
//     read of its own is empty; an identified item is found as before, and one whose pack keeps
//     how it recharges the GM's is left out, as before.
//   An entry that goes leaves those parts to the GM alone; a tell of the charges brings how it recharges to the line. One
//     that goes while the curse and the charges of a named ring are hidden leaves the rest to the GM, also after a tell of
//     its charges.
//   A recharge of an unidentified item whose holder sees the count adds to it, and leaves the dice's words off the line and
//     its log; the log's Undo takes the charges off again; once the name is told the words are there, and hidden again they
//     go.
//   The Undo of a tell of a ring with no charges of its own waits for the Undo of a recharge by the ring's own dice since;
//     a roll of its category's dice stops nothing.
//   A patch on such a part of an unidentified item reaches no player until that part may be known on a line of it.
//   The clean-up of lines made before the fix (the migration's block replayed): a line still partly hidden, and its log
//     lines from then, lose those parts; a line whose entry is gone, unidentified or named with its charges hidden, keeps
//     them for the GM alone; a line told everything keeps them, its spark shut or not, and so does an identified one; the log of a line removed while only its charges were hidden loses all but
//     how it recharges; an Undo after the clean-up still works; run twice, nothing more changes.
//   The same block on a recharge made before the fix: its words, by a hidden ring's own dice, leave the line, its log line
//     and the open roll, and the GM keeps them, the ring's entry there or gone; the words of its category's dice stay, and
//     so do those on a ring whose name is told.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { recordRoll } from '../../src/core/rolls.ts';
import type { Db } from '../../src/core/supabase.ts';
import { latestChange, undoChange } from '../../src/core/undo.ts';
import { loadRecharging } from '../../src/modules/expedition/recharging.ts';
import { recharge as addCharges, setCharges } from '../../src/modules/inventory/charges.ts';
import type { FactId } from '../../src/modules/inventory/hiddenFacts.ts';
import { addItem, removeItem, tellItem, untellItem, type CarrierRef, type InventoryLine } from '../../src/modules/inventory/inventory.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { ITEM_FACE_KEYS } from '../../src/modules/library/itemFace.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const MIGRATION = Object.values(
  import.meta.glob<string>('../migrations/*_fix_2047_face_parts.sql', { query: '?raw', import: 'default', eager: true }),
)[0];

const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), await userOf(person), command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const RECHARGE = { amount: '5d11', every: 'day' };
/** That part's name. */
const TIMER = 'recharge';
/** The parts that come once nothing is hidden. */
const LATE = {
  blurb: 'Calls the ebb early.',
  applies: { conditionId: 'ebb-chill', save: 'poison' },
  byOption: { 'slack-rule=on': { name: 'Crown of the Slack Water' } },
  statBlockId: 'ebb-caller',
  refs: { tableId: 'ebb-table' },
  slackLore: { kin: 'ebb-kin' },
};
const PARTS = { ...LATE, recharge: RECHARGE };
/** What of them no player may read while the ring is hidden. */
const SECRET = /Slack Water|"5d11"|5d11 →|ebb[ -](early|chill|caller|table|kin|lord|reed)/; // no part of it fits in a random id
const FACE = { category: 'ring', looks: 'Thin as a reed.', weightCoin: 2, slot: 'worn' };
const RING = { name: 'Ring of the Slack Water', appearsAs: 'Thin ring', cursed: true, charges: { initial: '6' }, ...FACE, ...PARTS };

interface Table {
  world: World;
  packId: string;
  entries: Map<string, string>;
}
async function table(): Promise<Table> {
  const world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Slack Water Rules' },
      rulesSets: [
        {
          id: 'slack-rules',
          name: 'Slack rules',
          itemCategories: [
            { id: 'ring', name: 'Rings', singular: 'Ring', unidentified: true },
            { id: 'rod', name: 'Rods', singular: 'Rod' },
          ],
        },
      ],
      items: [
        { id: 'ring-01', ...RING },
        { id: 'ring-02', ...RING, gmOnly: [TIMER] },
        // Nothing but its name and its charges to hide.
        { id: 'ring-05', ...RING, name: 'Ring of the Slack Water Mark', cursed: false },
        // No charges of its own (its category has them): its recharge dice are all a roll can tell.
        { id: 'ring-07', ...RING, charges: undefined },
        { id: 'rod-01', name: 'Peat rod', category: 'rod', charges: { initial: '4' }, ...PARTS },
      ],
      patches: [
        { id: 'late-mark', name: 'Late mark', match: { kind: 'item', ids: ['ring-01'] }, change: { slackLore: { kin: 'ebb-lord' } } },
        { id: 'timer-mark', name: 'Timer mark', match: { kind: 'item', ids: ['ring-01'] }, change: { [` ${TIMER}.amount`]: '5d11' } },
        { id: 'look-mark', name: 'Look mark', match: { kind: 'item', ids: ['ring-01'] }, change: { looks: 'Thin as a straw.' } },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  const packId = await as(world.gm, importPack, { pack: read.pack });
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
  const rows = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId).eq('kind', 'item')) as { id: string; pack_entry_id: string }[];
  return { world, packId, entries: new Map(rows.map((r) => [r.pack_entry_id, r.id])) };
}
async function clear(t: Table | undefined) {
  if (!t) return;
  await t.world.admin.from('packs').delete().eq('id', t.packId);
  await tearDownWorld(t.world);
}

let t: Table;
beforeAll(async () => {
  t = await table();
}, 300_000);
afterAll(() => clear(t), 120_000);

const wren = (on: Table): CarrierRef => ({ campaignId: on.world.campaignId, actorId: on.world.wrenId, locationId: null, ownerUserId: on.world.playerA.id, archived: false });
const refOf = (on: Table, line: InventoryLine) => ({ id: line.id, carrier: wren(on) });
const add = (on: Table, id: string) =>
  as(on.world.gm, addItem, {
    carrier: wren(on),
    item: { libraryEntryId: on.entries.get(id)!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 },
    qty: 1,
    howGot: 'found',
  });
const lineRow = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0]!;
const copyOn = async (id: string) => (await lineRow(t.world.playerA, id)).item_data as Record<string, unknown>;
const logOf = async (person: Person, id: string) => JSON.stringify(must(await person.db.from('events').select('before, after').eq('target_id', id)));
const entryOf = async (on: Table, person: Person, id: string) => ((await loadCampaignEntries(asDb(person), on.world.campaignId)) ?? []).find((e) => e.packEntryId === id);
const tell = (on: Table, line: InventoryLine, fact: FactId | 'everything') => as(on.world.gm, tellItem, { line: refOf(on, line), fact });
const untell = (line: InventoryLine, fact: FactId[]) => as(t.world.gm, untellItem, { line: refOf(t, line), fact });
/** The names of the left-out parts a copy holds. */
const partsOn = (data: Record<string, unknown>) => Object.keys(PARTS).filter((key) => key in data).sort();
const ALL = Object.keys(PARTS).sort();
async function undoLatest(type: string) {
  const { gm, campaignId } = t.world;
  const eventId = await latestChange(asDb(gm), campaignId, type, gm.id, null);
  if (!eventId) throw new Error(`no ${type} line`);
  await as(gm, undoChange, { campaignId, eventId, authorUserId: gm.id });
}

describe('#2047: an unidentified item’s face holds only the parts on its list', () => {
  it('as a player, not allowed: the line, its log and the library’s face hold none of the parts left out', async () => {
    const ring = await add(t, 'ring-01');
    for (const person of [t.world.playerA, t.world.playerB]) {
      const line = await lineRow(person, ring.id);
      expect(line).toMatchObject({ identified: false, name: 'Thin ring' });
      expect(line.item_data).toEqual({ id: 'ring-01', ...FACE, charges: {} });
      expect(await logOf(person, ring.id)).not.toMatch(SECRET);
      const face = await entryOf(t, person, 'ring-01');
      expect(face).toMatchObject({ name: 'Thin ring', data: { looks: FACE.looks } });
      expect(JSON.stringify(face)).not.toMatch(SECRET);
    }
    expect((await entryOf(t, t.world.gm, 'ring-01'))?.data).toMatchObject(PARTS);
  });

  it('as a player, allowed: every part on the list reaches the face, and one that is not on it never does', async () => {
    const { world, packId } = t;
    // Each part on the list with a value of its own, so a part added to the list needs its row here.
    const listed: Record<string, unknown> = {
      id: 'ring-04', category: 'ring', weightCoin: 3, slots: 2, stack: 5, bundle: 1, container: { capacityCoin: 40 }, fixedWeightCoin: 6, weightEmpty: 7,
      weightFull: 8, unencumbering: true, treasure: true, animal: { load: 9 }, vehicle: { load: 10 }, looks: 'Thick as a reed.', material: ['reed'], slot: 'hand',
      hands: 1, wornKind: 'band', weapon: { damage: '1d3' }, armour: { ac: 1 }, armourType: 'reed', baseId: 'plain-band', weaponTags: ['Blunt'], tags: ['woven'],
      qualities: ['Supple'], usableBy: ['reed-cutter'], shareable: true, availability: { rarity: 'common' }, forSale: false, lightTypeId: 'rushlight', fuelItemId: 'tallow',
      fuel: { hours: 1 }, consumed: true, food: { meals: 1 }, fields: { Maker: 'Three reeds' }, charges: {}, truthPiece: 'reed-piece',
    };
    const answer = JSON.parse(runSql(sqlTarget(), 'select to_json(private.face_keys()) as keys')) as { keys: string[] }[] | { rows: { keys: string[] }[] };
    const [row] = Array.isArray(answer) ? answer : answer.rows;
    expect(Object.keys(listed).sort()).toEqual([...row!.keys].sort());
    expect([...ITEM_FACE_KEYS].sort(), "the app's own copy of the list").toEqual([...row!.keys].sort());
    // Inside the weapon and armour blocks a magic bonus, and one against a kind of foe, stay the GM's until they are told.
    const magic = { magicBonus: 1, bonusVs: { against: 'reeds', bonus: 2 } };
    const whole = { weapon: { damage: '1d3', ...magic }, armour: { ac: 1, ...magic } };
    const data = { ...listed, ...whole, name: 'Ring of the Reed Bed', appearsAs: 'Reed ring', reedLore: { kin: 'ebb-reed' } };
    const entry = must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'item', pack_entry_id: 'ring-04', name: data.name, data }).select('id').single());
    t.entries.set('ring-04', entry.id as string);
    const ring = await add(t, 'ring-04');
    for (const person of [world.playerA, world.playerB]) {
      expect((await lineRow(person, ring.id)).item_data).toEqual(listed);
      // The library sends the face's own words beside the list: the name it goes by.
      expect((await entryOf(t, person, 'ring-04'))?.data).toEqual({ ...listed, appearsAs: 'Reed ring' });
    }
    await tell(t, ring, 'everything');
    for (const person of [world.playerA, world.playerB]) expect((await lineRow(person, ring.id)).item_data).toMatchObject({ ...whole, reedLore: { kin: 'ebb-reed' } });
  });

  it('as a player, allowed: an identified item carries every part on its line and its entry', async () => {
    const rod = await add(t, 'rod-01');
    expect(await copyOn(rod.id)).toMatchObject(PARTS);
    expect((await entryOf(t, t.world.playerB, 'rod-01'))?.data).toMatchObject(PARTS);
  });

  it('how it recharges comes with the charges or the name; the rest waits until nothing is hidden, and goes again', async () => {
    const charged = await add(t, 'ring-01');
    await as(t.world.gm, setCharges, { line: refOf(t, charged), value: 5, hidden: true });
    await tell(t, charged, 'charges');
    expect(partsOn(await copyOn(charged.id))).toEqual([TIMER]);
    await untell(charged, ['charges']);
    expect(partsOn(await copyOn(charged.id))).toEqual([]);

    const ring = await add(t, 'ring-01');
    await tell(t, ring, 'name');
    // Its curse is still hidden, and the parts would say it.
    expect(partsOn(await copyOn(ring.id))).toEqual([TIMER]);
    await tell(t, ring, 'everything');
    expect(await copyOn(ring.id)).toMatchObject(PARTS);
    await untell(ring, ['cursed']);
    expect(partsOn(await copyOn(ring.id))).toEqual([TIMER]);
    await undoLatest('inventory.untell');
    expect(partsOn(await copyOn(ring.id))).toEqual(ALL);
    await untell(ring, ['name', 'magic', 'cursed', 'charges']);
    expect(partsOn(await copyOn(ring.id))).toEqual([]);
    for (const person of [t.world.playerA, t.world.playerB]) expect(await logOf(person, ring.id)).not.toMatch(SECRET);
  });

  it('a part the pack keeps the GM’s reaches no line, told or not', async () => {
    const ring = await add(t, 'ring-02');
    await tell(t, ring, 'everything');
    expect(partsOn(await copyOn(ring.id))).toEqual(Object.keys(LATE).sort());
  });

  it('the GM’s timed recharges find an unidentified item, and no player’s read does', async () => {
    const ring = await add(t, 'ring-01');
    const rod = await add(t, 'rod-01');
    const packs = await add(t, 'ring-02');
    const { gm, playerA, campaignId } = t.world;
    const found = await loadRecharging(asDb(gm), campaignId);
    // One the pack itself keeps the GM's was never among them.
    expect(found.find((r) => r.lineId === packs.id)).toBeUndefined();
    for (const line of [ring, rod]) expect(found.find((r) => r.lineId === line.id)).toMatchObject({ recharge: RECHARGE });
    const scene = must(await gm.db.rpc('scene_for_gm', { campaign: campaignId } as never)) as unknown as { parts: { recharging: { id: string; item_data: unknown }[] } };
    expect(scene.parts.recharging.find((r) => r.id === ring.id)?.item_data).toMatchObject({ recharge: RECHARGE });
    expect(await loadRecharging(asDb(playerA), campaignId)).toEqual([]);
  });

  it('an entry that goes leaves the parts to the GM alone; a tell of the charges brings how it recharges', async () => {
    const { world, packId } = t;
    const entry = must(
      await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'item', pack_entry_id: 'ring-03', name: RING.name, data: { id: 'ring-03', ...RING } }).select('id').single(),
    );
    t.entries.set('ring-03', entry.id as string);
    const ring = await add(t, 'ring-03');
    await as(world.gm, setCharges, { line: refOf(t, ring), value: 5, hidden: true });
    must(await world.admin.from('library_entries').delete().eq('id', entry.id).select('id'));
    expect(must(await world.gm.db.from('inventory_line_secrets').select('kept, charges').eq('id', ring.id))).toEqual([{ kept: PARTS, charges: RING.charges }]);
    expect(must(await world.playerA.db.from('inventory_line_secrets').select('id'))).toEqual([]);
    expect((await loadRecharging(asDb(world.gm), world.campaignId)).find((r) => r.lineId === ring.id)).toMatchObject({ recharge: RECHARGE });
    await tell(t, ring, 'charges');
    expect(partsOn(await copyOn(ring.id))).toEqual([TIMER]);
  });

  it('an entry that goes while a named item is still partly hidden keeps the rest for the GM, also after a tell of its charges', async () => {
    const { world, packId } = t;
    const data = { id: 'ring-06', ...RING };
    const entry = must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'item', pack_entry_id: 'ring-06', name: RING.name, data }).select('id').single());
    t.entries.set('ring-06', entry.id as string);
    const ring = await add(t, 'ring-06');
    await as(world.gm, setCharges, { line: refOf(t, ring), value: 5, hidden: true });
    await tell(t, ring, 'everything');
    await untell(ring, ['charges', 'cursed']);
    expect(partsOn(await copyOn(ring.id))).toEqual([TIMER]);
    must(await world.admin.from('library_entries').delete().eq('id', entry.id).select('id'));
    const kept = async () => must(await world.gm.db.from('inventory_line_secrets').select('kept').eq('id', ring.id));
    expect(await kept()).toEqual([{ kept: LATE }]);
    // Its curse can't be told any more, and those parts would say it.
    await tell(t, ring, 'charges');
    expect(partsOn(await copyOn(ring.id))).toEqual([TIMER]);
    expect(await kept()).toEqual([{ kept: LATE }]);
  });

  it('a recharge of an unidentified item leaves its dice off the line, also where its holder sees the count', async () => {
    const { world } = t;
    const ring = await add(t, 'ring-01');
    // As a holder's own roll left it before #1995: the count shown, the charges not told.
    runSql(sqlTarget(), `update public.inventory_lines set charges_left = 2, charges_hidden = false where id = '${ring.id}'`);
    const input = { line: refOf(t, ring), amount: 3, hidden: false, roll: '5d11 → 3' };
    expect(await as(world.gm, addCharges, input)).toBe(5);
    const line = await lineRow(world.playerA, ring.id);
    expect([line.charges_left, line.last_roll]).toEqual([5, null]);
    for (const person of [world.playerA, world.playerB]) expect(await logOf(person, ring.id)).not.toMatch(SECRET);
    // The log's Undo takes the charges off again.
    await undoLatest('inventory.recharge');
    expect((await lineRow(world.playerA, ring.id)).charges_left).toBe(2);
    // Told, the roll's words are the holder's again; hidden again, they go with the dice.
    await tell(t, ring, 'name');
    await as(world.gm, addCharges, input);
    expect((await lineRow(world.playerA, ring.id)).last_roll).toBe('5d11 → 3');
    await untell(ring, ['name', 'charges']);
    expect((await lineRow(world.playerA, ring.id)).last_roll).toBeNull();
  });

  it('the Undo of a tell waits for the Undo of a recharge by the item’s own dice since, and of no other roll', async () => {
    const { world } = t;
    // Its category's dice say nothing of the ring.
    const ring = await add(t, 'ring-07');
    await as(world.gm, setCharges, { line: refOf(t, ring), value: 2, hidden: false });
    await tell(t, ring, 'name');
    await as(world.gm, addCharges, { line: refOf(t, ring), amount: 3, hidden: false, roll: '2d4 → 3' });
    await undoLatest('inventory.tell');
    const back = await lineRow(world.playerA, ring.id);
    expect([back.last_roll, partsOn(back.item_data as Record<string, unknown>)]).toEqual(['2d4 → 3', []]);
    for (const fact of ['name', 'charges'] as const) {
      const own = await add(t, 'ring-07');
      await as(world.gm, setCharges, { line: refOf(t, own), value: 2, hidden: fact === 'charges' });
      await tell(t, own, fact);
      await as(world.gm, addCharges, { line: refOf(t, own), amount: 3, hidden: false, roll: '5d11 → 3' });
      await expect(undoLatest('inventory.tell'), fact).rejects.toThrow("That's changed since. Undo the later change first.");
      await undoLatest('inventory.recharge');
      await undoLatest('inventory.tell');
      const line = await lineRow(world.playerA, own.id);
      expect([line.last_roll, partsOn(line.item_data as Record<string, unknown>)], fact).toEqual([null, []]);
    }
  });
});

describe('#2047: a patch on a part the face leaves out is the GM’s until the part may be known', () => {
  it('no player’s library holds it before; every player’s does after, each by its own rule', async () => {
    // A world of its own: a tell on any line of the ring opens a patch to the campaign.
    const fresh = await table();
    try {
      const ring = await add(fresh, 'ring-01');
      const seen = async (person: Person) => {
        const entries = (await loadCampaignEntries(asDb(person), fresh.world.campaignId)) ?? [];
        return ['late-mark', 'timer-mark', 'look-mark'].filter((id) => entries.some((e) => e.packEntryId === id));
      };
      expect(await seen(fresh.world.gm)).toEqual(['late-mark', 'timer-mark', 'look-mark']);
      for (const person of [fresh.world.playerA, fresh.world.playerB]) expect(await seen(person)).toEqual(['look-mark']);
      await tell(fresh, ring, 'name');
      for (const person of [fresh.world.playerA, fresh.world.playerB]) expect(await seen(person)).toEqual(['timer-mark', 'look-mark']);
      await tell(fresh, ring, 'everything');
      for (const person of [fresh.world.playerA, fresh.world.playerB]) expect(await seen(person)).toEqual(['late-mark', 'timer-mark', 'look-mark']);
    } finally {
      await clear(fresh);
    }
  }, 300_000);
});

describe('#2047: the clean-up of lines made before the fix', () => {
  it('replays the block: hidden items and their log lines from then lose the parts, known ones keep them', async () => {
    expect(MIGRATION).toBeDefined();
    const cleanUp = MIGRATION!.slice(MIGRATION!.indexOf('-- The clean-up (#2047)'), MIGRATION!.indexOf('-- The clean-up ends.'));
    expect(cleanUp).toMatch(/^-- The clean-up \(#2047\)\r?\ndo \$cleanup\$/);
    const { world } = t;
    const old = await add(t, 'ring-01');
    const orphan = await add(t, 'ring-01');
    const named = await add(t, 'ring-01');
    await tell(t, named, 'name');
    // Told by name with only its charges hidden, then removed: its log lines are all that is left of it.
    const removed = await add(t, 'ring-05');
    await as(world.gm, setCharges, { line: refOf(t, removed), value: 5, hidden: true });
    await tell(t, removed, 'everything');
    await untell(removed, ['charges']);
    await as(world.gm, removeItem, { line: refOf(t, removed), qty: 1, of: 1 });
    // The same, still held, its entry gone: only its charges say that something is hidden.
    const lost = await add(t, 'ring-05');
    await as(world.gm, setCharges, { line: refOf(t, lost), value: 5, hidden: true });
    await tell(t, lost, 'everything');
    await untell(lost, ['charges']);
    // Told everything but the spark, which alone keeps no word back.
    const shut = await add(t, 'ring-05');
    await tell(t, shut, 'everything');
    await untell(shut, ['magic']);
    const known = await add(t, 'ring-01');
    await tell(t, known, 'everything');
    const rod = await add(t, 'rod-01');
    // As the app stored them before the fix: every part on each line and on every copy its log lines hold.
    const ids = [old, orphan, named, known, removed, lost, shut].map((l) => `'${l.id}'`).join(', ');
    const parts = JSON.stringify(PARTS).replaceAll("'", "''");
    runSql(
      sqlTarget(),
      `do $old$ begin
       alter table public.inventory_lines disable trigger user;
       update public.inventory_lines set item_data = item_data || '${parts}' where id in (${ids});
       update public.inventory_lines set source_entry_id = 'gone-ring', library_entry_id = null where id in ('${orphan.id}', '${lost.id}');
       alter table public.inventory_lines enable trigger user;
       update public.events set
         before = case when before ? 'item_data' then jsonb_set(before, '{item_data}', (before -> 'item_data') || '${parts}') else before end,
         after = case when after ? 'item_data' then jsonb_set(after, '{item_data}', (after -> 'item_data') || '${parts}') else after end
       where target_id in (${ids});
       -- A log line of \`old\` that holds only the column that changed.
       insert into public.events (campaign_id, actor_user_id, type, level, target_table, target_id, before, after, audience)
         select campaign_id, actor_user_id, 'inventory.change', 'verbose', target_table, target_id,
           '{"item_data": ${parts}}', '{"item_data": ${parts}}', audience
         from public.events where target_id = '${old.id}' limit 1;
       end $old$;`,
    );
    expect(await logOf(world.playerA, old.id)).toMatch(SECRET);
    const rev = () => runSql(sqlTarget(), `select seen_rev from public.campaign_rules_revs where campaign_id = '${world.campaignId}'`);
    const before = rev();
    runSql(sqlTarget(), cleanUp);
    expect(rev()).not.toEqual(before);
    for (const id of [old.id, orphan.id]) {
      expect(await copyOn(id)).toEqual({ id: 'ring-01', ...FACE, charges: {} });
      for (const person of [world.playerA, world.playerB]) expect(await logOf(person, id)).not.toMatch(SECRET);
    }
    expect(partsOn(await copyOn(named.id))).toEqual([TIMER]);
    expect(partsOn(await copyOn(known.id))).toEqual(ALL);
    expect(partsOn(await copyOn(rod.id))).toEqual(ALL);
    expect(partsOn(await copyOn(lost.id))).toEqual([TIMER]);
    expect(partsOn(await copyOn(shut.id))).toEqual(ALL);
    const kept = must(await world.gm.db.from('inventory_line_secrets').select('id, kept').in('id', [old.id, orphan.id, lost.id, shut.id])) as { id: string; kept: unknown }[];
    expect(new Map(kept.filter((k) => k.kept !== null).map((k) => [k.id, k.kept]))).toEqual(new Map<string, unknown>([[orphan.id, PARTS], [lost.id, LATE]]));
    // Each copy in the log says what its item said then: the known ring's tell goes from its face to every part.
    const told = must(await world.gm.db.from('events').select('before, after').eq('target_id', known.id).eq('type', 'inventory.tell')) as unknown as { before: { item_data: Record<string, unknown> }; after: { item_data: Record<string, unknown> } }[];
    expect(told.map((e) => [partsOn(e.before.item_data), partsOn(e.after.item_data)])).toEqual([[[], ALL]]);
    const drop = must(await world.gm.db.from('events').select('before').eq('target_id', removed.id).eq('target_table', 'inventory_lines').eq('type', 'inventory.remove')) as unknown as { before: { item_data: Record<string, unknown> } }[];
    expect(drop.map((e) => partsOn(e.before.item_data))).toEqual([[TIMER]]);
    // The GM's Undo of that tell still finds the line as the log left it, and puts its face back.
    await undoLatest('inventory.tell');
    expect(partsOn(await copyOn(known.id))).toEqual([]);
    const stored = () => runSql(sqlTarget(), `select md5(string_agg(coalesce(before::text, '') || coalesce(after::text, ''), '' order by seq)) from public.events where campaign_id = '${world.campaignId}'`);
    const once = stored();
    runSql(sqlTarget(), cleanUp);
    expect(stored()).toEqual(once);
  }, 120_000);

  it('replays the block: the words of a recharge by a hidden item’s own dice become the GM’s, on the line, its log and the roll', async () => {
    const cleanUp = MIGRATION!.slice(MIGRATION!.indexOf('-- The clean-up (#2047)'), MIGRATION!.indexOf('-- The clean-up ends.'));
    const { world } = t;
    // Hidden, its entry there or gone; hidden, by its category's dice; told by name.
    const [old, orphan, plain, named] = [await add(t, 'ring-07'), await add(t, 'ring-07'), await add(t, 'ring-07'), await add(t, 'ring-07')];
    await tell(t, named, 'name');
    const rolls = { [old.id]: ['5d11', 13], [orphan.id]: ['5d11', 14], [plain.id]: ['2d4', 5], [named.id]: ['5d11', 16] } as const;
    const words = Object.fromEntries(Object.entries(rolls).map(([id, [dice, sum]]) => [id, `${dice} → ${sum}`]));
    for (const [expression, result] of Object.values(rolls)) {
      await as(world.gm, recordRoll, { campaignId: world.campaignId, expression, result, purpose: 'charges', gmOnly: false });
    }
    // As the app stored a recharge before the fix: its words on the line and in the log, for all.
    runSql(
      sqlTarget(),
      `do $old$ begin
       alter table public.inventory_lines disable trigger user;
       ${Object.entries(words).map(([id, roll]) => `update public.inventory_lines set charges_left = 5, last_roll = '${roll}' where id = '${id}';`).join('\n')}
       update public.inventory_lines set item_data = item_data || '${JSON.stringify({ recharge: RECHARGE })}' where id = '${orphan.id}';
       update public.inventory_lines set source_entry_id = 'gone-ring', library_entry_id = null where id = '${orphan.id}';
       alter table public.inventory_lines enable trigger user;
       insert into public.events (campaign_id, actor_user_id, type, level, target_table, target_id, before, after, audience)
         select e.campaign_id, e.actor_user_id, 'inventory.recharge', 'verbose', e.target_table, e.target_id,
           '{"charges_left": 2, "last_roll": null}', jsonb_build_object('charges_left', 5, 'last_roll', l.last_roll), e.audience
         from public.inventory_lines l
         cross join lateral (select * from public.events x where x.target_id = l.id and x.target_table = 'inventory_lines' order by x.seq desc limit 1) e
         where l.id in (${Object.keys(rolls).map((id) => `'${id}'`).join(', ')});
       end $old$;`,
    );
    expect(await logOf(world.playerB, old.id)).toMatch(SECRET);
    for (const time of ['once', 'twice']) {
      runSql(sqlTarget(), cleanUp);
      const shown = await Promise.all(Object.keys(rolls).map(async (id) => [id, (await lineRow(world.playerA, id)).last_roll]));
      expect(Object.fromEntries(shown), time).toEqual({ [old.id]: null, [orphan.id]: null, [plain.id]: words[plain.id], [named.id]: words[named.id] });
      for (const id of [old.id, orphan.id]) expect(await logOf(world.playerB, id), time).not.toMatch(SECRET);
      for (const id of [plain.id, named.id]) expect(await logOf(world.playerB, id), time).toContain(words[id]);
      const kept = must(await world.gm.db.from('inventory_line_secrets').select('id, last_roll').in('id', Object.keys(rolls))) as { id: string; last_roll: string | null }[];
      expect(Object.fromEntries(kept.filter((k) => k.last_roll !== null).map((k) => [k.id, k.last_roll])), time).toEqual({ [old.id]: words[old.id], [orphan.id]: words[orphan.id] });
      const open = must(await world.playerB.db.from('rolls').select('expression, result').eq('campaign_id', world.campaignId).eq('purpose', 'charges')) as { expression: string; result: number }[];
      expect(open.map((r) => `${r.expression} → ${r.result}`).filter((w) => Object.values(words).includes(w)).sort(), time).toEqual([words[plain.id], words[named.id]].sort());
    }
  }, 120_000);
});
