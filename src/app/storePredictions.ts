// How a tap shown at once shows on the campaign store's slices (perf P7a, #730; docs/specs/performance-store.md, Taps
// shown at once). The three commands declare neutral changes (src/core/commandQueue.ts); this file, where the slices'
// types live, makes each one on the slices that show it:
//
//   - hit points (`character.setHp`): the host's own characters' rows in the Scene's slice (`shared.host.characters`)
//     and the Player tab's sheets. The Scene's characters by name carry none.
//   - a move (`inventory.move`): the line in the Scene's slice (`shared.inventory.lines`), which the Pack and the stash
//     read. A whole line takes its new place; part of a stack only leaves the line (the rest's count). Where the part
//     goes, and a whole line joining a same-name stack (Q2), show with the read that follows: the database's join and
//     the new line's id are its own.
//   - a spend (`purse.spend`): the character's coin in the Pack tab's slice, never below 0.
//
// A move's line version, for a queued move sent after another tap (commandQueue.ts), is read from the Scene's slice.
// `registerStorePredictions` hands the mapping to the queue; until it is called (P7b wires it beside the store's
// hook), nothing is predicted and every command runs as before.
import { registerStoreMapping, type StoreChange, type StoreMapping } from '../core/commandQueue.ts';
import { keptBonusHpOf } from '../core/myCharacters.ts';
import type { StorePrediction } from '../core/storeHeld.ts';
import type { HpChange, HpColumns } from '../modules/characters/hp.ts';
import type { PlayersScene } from '../modules/expedition/sceneForPlayers.ts';
import type { MoveChange } from '../modules/inventory/inventory.ts';
import type { PackForPlayers } from '../modules/inventory/packForPlayers.ts';
import type { SpendChange } from '../modules/inventory/purse.ts';
import type { PlayerTab } from './playerTabForPlayers.ts';

/** The store's screens (their slices' names, as src/app/useCampaignStore.ts reads them). */
export const SCENE_SLICE = 'scene_for_players';
export const PLAYER_TAB_SLICE = 'player_tab_for_players';
export const PACK_SLICE = 'pack_for_players';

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

/** The mapping of the three changes onto the slices. */
export const storeMapping: StoreMapping = {
  slices(change: StoreChange) {
    switch (change.kind) {
      case 'character.setHp': {
        const hp = change.payload as HpChange;
        return [
          { screen: SCENE_SLICE, apply: hpOnScene(hp) },
          { screen: PLAYER_TAB_SLICE, apply: hpOnPlayerTab(hp) },
        ];
      }
      case 'inventory.move':
        return [{ screen: SCENE_SLICE, apply: moveOnScene(change.payload as MoveChange) }];
      case 'purse.spend':
        return [{ screen: PACK_SLICE, apply: spendOnPack(change.payload as SpendChange) }];
      default:
        return [];
    }
  },
  version(change: StoreChange) {
    return change.kind === 'inventory.move' && change.versioned !== undefined ? { screen: SCENE_SLICE, read: lineVersionOnScene(change.versioned) } : null;
  },
};

/** Hands the mapping to the command queue: taps of the three commands show at once. Gives back the function that stops it. */
export function registerStorePredictions(): () => void {
  return registerStoreMapping(storeMapping);
}
