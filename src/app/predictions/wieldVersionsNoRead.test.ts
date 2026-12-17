// @vitest-environment jsdom
// Review of PR #1076 at ready, Important 1 (#1064): a Wield's put-away versions never hold the Wield back. On the
// stand-in database, the Scene's slice read from it, with its reads held at will. Invented names only. What it checks:
//   1. A Wield right after a tap on its own line (a move into the sack, whose answer carries the line's version), with
//      the read after that answer held: the Wield is sent at once with the put-away's versions as the row has them, and
//      saved; it is never left waiting for the read, nor dropped at the time limit.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { campaignStore, clearCampaignStores } from '../../core/campaignStore.ts';
import { createRegistry, runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import type { PlayersScene } from '../../modules/expedition/sceneForPlayers.ts';
import { equipItem, moveItem, type CarrierRef, type InventoryLine } from '../../modules/inventory/inventory.ts';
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
for (const command of [equipItem, moveItem]) registry.register(command as never);
const db = () => world.db as Db;
const stored = (id: string) => world.tables.inventory_lines.find((l) => l.id === id)!;
const shownOf = (id: string) => campaignStore(db(), sam.id, campaign).snapshot<PlayersScene>(SCENE_SLICE).value?.shared?.inventory?.lines.find((l) => l.id === id);

beforeEach(async () => {
  world = createFakeDb();
  const gmId = world.addPerson('priya@weirs.example', 'Priya');
  const samId = world.addPerson('sam@weirs.example', 'Sam');
  campaign = world.addCampaign('The Heron Weirs', gmId);
  const wrenId = world.addCharacter(campaign, 'Wren', { ownerId: samId });
  world.addMember(campaign, samId, 'player', wrenId);
  sam = { id: samId, roles: { [campaign]: 'player' } };
  wren = { campaignId: campaign, actorId: wrenId, locationId: null, ownerUserId: samId, archived: false };
  for (const [id, name, equipped] of [
    ['knife', 'Eel knife', true],
    ['spear', 'Reed spear', false],
    ['sack', 'Reed sack', false],
  ] as const)
    world.tables.inventory_lines.push({ id, campaign_id: campaign, actor_id: wrenId, location_id: null, name, qty: 1, approval: 'approved', container_line_id: null, item_data: id === 'spear' ? { hands: 2 } : {}, source_entry_id: null, version: 1, equipped });
  world.signInAs(samId);
  held = false;
  waiting = [];
  unregister = registerStorePredictions();
  let tick = 0;
  const reader = async () => {
    if (held) await new Promise<void>((go) => waiting.push(go));
    // Weapons, the spear two-handed (fx3-11): its Wield puts the knife away (LR-12: the command's plan).
    const lines = world.tables.inventory_lines.map((l) => ({ id: l.id, name: l.name, qty: l.qty, category: 'weapon', details: l.item_data, equipped: l.equipped, containerLineId: l.container_line_id ?? null, version: l.version })) as unknown as InventoryLine[];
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

describe("a Wield's put-away versions never hold it back (PR #1076 at ready, Important 1)", () => {
  // Purpose 1.
  it('sends a Wield right after a tap on its own line at once, the read after that tap held, and saves it', async () => {
    held = true;
    const moved = await runCommand(registry, db(), sam, moveItem, { line: { id: 'spear', carrier: wren, version: 1 }, to: wren, containerLineId: 'sack', qty: 1, of: 1 });
    expect(moved).toMatchObject({ ok: true });
    let answer: unknown = null;
    // The lines as the row had them before the move's read: the knife in hand at version 1.
    const lines = [
      { id: 'knife', name: 'Eel knife', category: 'weapon', details: {}, equipped: true, version: 1 },
      { id: 'spear', name: 'Reed spear', category: 'weapon', details: { hands: 2 }, equipped: false, version: 1 },
    ] as unknown as InventoryLine[];
    void runCommand(registry, db(), sam, equipItem, { line: { id: 'spear', carrier: wren, version: 1 }, equipped: true, lines }).then((r) => (answer = r));
    await vi.waitFor(() => expect(answer).toMatchObject({ ok: true }), { timeout: 2000 });
    expect([stored('spear').equipped, stored('knife').equipped]).toEqual([true, false]);
  });
});
