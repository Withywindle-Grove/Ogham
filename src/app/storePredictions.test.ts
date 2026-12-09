// How the three taps shown at once show on the campaign store's slices (perf P7a, #730; seam 2 of
// docs/specs/performance-store.md), and the move's send-time version on the stand-in database. Invented names only.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearCampaignStores } from '../core/campaignStore.ts';
import { createRegistry, runCommand, STALE, type CurrentUser } from '../core/commands.ts';
import type { SheetCharacter } from '../core/characterSheet.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { hpKey, setHp } from '../modules/characters/hp.ts';
import type { PlayersScene } from '../modules/expedition/sceneForPlayers.ts';
import { carrierKey, lineKey, moveItem, type CarrierRef, type InventoryLine } from '../modules/inventory/inventory.ts';
import type { PackForPlayers } from '../modules/inventory/packForPlayers.ts';
import { coinKey, spendCoin } from '../modules/inventory/purse.ts';
import type { PlayerTab } from './playerTabForPlayers.ts';
import { PACK_SLICE, PLAYER_TAB_SLICE, SCENE_SLICE, registerStorePredictions, storeMapping } from './storePredictions.ts';

const CAMPAIGN = 'camp-eel';
const stash: CarrierRef = { campaignId: CAMPAIGN, actorId: null, locationId: 'stash-1', ownerUserId: null, archived: false };
const wren: CarrierRef = { campaignId: CAMPAIGN, actorId: 'wren', locationId: null, ownerUserId: 'sam', archived: false };

/** The Scene answer's `finds` reader: a prediction keeps it, so the log's half of a find card is not read again (#809). */
const finds = () => null;

/** A Scene slice holding the host's own characters' rows and the lines, as the store would. */
function scene(lines: Partial<InventoryLine>[], characters: Record<string, unknown>[] = []): PlayersScene {
  return { shared: { inventory: { lines: lines as InventoryLine[], stashId: 'stash-1' }, host: { characters }, finds } } as unknown as PlayersScene;
}

/** Purpose (#809; the local review of #819, nit 4): every Scene prediction keeps the answer's `finds` reader. */
const keepsFinds = (shown: Record<string, unknown>) => expect((shown[SCENE_SLICE] as PlayersScene).shared!.finds).toBe(finds);

/** Makes each of a change's slice predictions on the value given for that slice. */
function made(change: Parameters<typeof storeMapping.slices>[0], values: Record<string, unknown>) {
  return Object.fromEntries(storeMapping.slices(change).map(({ screen, apply }) => [screen, apply(values[screen])]));
}

describe('hit points shown at once', () => {
  it("shows the new hit points on the host's character row and on the Player tab's sheet, and nowhere else", () => {
    // Purpose: a tap on hit points shows on both slices that hold them, with the bonus the blow left.
    const change = setHp.change!({ character: { id: 'wren', campaignId: CAMPAIGN } as never, hpCurrent: 7, bonusLeft: 2 })!;
    expect(change).toMatchObject({ campaignId: CAMPAIGN, values: [hpKey('wren')] });
    const sheet = { id: 'wren', hpCurrent: 11, bonusHp: { bonus_hp: 4, bonus_hp_source: { name: 'Reed charm' }, bonus_hp_until_rest: true, bonus_hp_ends_at: null } } as SheetCharacter;
    const tab = { sheets: new Map([['wren', sheet]]) } as PlayerTab;
    const shown = made(change, { [SCENE_SLICE]: scene([], [{ id: 'wren', hp_current: 11, bonus_hp: 4 }, { id: 'tam', hp_current: 9 }]), [PLAYER_TAB_SLICE]: tab });
    expect((shown[SCENE_SLICE] as PlayersScene).shared!.host.characters).toEqual([{ id: 'wren', hp_current: 7, bonus_hp: 2 }, { id: 'tam', hp_current: 9 }]);
    keepsFinds(shown);
    expect((shown[PLAYER_TAB_SLICE] as PlayerTab).sheets.get('wren')).toMatchObject({ hpCurrent: 7, bonusHp: { bonus_hp: 2, bonus_hp_source: { name: 'Reed charm' }, bonus_hp_until_rest: true } });
    expect(sheet.hpCurrent).toBe(11);
  });

  it('clears the bonus on both slices when the blow leaves none, and shows nothing for an input that is not whole', () => {
    // Purpose: 0 bonus left reads as none, as the database stores it; a typing slip is never shown as a value.
    const change = setHp.change!({ character: { id: 'wren', campaignId: CAMPAIGN } as never, hpCurrent: 5, bonusLeft: 0 })!;
    const shown = made(change, { [SCENE_SLICE]: scene([], [{ id: 'wren', hp_current: 9, bonus_hp: 3, bonus_hp_until_rest: true }]), [PLAYER_TAB_SLICE]: { sheets: new Map() } });
    expect((shown[SCENE_SLICE] as PlayersScene).shared!.host.characters[0]).toEqual({ id: 'wren', hp_current: 5, bonus_hp: null, bonus_hp_source: null, bonus_hp_until_rest: false, bonus_hp_ends_at: null });
    keepsFinds(shown);
    expect(setHp.change!({ character: { id: 'wren', campaignId: CAMPAIGN } as never, hpCurrent: 2.5 })).toBeNull();
  });
});

describe('a move shown at once', () => {
  const lamps = { id: 'lamps', name: 'Reed lamp', qty: 5, actorId: null, locationId: 'stash-1', containerLineId: null, equipped: false, version: 3 };

  it("takes part of a stack off the line's count, and leaves where it goes to the read", () => {
    // Purpose: the stash's count drops on the Take; the taker's new line (or the stack it joins) comes with the read.
    const change = moveItem.change!({ line: { id: 'lamps', carrier: stash, version: 3 }, to: wren, qty: 2, of: 5 })!;
    // The line, and the carriers it leaves and joins (the stash's count waits on its own key, pst-2; perf P7b).
    expect(change).toMatchObject({ campaignId: CAMPAIGN, values: [lineKey('lamps'), carrierKey('stash-1'), carrierKey('wren')], versioned: 'lamps' });
    const shown = made(change, { [SCENE_SLICE]: scene([lamps]) });
    expect((shown[SCENE_SLICE] as PlayersScene).shared!.inventory!.lines).toEqual([{ ...lamps, qty: 3 }]);
    keepsFinds(shown);
  });

  it('moves a whole line to its new carrier, and reads a line version from the Scene', () => {
    // Purpose: a whole line shows in its new place at once; a queued move's version is read from the same slice.
    const change = moveItem.change!({ line: { id: 'lamps', carrier: stash, version: 3 }, to: wren, qty: 5, of: 5 })!;
    const shown = made(change, { [SCENE_SLICE]: scene([lamps]) });
    expect((shown[SCENE_SLICE] as PlayersScene).shared!.inventory!.lines).toEqual([{ ...lamps, actorId: 'wren', locationId: null }]);
    keepsFinds(shown);
    const where = storeMapping.version(change)!;
    expect(where.screen).toBe(SCENE_SLICE);
    expect(where.read(scene([{ ...lamps, version: 4 }]))).toBe(4);
    expect(where.read(scene([]))).toBeUndefined();
  });
});

describe('a spend shown at once', () => {
  it("takes the coin out of the character's purse on the Pack, never below 0", () => {
    // Purpose: the coin line drops on the spend; a spend past what the slice holds shows 0, not a negative count.
    const from = { campaignId: CAMPAIGN, actorId: 'wren', locationId: null, ownerUserId: 'sam', archived: false };
    const change = spendCoin.change!({ from, coins: { gold: 3, silver: 9 } })!;
    expect(change).toMatchObject({ campaignId: CAMPAIGN, values: [coinKey('wren')] });
    const pack = { purses: new Map<string, Record<string, number>>([['wren', { gold: 10, silver: 4 }], ['tam', { gold: 2 }]]) } as unknown as PackForPlayers;
    const shown = made(change, { [PACK_SLICE]: pack })[PACK_SLICE] as PackForPlayers;
    expect(shown.purses.get('wren')).toEqual({ gold: 7, silver: 0 });
    expect(shown.purses.get('tam')).toEqual({ gold: 2 });
    expect(spendCoin.change!({ from, coins: { gold: 0 } })).toBeNull();
  });
});

describe("a move's seen version taken at send time, on the stand-in database", () => {
  let world: FakeWorld;
  let sam: CurrentUser;
  let stashOf: CarrierRef;
  let wrenOf: CarrierRef;
  beforeEach(async () => {
    world = createFakeDb();
    const gmId = world.addPerson('priya@weirs.example', 'Priya');
    const samId = world.addPerson('sam@weirs.example', 'Sam');
    const campaign = world.addCampaign('The Eel Weirs', gmId);
    const wrenId = world.addCharacter(campaign, 'Wren', { ownerId: samId });
    world.addMember(campaign, samId, 'player', wrenId);
    sam = { id: samId, roles: { [campaign]: 'player' } };
    world.signInAs(gmId);
    await world.db.from('purses' as never).select('*');
    const stashId = world.tables.locations.find((l) => l.campaign_id === campaign && l.kind === 'stash')!.id as string;
    stashOf = { campaignId: campaign, actorId: null, locationId: stashId, ownerUserId: null, archived: false };
    wrenOf = { campaignId: campaign, actorId: wrenId, locationId: null, ownerUserId: samId, archived: false };
    // The stash's lamps, at version 2: an earlier Take split them after the screen's copy (version 1) was read.
    world.tables.inventory_lines.push({ id: 'lamps', campaign_id: campaign, actor_id: null, location_id: stashId, name: 'Reed lamp', qty: 5, approval: 'approved', container_line_id: null, item_data: {}, source_entry_id: null, version: 2, equipped: false });
    world.signInAs(samId);
  });

  it("sends the version given at send time in place of its copy's, and its copy's when none is given", async () => {
    // Purpose: a second Take queued behind a first is saved with the read's version, where the screen's copy is refused.
    const input = { line: { id: 'lamps', carrier: stashOf, version: 1 }, to: wrenOf, qty: 1, of: 5 };
    expect(await moveItem.run(world.db, sam, input, { requestId: crypto.randomUUID() })).toMatchObject({ ok: false, message: STALE });
    expect(await moveItem.run(world.db, sam, input, { requestId: crypto.randomUUID(), seenVersion: 2 })).toMatchObject({ ok: true, value: { qty: 1, actorId: wrenOf.actorId } });
    expect(world.tables.inventory_lines.find((l) => l.id === 'lamps')).toMatchObject({ qty: 4 });
  });
});

describe("a GM's later move of the same line, on a device with no Scene slice (review of #736, finding 1)", () => {
  let world: FakeWorld;
  let gm: CurrentUser;
  let stashOf: CarrierRef;
  let wrenOf: CarrierRef;
  let unregister: () => void = () => undefined;
  beforeEach(async () => {
    world = createFakeDb();
    const gmId = world.addPerson('priya@weirs.example', 'Priya');
    const samId = world.addPerson('sam@weirs.example', 'Sam');
    const campaign = world.addCampaign('The Eel Weirs', gmId);
    const wrenId = world.addCharacter(campaign, 'Wren', { ownerId: samId });
    world.addMember(campaign, samId, 'player', wrenId);
    gm = { id: gmId, roles: { [campaign]: 'gm' } };
    world.signInAs(gmId);
    await world.db.from('purses' as never).select('*');
    const stashId = world.tables.locations.find((l) => l.campaign_id === campaign && l.kind === 'stash')!.id as string;
    stashOf = { campaignId: campaign, actorId: null, locationId: stashId, ownerUserId: null, archived: false };
    wrenOf = { campaignId: campaign, actorId: wrenId, locationId: null, ownerUserId: samId, archived: false };
    world.tables.inventory_lines.push({ id: 'rope', campaign_id: campaign, actor_id: null, location_id: stashId, name: 'Reed rope', qty: 1, approval: 'approved', container_line_id: null, item_data: {}, source_entry_id: null, version: 1, equipped: false });
    unregister = registerStorePredictions();
  });
  afterEach(() => {
    unregister();
    clearCampaignStores(world.db, null);
  });

  it("sends its screen's copy's version when the line changed after its first move's answer", async () => {
    // Purpose: the GM's store holds no Scene slice, so no read ever replaces the first answer's version: a second move of
    // the same line, after the line changed again (an Undo, a player's move), is sent with its fresh copy, not refused.
    const registry = createRegistry();
    registry.register(moveItem as never);
    const first = await runCommand(registry, world.db, gm, moveItem, { line: { id: 'rope', carrier: stashOf, version: 1 }, to: wrenOf, qty: 1, of: 1 });
    expect(first).toMatchObject({ ok: true, value: { version: 2 } });
    // The line changes again (back to the stash, as an Undo would): version 3, which the GM's screen re-reads.
    Object.assign(world.tables.inventory_lines.find((l) => l.id === 'rope')!, { actor_id: null, location_id: stashOf.locationId, version: 3 });
    const second = await runCommand(registry, world.db, gm, moveItem, { line: { id: 'rope', carrier: stashOf, version: 3 }, to: wrenOf, qty: 1, of: 1 });
    expect(second).toMatchObject({ ok: true, value: { actorId: wrenOf.actorId } });
  });
});
