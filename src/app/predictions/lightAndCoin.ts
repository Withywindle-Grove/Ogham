// The groups "Light" and "Coin" of docs/specs/device-copy.md, The taps (DC7, #892): the light's four taps and the
// coin's give and take, shown at once, with their Undo shown at once (DC1's mechanism, #884).
//
//   - A light tap (`light.light`, `light.douse`, `light.refill`, `light.keepLit`): the character's light row in the
//     Scene's slice (`shared.lights`, which the Player screen's light reads) and its named lit light in the time part
//     (`time.lights`, the hour track's). Lit at the slice's clock now; put out with its time left at the clock now (as
//     the light's own line shows it). What the database works out beside it (Keep lit turned off for a new kind of
//     light, a holder's fuel kept on its line, the fuel item a refill uses up) shows with the read that follows. A
//     light tap is versioned by the light row, read from the Scene's slice, as a move is by its line. No screen offers
//     `light.keepLit` now (#1132; it stays for a tap queued before), and nothing here shows a light lit again at
//     burnout: no light relights itself.
//   - A give or a take (`purse.give`, `purse.take`): the coin out of one purse and into the other, in the Pack tab's
//     slice (`purses` for a character, `stashCoins` for a stash), the giver never below 0. A purse the slice does not
//     hold (another living character's: the read rule sends none) is left alone.
//   - `purse.add` is the GM's alone, and no store slice the GM's device reads shows a purse: it stays as today.
//
// Each Undo puts back, on each slice, the values its tap set as the slice held them before the tap.
import type { StoreChange } from '../../core/commandQueue.ts';
import type { StorePrediction } from '../../core/storeHeld.ts';
import { readPartyLights, type CharacterLight, type LightChange } from '../../modules/expedition/lightPlay.ts';
import type { PlayersScene } from '../../modules/expedition/sceneForPlayers.ts';
import type { PackForPlayers } from '../../modules/inventory/packForPlayers.ts';
import type { CoinHolder, CoinMoveChange, Coins } from '../../modules/inventory/purse.ts';
import { PACK_SLICE, SCENE_SLICE, type PredictionGroup, type SlicePrediction } from '../storeSlices.ts';

// The light ------------------------------------------------------------------------------------------------------

/** The light row as the tap leaves it, at the clock's time `now`. */
function lightAfter(light: CharacterLight, change: LightChange, now: number): CharacterLight {
  const set = { ...light, ...change.set };
  if (change.at === 'lit') return { ...set, litAt: now, leftSeconds: null, outAt: null };
  if (change.at === 'out' && light.litAt !== null) {
    return { ...set, litAt: null, leftSeconds: light.burnSeconds === null ? null : Math.max(1, light.litAt + light.burnSeconds - now) };
  }
  return set;
}

/** The Scene with the character's light row replaced by `row(light)`, and its named lit light made again from it. */
function withLight(scene: PlayersScene, actorId: string, row: (light: CharacterLight, now: number) => CharacterLight): PlayersScene {
  const shared = scene.shared;
  const light = shared?.lights.find((l) => l.actorId === actorId);
  if (!shared || !light) return scene;
  const now = scene.time?.scene.clock?.seconds ?? 0;
  const after = row(light, now);
  const lights = shared.lights.map((l) => (l === light ? after : l));
  const time = scene.time;
  if (!time) return { ...scene, shared: { ...shared, lights } };
  // The hour track's lit lights, named as the read names them (one per character, `id` the character's).
  const [named] = readPartyLights([after], [{ id: actorId, name: time.names.get(actorId) ?? '' }]);
  const at = time.lights.findIndex((l) => l.id === actorId);
  const party = at < 0 ? [...time.lights, ...(named ? [named] : [])] : time.lights.flatMap((l, i) => (i !== at ? [l] : named ? [named] : []));
  return { ...scene, shared: { ...shared, lights }, time: { ...time, lights: party } };
}

/** A light tap on the Scene's slice. */
export function lightOnScene(change: LightChange): StorePrediction {
  return (value) => withLight(value as PlayersScene, change.actorId, (light, now) => lightAfter(light, change, now));
}

/** The light row's columns a tap sets (always its time's three), named as the row names them. */
function setColumns(change: LightChange): (keyof CharacterLight)[] {
  return [...(Object.keys(change.set) as (keyof CharacterLight)[]), ...(change.at === null ? [] : (['litAt', 'leftSeconds', 'outAt'] as const))];
}

/** A light tap's Undo: the columns it set, back as the Scene's row held them before the tap. */
function lightBack(change: LightChange, was: ReadonlyMap<string, unknown>): SlicePrediction[] {
  const before = (was.get(SCENE_SLICE) as PlayersScene | undefined)?.shared?.lights.find((l) => l.actorId === change.actorId);
  if (!before) return [];
  const columns = setColumns(change);
  const apply: StorePrediction = (value) =>
    withLight(value as PlayersScene, change.actorId, (light) => ({ ...light, ...Object.fromEntries(columns.map((column) => [column, before[column]])) }));
  return [{ screen: SCENE_SLICE, apply }];
}

/** The version of a light row in the Scene's slice (undefined: not there). */
export function lightVersionOnScene(lightId: string): (value: unknown) => number | undefined {
  return (value) => (value as PlayersScene).shared?.lights.find((l) => l.id === lightId)?.version;
}

// The coin -------------------------------------------------------------------------------------------------------

/** The Pack's purses with `holder`'s coin changed by `coin` (the stash's by its place); a purse not held is left. */
function withCoins(pack: PackForPlayers, holder: CoinHolder, coin: (coins: Coins) => Coins): PackForPlayers {
  const [field, id] = holder.actorId !== null ? (['purses', holder.actorId] as const) : (['stashCoins', holder.locationId] as const);
  const coins = id === null ? undefined : pack[field].get(id);
  if (!coins || id === null) return pack;
  const map = new Map(pack[field]);
  map.set(id, coin(coins));
  return { ...pack, [field]: map };
}

/** The Pack with the coin moved: out of `from` (each never below 0) and into `to`. */
export function coinMoveOnPack(change: CoinMoveChange): StorePrediction {
  return (value) => {
    const out = withCoins(value as PackForPlayers, change.from, (coins) => {
      const left: Record<string, number> = { ...coins };
      for (const [coin, n] of Object.entries(change.coins)) left[coin] = Math.max(0, (left[coin] ?? 0) - n);
      return left;
    });
    return withCoins(out, change.to, (coins) => {
      const more: Record<string, number> = { ...coins };
      for (const [coin, n] of Object.entries(change.coins)) more[coin] = (more[coin] ?? 0) + n;
      return more;
    });
  };
}

/**
 * A give's or a take's Undo: the move's opposite on what the purses hold now, so a coin that changed since the tap keeps
 * that change (review B4). The giver gets back what it had then, at most the move; the receiver gives the move back,
 * never below 0. A purse the Pack did not hold before the tap is left as it is.
 */
function coinMoveBack(change: CoinMoveChange, was: ReadonlyMap<string, unknown>): SlicePrediction[] {
  const before = was.get(PACK_SLICE) as PackForPlayers | undefined;
  if (!before) return [];
  const heldBefore = (holder: CoinHolder) => (holder.actorId !== null ? before.purses.get(holder.actorId) : holder.locationId !== null ? before.stashCoins.get(holder.locationId) : undefined);
  const back = (holder: CoinHolder, by: (n: number, then: number, now: number) => number) => (pack: PackForPlayers) => {
    const then = heldBefore(holder);
    if (!then) return pack;
    return withCoins(pack, holder, (coins) => {
      const put: Record<string, number> = { ...coins };
      for (const [coin, n] of Object.entries(change.coins)) put[coin] = by(n, then[coin] ?? 0, put[coin] ?? 0);
      return put;
    });
  };
  const toGiver = back(change.from, (n, then, now) => now + Math.min(then, n));
  const fromReceiver = back(change.to, (n, _then, now) => Math.max(0, now - n));
  return [{ screen: PACK_SLICE, apply: (value) => fromReceiver(toGiver(value as PackForPlayers)) }];
}

const light = (change: StoreChange) => change.payload as LightChange;
const coin = (change: StoreChange) => change.payload as CoinMoveChange;

/** Each light tap: on the Scene, versioned by its row, found by its row for the toast's Undo. */
const lightTap = {
  slices: (change: StoreChange) => [{ screen: SCENE_SLICE, apply: lightOnScene(light(change)) }],
  version: (change: StoreChange) => (change.versioned === undefined ? null : { screen: SCENE_SLICE, read: lightVersionOnScene(change.versioned) }),
  undo: (change: StoreChange, was: ReadonlyMap<string, unknown>) => lightBack(light(change), was),
  row: (change: StoreChange) => (change.versioned === undefined ? null : { table: 'character_lights', id: change.versioned }),
};

/** A give or a take: on the Pack. The purse's row comes with the tap's answer (FX3-15): PurseSheet finds the tap by its coin's key. */
const coinTap = {
  slices: (change: StoreChange) => [{ screen: PACK_SLICE, apply: coinMoveOnPack(coin(change)) }],
  undo: (change: StoreChange, was: ReadonlyMap<string, unknown>) => coinMoveBack(coin(change), was),
  row: () => null,
};

export const group: PredictionGroup = {
  'light.light': lightTap,
  'light.douse': lightTap,
  'light.refill': lightTap,
  'light.keepLit': lightTap,
  'purse.give': coinTap,
  'purse.take': coinTap,
};
