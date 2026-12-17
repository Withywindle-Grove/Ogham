// MG-1 (#1031; spec docs/specs/pack-tab-make-give-reveal.md, Testing Decisions, seam D; B3, B4; pt-1, pt-46, pk-2;
// hard rules 4 and 5): Divide the stash in one step, and the GM hides a told fact again. Tests on what the database
// does and sends, never on what a screen draws. TEST project only; invented names (Wenna's party: Wren, Ash and Pell;
// a silver candlestick, a green glass vial, a mill bell, a sack; the Ring of the still pool, a plain silver ring).
//
// Purposes, each a test below:
//   Divide 1: a player divides the stash among three: each coin divided by three, rounded down, the rest left in the
//     stash, no coin changed into another; the candlestick to Wren, the vial to Ash, the bell left in the stash; every
//     line of it under one request, of one type (one action).
//   Divide 2: the divider's Undo from the log puts all of it back as it was (purses and things), and not twice; the
//     GM's Undo of another division does the same.
//   Divide 3, all or nothing: a division refused part-way (a thing taken out of the stash since the sheet was read, or
//     the stash's coin changed since) changes nothing at all.
//   Divide 4, as a stranger, not allowed: an outsider can't divide; a player can't name an archived character, a
//     character of another campaign, or the same character twice, nor give a thing to someone who doesn't share.
//   Divide 5: the Undo is refused once a share was spent since, and nothing moves.
//   Divide 6: a sack with something in it goes to one, the thing taken out of it to another; the Undo puts both back,
//     the thing in the sack again.
//   Divide 7: the same request sent again changes nothing twice.
//   Hide 1: after the GM hides a told curse, the player's read of the line holds no curse, and their read of the log
//     holds neither the tell's line nor the hide's; the GM reads both; "That it's magic" stays told.
//   Hide 2: the GM's Undo of the hide, from the log, tells it again: the line holds the curse, and the tell's line is
//     the player's again.
//   Hide 3: hiding the true name puts the face back (its name, unidentified), the spark ("magic") still told; its Undo
//     brings back exactly the true name.
//   Hide 4: hiding "everything" after "Tell them everything" hides every fact: the line is its face again, words,
//     source, powers and charges alike (charges hidden again, the uses counted on).
//   Hide 4b (B5, MG-1b #1061): shutting "That it's magic" with everything told shuts only the spark: the player's copy
//     keeps the true name, the curse, the power and the words, and no read of the player's holds the spark (the tell's
//     line holds it, and is the GM's while the hide stands); its Undo brings back exactly the spark.
//   Hide 4c (B6, MG-1c #1066): with the spark shut and the true name told, the spark counts as hidden, so its eye tells
//     "That it's magic" again: the player's row holds it again, the words untouched; a second tell changes nothing; the
//     GM's Undo of that tell takes off exactly the spark, and no read of the player's holds it.
//   Hide 4d (B6): with the spark shut and the true name told, telling another fact (the curse) brings the spark back too
//     (pick 6); its Undo takes off exactly those two, and no read of the player's holds either.
//   Hide 4e (B6): an item never hidden (identified from the start) has no spark to tell, even with a fact told on it.
//   Hide 4f (#1066 fix-forward, RC-10a with MG-1c): on an unidentified whistle with two abilities, both told, hiding
//     "ability:0" takes that one ability, and only it, off the holder's line, and no read of the player's holds its words;
//     the GM's Undo of the hide tells it again.
//   Hide 4g: after "Tell them everything" on the whistle, hiding "everything" leaves no ability on the line, and every
//     ability is a hidden fact again (a tell of both tells them, and the spark with them).
//   Hide 4h (both rules in one body): with the true name told, the spark shut and one ability untold, the facts still
//     hidden are "magic" then "ability:0", in that order ("Tell them everything" tells them in that order).
//   Hide 5: only the GM hides; a player is refused, even on their own item; a fact not told changes nothing.
//   Hide 6: a part split off before the hide keeps what was told (the hide is on one line); the line hidden loses it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { setCharges, useCharge } from '../../src/modules/inventory/charges.ts';
import { addItem, moveItem, tellItem, untellItem, type CarrierRef, type InventoryLine } from '../../src/modules/inventory/inventory.ts';
import { spendCoin, type Coins } from '../../src/modules/inventory/purse.ts';
import { divideStash, type DivideInput } from '../../src/modules/inventory/stashDivide.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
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

let stashId = '';
let pellId = '';
let packId = '';
let entries: Record<string, string> = {};
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const ash = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.ashId, locationId: null, ownerUserId: world.playerB.id, archived: false });
const stash = (): CarrierRef => ({ campaignId: world.campaignId, actorId: null, locationId: stashId, ownerUserId: null, archived: false });
const refOf = (line: { id: string; version?: number }, carrier: CarrierRef) => ({ id: line.id, carrier });

const coinsOf = async (actorId: string) => must(await world.admin.from('purses').select('coins').eq('actor_id', actorId).single()).coins as Coins;
const stashCoins = async () => must(await world.admin.from('purses').select('coins').eq('location_id', stashId).single()).coins as Coins;
const setCoins = async (where: { actor?: string; stash?: true }, coins: Coins) => {
  const q = world.admin.from('purses').update({ coins });
  must(await (where.stash ? q.eq('location_id', stashId) : q.eq('actor_id', where.actor!)).select('id'));
};
/** Where a line is now: its character or place, and the container it sits in. */
const placeOf = async (lineId: string) =>
  must(await world.admin.from('inventory_lines').select('actor_id, location_id, container_line_id').eq('id', lineId).single()) as {
    actor_id: string | null;
    location_id: string | null;
    container_line_id: string | null;
  };
const lineRow = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0];
const eventsOf = async (person: Person, filter: { request?: string; target?: string }) => {
  const q = person.db.from('events').select('id, type, request_id, target_table, target_id, before, after, reverts_event_id').eq('campaign_id', world.campaignId);
  return must(await (filter.request ? q.eq('request_id', filter.request) : q.eq('target_id', filter.target!)).order('seq')) as {
    id: string; type: string; request_id: string | null; target_table: string; target_id: string; before: unknown; after: unknown; reverts_event_id: string | null;
  }[];
};

/** A thing the GM puts in the Party stash (a one-off, so it counts at once). */
const stashThing = async (name: string) =>
  ok(as(world.gm, addItem, { carrier: stash(), item: { libraryEntryId: null, name, category: 'gear', weightCoin: 10, slots: null, stack: 1 }, qty: 1, howGot: 'found' }));
const pack = async (key: string, carrier: CarrierRef = wren(), qty = 1) =>
  ok(as(world.gm, addItem, { carrier, item: { libraryEntryId: entries[key]!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty, howGot: 'found' }));

const division = (sharers: string[], things: DivideInput['things'], seenCoins: Coins): DivideInput => ({
  stash: { campaignId: world.campaignId, actorId: null, locationId: stashId, ownerUserId: null, archived: false },
  sharers,
  things,
  seenCoins,
});
/** The division's newest line on the row the command answered (the stash's purse when coin moved), with its request id. */
const divideRequestOf = async (answered: { id: string } | null) => {
  const lines = must(
    await world.admin.from('events').select('id, request_id').eq('target_id', answered!.id).eq('type', 'stash.divide').order('seq', { ascending: false }).limit(1),
  ) as { id: string; request_id: string }[];
  return lines[0]!;
};

const RING_TRUTH = /Ring of the still pool|Water stills around it|Mill notes|Calm water|"cursed"/;
const WHEEL = { name: 'Turn the wheel', note: 'The mill wheel turns by itself for a turn.', uses: { count: 1, per: 'day' } };
const HUSH = { name: 'Hush the race', note: 'The mill race runs silent until dawn.', uses: { count: 2, per: 'day' } };
const WHEEL_WORDS = /Turn the wheel|turns by itself/;
const WHISTLE_TRUTH = /Whistle of the mill race|Turn the wheel|turns by itself|Hush the race|runs silent/;

beforeAll(async () => {
  world = await buildWorld();
  stashId = must(await world.admin.from('locations').select('id').eq('campaign_id', world.campaignId).eq('kind', 'stash').single()).id as string;
  // Pell: a third character of Player B's, approved, so three share.
  pellId = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Pell', owner_type: 'user', owner_user_id: world.playerB.id, approval: 'approved', status: 'active' })
      .select('id')
      .single(),
  ).id as string;
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Mill Pond Arms' },
      rulesSets: [
        {
          id: 'mill-rules',
          name: 'Mill rules',
          itemCategories: [
            { id: 'ring', name: 'Rings', singular: 'Ring', unidentified: true },
            { id: 'magic-arrows', name: 'Magic arrows', unidentified: true },
            { id: 'lamp', name: 'Lamps', singular: 'Lamp' },
          ],
        },
      ],
      items: [
        {
          id: 'still-ring',
          name: 'Ring of the still pool',
          category: 'ring',
          slot: 'worn',
          appearsAs: 'Plain silver ring',
          description: 'Water stills around it.',
          source: 'Mill notes, p. 3',
          cursed: true,
          properties: [{ name: 'Calm water' }],
          gmOnly: ['cursed'],
        },
        { id: 'pond-arrows', name: 'Pond arrows', category: 'magic-arrows', stack: 20, appearsAs: 'Arrows', weapon: { magicBonus: 1 } },
        // Never hidden: its category doesn't start unidentified, so it is known by name from the start.
        { id: 'weir-lamp', name: 'Weir lamp', category: 'lamp', bonus: '+1 against the cold', gmOnly: ['bonus'] },
        // Two abilities with uses (RC-10a), each a fact of its own.
        { id: 'race-whistle', name: 'Whistle of the mill race', category: 'ring', appearsAs: 'Bone whistle', abilities: [WHEEL, HUSH] },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await ok(as(world.gm, importPack, { pack: read.pack }));
  await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId }));
  const rows = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId));
  entries = Object.fromEntries(rows.map((r) => [r.pack_entry_id as string, r.id as string]));
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('Divide the stash (pt-1, pt-46, B4)', () => {
  it('a player divides the coin by three, the rest left in the stash, and gives each thing to one; one action', async () => {
    await setCoins({ stash: true }, { heron: 412, bit: 30 });
    for (const id of [world.wrenId, world.ashId, pellId]) await setCoins({ actor: id }, {});
    const [candlestick, vial, bell] = [await stashThing('Silver candlestick'), await stashThing('Green glass vial'), await stashThing('Mill bell')];
    const purse = await ok(
      as(world.playerA, divideStash, division([world.wrenId, world.ashId, pellId], [{ lineId: candlestick.id, to: world.wrenId }, { lineId: vial.id, to: world.ashId }], { heron: 412, bit: 30 })),
    );
    expect(await stashCoins()).toEqual({ heron: 1 });
    for (const id of [world.wrenId, world.ashId, pellId]) expect(await coinsOf(id)).toEqual({ heron: 137, bit: 10 });
    expect(await placeOf(candlestick.id)).toEqual({ actor_id: world.wrenId, location_id: null, container_line_id: null });
    expect(await placeOf(vial.id)).toEqual({ actor_id: world.ashId, location_id: null, container_line_id: null });
    expect(await placeOf(bell.id)).toEqual({ actor_id: null, location_id: stashId, container_line_id: null });
    // One action: four purse lines and two line moves, all under one request id and of one type.
    const { request_id } = await divideRequestOf(purse!);
    const lines = await eventsOf(world.gm, { request: request_id });
    expect(lines.map((l) => l.type)).toEqual(Array(6).fill('stash.divide'));
    expect(lines.filter((l) => l.target_table === 'purses')).toHaveLength(4);
    expect(lines.filter((l) => l.target_table === 'inventory_lines').map((l) => l.target_id).sort()).toEqual([candlestick.id, vial.id].sort());
  });

  it("the divider's Undo from the log puts all of it back, once; the GM's Undo of another division too", async () => {
    await setCoins({ stash: true }, { heron: 10 });
    for (const id of [world.wrenId, world.ashId]) await setCoins({ actor: id }, { bit: 2 });
    const candlestick = await stashThing('Silver candlestick');
    const purse = await ok(as(world.playerA, divideStash, division([world.wrenId, world.ashId], [{ lineId: candlestick.id, to: world.ashId }], { heron: 10 })));
    const picked = await divideRequestOf(purse!);
    await ok(as(world.playerA, undoChange, { campaignId: world.campaignId, eventId: picked.id, authorUserId: world.playerA.id }));
    expect([await stashCoins(), await coinsOf(world.wrenId), await coinsOf(world.ashId)]).toEqual([{ heron: 10 }, { bit: 2 }, { bit: 2 }]);
    expect(await placeOf(candlestick.id)).toEqual({ actor_id: null, location_id: stashId, container_line_id: null });
    expect(await as(world.playerA, undoChange, { campaignId: world.campaignId, eventId: picked.id, authorUserId: world.playerA.id })).toMatchObject({ ok: false });
    // Someone else's division is not a player's to undo.
    const again = await ok(as(world.playerA, divideStash, division([world.wrenId, world.ashId], [], { heron: 10 })));
    const second = await divideRequestOf(again!);
    expect(await as(world.playerB, undoChange, { campaignId: world.campaignId, eventId: second.id, authorUserId: world.playerA.id })).toMatchObject({ ok: false });
    await ok(as(world.gm, undoChange, { campaignId: world.campaignId, eventId: second.id, authorUserId: world.playerA.id }));
    expect([await stashCoins(), await coinsOf(world.wrenId), await coinsOf(world.ashId)]).toEqual([{ heron: 10 }, { bit: 2 }, { bit: 2 }]);
  });

  it('a division refused part-way changes nothing at all: a thing gone from the stash, or its coin changed since', async () => {
    await setCoins({ stash: true }, { heron: 12 });
    for (const id of [world.wrenId, world.ashId]) await setCoins({ actor: id }, {});
    const [candlestick, vial] = [await stashThing('Silver candlestick'), await stashThing('Green glass vial')];
    // Ash takes the vial out of the stash after the sheet was read.
    await ok(as(world.playerB, moveItem, { line: refOf(vial, stash()), to: ash(), qty: 1, of: 1 }));
    const gone = await as(world.playerA, divideStash, division([world.wrenId, world.ashId], [{ lineId: candlestick.id, to: world.wrenId }, { lineId: vial.id, to: world.wrenId }], { heron: 12 }));
    expect(gone).toMatchObject({ ok: false });
    const stale = await as(world.playerA, divideStash, division([world.wrenId, world.ashId], [{ lineId: candlestick.id, to: world.wrenId }], { heron: 11 }));
    expect(stale).toMatchObject({ ok: false });
    expect([await stashCoins(), await coinsOf(world.wrenId), await coinsOf(world.ashId)]).toEqual([{ heron: 12 }, {}, {}]);
    expect(await placeOf(candlestick.id)).toEqual({ actor_id: null, location_id: stashId, container_line_id: null });
    expect(await placeOf(vial.id)).toMatchObject({ actor_id: world.ashId });
  });

  it("as a stranger, not allowed: an outsider can't divide; nor can a player name the wrong people", async () => {
    await setCoins({ stash: true }, { heron: 12 });
    for (const id of [world.wrenId, world.ashId]) await setCoins({ actor: id }, {});
    const candlestick = await stashThing('Silver candlestick');
    const outsider = await world.outsider.db.rpc('divide_stash', { campaign: world.campaignId, stash: stashId, sharers: [world.wrenId, world.ashId], things: [], seen_coins: null });
    expect(outsider.error?.code).toBe('42501');
    const archived = must(
      await world.admin.from('actors').insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Orrin', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'archived' }).select('id').single(),
    ).id as string;
    const elsewhere = must(
      await world.admin.from('actors').insert({ campaign_id: world.otherCampaignId, kind: 'pc', name: 'Tamsin', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active' }).select('id').single(),
    ).id as string;
    for (const input of [
      division([world.wrenId, archived], [], { heron: 12 }),
      division([world.wrenId, elsewhere], [], { heron: 12 }),
      division([world.wrenId, world.wrenId], [], { heron: 12 }),
      division([world.wrenId], [{ lineId: candlestick.id, to: world.ashId }], { heron: 12 }),
    ]) {
      expect(await as(world.playerA, divideStash, input)).toMatchObject({ ok: false });
    }
    expect([await stashCoins(), await coinsOf(world.wrenId), await coinsOf(world.ashId)]).toEqual([{ heron: 12 }, {}, {}]);
    expect(await placeOf(candlestick.id)).toMatchObject({ location_id: stashId });
  });

  it('the Undo is refused once a share was spent since, and nothing moves', async () => {
    await setCoins({ stash: true }, { heron: 10 });
    for (const id of [world.wrenId, world.ashId]) await setCoins({ actor: id }, {});
    const purse = await ok(as(world.playerA, divideStash, division([world.wrenId, world.ashId], [], { heron: 10 })));
    const ashPurse = { campaignId: world.campaignId, actorId: world.ashId, locationId: null, ownerUserId: world.playerB.id, archived: false };
    await ok(as(world.playerB, spendCoin, { from: ashPurse, coins: { heron: 1 }, whatFor: 'Eel pie' }));
    const picked = await divideRequestOf(purse!);
    expect(await as(world.playerA, undoChange, { campaignId: world.campaignId, eventId: picked.id, authorUserId: world.playerA.id })).toMatchObject({ ok: false });
    expect([await stashCoins(), await coinsOf(world.wrenId), await coinsOf(world.ashId)]).toEqual([{}, { heron: 5 }, { heron: 4 }]);
  });

  it('a sack to one, the thing taken out of it to another: the Undo puts both back, the thing in the sack again', async () => {
    await setCoins({ stash: true }, {});
    const [sack, vial, bell] = [await stashThing('Sack'), await stashThing('Green glass vial'), await stashThing('Mill bell')];
    must(await world.admin.from('inventory_lines').update({ container_line_id: sack.id }).in('id', [vial.id, bell.id]).select('id'));
    const purse = await ok(as(world.playerA, divideStash, division([world.wrenId, world.ashId], [{ lineId: sack.id, to: world.wrenId }, { lineId: vial.id, to: world.ashId }], {})));
    expect(await placeOf(sack.id)).toEqual({ actor_id: world.wrenId, location_id: null, container_line_id: null });
    expect(await placeOf(bell.id)).toEqual({ actor_id: world.wrenId, location_id: null, container_line_id: sack.id });
    expect(await placeOf(vial.id)).toEqual({ actor_id: world.ashId, location_id: null, container_line_id: null });
    // No coin moved: the command answers the first thing given, whose line holds the division's event (the toast's Undo).
    expect(purse).toEqual({ table: 'inventory_lines', id: sack.id });
    const moved = await divideRequestOf(purse);
    await ok(as(world.playerA, undoChange, { campaignId: world.campaignId, eventId: moved.id, authorUserId: world.playerA.id }));
    expect(await placeOf(sack.id)).toEqual({ actor_id: null, location_id: stashId, container_line_id: null });
    expect(await placeOf(bell.id)).toEqual({ actor_id: null, location_id: stashId, container_line_id: sack.id });
    expect(await placeOf(vial.id)).toEqual({ actor_id: null, location_id: stashId, container_line_id: sack.id });
  });

  it("a division of things only: the divider undoes it from the line that went to another player's character", async () => {
    await setCoins({ stash: true }, { heron: 1 });
    const vial = await stashThing('Green glass vial');
    await ok(as(world.playerA, divideStash, division([world.wrenId, world.ashId], [{ lineId: vial.id, to: world.ashId }], { heron: 1 })));
    const onAsh = must(await world.admin.from('events').select('id').eq('target_id', vial.id).eq('type', 'stash.divide')) as { id: string }[];
    await ok(as(world.playerA, undoChange, { campaignId: world.campaignId, eventId: onAsh[0]!.id, authorUserId: world.playerA.id }));
    expect(await placeOf(vial.id)).toEqual({ actor_id: null, location_id: stashId, container_line_id: null });
    expect(await stashCoins()).toEqual({ heron: 1 });
  });

  it('the Undo is refused, and nothing moves, once a receiver has taken the thing in hand or put it in a bag', async () => {
    await setCoins({ stash: true }, {});
    const [candlestick, vial] = [await stashThing('Silver candlestick'), await stashThing('Green glass vial')];
    const bag = await ok(as(world.gm, addItem, { carrier: ash(), item: { libraryEntryId: null, name: 'Sack', category: 'gear', weightCoin: 5, slots: null, stack: 1 }, qty: 1, howGot: 'found' }));
    await ok(as(world.playerA, divideStash, division([world.wrenId, world.ashId], [{ lineId: candlestick.id, to: world.ashId }], {})));
    await ok(as(world.playerA, divideStash, division([world.wrenId, world.ashId], [{ lineId: vial.id, to: world.ashId }], {})));
    must(await world.admin.from('inventory_lines').update({ equipped: true }).eq('id', candlestick.id).select('id'));
    must(await world.admin.from('inventory_lines').update({ container_line_id: bag.id }).eq('id', vial.id).select('id'));
    for (const thing of [candlestick, vial]) {
      const line = must(await world.admin.from('events').select('id').eq('target_id', thing.id).eq('type', 'stash.divide')) as { id: string }[];
      const undone = await as(world.playerA, undoChange, { campaignId: world.campaignId, eventId: line[0]!.id, authorUserId: world.playerA.id });
      expect(undone).toMatchObject({ ok: false, message: "That's changed since. Undo the later change first." });
    }
    expect(await placeOf(candlestick.id)).toEqual({ actor_id: world.ashId, location_id: null, container_line_id: null });
    expect(await placeOf(vial.id)).toEqual({ actor_id: world.ashId, location_id: null, container_line_id: bag.id });
  });

  it('the same request sent again changes nothing twice', async () => {
    await setCoins({ stash: true }, { heron: 9 });
    for (const id of [world.wrenId, world.ashId, pellId]) await setCoins({ actor: id }, {});
    const requestId = crypto.randomUUID();
    for (let i = 0; i < 2; i += 1) {
      // The same coin as the sheet showed both times: the repeat is found before the stash's coin is checked.
      const db = taggedDb(asDb(world.playerA), { type: 'stash.divide', level: 'simple', requestId }) as unknown as typeof world.playerA.db;
      const sent = await db.rpc('divide_stash', { campaign: world.campaignId, stash: stashId, sharers: [world.wrenId, world.ashId, pellId], things: [], seen_coins: { heron: 9 } });
      expect(sent.error).toBeNull();
    }
    expect([await stashCoins(), await coinsOf(world.wrenId), await coinsOf(world.ashId), await coinsOf(pellId)]).toEqual([{}, { heron: 3 }, { heron: 3 }, { heron: 3 }]);
  });
});

describe('Hide a told fact again (B3; hard rule 5)', () => {
  /** What a player can read of a line: the row, and every log line on it. */
  const playerSees = async (person: Person, lineId: string) => JSON.stringify({ line: await lineRow(person, lineId), log: await eventsOf(person, { target: lineId }) });

  it("after the GM hides a told curse, no read of the player's holds it; the GM reads both lines; magic stays told", async () => {
    const ring = await pack('still-ring');
    await ok(as(world.gm, tellItem, { line: refOf(ring, wren()), fact: 'cursed' }));
    expect(await lineRow(world.playerA, ring.id)).toMatchObject({ item_data: { cursed: true } });
    // Before the hide, the tell's line is the player's (k22-9): the hide is what takes it away.
    expect((await eventsOf(world.playerA, { target: ring.id })).map((e) => e.type)).toContain('inventory.tell');
    const hidden = await ok(as(world.gm, untellItem, { line: refOf(ring, wren()), fact: 'cursed' }));
    expect(hidden.revealedFields).toEqual(['magic']);
    const row = await lineRow(world.playerA, ring.id);
    expect(row.item_data).not.toHaveProperty('cursed');
    expect(row.revealed_fields).toEqual(['magic']);
    for (const person of [world.playerA, world.playerB]) {
      expect(await playerSees(person, ring.id)).not.toMatch(/"cursed"/);
      const types = (await eventsOf(person, { target: ring.id })).map((e) => e.type);
      expect(types).not.toContain('inventory.tell');
      expect(types).not.toContain('inventory.untell');
    }
    const gmTypes = (await eventsOf(world.gm, { target: ring.id })).map((e) => e.type);
    expect(gmTypes).toEqual(expect.arrayContaining(['inventory.tell', 'inventory.untell']));
  });

  it("the GM's Undo of the hide, from the log, tells it again, and the tell's line is the player's again", async () => {
    const ring = await pack('still-ring');
    await ok(as(world.gm, tellItem, { line: refOf(ring, wren()), fact: 'cursed' }));
    await ok(as(world.gm, untellItem, { line: refOf(ring, wren()), fact: 'cursed' }));
    const hide = (await eventsOf(world.gm, { target: ring.id })).find((e) => e.type === 'inventory.untell')!;
    await ok(as(world.gm, undoChange, { campaignId: world.campaignId, eventId: hide.id, authorUserId: world.gm.id }));
    expect(await lineRow(world.playerA, ring.id)).toMatchObject({ item_data: { cursed: true } });
    expect((await eventsOf(world.playerA, { target: ring.id })).map((e) => e.type)).toContain('inventory.tell');
  });

  it('hiding the true name puts the face back, the spark still told', async () => {
    const ring = await pack('still-ring');
    await ok(as(world.gm, tellItem, { line: refOf(ring, wren()), fact: 'name' }));
    expect(await lineRow(world.playerA, ring.id)).toMatchObject({ name: 'Ring of the still pool', identified: true });
    const told = await lineRow(world.gm, ring.id);
    await ok(as(world.gm, untellItem, { line: refOf(ring, wren()), fact: 'name' }));
    expect(await lineRow(world.playerA, ring.id)).toMatchObject({ name: 'Plain silver ring', identified: false, revealed_fields: ['magic'] });
    expect(await playerSees(world.playerA, ring.id)).not.toMatch(/Ring of the still pool/);
    const hide = (await eventsOf(world.gm, { target: ring.id })).find((e) => e.type === 'inventory.untell')!;
    await ok(as(world.gm, undoChange, { campaignId: world.campaignId, eventId: hide.id, authorUserId: world.gm.id }));
    expect(await lineRow(world.gm, ring.id)).toMatchObject({ name: told.name, identified: true, revealed_fields: told.revealed_fields, item_data: told.item_data });
  });

  it('shutting "That it\'s magic" with everything told shuts only the spark; the true name and the rest stay told; Undo brings back the spark', async () => {
    const ring = await pack('still-ring');
    await ok(as(world.gm, tellItem, { line: refOf(ring, wren()), fact: 'everything' }));
    const told = await lineRow(world.gm, ring.id);
    expect(told.revealed_fields).toContain('magic');
    const hidden = await ok(as(world.gm, untellItem, { line: refOf(ring, wren()), fact: 'magic' }));
    expect(hidden).toMatchObject({ name: 'Ring of the still pool', identified: true });
    // As the player (hard rule 5): the spark is gone from the row and from every log line they read; the rest stays.
    const row = await lineRow(world.playerA, ring.id);
    expect(row).toMatchObject({ name: 'Ring of the still pool', identified: true, item_data: told.item_data });
    expect(row.item_data).toMatchObject({ cursed: true, description: 'Water stills around it.', properties: [{ name: 'Calm water' }] });
    expect([...(row.revealed_fields as string[])].sort()).toEqual((told.revealed_fields as string[]).filter((f) => f !== 'magic').sort());
    expect(await playerSees(world.playerA, ring.id)).not.toMatch(/"magic"/);
    const types = (await eventsOf(world.playerA, { target: ring.id })).map((e) => e.type);
    expect(types).not.toContain('inventory.tell');
    expect(types).not.toContain('inventory.untell');
    // The GM's Undo of the hide brings back exactly the spark.
    const hide = (await eventsOf(world.gm, { target: ring.id })).find((e) => e.type === 'inventory.untell')!;
    await ok(as(world.gm, undoChange, { campaignId: world.campaignId, eventId: hide.id, authorUserId: world.gm.id }));
    expect(await lineRow(world.gm, ring.id)).toMatchObject({ name: told.name, identified: true, revealed_fields: told.revealed_fields, item_data: told.item_data });
  });

  /** The GM's newest log line of a type on a line. */
  const newestOf = async (lineId: string, type: string) => (await eventsOf(world.gm, { target: lineId })).filter((e) => e.type === type).at(-1)!;

  it("with the spark shut and the true name told, the spark's eye tells it again; a second tell changes nothing; Undo takes off exactly the spark", async () => {
    const ring = await pack('still-ring');
    await ok(as(world.gm, tellItem, { line: refOf(ring, wren()), fact: 'everything' }));
    await ok(as(world.gm, untellItem, { line: refOf(ring, wren()), fact: 'magic' }));
    const shut = await lineRow(world.gm, ring.id);
    expect(shut.revealed_fields).not.toContain('magic');
    // The spark counts as hidden while it is shut: the eye's tell (the built inventory.tell) shows it again.
    await ok(as(world.gm, tellItem, { line: refOf(ring, wren()), fact: 'magic' }));
    const row = await lineRow(world.playerA, ring.id);
    expect([...(row.revealed_fields as string[])].sort()).toEqual([...(shut.revealed_fields as string[]), 'magic'].sort());
    expect(row).toMatchObject({ name: 'Ring of the still pool', identified: true, item_data: shut.item_data });
    const again = await world.gm.db.rpc('tell_item', { line: ring.id, facts: ['magic'] });
    expect([again.error, again.data]).toEqual([null, 0]);
    // The GM's Undo of the eye's tell takes off exactly the spark.
    const tell = await newestOf(ring.id, 'inventory.tell');
    await ok(as(world.gm, undoChange, { campaignId: world.campaignId, eventId: tell.id, authorUserId: world.gm.id }));
    expect(await lineRow(world.gm, ring.id)).toMatchObject({ name: shut.name, identified: true, revealed_fields: shut.revealed_fields, item_data: shut.item_data });
    expect(await playerSees(world.playerA, ring.id)).not.toMatch(/"magic"/);
  });

  it('with the spark shut and the true name told, telling the curse brings the spark back too; Undo takes off exactly those two', async () => {
    const ring = await pack('still-ring');
    await ok(as(world.gm, tellItem, { line: refOf(ring, wren()), fact: 'name' }));
    await ok(as(world.gm, untellItem, { line: refOf(ring, wren()), fact: 'magic' }));
    const shut = await lineRow(world.gm, ring.id);
    expect(shut).toMatchObject({ name: 'Ring of the still pool', identified: true, revealed_fields: ['name'] });
    await ok(as(world.gm, tellItem, { line: refOf(ring, wren()), fact: 'cursed' }));
    const row = await lineRow(world.playerA, ring.id);
    expect([...(row.revealed_fields as string[])].sort()).toEqual(['cursed', 'magic', 'name']);
    expect(row.item_data).toMatchObject({ cursed: true });
    const tell = await newestOf(ring.id, 'inventory.tell');
    await ok(as(world.gm, undoChange, { campaignId: world.campaignId, eventId: tell.id, authorUserId: world.gm.id }));
    expect(await lineRow(world.gm, ring.id)).toMatchObject({ name: shut.name, identified: true, revealed_fields: ['name'], item_data: shut.item_data });
    const seen = await playerSees(world.playerA, ring.id);
    expect(seen).not.toMatch(/"magic"/);
    expect(seen).not.toMatch(/"cursed"/);
  });

  it('an item never hidden has no spark to tell, even with a fact told on it', async () => {
    const lamp = await pack('weir-lamp');
    expect(await lineRow(world.gm, lamp.id)).toMatchObject({ name: 'Weir lamp', identified: true, revealed_fields: [] });
    await ok(as(world.gm, tellItem, { line: refOf(lamp, wren()), fact: 'bonus' }));
    expect(await lineRow(world.gm, lamp.id)).toMatchObject({ revealed_fields: ['bonus'], item_data: { bonus: '+1 against the cold' } });
    const spark = await world.gm.db.rpc('tell_item', { line: lamp.id, facts: ['magic'] });
    expect([spark.error, spark.data]).toEqual([null, 0]);
    expect((await lineRow(world.gm, lamp.id)).revealed_fields).toEqual(['bonus']);
  });

  it.fails("hiding one told ability takes that one alone off the line, and no read of the player's holds it; Undo tells it again", async () => {
    const whistle = await pack('race-whistle');
    await ok(as(world.gm, tellItem, { line: refOf(whistle, wren()), fact: ['ability:0', 'ability:1'] }));
    const told = await lineRow(world.gm, whistle.id);
    expect(told).toMatchObject({ identified: false, revealed_fields: ['magic', 'ability:0', 'ability:1'], item_data: { abilities: [WHEEL, HUSH] } });
    const hidden = await ok(as(world.gm, untellItem, { line: refOf(whistle, wren()), fact: 'ability:0' }));
    expect(hidden.revealedFields).toEqual(['magic', 'ability:1']);
    const row = await lineRow(world.playerA, whistle.id);
    expect((row.item_data as { abilities?: unknown }).abilities).toEqual([HUSH]);
    expect(await playerSees(world.playerA, whistle.id)).not.toMatch(WHEEL_WORDS);
    // The GM's Undo of the hide tells it again: the line as it was told.
    const hide = await newestOf(whistle.id, 'inventory.untell');
    await ok(as(world.gm, undoChange, { campaignId: world.campaignId, eventId: hide.id, authorUserId: world.gm.id }));
    expect(await lineRow(world.gm, whistle.id)).toMatchObject({ revealed_fields: told.revealed_fields, item_data: told.item_data });
  });

  it.fails('hiding "everything" after everything was told leaves no ability on the line, and each is a hidden fact again', async () => {
    const whistle = await pack('race-whistle');
    await ok(as(world.gm, tellItem, { line: refOf(whistle, wren()), fact: 'everything' }));
    expect(await lineRow(world.playerA, whistle.id)).toMatchObject({ identified: true, item_data: { abilities: [WHEEL, HUSH] } });
    expect(await ok(as(world.gm, untellItem, { line: refOf(whistle, wren()), fact: 'everything' }))).toMatchObject({ identified: false, revealedFields: [] });
    expect((await lineRow(world.playerA, whistle.id)).item_data).not.toHaveProperty('abilities');
    expect(await playerSees(world.playerA, whistle.id)).not.toMatch(WHISTLE_TRUTH);
    // Each ability is a fact still hidden: a tell of both tells them, and the spark with them (pick 6).
    const again = await world.gm.db.rpc('tell_item', { line: whistle.id, facts: ['ability:0', 'ability:1'] });
    expect([again.error, again.data]).toEqual([null, 3]);
  });

  it.fails('with the true name told, the spark shut and one ability untold, the facts still hidden are the spark, then that ability', async () => {
    const whistle = await pack('race-whistle');
    await ok(as(world.gm, tellItem, { line: refOf(whistle, wren()), fact: ['name', 'ability:1'] }));
    await ok(as(world.gm, untellItem, { line: refOf(whistle, wren()), fact: 'magic' }));
    expect(await lineRow(world.gm, whistle.id)).toMatchObject({ identified: true, revealed_fields: ['name', 'ability:1'] });
    // "Tell them everything" tells the facts still hidden, in their order.
    const all = await world.gm.db.rpc('tell_item', { line: whistle.id, facts: ['everything'] });
    expect([all.error, all.data]).toEqual([null, 2]);
    expect((await lineRow(world.gm, whistle.id)).revealed_fields).toEqual(['name', 'ability:1', 'magic', 'ability:0']);
  });

  it('hiding "everything" after everything was told makes the line its face again, charges hidden with the uses counted', async () => {
    const ring = await pack('still-ring');
    await ok(as(world.gm, setCharges, { line: refOf(ring, wren()), value: 5, hidden: true }));
    const face = await lineRow(world.gm, ring.id);
    await ok(as(world.gm, tellItem, { line: refOf(ring, wren()), fact: 'everything' }));
    expect(await lineRow(world.playerA, ring.id)).toMatchObject({ identified: true, charges_hidden: false, charges_left: 5, item_data: { description: 'Water stills around it.' } });
    await ok(as(world.playerA, useCharge, { line: refOf(ring, wren()), hidden: false }));
    expect(await ok(as(world.gm, untellItem, { line: refOf(ring, wren()), fact: 'everything' }))).toMatchObject({ identified: false, revealedFields: [] });
    const now = await lineRow(world.gm, ring.id);
    expect(now).toMatchObject({ name: face.name, identified: false, revealed_fields: [], item_data: face.item_data, charges_hidden: true, charges_left: null, charges_used: 1 });
    expect(await playerSees(world.playerA, ring.id)).not.toMatch(RING_TRUTH);
  });

  it('only the GM hides; a player is refused, even on their own item; a fact not told changes nothing', async () => {
    const ring = await pack('still-ring');
    await ok(as(world.gm, tellItem, { line: refOf(ring, wren()), fact: 'cursed' }));
    const refused = await world.playerA.db.rpc('untell_item', { line: ring.id, facts: ['cursed'] });
    expect(refused.error?.code).toBe('42501');
    expect(await lineRow(world.playerA, ring.id)).toMatchObject({ item_data: { cursed: true } });
    const before = await lineRow(world.gm, ring.id);
    const none = await world.gm.db.rpc('untell_item', { line: ring.id, facts: ['name'] });
    expect([none.error, none.data]).toEqual([null, 0]);
    expect(await lineRow(world.gm, ring.id)).toEqual(before);
  });

  it('a part split off before the hide keeps what was told; the line hidden loses it', async () => {
    const arrows = await pack('pond-arrows', wren(), 6);
    await ok(as(world.gm, tellItem, { line: refOf(arrows, wren()), fact: 'bonus' }));
    const part = (await ok(as(world.playerA, moveItem, { line: refOf(arrows, wren()), to: ash(), qty: 2, of: 6 }))) as InventoryLine;
    await ok(as(world.gm, untellItem, { line: refOf(arrows, wren()), fact: 'bonus' }));
    expect((await lineRow(world.gm, arrows.id)).item_data).not.toHaveProperty('weapon.magicBonus');
    expect(await lineRow(world.gm, part.id)).toMatchObject({ item_data: { weapon: { magicBonus: 1 } } });
  });
});
