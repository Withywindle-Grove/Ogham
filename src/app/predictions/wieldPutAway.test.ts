// @vitest-environment jsdom
// Wield at once with a put-away (#1064; device copy retro, finding 1c): the device copy's Wield shown at once (dc-2)
// met the two-hands rule's put-away (fx3-11) in a merge. On the stand-in database, with the Scene's slice read from it.
// Invented names only. What it checks, in plain words:
//   1. A Wield that puts a weapon away shows both at once (the new one in hand, the old one put away); the toast's Undo
//      shows both back at once, and the log's Undo leaves the same state.
//   2. Two Wields tapped quickly (the axe, then the spear, which puts the knife and the axe away): the spear's Wield is
//      sent while the axe's tap is out, its put-away's versions taken at send time (PR #1076); it is saved, nothing is
//      refused, and only the spear is in hand.
//   3. Callers pass only the line and the lines they show (LR-12, #1083): the command works out what it puts away. Equip
//      anyway (sc-3) puts the knife away in the same request, and one Undo of the log brings back what was in hand.
//   4. Equip anyway shows at once as Wield does (#1078): the new one in hand, the old one put away; its Undo shows both
//      back at once.
//   5. Equip anyway tapped while a tap on a line it puts away waits: its put-away's versions are taken at send time, so
//      nothing is refused and only the spear is in hand (#1078).
//   6. With two things in hand and a third for one hand, both commands refuse until one is picked (#1876), and nothing is
//      written; with the pick, only that one is put away, in the same request, and one Undo brings it back.
//   7. One shield at most (#2686): with a weapon and a shield in hand, both commands put a second shield in the first one's
//      place without a pick, in one request, and one Undo gives back the weapon and the first shield.
// The reed spear takes two hands (but in 6), so Wield puts away every other weapon in hand (fx3-11).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { campaignStore, clearCampaignStores } from '../../core/campaignStore.ts';
import { createRegistry, runCommand, type CurrentUser } from '../../core/commands.ts';
import { undoChange, undoLatest } from '../../core/undo.ts';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import type { PlayersScene } from '../../modules/expedition/sceneForPlayers.ts';
import { equipAnyway, equipItem, type CarrierRef, type InventoryLine } from '../../modules/inventory/inventory.ts';
import { registerStorePredictions, SCENE_SLICE } from '../storePredictions.ts';

/** The Scene answer's `finds` reader: a prediction keeps it (#809). */
const finds = () => null;

let world: FakeWorld;
let sam: CurrentUser;
let campaign: string;
let wren: CarrierRef;
let stopSlice: () => void = () => undefined;
let unregister: () => void = () => undefined;
const registry = createRegistry();
for (const command of [equipItem, equipAnyway, undoChange]) registry.register(command as never);
const db = () => world.db as Db;
const stored = (id: string) => world.tables.inventory_lines.find((l) => l.id === id)!;
const shownOf = (id: string) => campaignStore(db(), sam.id, campaign).snapshot<PlayersScene>(SCENE_SLICE).value?.shared?.inventory?.lines.find((l) => l.id === id);
/** What is in hand, as stored. */
const inHand = () => ['knife', 'axe', 'spear'].filter((id) => stored(id).equipped);
const line = (id: string, version: number) => ({ id, carrier: wren, version });
/** The lines as stored, in the Scene's shape: weapons, the spear two-handed. */
const storedLines = () =>
  world.tables.inventory_lines.map((l) => ({ id: l.id, name: l.name, qty: l.qty, category: 'weapon', details: l.item_data, equipped: l.equipped, containerLineId: null, version: l.version })) as unknown as InventoryLine[];
/** The lines the Scene's slice shows: what a screen passes with the line. */
const shownLines = () => campaignStore(db(), sam.id, campaign).snapshot<PlayersScene>(SCENE_SLICE).value!.shared!.inventory!.lines;

beforeEach(async () => {
  world = createFakeDb();
  const gmId = world.addPerson('priya@weirs.example', 'Priya');
  const samId = world.addPerson('sam@weirs.example', 'Sam');
  campaign = world.addCampaign('The Heron Weirs', gmId);
  const wrenId = world.addCharacter(campaign, 'Wren', { ownerId: samId });
  world.addMember(campaign, samId, 'player', wrenId);
  sam = { id: samId, roles: { [campaign]: 'player' } };
  wren = { campaignId: campaign, actorId: wrenId, locationId: null, ownerUserId: samId, archived: false };
  // The eel knife in hand; the marsh axe and the reed spear not.
  for (const [id, name, equipped] of [
    ['knife', 'Eel knife', true],
    ['axe', 'Marsh axe', false],
    ['spear', 'Reed spear', false],
  ] as const)
    world.tables.inventory_lines.push({ id, campaign_id: campaign, actor_id: wrenId, location_id: null, name, qty: 1, approval: 'approved', container_line_id: null, item_data: id === 'spear' ? { hands: 2 } : {}, source_entry_id: null, version: 1, equipped });
  world.signInAs(samId);
  unregister = registerStorePredictions();
  let tick = 0;
  const reader = async () => {
    const lines = storedLines();
    return { value: { shared: { inventory: { lines, stashId: null }, host: { characters: [] }, finds } } as unknown as PlayersScene, tick: (tick += 1) };
  };
  stopSlice = campaignStore(db(), samId, campaign).subscribe(SCENE_SLICE, reader, () => undefined);
  await vi.waitFor(() => expect(shownOf('knife')).toMatchObject({ equipped: true }));
});
afterEach(() => {
  stopSlice();
  unregister();
  clearCampaignStores(db(), null);
});

describe('Wield at once with a put-away (#1064)', () => {
  // Purpose 1.
  it('shows the put-away at once, and both Undo doors put back what was in hand', async () => {
    const tap = runCommand(registry, db(), sam, equipItem, { line: line('spear', 1), equipped: true, lines: shownLines() });
    expect(shownOf('spear')).toMatchObject({ equipped: true });
    expect(shownOf('knife')).toMatchObject({ equipped: false });
    expect(await tap).toMatchObject({ ok: true });
    expect(inHand()).toEqual(['spear']);
    // The toast's door: shown back at once, then saved.
    const undo = undoLatest(registry, db(), sam, campaign, equipItem.name, { table: 'inventory_lines', id: 'spear' });
    expect(shownOf('knife')).toMatchObject({ equipped: true });
    expect(shownOf('spear')).toMatchObject({ equipped: false });
    expect(await undo).toMatchObject({ kind: 'undone', result: { ok: true } });
    const byToast = inHand();
    expect(byToast).toEqual(['knife']);
    // The log's door, on the same Wield made again.
    const before = world.tables.events.length;
    expect(await runCommand(registry, db(), sam, equipItem, { line: line('spear', stored('spear').version as number), equipped: true, lines: storedLines() })).toMatchObject({ ok: true });
    const event = world.tables.events.slice(before).find((e) => e.type === equipItem.name)!;
    expect(await runCommand(registry, db(), sam, undoChange, { campaignId: campaign, eventId: event.id as string, authorUserId: sam.id })).toMatchObject({ ok: true });
    expect(inHand()).toEqual(byToast);
  });

  // Purpose 2.
  it('sends a second Wield while the first waits, then saves it with nothing refused and two hands kept', async () => {
    const axe = runCommand(registry, db(), sam, equipItem, { line: line('axe', 1), equipped: true, lines: shownLines() });
    expect(shownOf('axe')).toMatchObject({ equipped: true });
    // The spear's Wield puts the knife and the axe away, from the lines the row shows while the axe's tap is out.
    const spear = runCommand(registry, db(), sam, equipItem, { line: line('spear', shownOf('spear')!.version), equipped: true, lines: shownLines() });
    expect(shownOf('knife')).toMatchObject({ equipped: false });
    expect(await axe).toMatchObject({ ok: true });
    expect(await spear).toMatchObject({ ok: true });
    expect(inHand()).toEqual(['spear']);
  });

  // Purpose 3.
  it('puts away what Equip anyway works out in the same request, and one Undo brings back what was in hand', async () => {
    const before = world.tables.events.length;
    expect(await runCommand(registry, db(), sam, equipAnyway, { line: line('spear', 1), lines: shownLines() })).toMatchObject({ ok: true });
    expect(inHand()).toEqual(['spear']);
    // The spear on and the knife put away: two lines, one request.
    const made = world.tables.events.slice(before);
    expect(made).toHaveLength(2);
    expect(new Set(made.map((e) => e.request_id)).size).toBe(1);
    const event = world.tables.events.slice(before).find((e) => e.type === equipAnyway.name)!;
    expect(await runCommand(registry, db(), sam, undoChange, { campaignId: campaign, eventId: event.id as string, authorUserId: sam.id })).toMatchObject({ ok: true });
    expect(inHand()).toEqual(['knife']);
  });

  // Purpose 4.
  it('shows Equip anyway and its put-away at once, and the toast’s Undo puts both back at once', async () => {
    const tap = runCommand(registry, db(), sam, equipAnyway, { line: line('spear', 1), lines: shownLines() });
    const atOnce = { spear: shownOf('spear')!.equipped, knife: shownOf('knife')!.equipped };
    expect(await tap).toMatchObject({ ok: true });
    expect(atOnce).toEqual({ spear: true, knife: false });
    const undo = undoLatest(registry, db(), sam, campaign, equipAnyway.name, { table: 'inventory_lines', id: 'spear' });
    const backAtOnce = { spear: shownOf('spear')!.equipped, knife: shownOf('knife')!.equipped };
    expect(await undo).toMatchObject({ kind: 'undone', result: { ok: true } });
    expect(backAtOnce).toEqual({ spear: false, knife: true });
    expect(inHand()).toEqual(['knife']);
  });

  // Purpose 5.
  it('sends Equip anyway while a tap on a put-away line waits, with nothing refused and two hands kept', async () => {
    const axe = runCommand(registry, db(), sam, equipItem, { line: line('axe', 1), equipped: true, lines: shownLines() });
    const spear = runCommand(registry, db(), sam, equipAnyway, { line: line('spear', shownOf('spear')!.version), lines: shownLines() });
    expect(await axe).toMatchObject({ ok: true });
    expect(await spear).toMatchObject({ ok: true });
    expect(inHand()).toEqual(['spear']);
  });

  // Purpose 6.
  it.each([equipItem, equipAnyway])('refuses $name with both hands full until one is picked, then puts only that one away', async (command) => {
    stored('spear').item_data = {};
    stored('axe').equipped = true;
    const input = { line: line('spear', 1), equipped: true, lines: storedLines() };
    const before = world.tables.events.length;
    expect(await runCommand(registry, db(), sam, command as typeof equipItem, input)).toMatchObject({ ok: false, message: 'Both hands full. Which do you replace?' });
    expect(world.tables.events).toHaveLength(before);
    expect(inHand()).toEqual(['knife', 'axe']);
    expect(await runCommand(registry, db(), sam, command as typeof equipItem, { ...input, replace: 'knife' })).toMatchObject({ ok: true });
    expect(inHand()).toEqual(['axe', 'spear']);
    const made = world.tables.events.slice(before);
    expect(made).toHaveLength(2);
    expect(new Set(made.map((e) => e.request_id)).size).toBe(1);
    const event = made.find((e) => e.type === command.name)!;
    expect(await runCommand(registry, db(), sam, undoChange, { campaignId: campaign, eventId: event.id as string, authorUserId: sam.id })).toMatchObject({ ok: true });
    expect(inHand()).toEqual(['knife', 'axe']);
  });

  // Purpose 7: the axe's and the spear's lines stand as two shields.
  it.each([equipItem, equipAnyway])('$name puts a second shield in the first one’s place, and one Undo gives it back', async (command) => {
    for (const id of ['axe', 'spear']) stored(id).item_data = { slot: 'shield' };
    stored('axe').equipped = true;
    const before = world.tables.events.length;
    expect(await runCommand(registry, db(), sam, command as typeof equipItem, { line: line('spear', 1), equipped: true, lines: storedLines() })).toMatchObject({ ok: true });
    expect(inHand()).toEqual(['knife', 'spear']);
    const made = world.tables.events.slice(before);
    expect(made).toHaveLength(2);
    expect(new Set(made.map((e) => e.request_id)).size).toBe(1);
    const event = made.find((e) => e.type === command.name)!;
    expect(await runCommand(registry, db(), sam, undoChange, { campaignId: campaign, eventId: event.id as string, authorUserId: sam.id })).toMatchObject({ ok: true });
    expect(inHand()).toEqual(['knife', 'axe']);
  });
});
