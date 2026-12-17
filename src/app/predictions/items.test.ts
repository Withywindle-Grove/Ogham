// @vitest-environment jsdom
// The group "Items" (DC6, #891; docs/specs/device-copy.md, The taps): put on, hide from At hand, a stack's count, give
// away and use one up, each shown at once on the Scene's lines, with its Undo; and on the stand-in database, kept when
// agreed, back when refused or unanswered, and a second tap on the same line sent with its fresh version. Invented
// names only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { campaignStore, clearCampaignStores } from '../../core/campaignStore.ts';
import { createRegistry, runCommand, type CurrentUser } from '../../core/commands.ts';
import { lastWentBack, NO_ANSWER, TAP_LIMIT, type StoreChange } from '../../core/commandQueue.ts';
import { undoChange, undoLatest } from '../../core/undo.ts';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import type { PlayersScene } from '../../modules/expedition/sceneForPlayers.ts';
import { carrierKey, equipItem, giveAway, hideFromAtHand, lineKey, setItemQty, useItem, type CarrierRef, type InventoryLine } from '../../modules/inventory/inventory.ts';
import { predictedTaps, registerStorePredictions, SCENE_SLICE, storeMapping } from '../storePredictions.ts';

const CAMPAIGN = 'camp-heron';
const wren: CarrierRef = { campaignId: CAMPAIGN, actorId: 'wren', locationId: null, ownerUserId: 'sam', archived: false };
const stash: CarrierRef = { campaignId: CAMPAIGN, actorId: null, locationId: 'stash-1', ownerUserId: null, archived: false };

/** The Scene answer's `finds` reader: a prediction keeps it (#809). */
const finds = () => null;

function scene(lines: Partial<InventoryLine>[]): PlayersScene {
  return { shared: { inventory: { lines: lines as InventoryLine[], stashId: 'stash-1' }, host: { characters: [] }, finds } } as unknown as PlayersScene;
}

const linesOf = (value: unknown) => (value as PlayersScene).shared!.inventory!.lines;

/** The change's prediction made on the Scene given. */
function shown(change: StoreChange, on: PlayersScene): PlayersScene {
  const slices = storeMapping.slices(change);
  expect(slices.map((s) => s.screen)).toEqual([SCENE_SLICE]);
  return slices[0]!.apply(on) as PlayersScene;
}

/** The change's Undo, from the Scene before the tap, made on the Scene now. */
function undone(change: StoreChange, was: PlayersScene, now: PlayersScene): PlayersScene {
  const back = storeMapping.undo!(change, new Map([[SCENE_SLICE, was]]))!;
  return back.reduce<unknown>((value, { apply }) => apply(value), now) as PlayersScene;
}

const lamp = { id: 'lamp', name: 'Reed lamp', qty: 1, equipped: false, containerLineId: 'sack', atHandHidden: false, version: 4 };
const darts = { id: 'darts', name: 'Heron dart', qty: 6, equipped: false, containerLineId: null, atHandHidden: false, version: 2 };
const sling = { id: 'sling', name: 'Marsh sling', qty: 1, equipped: true, containerLineId: null, modeId: null, version: 7 };

describe('the items group in the registry', () => {
  it('names the five taps of the group', () => {
    // Purpose: each of the group's commands is shown at once through the one registry (no shared file changed).
    expect([...predictedTaps.keys()]).toEqual(expect.arrayContaining(['inventory.equip', 'inventory.atHand', 'inventory.setQty', 'inventory.giveAway', 'item.use']));
  });
});

describe('each command declares its change once', () => {
  it("names the line's key, the stash's count where the count moves, and the line's version only when the copy had one", () => {
    // Purpose: the waiting tag and the fade find the line (and the stash's count); a queued tap knows which version to send.
    expect(equipItem.change!({ line: { id: 'lamp', carrier: wren, version: 4 }, equipped: true })).toEqual({
      campaignId: CAMPAIGN,
      kind: 'inventory.equip',
      values: [lineKey('lamp')],
      versioned: 'lamp',
      payload: { lineId: 'lamp', equipped: true },
    });
    expect(equipItem.change!({ line: { id: 'lamp', carrier: wren }, equipped: false })).not.toHaveProperty('versioned');
    expect(setItemQty.change!({ line: { id: 'darts', carrier: stash, version: 2 }, qty: 5 })!.values).toEqual([lineKey('darts'), carrierKey('stash-1')]);
    expect(hideFromAtHand.change!({ line: { id: 'lamp', carrier: wren }, hidden: true })!.values).toEqual([lineKey('lamp')]);
    expect(useItem.change!({ line: { id: 'darts', carrier: wren, version: 2 }, of: 6, verb: 'Fire', keepModeOf: { id: 'sling', modeId: 'darts' } })!.values).toEqual([lineKey('darts'), lineKey('sling')]);
  });

  it('shows nothing for an input the command refuses by itself', () => {
    // Purpose: a typing slip or a gift to no one is never shown as a value; the command answers it as before.
    expect(setItemQty.change!({ line: { id: 'darts', carrier: wren }, qty: 0 })).toBeNull();
    expect(setItemQty.change!({ line: { id: 'darts', carrier: wren }, qty: 2.5 })).toBeNull();
    expect(giveAway.change!({ line: { id: 'darts', carrier: wren }, qty: 2, of: 6, to: '  ' })).toBeNull();
    expect(giveAway.change!({ line: { id: 'darts', carrier: wren }, qty: 7, of: 6, to: 'Old Marsh' })).toBeNull();
    expect(useItem.change!({ line: { id: 'darts', carrier: wren }, of: 0, verb: 'Fire' })).toBeNull();
  });
});

describe('each tap shown at once on the Scene, and its Undo', () => {
  const before = scene([lamp, darts, sling]);

  it('puts a lamp on (out of its sack) and takes it off; Undo puts both back', () => {
    // Purpose: only what the tap writes changes: equipped, and the container when put on.
    const on = equipItem.change!({ line: { id: 'lamp', carrier: wren, version: 4 }, equipped: true })!;
    const after = shown(on, before);
    expect(linesOf(after)[0]).toEqual({ ...lamp, equipped: true, containerLineId: null });
    expect(linesOf(after).slice(1)).toEqual([darts, sling]);
    expect(after.shared!.finds).toBe(finds);
    expect(linesOf(undone(on, before, after))).toEqual([lamp, darts, sling]);
    const off = equipItem.change!({ line: { id: 'sling', carrier: wren }, equipped: false })!;
    const offShown = shown(off, before);
    expect(linesOf(offShown)[2]).toEqual({ ...sling, equipped: false });
    expect(linesOf(undone(off, before, offShown))[2]).toEqual(sling);
  });

  it('hides a thing from At hand and shows it again with Undo', () => {
    // Purpose: the At hand switch shows at once, and Undo puts it back as it was.
    const hide = hideFromAtHand.change!({ line: { id: 'lamp', carrier: wren }, hidden: true })!;
    const after = shown(hide, before);
    expect(linesOf(after)[0]).toEqual({ ...lamp, atHandHidden: true });
    expect(linesOf(undone(hide, before, after))[0]).toEqual(lamp);
  });

  it("sets a stack's count, 0 and 999 alike, and Undo puts the count back", () => {
    // Purpose: − and + show the new count at once; Undo shows the count before the tap.
    for (const qty of [1, 999]) {
      const change = setItemQty.change!({ line: { id: 'darts', carrier: wren, version: 2 }, qty })!;
      const after = shown(change, before);
      expect(linesOf(after)[1]).toEqual({ ...darts, qty });
      expect(linesOf(undone(change, before, after))[1]).toEqual(darts);
    }
  });

  it('gives part of a stack away (the rest stays) or all of it (the line goes); Undo brings it back in its place', () => {
    // Purpose: a gift outside the party leaves the pack at once; its Undo shows it where it was, not at the end.
    const part = giveAway.change!({ line: { id: 'darts', carrier: wren, version: 2 }, qty: 2, of: 6, to: 'Old Marsh' })!;
    const partShown = shown(part, before);
    expect(linesOf(partShown)[1]).toEqual({ ...darts, qty: 4 });
    expect(linesOf(undone(part, before, partShown))).toEqual([lamp, darts, sling]);
    const all = giveAway.change!({ line: { id: 'darts', carrier: wren, version: 2 }, qty: 6, of: 6, to: 'Old Marsh' })!;
    const allShown = shown(all, before);
    expect(linesOf(allShown)).toEqual([lamp, sling]);
    expect(linesOf(undone(all, before, allShown))).toEqual([lamp, darts, sling]);
    // The line before it gone too since: back first.
    expect(linesOf(undone(all, before, scene([sling])))).toEqual([darts, sling]);
    // Nothing left at all: back alone.
    expect(linesOf(undone(all, before, scene([])))).toEqual([darts]);
  });

  it("uses one up, the last one leaving play, and keeps a weapon's fresh mode; Undo puts back the stack and the mode", () => {
    // Purpose: Fire, Drink, Eat and Use count down at once; ah-3's kept mode shows on the weapon in the same tap.
    const one = useItem.change!({ line: { id: 'darts', carrier: wren, version: 2 }, of: 6, verb: 'Fire' })!;
    expect(linesOf(shown(one, before))[1]).toEqual({ ...darts, qty: 5 });
    const last = useItem.change!({ line: { id: 'lamp', carrier: wren, version: 4 }, of: 1, verb: 'Use' })!;
    const lastShown = shown(last, before);
    expect(linesOf(lastShown)).toEqual([darts, sling]);
    expect(linesOf(undone(last, before, lastShown))).toEqual([lamp, darts, sling]);
    const kept = useItem.change!({ line: { id: 'darts', carrier: wren, version: 2 }, of: 1, verb: 'Fire', keepModeOf: { id: 'sling', modeId: 'darts' } })!;
    const onlyDart = scene([lamp, { ...darts, qty: 1 }, sling]);
    const keptShown = shown(kept, onlyDart);
    expect(linesOf(keptShown)).toEqual([lamp, { ...sling, modeId: 'darts' }]);
    expect(linesOf(undone(kept, onlyDart, keptShown))).toEqual([lamp, { ...darts, qty: 1 }, sling]);
  });

  it('shows a Wield that puts weapons away with them put away at once, and its Undo puts all back', () => {
    // Purpose: #1064 (dc-2 with fx3-11): the prediction shows every line the Wield writes, the weapons it puts away
    // taken out of hand too, and the Undo shown at once brings back what was in hand.
    const hook = { id: 'hook', name: 'Boat hook', qty: 1, equipped: true, containerLineId: null, version: 3 };
    const was = scene([lamp, sling, hook]);
    // The command works out what it puts away from the lines it is given (LR-12): here a two-handed weapon going into
    // the hands beside two weapons in hand.
    const weapons = [
      { ...lamp, category: 'weapon', details: { hands: 2 } },
      { ...sling, category: 'weapon', details: {} },
      { ...hook, category: 'weapon', details: {} },
    ] as unknown as InventoryLine[];
    const wield = equipItem.change!({ line: { id: 'lamp', carrier: wren, version: 4 }, equipped: true, lines: weapons })!;
    expect(wield.values).toEqual([lineKey('lamp'), lineKey('sling'), lineKey('hook')]);
    const after = shown(wield, was);
    expect(linesOf(after)).toEqual([{ ...lamp, equipped: true, containerLineId: null }, { ...sling, equipped: false }, { ...hook, equipped: false }]);
    expect(linesOf(undone(wield, was, after))).toEqual([lamp, sling, hook]);
  });

  it('leaves a Scene without the line as it is, and an Undo with no Scene read before the tap waits for the database', () => {
    // Purpose: a tap on a line this slice does not hold shows nothing there; with nothing read, nothing is guessed back.
    const change = setItemQty.change!({ line: { id: 'darts', carrier: wren }, qty: 3 })!;
    const other = scene([lamp]);
    expect(shown(change, other)).toBe(other);
    expect(storeMapping.undo!(change, new Map())).toEqual([]);
    expect(storeMapping.undo!(giveAway.change!({ line: { id: 'darts', carrier: wren }, qty: 6, of: 6, to: 'Old Marsh' })!, new Map())).toEqual([]);
  });

  it("finds each tap by its line's row, and reads its version from the Scene", () => {
    // Purpose: a toast's Undo on the line finds the tap (#711's `on`); a queued tap reads the version the Scene holds.
    const change = equipItem.change!({ line: { id: 'lamp', carrier: wren, version: 4 }, equipped: true })!;
    expect(storeMapping.row!(change)).toEqual({ table: 'inventory_lines', id: 'lamp' });
    expect(storeMapping.version(change)!.read(before)).toBe(4);
    expect(storeMapping.version(equipItem.change!({ line: { id: 'lamp', carrier: wren }, equipped: true })!)).toBeNull();
  });
});

/** Lets every answer already given run its course. */
async function flush() {
  for (let i = 0; i < 30; i += 1) await Promise.resolve();
}

describe('the items group on the stand-in database', () => {
  let world: FakeWorld;
  let sam: CurrentUser;
  let campaign: string;
  let wrenOf: CarrierRef;
  let db: Db;
  let hang = false;
  let stopSlice: () => void = () => undefined;
  let unregister: () => void = () => undefined;
  const registry = createRegistry();
  for (const command of [equipItem, setItemQty, undoChange]) registry.register(command as never);
  const row = () => world.tables.inventory_lines.find((l) => l.id === 'darts')!;
  const shownLine = () => campaignStore(db, sam.id, campaign).snapshot<PlayersScene>(SCENE_SLICE).value?.shared?.inventory?.lines.find((l) => l.id === 'darts');
  const ref = (version?: number) => ({ id: 'darts', carrier: wrenOf, ...(version === undefined ? {} : { version }) });

  beforeEach(async () => {
    world = createFakeDb();
    const gmId = world.addPerson('priya@weirs.example', 'Priya');
    const samId = world.addPerson('sam@weirs.example', 'Sam');
    campaign = world.addCampaign('The Heron Weirs', gmId);
    const wrenId = world.addCharacter(campaign, 'Wren', { ownerId: samId });
    world.addMember(campaign, samId, 'player', wrenId);
    sam = { id: samId, roles: { [campaign]: 'player' } };
    wrenOf = { campaignId: campaign, actorId: wrenId, locationId: null, ownerUserId: samId, archived: false };
    world.tables.inventory_lines.push({ id: 'darts', campaign_id: campaign, actor_id: wrenId, location_id: null, name: 'Heron dart', qty: 6, approval: 'approved', container_line_id: null, item_data: {}, source_entry_id: null, version: 2, equipped: false });
    world.signInAs(samId);
    // A device whose requests can be made to go unanswered (`hang`): every write waits for ever.
    hang = false;
    const never: unknown = new Proxy(() => undefined, { get: (_t, name) => (name === 'then' ? () => undefined : () => never), apply: () => never });
    db = new Proxy(world.db, { get: (target, name, receiver) => (hang && name === 'from' ? () => never : (Reflect.get(target, name, receiver) as unknown)) });
    unregister = registerStorePredictions();
    // The Scene's slice, read from the stand-in's lines.
    let tick = 0;
    const reader = async () => {
      const lines = world.tables.inventory_lines.map((l) => ({ id: l.id, name: l.name, qty: l.qty, equipped: l.equipped, version: l.version })) as unknown as InventoryLine[];
      return { value: scene(lines), tick: (tick += 1) };
    };
    stopSlice = campaignStore(db, samId, campaign).subscribe(SCENE_SLICE, reader, () => undefined);
    await vi.waitFor(() => expect(shownLine()).toMatchObject({ qty: 6 }));
  });
  afterEach(() => {
    stopSlice();
    unregister();
    clearCampaignStores(db, null);
    vi.useRealTimers();
  });

  it('shows a put-on before the answer and keeps it when the database agrees', async () => {
    // Purpose: the tap's value is on the screen in the tap's own moment, and stays once saved.
    const tap = runCommand(registry, db, sam, equipItem, { line: ref(2), equipped: true });
    expect(shownLine()).toMatchObject({ equipped: true });
    expect(await tap).toMatchObject({ ok: true });
    expect(row()).toMatchObject({ equipped: true });
    expect(shownLine()).toMatchObject({ equipped: true });
    expect(lastWentBack(db, campaign, lineKey('darts'))).toBeNull();
  });

  it('puts a refused tap back with the went-back signal', async () => {
    // Purpose: pst-1, pst-8: a count saved from an old copy goes back, and the screen is told it was refused.
    row().version = 5;
    const tap = runCommand(registry, db, sam, setItemQty, { line: ref(2), qty: 4 });
    expect(shownLine()).toMatchObject({ qty: 4 });
    expect(await tap).toMatchObject({ ok: false, reason: 'stale' });
    expect(shownLine()).toMatchObject({ qty: 6 });
    expect(lastWentBack(db, campaign, lineKey('darts'))).toMatchObject({ reason: 'refused', silent: false });
  });

  it('puts an unanswered tap back with "Not saved" at the time limit', async () => {
    // Purpose: pst-9: with no answer, the count goes back and the screen says it was not saved.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    hang = true;
    const tap = runCommand(registry, db, sam, setItemQty, { line: ref(2), qty: 5 });
    expect(shownLine()).toMatchObject({ qty: 5 });
    vi.advanceTimersByTime(TAP_LIMIT);
    await flush();
    expect(await tap).toEqual({ ok: false, reason: 'failed', message: NO_ANSWER });
    expect(shownLine()).toMatchObject({ qty: 6 });
    expect(lastWentBack(db, campaign, lineKey('darts'))).toMatchObject({ reason: 'no-answer', message: NO_ANSWER });
    hang = false;
  });

  it('shows a second tap on the same line at once and saves both, the second with the version after the first', async () => {
    // Purpose: pst-2: − tapped twice shows 5 then 4 at once, and the second is not refused as stale.
    const first = runCommand(registry, db, sam, setItemQty, { line: ref(2), qty: 5 });
    const second = runCommand(registry, db, sam, setItemQty, { line: ref(2), qty: 4 });
    expect(shownLine()).toMatchObject({ qty: 4 });
    expect(await first).toMatchObject({ ok: true });
    expect(await second).toMatchObject({ ok: true });
    expect(row()).toMatchObject({ qty: 4 });
  });

  it("shows the toast's Undo at once, and leaves the line as the log's Undo does", async () => {
    // Purpose: Undo is as quick as the tap; both doors put the count back to 6.
    expect(await runCommand(registry, db, sam, setItemQty, { line: ref(2), qty: 3 })).toMatchObject({ ok: true });
    const undo = undoLatest(registry, db, sam, campaign, setItemQty.name, { table: 'inventory_lines', id: 'darts' });
    expect(shownLine()).toMatchObject({ qty: 6 });
    expect(await undo).toMatchObject({ kind: 'undone', result: { ok: true } });
    expect(row()).toMatchObject({ qty: 6 });
    const byToast = row().qty;

    const version = row().version as number;
    expect(await runCommand(registry, db, sam, setItemQty, { line: ref(version), qty: 3 })).toMatchObject({ ok: true });
    const event = world.tables.events.filter((e) => e.type === setItemQty.name).at(-1)!;
    expect(await runCommand(registry, db, sam, undoChange, { campaignId: campaign, eventId: event.id as string, authorUserId: sam.id })).toMatchObject({ ok: true });
    expect(row().qty).toBe(byToast);
  });
});
