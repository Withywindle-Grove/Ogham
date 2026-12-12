// @vitest-environment jsdom
// Review of PR #1076, Important 1 (#1064's hold): the put-away's versions are taken at send time, as the wielded line's
// are. On the stand-in database, the Scene's slice read from it, with its reads held at will. Invented names only.
// What it checks, in plain words:
//   1. The axe, then the spear (which puts the knife and the axe away), the spear sent after the axe's answer but before
//      the read that follows it, with the versions the row still shows: the spear's Wield is saved, nothing is refused,
//      and only the spear is in hand.
//   2. A tap whose mapping gives no other rows' versions sends as before (a count queued behind a count).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { campaignStore, clearCampaignStores } from '../../core/campaignStore.ts';
import { createRegistry, runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import type { PlayersScene } from '../../modules/expedition/sceneForPlayers.ts';
import { equipItem, setItemQty, type CarrierRef, type InventoryLine } from '../../modules/inventory/inventory.ts';
import { registerStorePredictions, SCENE_SLICE } from '../storePredictions.ts';

const finds = () => null;

let world: FakeWorld;
let sam: CurrentUser;
let campaign: string;
let wren: CarrierRef;
let stopSlice: () => void = () => undefined;
let unregister: () => void = () => undefined;
/** Reads wait while `held` is set, until `release`. */
let held = false;
let waiting: (() => void)[] = [];
const release = () => {
  held = false;
  for (const go of waiting.splice(0)) go();
};
const registry = createRegistry();
for (const command of [equipItem, setItemQty]) registry.register(command as never);
const db = () => world.db as Db;
const stored = (id: string) => world.tables.inventory_lines.find((l) => l.id === id)!;
const shownOf = (id: string) => campaignStore(db(), sam.id, campaign).snapshot<PlayersScene>(SCENE_SLICE).value?.shared?.inventory?.lines.find((l) => l.id === id);
const inHand = () => ['knife', 'axe', 'spear'].filter((id) => stored(id).equipped);
const line = (id: string, version: number) => ({ id, carrier: wren, version });
/** Lets every answer already given run its course. */
async function flush() {
  for (let i = 0; i < 30; i += 1) await Promise.resolve();
}

beforeEach(async () => {
  world = createFakeDb();
  const gmId = world.addPerson('priya@weirs.example', 'Priya');
  const samId = world.addPerson('sam@weirs.example', 'Sam');
  campaign = world.addCampaign('The Heron Weirs', gmId);
  const wrenId = world.addCharacter(campaign, 'Wren', { ownerId: samId });
  world.addMember(campaign, samId, 'player', wrenId);
  sam = { id: samId, roles: { [campaign]: 'player' } };
  wren = { campaignId: campaign, actorId: wrenId, locationId: null, ownerUserId: samId, archived: false };
  for (const [id, name, equipped, qty] of [
    ['knife', 'Eel knife', true, 1],
    ['axe', 'Marsh axe', false, 1],
    ['spear', 'Reed spear', false, 1],
    ['darts', 'Heron dart', false, 6],
  ] as const)
    world.tables.inventory_lines.push({ id, campaign_id: campaign, actor_id: wrenId, location_id: null, name, qty, approval: 'approved', container_line_id: null, item_data: id === 'spear' ? { hands: 2 } : {}, source_entry_id: null, version: 1, equipped });
  world.signInAs(samId);
  held = false;
  waiting = [];
  unregister = registerStorePredictions();
  let tick = 0;
  const reader = async () => {
    if (held) await new Promise<void>((go) => waiting.push(go));
    // Weapons, the spear two-handed (fx3-11): its Wield puts every other weapon in hand away (LR-12: the command's plan).
    const lines = world.tables.inventory_lines.map((l) => ({ id: l.id, name: l.name, qty: l.qty, category: 'weapon', details: l.item_data, equipped: l.equipped, containerLineId: null, version: l.version })) as unknown as InventoryLine[];
    return { value: { shared: { inventory: { lines, stashId: null }, host: { characters: [] }, finds } } as unknown as PlayersScene, tick: (tick += 1) };
  };
  stopSlice = campaignStore(db(), samId, campaign).subscribe(SCENE_SLICE, reader, () => undefined);
  await vi.waitFor(() => expect(shownOf('knife')).toMatchObject({ equipped: true }));
});
afterEach(() => {
  release();
  stopSlice();
  unregister();
  clearCampaignStores(db(), null);
});

describe("a Wield's put-away sent with the versions taken at send time (PR #1076, Important 1)", () => {
  // Purpose 1.
  it('saves a second Wield sent between the first one’s answer and its read, with nothing refused and two hands kept', async () => {
    held = true;
    expect(await runCommand(registry, db(), sam, equipItem, { line: line('axe', 1), equipped: true })).toMatchObject({ ok: true });
    // The read after the axe's answer is still out: the row still shows every line at version 1.
    expect(shownOf('axe')).toMatchObject({ equipped: true, version: 1 });
    const lines = campaignStore(db(), sam.id, campaign).snapshot<PlayersScene>(SCENE_SLICE).value!.shared!.inventory!.lines;
    const spear = runCommand(registry, db(), sam, equipItem, { line: line('spear', shownOf('spear')!.version), equipped: true, lines });
    await flush();
    release();
    expect(await spear).toMatchObject({ ok: true });
    expect(inHand()).toEqual(['spear']);
  });

  // Purpose 2.
  it('sends a tap whose mapping gives no other versions as before: a count queued behind a count, read held between', async () => {
    held = true;
    expect(await runCommand(registry, db(), sam, setItemQty, { line: line('darts', 1), qty: 5 })).toMatchObject({ ok: true });
    const second = runCommand(registry, db(), sam, setItemQty, { line: line('darts', 1), qty: 4 });
    await flush();
    release();
    expect(await second).toMatchObject({ ok: true });
    expect(stored('darts')).toMatchObject({ qty: 4, version: 3 });
  });
});
