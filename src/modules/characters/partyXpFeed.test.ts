// Party XP fed and changed, against the stand-in database (the level-up loop, LU3, #826; Seam 2; lu-1, lu-3, lu-7,
// lu-9; supabase/tests/lu2-party-xp.test.ts checks the real one). Invented names only (hard rule 2). In plain words:
//   1. Arriving at a settlement counts the treasure the arriving group carries, one line of party XP each, its XP the
//      treasure's worth in gold; a second return counts nothing; a place that is no settlement counts nothing.
//   2. Treasure carried by a character in another group is not counted; the campaign's "Treasure gives XP" off counts none.
//   3. The GM adds, edits and takes out a line; each is one log line with words, and each is undone from the log.
//   4. A player can't add, edit or take out a line, and reads party XP all the same.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { describeEntry, loadLog } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { undoLatest } from '../../core/undo.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { addToPartyXp, editPartyXpLine, loadPartyXpLines, removePartyXpLine } from './partyXp.ts';
import { countTreasureOnArrival, type FeedSetting } from './partyXpFeed.ts';
import { partyXpOf } from './partyXpRead.ts';
import { xpSourcesOf } from '../library/levelUpRules.ts';
import { moveItem } from '../inventory/inventory.ts';

const registry = createAppRegistry();

const SETTING: FeedSetting = {
  rulesSets: [{ currency: [{ key: 'gp', label: 'Gold', valueInBase: 1 }], xp: { treasure: { perGp: 1 } } }],
  encumbrance: { treasureWeights: { treasure: 1 } },
  choices: {},
};

function setup() {
  const fake = createFakeDb();
  const gmId = fake.addPerson('gm@example.test');
  const playerId = fake.addPerson('player@example.test');
  const camp = fake.addCampaign('The Reed Marches', gmId);
  const wren = fake.addCharacter(camp, 'Wren', { ownerId: playerId });
  const bram = fake.addCharacter(camp, 'Bram', { ownerId: playerId });
  fake.addMember(camp, playerId, 'player', wren);
  fake.tables.places.push(
    { id: 'inn', campaign_id: camp, name: 'The Heron Inn', description: '', version: 1, undone: false, safety: 'safe', settlement: null },
    { id: 'barrow', campaign_id: camp, name: 'The Old Barrow', description: '', version: 1, undone: false, safety: null, settlement: null },
  );
  const treasure = (id: string, actorId: string, name: string, value: Record<string, number>, qty = 1) =>
    fake.tables.inventory_lines.push({
      id, campaign_id: camp, actor_id: actorId, location_id: null, library_entry_id: null, name, category: 'treasure', weight_coin: 10, slots: null, stack: null, qty,
      container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: { value }, source_pack_id: null, source_entry_id: null,
      charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1,
      base_armour_id: null, needs_fuel: false, fuel_left_seconds: null, mode_id: null, identified: true, appears_as: '', noticed: '', revealed_fields: [], created_at: '2026-12-11T05:00:00Z',
    });
  treasure('chalice', wren, 'Silver chalice', { gp: 50 });
  treasure('pearls', wren, 'River pearls', { gp: 5 }, 3);
  const db = fake.db as unknown as Db;
  const gm = { id: gmId, roles: { [camp]: 'gm' as const } };
  const player = { id: playerId, roles: { [camp]: 'player' as const } };
  fake.signInAs(gmId);
  return { fake, db, gm, player, gmId, playerId, camp, wren, bram, treasure };
}

/** The log's party XP lines, as the GM reads them. */
async function xpLog(w: ReturnType<typeof setup>): Promise<string[]> {
  const none = new Map<string, string>();
  const read = await loadLog(w.db, w.camp);
  return (read?.events ?? [])
    .filter((e) => e.type.startsWith('xp.') && !e.revertsEventId)
    .map((e) => describeEntry({ main: e, events: [e] }, { me: w.gmId, people: none, characters: none, companies: none, fields: none, packs: none, items: none, places: none }, registry));
}

const standing = async (w: ReturnType<typeof setup>) => partyXpOf((await loadPartyXpLines(w.db, w.camp)) ?? [], xpSourcesOf(SETTING.rulesSets));

describe('treasure counted at a settlement (LU3, lu-3)', () => {
  // Purpose (lu-3, lu-9, stories 8, 9, 11): a return to a settlement (a wayside inn marked Safe) counts each treasure the
  // group carries once, at its worth in gold times how many; a second return counts nothing.
  it('counts each treasure once, across two returns', async () => {
    const w = setup();
    expect(await countTreasureOnArrival(registry, w.db, w.gm, { campaignId: w.camp, placeId: 'inn', group: 1 }, SETTING)).toBe(65);
    const view = await standing(w);
    expect(view.buckets[1]!.lines.map((l) => [l.what, l.amount, l.from])).toEqual([
      ['Silver chalice', 50, { kind: 'inventory_line', ref: 'chalice' }],
      ['River pearls', 15, { kind: 'inventory_line', ref: 'pearls' }],
    ]);
    expect(await countTreasureOnArrival(registry, w.db, w.gm, { campaignId: w.camp, placeId: 'inn', group: 1 }, SETTING)).toBe(0);
    expect((await standing(w)).total).toBe(65);
  });

  // Purpose (lu-3): a place that is no settlement counts nothing.
  it('counts nothing at a place that is no settlement', async () => {
    const w = setup();
    expect(await countTreasureOnArrival(registry, w.db, w.gm, { campaignId: w.camp, placeId: 'barrow', group: 1 }, SETTING)).toBe(0);
    expect((await standing(w)).total).toBe(0);
  });

  // Purpose (lu-3): only the arriving group's treasure counts; with Treasure gives XP off, none does.
  it('counts only the arriving group’s treasure, and none with Treasure gives XP off', async () => {
    const w = setup();
    w.treasure('crown', w.bram, 'Reed crown', { gp: 100 });
    w.fake.tables.party_group_members.push({ id: 'pgm-1', campaign_id: w.camp, actor_id: w.bram, group_number: 2 });
    expect(await countTreasureOnArrival(registry, w.db, w.gm, { campaignId: w.camp, placeId: 'inn', group: 2 }, SETTING)).toBe(100);
    const off = setup();
    off.fake.tables.campaigns.find((c) => c.id === off.camp)!.settings = { treasureXp: false };
    expect(await countTreasureOnArrival(registry, off.db, off.gm, { campaignId: off.camp, placeId: 'inn', group: 1 }, SETTING)).toBe(0);
  });

  // Purpose (#2428): with no figure in the pack a return counts nothing, though the campaign's stored setting is on; the
  // party XP given before stays as it was.
  it('counts nothing with no figure in the pack, and keeps the XP given before', async () => {
    const w = setup();
    w.fake.tables.campaigns.find((c) => c.id === w.camp)!.settings = { treasureXp: true };
    expect(await countTreasureOnArrival(registry, w.db, w.gm, { campaignId: w.camp, placeId: 'inn', group: 1 }, SETTING)).toBe(65);
    w.treasure('crown', w.wren, 'Reed crown', { gp: 100 });
    const noFigure: FeedSetting = { ...SETTING, rulesSets: [{ currency: SETTING.rulesSets[0]!.currency, xp: { sources: [] } }] };
    expect(await countTreasureOnArrival(registry, w.db, w.gm, { campaignId: w.camp, placeId: 'inn', group: 1 }, noFigure)).toBe(0);
    expect((await standing(w)).total).toBe(65);
  });

  // Purpose (lu-3): a treasure counted and then undone from the log is free to count again; the count's line has words.
  it('logs each count, and an undone count frees its treasure', async () => {
    const w = setup();
    w.fake.tables.inventory_lines.splice(1, 1);
    await countTreasureOnArrival(registry, w.db, w.gm, { campaignId: w.camp, placeId: 'inn', group: 1 }, SETTING);
    expect((await xpLog(w)).join('|')).toContain('added 50 XP to party XP (Silver chalice)');
    expect((await undoLatest(registry, w.db, w.gm, w.camp, addToPartyXp.name, null)).kind).toBe('undone');
    expect((await standing(w)).total).toBe(0);
    expect(await countTreasureOnArrival(registry, w.db, w.gm, { campaignId: w.camp, placeId: 'inn', group: 1 }, SETTING)).toBe(50);
  });
});

describe('a counted treasure split or added to (lu-3: once per treasure; review of #1049, Important 4)', () => {
  // Purpose (lu-3): part of a counted stack handed to another carrier is the same treasure: a second return to a
  // settlement counts nothing for it.
  it('counts nothing again for part of a counted stack split off', async () => {
    const w = setup();
    expect(await countTreasureOnArrival(registry, w.db, w.gm, { campaignId: w.camp, placeId: 'inn', group: 1 }, SETTING)).toBe(65);
    const carrier = (actorId: string) => ({ campaignId: w.camp, actorId, locationId: null, ownerUserId: w.playerId, archived: false });
    const moved = await runCommand(registry, w.db, w.gm, moveItem, { line: { id: 'pearls', carrier: carrier(w.wren), version: 1 }, to: carrier(w.bram), qty: 1, of: 3 });
    expect(moved.ok).toBe(true);
    expect(w.fake.tables.inventory_lines.filter((l) => l.name === 'River pearls').map((l) => l.qty)).toEqual([2, 1]);
    expect(await countTreasureOnArrival(registry, w.db, w.gm, { campaignId: w.camp, placeId: 'inn', group: 1 }, SETTING)).toBe(0);
    expect((await standing(w)).total).toBe(65);
  });

  // Purpose (lu-3): treasure found later and added to a counted stack is a new treasure: the next return counts it,
  // and only it.
  it('counts what was added to a counted stack, and only that', async () => {
    const w = setup();
    const pearls = w.fake.tables.inventory_lines.find((l) => l.id === 'pearls')!;
    Object.assign(pearls, { stack: 10, source_pack_id: 'pack-fen' });
    expect(await countTreasureOnArrival(registry, w.db, w.gm, { campaignId: w.camp, placeId: 'inn', group: 1 }, SETTING)).toBe(65);
    w.fake.tables.inventory_lines.push({ ...structuredClone(pearls), id: 'more-pearls', actor_id: w.bram, qty: 2, version: 1 });
    const carrier = (actorId: string) => ({ campaignId: w.camp, actorId, locationId: null, ownerUserId: w.playerId, archived: false });
    const moved = await runCommand(registry, w.db, w.gm, moveItem, { line: { id: 'more-pearls', carrier: carrier(w.bram), version: 1 }, to: carrier(w.wren), qty: 2, of: 2 });
    expect(moved.ok).toBe(true);
    expect(w.fake.tables.inventory_lines.filter((l) => l.name === 'River pearls').map((l) => [l.id, l.qty])).toEqual([['pearls', 5]]);
    expect(await countTreasureOnArrival(registry, w.db, w.gm, { campaignId: w.camp, placeId: 'inn', group: 1 }, SETTING)).toBe(10);
    expect((await standing(w)).total).toBe(75);
  });

  // Purpose (lu-3, LU7b): the Undo of a split and of a merge brings the counted units back with the treasure, so the
  // next return still counts nothing.
  it('counts nothing again after the Undo of a split and of a merge', async () => {
    const w = setup();
    const pearls = w.fake.tables.inventory_lines.find((l) => l.id === 'pearls')!;
    Object.assign(pearls, { stack: 10, source_pack_id: 'pack-fen' });
    const arrive = () => countTreasureOnArrival(registry, w.db, w.gm, { campaignId: w.camp, placeId: 'inn', group: 1 }, SETTING);
    expect(await arrive()).toBe(65);
    const carrier = (actorId: string) => ({ campaignId: w.camp, actorId, locationId: null, ownerUserId: w.playerId, archived: false });
    const version = () => Number(w.fake.tables.inventory_lines.find((l) => l.id === 'pearls')!.version);
    const give = (qty: number) => runCommand(registry, w.db, w.gm, moveItem, { line: { id: 'pearls', carrier: carrier(w.wren), version: version() }, to: carrier(w.bram), qty, of: 3 });
    const held = () => w.fake.tables.inventory_lines.filter((l) => l.name === 'River pearls').map((l) => l.qty);
    expect((await give(1)).ok).toBe(true);
    expect(held()).toEqual([2, 1]);
    expect((await undoLatest(registry, w.db, w.gm, w.camp, moveItem.name, null)).kind).toBe('undone');
    expect(held()).toEqual([3]);
    expect(await arrive()).toBe(0);
    w.fake.tables.inventory_lines.push({ ...structuredClone(pearls), id: 'bram-pearls', actor_id: w.bram, qty: 2, version: 1 });
    expect((await give(3)).ok).toBe(true);
    expect(held()).toEqual([5]);
    expect((await undoLatest(registry, w.db, w.gm, w.camp, moveItem.name, null)).kind).toBe('undone');
    expect(held().sort()).toEqual([2, 3]);
    // Bram's own two were never counted: they are, once, and nothing else.
    expect(await arrive()).toBe(10);
    expect(await arrive()).toBe(0);
  });
});

describe('the GM’s lines of party XP (LU3, 05)', () => {
  // Purpose (story 14): the GM adds, edits and takes out a line; each is logged, and Undo from the log puts it back.
  it('adds, edits and takes out a line, each undone', async () => {
    const w = setup();
    const made = await runCommand(registry, w.db, w.gm, addToPartyXp, { campaignId: w.camp, source: 'foes', amount: 35, what: 'Bog lurker' });
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    const edited = await runCommand(registry, w.db, w.gm, editPartyXpLine, { campaignId: w.camp, lineId: made.value.id, amount: 70, what: 'Two bog lurkers' });
    expect(edited).toMatchObject({ ok: true, value: { amount: 70, what: 'Two bog lurkers' } });
    expect((await standing(w)).total).toBe(70);
    expect((await undoLatest(registry, w.db, w.gm, w.camp, editPartyXpLine.name, null)).kind).toBe('undone');
    expect((await standing(w)).buckets[0]!.lines.map((l) => [l.what, l.amount])).toEqual([['Bog lurker', 35]]);
    expect((await runCommand(registry, w.db, w.gm, removePartyXpLine, { campaignId: w.camp, lineId: made.value.id })).ok).toBe(true);
    expect((await standing(w)).total).toBe(0);
    expect((await undoLatest(registry, w.db, w.gm, w.camp, removePartyXpLine.name, null)).kind).toBe('undone');
    expect((await standing(w)).total).toBe(35);
    const words = (await xpLog(w)).join('|');
    for (const said of ['added 35 XP to party XP (Bog lurker)', 'changed a line of party XP to 70 XP (Two bog lurkers)', 'took a line out of party XP']) expect(words).toContain(said);
  });

  // Purpose (lu-1, hard rule 3): a player can't add, edit or take out a line, and reads party XP all the same.
  it('refuses a player, who still reads party XP', async () => {
    const w = setup();
    const made = await runCommand(registry, w.db, w.gm, addToPartyXp, { campaignId: w.camp, source: 'foes', amount: 35, what: 'Bog lurker' });
    if (!made.ok) throw new Error(made.message);
    w.fake.signInAs(w.playerId);
    expect((await runCommand(registry, w.db, w.player, addToPartyXp, { campaignId: w.camp, source: 'gm', amount: 5, what: 'A clever plan' })).ok).toBe(false);
    expect((await runCommand(registry, w.db, w.player, editPartyXpLine, { campaignId: w.camp, lineId: made.value.id, amount: 99, what: 'Bog lurker' })).ok).toBe(false);
    expect((await runCommand(registry, w.db, w.player, removePartyXpLine, { campaignId: w.camp, lineId: made.value.id })).ok).toBe(false);
    expect((await standing(w)).total).toBe(35);
  });
});
