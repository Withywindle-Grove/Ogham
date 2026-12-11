// The group "Built (kept)" of docs/specs/device-copy.md, The taps (DC1, #884): the three taps shown at once since the
// performance loop (perf P7a, #730), and their Undo shown at once (`event.undo` of a predicted tap).
//
//   - hit points (`character.setHp`): the host's own characters' rows in the Scene's slice (`shared.host.characters`)
//     and the Player tab's sheets. The Scene's characters by name carry none.
//   - a move (`inventory.move`): the line in the Scene's slice (`shared.inventory.lines`), which the Pack and the stash
//     read. A whole line takes its new place; part of a stack only leaves the line (the rest's count). Where the part
//     goes, and a whole line joining a same-name stack (Q2), show with the read that follows: the database's join and
//     the new line's id are its own.
//   - a spend (`purse.spend`): the character's coin in the Pack tab's slice, never below 0.
//
// A move's line version, for a queued move sent after another tap (src/core/commandQueue.ts), is read from the Scene's
// slice. Each Undo puts back, on each slice, the values its tap set as the slice held them before the tap; a value the
// database works out (a merge, where the part went) waits for the read, as the tap's own does.
import { keptBonusHpOf } from '../../core/myCharacters.ts';
import type { StoreChange } from '../../core/commandQueue.ts';
import type { StorePrediction } from '../../core/storeHeld.ts';
import type { HpChange, HpColumns } from '../../modules/characters/hp.ts';
import type { PlayersScene } from '../../modules/expedition/sceneForPlayers.ts';
import type { MoveChange } from '../../modules/inventory/inventory.ts';
import type { PackForPlayers } from '../../modules/inventory/packForPlayers.ts';
import type { SpendChange } from '../../modules/inventory/purse.ts';
import type { PlayerTab } from '../playerTabForPlayers.ts';
import { PACK_SLICE, PLAYER_TAB_SLICE, SCENE_SLICE, type PredictionGroup, type SlicePrediction } from '../storeSlices.ts';

/** The host's own characters' rows with the hit points' columns written on the character's. */
export function hpOnScene(change: HpChange): StorePrediction {
  return (value) => {
    const scene = value as PlayersScene;
    const shared = scene.shared;
    if (!shared || !shared.host.characters.some((row) => row.id === change.characterId)) return scene;
    const characters = shared.host.characters.map((row) => (row.id === change.characterId ? { ...row, ...change.columns } : row));
    return { ...scene, shared: { ...shared, host: { ...shared.host, characters } } };
  };
}

/** The bonus columns a change writes, as the sheet keeps them; none when it writes none. */
function bonusColumns(columns: HpColumns): Partial<ReturnType<typeof keptBonusHpOf>> | null {
  const bonus = Object.fromEntries(Object.entries(columns).filter(([column]) => column.startsWith('bonus_hp')));
  return Object.keys(bonus).length > 0 ? bonus : null;
}

/** The Player tab's sheet of the character with its new hit points. */
export function hpOnPlayerTab(change: HpChange): StorePrediction {
  return (value) => {
    const tab = value as PlayerTab;
    const sheet = tab.sheets.get(change.characterId);
    if (!sheet) return tab;
    const bonus = bonusColumns(change.columns);
    const bonusHp = bonus ? { ...(sheet.bonusHp ?? keptBonusHpOf({})), ...bonus } : sheet.bonusHp;
    const sheets = new Map(tab.sheets);
    sheets.set(change.characterId, { ...sheet, hpCurrent: change.columns.hp_current, ...(bonusHp ? { bonusHp } : {}) });
    return { ...tab, sheets };
  };
}

/** The Scene's lines with the move made on the line it moves (see the file's head for what waits for the read). */
export function moveOnScene(change: MoveChange): StorePrediction {
  return (value) => {
    const scene = value as PlayersScene;
    const inventory = scene.shared?.inventory;
    if (!scene.shared || !inventory || !inventory.lines.some((line) => line.id === change.lineId)) return scene;
    const lines = inventory.lines.flatMap((line) => {
      if (line.id !== change.lineId) return [line];
      if (change.qty >= change.of) return [{ ...line, actorId: change.to.actorId, locationId: change.to.locationId, containerLineId: change.containerLineId, equipped: false }];
      const left = line.qty - change.qty;
      return left > 0 ? [{ ...line, qty: left }] : [];
    });
    return { ...scene, shared: { ...scene.shared, inventory: { ...inventory, lines } } };
  };
}

/** The Pack's coin of the character with the spend taken out, each coin never below 0. */
export function spendOnPack(change: SpendChange): StorePrediction {
  return (value) => {
    const pack = value as PackForPlayers;
    const coins = pack.purses.get(change.actorId);
    if (!coins) return pack;
    const left: Record<string, number> = { ...coins };
    for (const [coin, count] of Object.entries(change.coins)) left[coin] = Math.max(0, (left[coin] ?? 0) - count);
    const purses = new Map(pack.purses);
    purses.set(change.actorId, left);
    return { ...pack, purses };
  };
}

/** The version of a line in the Scene's slice (undefined: not there). */
export function lineVersionOnScene(lineId: string): (value: unknown) => number | undefined {
  return (value) => (value as PlayersScene).shared?.inventory?.lines.find((line) => line.id === lineId)?.version;
}

// The Undos. Each reads the slice's value before the tap (`was`); a slice it did not hold then is left as it is.

/** Hit points' Undo: the columns the tap wrote, back as the Scene's row and the Player tab's sheet held them. */
function hpBack(change: HpChange, was: ReadonlyMap<string, unknown>): SlicePrediction[] {
  const back: SlicePrediction[] = [];
  const row = (was.get(SCENE_SLICE) as PlayersScene | undefined)?.shared?.host.characters.find((r) => r.id === change.characterId) as Record<string, unknown> | undefined;
  if (row) {
    const columns = Object.fromEntries(Object.keys(change.columns).map((column) => [column, row[column] ?? null])) as HpColumns;
    back.push({ screen: SCENE_SLICE, apply: hpOnScene({ characterId: change.characterId, columns }) });
  }
  const sheet = (was.get(PLAYER_TAB_SLICE) as PlayerTab | undefined)?.sheets.get(change.characterId);
  if (sheet) {
    back.push({
      screen: PLAYER_TAB_SLICE,
      apply: (value) => {
        const tab = value as PlayerTab;
        const now = tab.sheets.get(change.characterId);
        if (!now) return tab;
        const sheets = new Map(tab.sheets);
        // The bonus only when the tap wrote one, as the Scene's half puts back only the tap's columns (review B5).
        sheets.set(change.characterId, { ...now, hpCurrent: sheet.hpCurrent, ...(bonusColumns(change.columns) ? { bonusHp: sheet.bonusHp } : {}) });
        return { ...tab, sheets };
      },
    });
  }
  return back;
}

/** A move's Undo: the line's place (a whole line) or its count (part of a stack) back as the Scene held it. */
function moveBack(change: MoveChange, was: ReadonlyMap<string, unknown>): SlicePrediction[] {
  const before = (was.get(SCENE_SLICE) as PlayersScene | undefined)?.shared?.inventory?.lines.find((line) => line.id === change.lineId);
  if (!before) return [];
  const apply: StorePrediction = (value) => {
    const scene = value as PlayersScene;
    const inventory = scene.shared?.inventory;
    // A line the read no longer holds (merged into a stack, or all of it taken) comes back with the read after the Undo.
    if (!scene.shared || !inventory || !inventory.lines.some((line) => line.id === change.lineId)) return scene;
    const lines = inventory.lines.map((line) => {
      if (line.id !== change.lineId) return line;
      if (change.qty >= change.of) return { ...line, actorId: before.actorId, locationId: before.locationId, containerLineId: before.containerLineId, equipped: before.equipped };
      return { ...line, qty: before.qty };
    });
    return { ...scene, shared: { ...scene.shared, inventory: { ...inventory, lines } } };
  };
  return [{ screen: SCENE_SLICE, apply }];
}

/**
 * A spend's Undo: the coins it took, added back to what the purse holds now (a coin that changed since the tap keeps
 * that change; review B4). What it took is what the purse held then, at most the spend.
 */
function spendBack(change: SpendChange, was: ReadonlyMap<string, unknown>): SlicePrediction[] {
  const before = (was.get(PACK_SLICE) as PackForPlayers | undefined)?.purses.get(change.actorId);
  if (!before) return [];
  const apply: StorePrediction = (value) => {
    const pack = value as PackForPlayers;
    const coins = pack.purses.get(change.actorId);
    if (!coins) return pack;
    const back: Record<string, number> = { ...coins };
    for (const [coin, n] of Object.entries(change.coins)) back[coin] = (back[coin] ?? 0) + Math.min(before[coin] ?? 0, n);
    const purses = new Map(pack.purses);
    purses.set(change.actorId, back);
    return { ...pack, purses };
  };
  return [{ screen: PACK_SLICE, apply }];
}

const hp = (change: StoreChange) => change.payload as HpChange;
const move = (change: StoreChange) => change.payload as MoveChange;
const spend = (change: StoreChange) => change.payload as SpendChange;

export const group: PredictionGroup = {
  'character.setHp': {
    slices: (change) => [
      { screen: SCENE_SLICE, apply: hpOnScene(hp(change)) },
      { screen: PLAYER_TAB_SLICE, apply: hpOnPlayerTab(hp(change)) },
    ],
    undo: (change, was) => hpBack(hp(change), was),
    row: (change) => ({ table: 'actors', id: hp(change).characterId }),
  },
  'inventory.move': {
    slices: (change) => [{ screen: SCENE_SLICE, apply: moveOnScene(move(change)) }],
    version: (change) => (change.versioned === undefined ? null : { screen: SCENE_SLICE, read: lineVersionOnScene(change.versioned) }),
    undo: (change, was) => moveBack(move(change), was),
    row: (change) => ({ table: 'inventory_lines', id: move(change).lineId }),
  },
  'purse.spend': {
    slices: (change) => [{ screen: PACK_SLICE, apply: spendOnPack(spend(change)) }],
    undo: (change, was) => spendBack(spend(change), was),
    // The purse's row comes with the tap's answer (FX3-15, `answeredOf`): PurseSheet finds the tap by its coin's key instead.
    row: () => null,
  },
};
