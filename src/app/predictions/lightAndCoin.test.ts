// @vitest-environment jsdom
// The groups "Light" and "Coin" of docs/specs/device-copy.md, The taps (DC7, #892): each tap's change on the store's
// slices, its Undo from the slices as they were before it, and on a stand-in database answered by hand, a give kept,
// refused and unanswered, and a second light tap queued behind a first. Invented names only (Wren, Tam, herons).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { campaignStore, clearCampaignStores, TICK_SETTLE, type StoreAnswer, type StoreReader } from '../../core/campaignStore.ts';
import { lastWentBack, NO_ANSWER, TAP_LIMIT, waitingSince, type StoreChange } from '../../core/commandQueue.ts';
import { createRegistry, runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { douseLight, keepLightLit, lightKey, lightLight, refillLight, type CharacterLight, type LightOption } from '../../modules/expedition/lightPlay.ts';
import type { PlayersScene } from '../../modules/expedition/sceneForPlayers.ts';
import type { PackForPlayers } from '../../modules/inventory/packForPlayers.ts';
import { addCoin, coinKey, giveCoin, takeCoin, type PurseRef } from '../../modules/inventory/purse.ts';
import { PACK_SLICE, SCENE_SLICE, registerStorePredictions, storeMapping } from '../storePredictions.ts';

const CAMPAIGN = 'camp-heron';
const sam: CurrentUser = { id: 'sam', roles: { [CAMPAIGN]: 'player' } };
const wrenRef = { id: 'wren', campaignId: CAMPAIGN, ownerUserId: 'sam' };

/** Wren's light row: a torch lit at 100 that burns 600 and warns at 60, version 4. */
const torch: CharacterLight = {
  id: 'light-wren', actorId: 'wren', campaignId: CAMPAIGN, lineId: 'line-torch', typeId: 'reed-torch', name: 'Reed torch', litAt: 100, burnSeconds: 600,
  fullSeconds: 600, warnSeconds: 60, leftSeconds: null, consumed: true, fuelItem: null, keepLit: false, outAt: null, spellId: null, version: 4,
};
const tamLight: CharacterLight = { ...torch, id: 'light-tam', actorId: 'tam', name: 'Glow moss', lineId: 'line-moss', litAt: null };

/** A light option: a line of the pack and its light type. */
function option(line: Partial<LightOption['line']> & { id: string; name: string }, type: Partial<LightOption['type']> & { id: string }): LightOption {
  return {
    line: { qty: 1, version: 1, needsFuel: false, fuelLeftSeconds: null, ...line },
    type: { name: '', seconds: 600, warnSeconds: 60, consumed: true, fuel: null, ...type } as LightOption['type'],
    unit: null,
    radius: null,
  };
}

/** The Scene's answer `finds` reader, which a prediction keeps (#809). */
const finds = () => null;

/** A Scene slice holding these light rows, the clock at `now`, and the hour track's lit lights as the read names them. */
function scene(lights: CharacterLight[], now = 400): PlayersScene {
  const named = lights.filter((l) => l.litAt !== null).map((l) => ({ id: l.actorId, litAt: l.litAt!, seconds: l.burnSeconds, warnSeconds: l.warnSeconds, name: `${l.actorId}'s light`, typeId: l.typeId }));
  return {
    shared: { lights, finds },
    time: { scene: { clock: { seconds: now } }, lights: named, names: new Map([['wren', 'Wren'], ['tam', 'Tam']]) },
  } as unknown as PlayersScene;
}

/** Makes each of a change's slice predictions on the value given for that slice. */
function made(change: StoreChange, values: Record<string, unknown>) {
  return Object.fromEntries(storeMapping.slices(change).map(({ screen, apply }) => [screen, apply(values[screen])]));
}

/** Makes a change's Undo, from the values before the tap, on the values given (each slice's now). */
function undone(change: StoreChange, was: Record<string, unknown>, now: Record<string, unknown>) {
  return Object.fromEntries(storeMapping.undo!(change, new Map(Object.entries(was)))!.map(({ screen, apply }) => [screen, apply(now[screen])]));
}

const shownScene = (shown: Record<string, unknown>) => shown[SCENE_SLICE] as PlayersScene;
const wrenOf = (s: PlayersScene) => s.shared!.lights.find((l) => l.actorId === 'wren')!;

describe('a light tap shown at once', () => {
  it('lights the line at the clock now, burning on from the time it kept, and names it on the hour track', () => {
    // Purpose: Light shows the light lit at once, with the time the person's copy says it has, on both readers of it.
    const out = { ...torch, litAt: null, leftSeconds: 250 };
    const change = lightLight.change!({ character: wrenRef, light: out, option: option({ id: 'line-torch', name: 'Reed torch' }, { id: 'reed-torch' }) })!;
    expect(change).toMatchObject({ campaignId: CAMPAIGN, values: [lightKey('wren')], versioned: 'light-wren' });
    const shown = shownScene(made(change, { [SCENE_SLICE]: scene([out, tamLight]) }));
    expect(wrenOf(shown)).toMatchObject({ litAt: 400, burnSeconds: 250, leftSeconds: null, outAt: null, version: 4 });
    expect(shown.shared!.lights[1]).toBe(tamLight);
    expect(shown.time!.lights).toEqual([{ id: 'wren', litAt: 400, seconds: 250, warnSeconds: 60, name: "Wren’s reed torch", typeId: 'reed-torch', who: 'Wren', lightName: 'Reed torch', spell: false }]);
    expect(shown.shared!.finds).toBe(finds);
  });

  it("lights another kind from its type's length, or a holder from the fuel kept on its line, and leaves Keep lit to the read", () => {
    // Purpose: a new light takes its own length; Keep lit's turn-off for a new kind is the database's, so it waits.
    const kept = { ...torch, litAt: null, outAt: 700, keepLit: true };
    const lantern = option({ id: 'line-lantern', name: 'Storm lantern', fuelLeftSeconds: 90 }, { id: 'storm-lantern', name: 'Storm lantern', seconds: 900, consumed: false, fuel: 'lamp-oil' });
    const shown = wrenOf(shownScene(made(lightLight.change!({ character: wrenRef, light: kept, option: lantern })!, { [SCENE_SLICE]: scene([kept]) })));
    expect(shown).toMatchObject({ lineId: 'line-lantern', typeId: 'storm-lantern', name: 'Storm lantern', burnSeconds: 90, fullSeconds: 900, consumed: false, fuelItem: 'lamp-oil', outAt: null, keepLit: true });
    const fresh = wrenOf(shownScene(made(lightLight.change!({ character: wrenRef, light: kept, option: { ...lantern, line: { ...lantern.line, fuelLeftSeconds: null } } })!, { [SCENE_SLICE]: scene([kept]) })));
    expect(fresh.burnSeconds).toBe(900);
  });

  it('puts the light out with its time left at the clock now, and takes it off the hour track', () => {
    // Purpose: Put out shows at once, keeping the time left the database keeps (lit at 100, 600 long, now 400: 300).
    const change = douseLight.change!({ character: wrenRef, light: torch })!;
    const shown = shownScene(made(change, { [SCENE_SLICE]: scene([torch]) }));
    expect(wrenOf(shown)).toMatchObject({ litAt: null, leftSeconds: 300, burnSeconds: 600 });
    expect(shown.time!.lights).toEqual([]);
  });

  it('turns Keep lit on and changes nothing else', () => {
    // Purpose: the switch shows its new place at once; the light's time is not touched.
    const change = keepLightLit.change!({ character: wrenRef, light: torch, keep: true })!;
    const before = scene([torch]);
    const shown = shownScene(made(change, { [SCENE_SLICE]: before }));
    expect(wrenOf(shown)).toEqual({ ...torch, keepLit: true });
    expect(shown.time!.lights).toEqual([{ ...before.time!.lights[0], name: "Wren’s reed torch", who: 'Wren', lightName: 'Reed torch', spell: false }]);
  });

  it('refills a holder for its whole length from now, and refills and lights another holder as it is lit', () => {
    // Purpose: Refill and Refill and light show at once; the fuel the refill uses up is the database's (the read's).
    const lamp = { ...torch, lineId: 'line-lamp', name: 'Lamp', fuelItem: 'lamp-oil', consumed: false, fullSeconds: 900, litAt: null, outAt: 300 };
    expect(wrenOf(shownScene(made(refillLight.change!({ character: wrenRef, light: lamp })!, { [SCENE_SLICE]: scene([lamp]) })))).toMatchObject({ litAt: 400, burnSeconds: 900, outAt: null, leftSeconds: null });
    const other = option({ id: 'line-lantern', name: 'Storm lantern' }, { id: 'storm-lantern', seconds: 720, fuel: 'lamp-oil', consumed: false });
    const cast = { ...lamp, spellId: 'spark' };
    const lit = wrenOf(shownScene(made(refillLight.change!({ character: wrenRef, light: cast, option: other })!, { [SCENE_SLICE]: scene([cast]) })));
    expect(lit).toMatchObject({ lineId: 'line-lantern', name: 'Storm lantern', burnSeconds: 720, fullSeconds: 720, consumed: false, litAt: 400, spellId: 'spark' });
  });

  it("shows nothing at once for a character with no light row yet, a light that isn't theirs, or a refill with no length", () => {
    // Purpose: a first light (its row is made by the database) and a mismatched copy wait for the database, as today.
    expect(lightLight.change!({ character: wrenRef, light: null, option: option({ id: 'line-torch', name: 'Reed torch' }, { id: 'reed-torch' }) })).toBeNull();
    expect(douseLight.change!({ character: wrenRef, light: tamLight })).toBeNull();
    expect(refillLight.change!({ character: wrenRef, light: { ...torch, fullSeconds: null } })).toBeNull();
  });

  it("leaves the slice as it is when it doesn't hold the light, and reads the row's version and row from the Scene", () => {
    // Purpose: a light the read no longer holds is left to the read; a queued light tap's version comes from the same slice.
    const change = douseLight.change!({ character: wrenRef, light: torch })!;
    const empty = scene([]);
    expect(made(change, { [SCENE_SLICE]: empty })[SCENE_SLICE]).toBe(empty);
    expect(storeMapping.version(change)!.read(scene([torch]))).toBe(4);
    expect(storeMapping.row!(change)).toEqual({ table: 'character_lights', id: 'light-wren' });
  });

  it('puts the light back as it was before the tap on both readers, leaving what the tap did not set', () => {
    // Purpose: an Undo of Put out shows the light lit again at once, as the Scene held it; the hour track names it again.
    const change = douseLight.change!({ character: wrenRef, light: torch })!;
    const was = { [SCENE_SLICE]: scene([torch]) };
    const now = made(change, was);
    (shownScene(now).shared!.lights as CharacterLight[])[0] = { ...wrenOf(shownScene(now)), keepLit: true };
    const back = shownScene(undone(change, was, now));
    expect(wrenOf(back)).toEqual({ ...torch, keepLit: true });
    expect(back.time!.lights).toEqual([{ id: 'wren', litAt: 100, seconds: 600, warnSeconds: 60, name: "Wren’s reed torch", typeId: 'reed-torch', who: 'Wren', lightName: 'Reed torch', spell: false }]);
    expect(storeMapping.undo!(change, new Map())).toEqual([]);
  });
});

describe('a give or a take of coin shown at once', () => {
  const ref = (over: Partial<PurseRef>): PurseRef => ({ campaignId: CAMPAIGN, actorId: null, locationId: null, ownerUserId: null, archived: false, ...over });
  const wren = ref({ actorId: 'wren', ownerUserId: 'sam' });
  const tam = ref({ actorId: 'tam', ownerUserId: 'kit' });
  const stash = ref({ locationId: 'stash-1' });
  const pack = (purses: [string, Record<string, number>][], stashes: [string, Record<string, number>][] = []) =>
    ({ purses: new Map(purses), stashCoins: new Map(stashes) }) as unknown as PackForPlayers;
  const packOf = (shown: Record<string, unknown>) => shown[PACK_SLICE] as PackForPlayers;

  it("takes the coin out of the giver's purse and into the stash's, never below 0", () => {
    // Purpose: Put in shows both purses changed at once; a coin the giver lacks shows as 0, the database refuses it.
    const change = giveCoin.change!({ from: wren, to: stash, coins: { heron: 5, bit: 3 } })!;
    expect(change).toMatchObject({ campaignId: CAMPAIGN, values: [coinKey('wren'), coinKey('stash-1')] });
    const shown = packOf(made(change, { [PACK_SLICE]: pack([['wren', { heron: 8, bit: 1 }]], [['stash-1', { heron: 2 }]]) }));
    expect(shown.purses.get('wren')).toEqual({ heron: 3, bit: 0 });
    expect(shown.stashCoins.get('stash-1')).toEqual({ heron: 7, bit: 3 });
  });

  it("leaves a receiver's purse the slice doesn't hold, and takes from the stash into the taker's", () => {
    // Purpose: another living character's purse is not read by a player, so only the giver's shows; a take shows both.
    const give = packOf(made(giveCoin.change!({ from: wren, to: tam, coins: { heron: 2 } })!, { [PACK_SLICE]: pack([['wren', { heron: 8 }]]) }));
    expect([...give.purses]).toEqual([['wren', { heron: 6 }]]);
    const take = packOf(made(takeCoin.change!({ from: { ...stash, downOrDead: false }, to: wren, coins: { heron: 4 } })!, { [PACK_SLICE]: pack([['wren', {}]], [['stash-1', { heron: 10 }]]) }));
    expect(take.purses.get('wren')).toEqual({ heron: 4 });
    expect(take.stashCoins.get('stash-1')).toEqual({ heron: 6 });
  });

  it('shows nothing at once for an amount the database refuses, and leaves the GM\'s give to its purse as today', () => {
    // Purpose: a typing slip is never shown as a value; purse.add shows on no slice the GM reads, so it waits as before.
    expect(giveCoin.change!({ from: wren, to: stash, coins: { heron: 0 } })).toBeNull();
    expect(addCoin.change).toBeUndefined();
  });

  it('puts the moved coins back on both purses as the Pack held them, a coin the tap did not touch as it is now', () => {
    // Purpose: an Undo of a give shows both purses as before it; another coin keeps its read; no row (found by key).
    const change = giveCoin.change!({ from: wren, to: stash, coins: { heron: 5 } })!;
    const was = { [PACK_SLICE]: pack([['wren', { heron: 8 }]], [['stash-1', { heron: 2 }]]) };
    const back = packOf(undone(change, was, { [PACK_SLICE]: pack([['wren', { heron: 3, bit: 2 }]], [['stash-1', { heron: 7 }]]) }));
    expect(back.purses.get('wren')).toEqual({ heron: 8, bit: 2 });
    expect(back.stashCoins.get('stash-1')).toEqual({ heron: 2 });
    expect(storeMapping.row!(change)).toBeNull();
  });

  it("undoes a give as its opposite on the purses now, so a change since the tap stays (review B4)", () => {
    // Purpose: Wren puts 5 herons in the stash (2 to 7); Tam adds 10 there; Wren's Undo shows 12 in the stash, not 2.
    const change = giveCoin.change!({ from: wren, to: stash, coins: { heron: 5 } })!;
    const was = { [PACK_SLICE]: pack([['wren', { heron: 8 }]], [['stash-1', { heron: 2 }]]) };
    const back = packOf(undone(change, was, { [PACK_SLICE]: pack([['wren', { heron: 3 }]], [['stash-1', { heron: 17 }]]) }));
    expect(back.stashCoins.get('stash-1')).toEqual({ heron: 12 });
    expect(back.purses.get('wren')).toEqual({ heron: 8 });
    // A giver short of the coin gave what it had (the tap showed 0): its Undo gives back that much, never more.
    const short = giveCoin.change!({ from: wren, to: stash, coins: { heron: 5 } })!;
    const shortBack = packOf(undone(short, { [PACK_SLICE]: pack([['wren', { heron: 3 }]], [['stash-1', {}]]) }, { [PACK_SLICE]: pack([['wren', { heron: 0 }]], [['stash-1', { heron: 5 }]]) }));
    expect(shortBack.purses.get('wren')).toEqual({ heron: 3 });
    expect(shortBack.stashCoins.get('stash-1')).toEqual({ heron: 0 });
  });
});

// On a stand-in database whose rpc calls the test answers by hand (as src/core/commandQueue.test.ts does).

type Answer = { data: unknown; error: { code?: string; message: string; details?: string } | null };
interface Call {
  name: string;
  args: Record<string, unknown>;
  answer: (answer: Answer) => Promise<void>;
}

/** Lets every answer already given run its course. */
async function flush() {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}

/** A device whose store shows the slice `screen`, first read as `first`; its reads and rpc calls are answered by hand. */
async function device<T>(screen: string, first: T) {
  const calls: Call[] = [];
  const reads: ((answer: StoreAnswer<T>) => void)[] = [];
  const db = {
    channel: () => {
      const channel = { on: () => channel, subscribe: () => channel };
      return channel;
    },
    removeChannel: async () => 'ok',
    // The purse row a coin change answers, read after its rpc (FX3-15, #941): answered at once.
    from: () => {
      const read = { select: () => read, eq: () => read, maybeSingle: async () => ({ data: { id: 'purse-wren' }, error: null }) };
      return read;
    },
    rpc: (name: string, args: Record<string, unknown>) => {
      let resolve: (answer: Answer) => void = () => undefined;
      const answered = new Promise<Answer>((done) => (resolve = done));
      calls.push({ name, args, answer: async (answer) => (resolve(answer), await flush()) });
      const builder = {
        setHeader: () => builder,
        abortSignal: () => builder,
        then: <A, B>(onDone?: (value: Answer) => A, onFail?: (reason: unknown) => B) => answered.then(onDone, onFail),
      };
      return builder;
    },
  } as unknown as Db;
  const store = campaignStore(db, sam.id, CAMPAIGN);
  const reader: StoreReader<T> = () => new Promise((done) => reads.push(done));
  const stop = store.subscribe(screen, reader, () => undefined);
  reads[0]!({ value: first, tick: 1 });
  await flush();
  vi.advanceTimersByTime(TICK_SETTLE);
  return { db, calls, reads, store, stop };
}

describe('light and coin taps on the stand-in database (DC7, #892)', () => {
  const registry = createRegistry();
  for (const command of [giveCoin, douseLight, keepLightLit]) registry.register(command as never);
  const wren = { campaignId: CAMPAIGN, actorId: 'wren', locationId: null, ownerUserId: 'sam', archived: false };
  const stash = { campaignId: CAMPAIGN, actorId: null, locationId: 'stash-1', ownerUserId: null, archived: false };
  const packOf = (coins: number, stashed: number) => ({ purses: new Map([['wren', { heron: coins }]]), stashCoins: new Map([['stash-1', { heron: stashed }]]) }) as unknown as PackForPlayers;
  let unregister: () => void = () => undefined;
  const dbs: Db[] = [];
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    unregister = registerStorePredictions();
  });
  afterEach(() => {
    unregister();
    for (const db of dbs.splice(0)) clearCampaignStores(db, null);
    vi.useRealTimers();
  });

  /** The coin Wren and the stash show now. */
  const shown = (d: Awaited<ReturnType<typeof device<PackForPlayers>>>) => {
    const pack = d.store.snapshot<PackForPlayers>(PACK_SLICE).value!;
    return [pack.purses.get('wren')!.heron, pack.stashCoins.get('stash-1')!.heron];
  };

  it('shows a give before its answer and keeps it when the database agrees', async () => {
    // Purpose: Put in shows both purses changed in the tap's moment, and the value waits until the answer.
    const d = await device(PACK_SLICE, packOf(10, 0));
    dbs.push(d.db);
    const done = runCommand(registry, d.db, sam, giveCoin, { from: wren, to: stash, coins: { heron: 4 } });
    expect(shown(d)).toEqual([6, 4]);
    expect(d.calls.map((c) => c.name)).toEqual(['purse_give']);
    expect(waitingSince(d.db, CAMPAIGN, coinKey('wren'))).not.toBeNull();
    await d.calls[0]!.answer({ data: null, error: null });
    await expect(done).resolves.toMatchObject({ ok: true });
    expect(shown(d)).toEqual([6, 4]);
    expect(waitingSince(d.db, CAMPAIGN, coinKey('stash-1'))).toBeNull();
    d.stop();
  });

  it('puts the coin back when the database refuses the give, with the went-back signal on both purses', async () => {
    // Purpose: pst-1: a refused give shows the purses as they were, and the fade and error toast are told why.
    const d = await device(PACK_SLICE, packOf(10, 0));
    dbs.push(d.db);
    const done = runCommand(registry, d.db, sam, giveCoin, { from: wren, to: stash, coins: { heron: 4 } });
    await d.calls[0]!.answer({ data: null, error: { code: 'GR422', message: 'short', details: JSON.stringify({ name: 'Wren', coin: 'heron', has: 2 }) } });
    await expect(done).resolves.toMatchObject({ ok: false, message: 'Wren has 2 heron.' });
    expect(shown(d)).toEqual([10, 0]);
    expect(lastWentBack(d.db, CAMPAIGN, coinKey('wren'))).toMatchObject({ reason: 'refused', silent: false });
    expect(lastWentBack(d.db, CAMPAIGN, coinKey('stash-1'))).toMatchObject({ reason: 'refused' });
    d.stop();
  });

  it('puts the coin back with "Not saved" when the give has no answer in time, and reads once', async () => {
    // Purpose: pst-9: an unanswered give goes back and says so; one read of the Pack follows.
    const d = await device(PACK_SLICE, packOf(10, 0));
    dbs.push(d.db);
    const done = runCommand(registry, d.db, sam, giveCoin, { from: wren, to: stash, coins: { heron: 4 } });
    vi.advanceTimersByTime(TAP_LIMIT);
    await flush();
    await expect(done).resolves.toEqual({ ok: false, reason: 'failed', message: NO_ANSWER });
    expect(shown(d)).toEqual([10, 0]);
    expect(lastWentBack(d.db, CAMPAIGN, coinKey('wren'))).toMatchObject({ reason: 'no-answer', message: NO_ANSWER });
    expect(d.reads).toHaveLength(2);
    d.stop();
  });

  it("shows a second light tap at once while the first waits, and sends it with the first answer's version", async () => {
    // Purpose: pst-2: Put out then Keep lit, tapped together, both show at once and the second is not refused as stale.
    const d = await device(SCENE_SLICE, scene([torch]));
    dbs.push(d.db);
    const first = runCommand(registry, d.db, sam, douseLight, { character: wrenRef, light: torch });
    const second = runCommand(registry, d.db, sam, keepLightLit, { character: wrenRef, light: torch, keep: true });
    expect(wrenOf(d.store.snapshot<PlayersScene>(SCENE_SLICE).value!)).toMatchObject({ litAt: null, leftSeconds: 300, keepLit: true });
    expect(d.calls.map((c) => c.name)).toEqual(['douse_light']);
    await d.calls[0]!.answer({ data: { ...rowOf(torch), lit_at: null, left_seconds: 300, version: 5 }, error: null });
    await expect(first).resolves.toMatchObject({ ok: true });
    expect(d.calls.map((c) => c.name)).toEqual(['douse_light', 'keep_light_lit']);
    expect(d.calls[1]!.args).toMatchObject({ keep: true, seen_version: 5 });
    await d.calls[1]!.answer({ data: { ...rowOf(torch), lit_at: null, left_seconds: 300, keep_lit: true, version: 6 }, error: null });
    await expect(second).resolves.toMatchObject({ ok: true });
    d.stop();
  });
});

/** A light row as the database returns it. */
function rowOf(light: CharacterLight): Record<string, unknown> {
  return {
    id: light.id, actor_id: light.actorId, campaign_id: light.campaignId, line_id: light.lineId, type_id: light.typeId, name: light.name, lit_at: light.litAt,
    burn_seconds: light.burnSeconds, full_seconds: light.fullSeconds, warn_seconds: light.warnSeconds, left_seconds: light.leftSeconds, consumed: light.consumed,
    fuel_item: light.fuelItem, keep_lit: light.keepLit, out_at: light.outAt, spell_id: light.spellId, version: light.version,
  };
}
