// @vitest-environment jsdom
// Wield at once with a put-away (#1064; device copy retro, finding 1c): the device copy's Wield shown at once (dc-2)
// met the two-hands rule's put-away (fx3-11) in a merge. On the stand-in database, with the Scene's slice read from it.
// Invented names only. What it checks, in plain words:
//   1. A Wield that puts a weapon away shows both at once (the new one in hand, the old one put away); the toast's Undo
//      shows both back at once, and the log's Undo leaves the same state.
//   2. Two Wields tapped quickly (the axe, then the spear, which puts the knife and the axe away): the spear's Wield
//      waits while the axe's tap is out, so it is never sent with the axe's old version; then it is saved, nothing is
//      refused, and only the spear is in hand.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { campaignStore, clearCampaignStores } from '../../core/campaignStore.ts';
import { createRegistry, runCommand, type CurrentUser } from '../../core/commands.ts';
import { undoChange, undoLatest } from '../../core/undo.ts';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import type { PlayersScene } from '../../modules/expedition/sceneForPlayers.ts';
import { equipItem, type CarrierRef, type InventoryLine } from '../../modules/inventory/inventory.ts';
import { registerStorePredictions, SCENE_SLICE } from '../storePredictions.ts';
import * as items from './items.ts';

/** The Scene answer's `finds` reader: a prediction keeps it (#809). */
const finds = () => null;

let world: FakeWorld;
let sam: CurrentUser;
let campaign: string;
let wren: CarrierRef;
let stopSlice: () => void = () => undefined;
let unregister: () => void = () => undefined;
const registry = createRegistry();
for (const command of [equipItem, undoChange]) registry.register(command as never);
const db = () => world.db as Db;
const stored = (id: string) => world.tables.inventory_lines.find((l) => l.id === id)!;
const shownOf = (id: string) => campaignStore(db(), sam.id, campaign).snapshot<PlayersScene>(SCENE_SLICE).value?.shared?.inventory?.lines.find((l) => l.id === id);
/** What is in hand, as stored. */
const inHand = () => ['knife', 'axe', 'spear'].filter((id) => stored(id).equipped);
const line = (id: string, version: number) => ({ id, carrier: wren, version });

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
    world.tables.inventory_lines.push({ id, campaign_id: campaign, actor_id: wrenId, location_id: null, name, qty: 1, approval: 'approved', container_line_id: null, item_data: {}, source_entry_id: null, version: 1, equipped });
  world.signInAs(samId);
  unregister = registerStorePredictions();
  let tick = 0;
  const reader = async () => {
    const lines = world.tables.inventory_lines.map((l) => ({ id: l.id, name: l.name, qty: l.qty, equipped: l.equipped, containerLineId: null, version: l.version })) as unknown as InventoryLine[];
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
  it.fails('shows the put-away at once, and both Undo doors put back what was in hand', async () => {
    const tap = runCommand(registry, db(), sam, equipItem, { line: line('spear', 1), equipped: true, putAway: [{ id: 'knife', version: 1 }] });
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
    expect(await runCommand(registry, db(), sam, equipItem, { line: line('spear', stored('spear').version as number), equipped: true, putAway: [{ id: 'knife', version: stored('knife').version as number }] })).toMatchObject({ ok: true });
    const event = world.tables.events.slice(before).find((e) => e.type === equipItem.name)!;
    expect(await runCommand(registry, db(), sam, undoChange, { campaignId: campaign, eventId: event.id as string, authorUserId: sam.id })).toMatchObject({ ok: true });
    expect(inHand()).toEqual(byToast);
  });

  // Purpose 2.
  it.fails('holds a second Wield while a line it puts away waits, then saves it with nothing refused and two hands kept', async () => {
    const waits = (items as Record<string, unknown>).wieldWaits as (db: Db, campaignId: string, lineIds: readonly string[]) => boolean;
    const axe = runCommand(registry, db(), sam, equipItem, { line: line('axe', 1), equipped: true });
    expect(shownOf('axe')).toMatchObject({ equipped: true });
    // The spear's Wield would put the knife and the axe away: it waits while the axe's tap is out.
    expect(waits(db(), campaign, ['spear', 'knife', 'axe'])).toBe(true);
    expect(waits(db(), campaign, ['spear', 'knife'])).toBe(false);
    expect(await axe).toMatchObject({ ok: true });
    await vi.waitFor(() => expect(shownOf('axe')).toMatchObject({ version: 2 }));
    expect(waits(db(), campaign, ['spear', 'knife', 'axe'])).toBe(false);
    const putAway = ['knife', 'axe'].map((id) => ({ id, version: shownOf(id)!.version }));
    expect(await runCommand(registry, db(), sam, equipItem, { line: line('spear', shownOf('spear')!.version), equipped: true, putAway })).toMatchObject({ ok: true });
    expect(inHand()).toEqual(['spear']);
  });
});
