// The group "Items" of docs/specs/device-copy.md, The taps (DC6, #891): put on or take off, hide from At hand, a stack's
// count, give away to someone outside the party, and use one up. Each shows at once on the one slice that holds the
// campaign's lines, the Scene's (`shared.inventory.lines`), which the Pack, At hand and the stash read.
//
//   - Put on or take off (`inventory.equip`): the line's `equipped`; put on, it also leaves any container, as the
//     command writes; a Wield's put-away (fx3-11) is taken out of hand with it (#1064).
//   - Hide from At hand (`inventory.atHand`): the line's `atHandHidden`.
//   - A stack's count (`inventory.setQty`): the line's `qty`.
//   - Give away (`inventory.giveAway`) and use one up (`item.use`): the count left on the line, or the line gone when the
//     last leaves. A use that keeps a weapon's fresh default mode (ah-3) shows that mode on the weapon's line too.
//
// Only what the tap itself writes: the item's place in the encumbrance, what At hand shows and the log's line are worked
// out from the lines by the screens, or come with the read that follows. Each Undo puts back, on the Scene's slice, the
// values its tap set as the slice held them before the tap; a line the tap took away comes back in its place.
import { waitingSince, type StoreChange } from '../../core/commandQueue.ts';
import type { Db } from '../../core/supabase.ts';
import type { StorePrediction } from '../../core/storeHeld.ts';
import type { PlayersScene } from '../../modules/expedition/sceneForPlayers.ts';
import { lineKey, type AtHandChange, type EquipChange, type InventoryLine, type LeaveChange, type QtyChange, type UseChange } from '../../modules/inventory/inventory.ts';
import { lineVersionOnScene } from './built.ts';
import { SCENE_SLICE, type PredictionGroup, type SlicePrediction, type TapPrediction } from '../storeSlices.ts';

/** The Scene's lines, each made anew by `each` (null: the line goes); the Scene as it is when it holds no line of `ids`. */
function onLines(ids: readonly string[], each: (line: InventoryLine) => InventoryLine | null): StorePrediction {
  return (value) => {
    const scene = value as PlayersScene;
    const inventory = scene.shared?.inventory;
    if (!scene.shared || !inventory || !inventory.lines.some((line) => ids.includes(line.id))) return scene;
    const lines = inventory.lines.flatMap((line) => {
      if (!ids.includes(line.id)) return [line];
      const made = each(line);
      return made ? [made] : [];
    });
    return { ...scene, shared: { ...scene.shared, inventory: { ...inventory, lines } } };
  };
}

/** Put on (out of any container) or taken off; a Wield's put-away (fx3-11) taken out of hand with it (#1064). */
export function equipOnScene(change: EquipChange): StorePrediction {
  const away = change.putAway ?? [];
  return onLines([change.lineId, ...away], (line) =>
    line.id === change.lineId ? { ...line, equipped: change.equipped, ...(change.equipped ? { containerLineId: null } : {}) } : { ...line, equipped: false },
  );
}

/**
 * Whether a Wield that puts something away waits (#1064): while a tap on any of its lines is still out, the versions
 * it would send for the put-away are old ones, and the database would refuse the put-away after saving the Wield.
 */
export function wieldWaits(db: Db, campaignId: string, lineIds: readonly string[]): boolean {
  return lineIds.some((id) => waitingSince(db, campaignId, lineKey(id)) !== null);
}

/** Hidden from At hand, or shown there again. */
export function atHandOnScene(change: AtHandChange): StorePrediction {
  return onLines([change.lineId], (line) => ({ ...line, atHandHidden: change.hidden }));
}

/** The stack's new count. */
export function qtyOnScene(change: QtyChange): StorePrediction {
  return onLines([change.lineId], (line) => ({ ...line, qty: change.qty }));
}

/** Given away or used: the count left on the line, or the line gone when all of it left. */
export function leaveOnScene(change: LeaveChange): StorePrediction {
  return onLines([change.lineId], (line) => (change.qty >= change.of ? null : { ...line, qty: change.of - change.qty }));
}

/** One used: as `leaveOnScene`, and a weapon's fresh default mode kept on it (ah-3). */
export function useOnScene(change: UseChange): StorePrediction {
  const left = leaveOnScene(change);
  const keep = change.keepModeOf;
  if (!keep) return left;
  const mode = onLines([keep.id], (line) => ({ ...line, modeId: keep.modeId }));
  return (value) => mode(left(value));
}

// The Undos. Each reads the Scene's lines before the tap (`was`); with no line read then, it waits for the database.

/** The lines of the Scene before the tap, or null when it was not read. */
const linesBefore = (was: ReadonlyMap<string, unknown>): InventoryLine[] | null => (was.get(SCENE_SLICE) as PlayersScene | undefined)?.shared?.inventory?.lines ?? null;

/** Puts back `fields` of the line as it was; a line the read no longer holds is left to the read after the Undo. */
function fieldsBack(lineId: string, fields: readonly (keyof InventoryLine)[], was: ReadonlyMap<string, unknown>): SlicePrediction[] {
  const before = linesBefore(was)?.find((line) => line.id === lineId);
  if (!before) return [];
  const back = Object.fromEntries(fields.map((field) => [field, before[field]])) as Partial<InventoryLine>;
  return [{ screen: SCENE_SLICE, apply: onLines([lineId], (line) => ({ ...line, ...back })) }];
}

/** A give or a use undone: the line's count back, or the whole line back in its place when the tap took it away. */
function leaveBack(lineId: string, was: ReadonlyMap<string, unknown>): StorePrediction | null {
  const before = linesBefore(was);
  const at = before?.findIndex((line) => line.id === lineId) ?? -1;
  if (!before || at < 0) return null;
  const then = before[at]!;
  return (value) => {
    const scene = value as PlayersScene;
    const inventory = scene.shared?.inventory;
    if (!scene.shared || !inventory) return scene;
    let lines: InventoryLine[];
    if (inventory.lines.some((line) => line.id === lineId)) {
      lines = inventory.lines.map((line) => (line.id === lineId ? { ...line, qty: then.qty } : line));
    } else {
      // Gone: back after the nearest line that stood before it then, or first when none of those is there now.
      const after = before.slice(0, at).reverse().find((line) => inventory.lines.some((now) => now.id === line.id));
      lines = [...inventory.lines];
      lines.splice(after ? lines.findIndex((line) => line.id === after.id) + 1 : 0, 0, then);
    }
    return { ...scene, shared: { ...scene.shared, inventory: { ...inventory, lines } } };
  };
}

/** Each of the lines' versions in the Scene's value, by id; a line it does not hold, or holds with none, is left out. */
const versionsOnScene = (ids: readonly string[]) => (value: unknown): Record<string, number> => {
  const lines = (value as PlayersScene).shared?.inventory?.lines ?? [];
  return Object.fromEntries(ids.flatMap((id) => {
    const version = lines.find((line) => line.id === id)?.version;
    return typeof version === 'number' ? [[id, version]] : [];
  }));
};

const lineRow = (lineId: string) => ({ table: 'inventory_lines', id: lineId });
const lineVersion = (change: StoreChange) => (change.versioned === undefined ? null : { screen: SCENE_SLICE, read: lineVersionOnScene(change.versioned) });

/** A tap on one line, on the Scene's slice: its prediction, its Undo, its row and its version. */
function onOneLine<P extends { lineId: string }>(shown: (payload: P) => StorePrediction, undo: (payload: P, was: ReadonlyMap<string, unknown>) => SlicePrediction[]): TapPrediction {
  const payload = (change: StoreChange) => change.payload as P;
  return {
    slices: (change) => [{ screen: SCENE_SLICE, apply: shown(payload(change)) }],
    version: (change) => {
      const own = lineVersion(change);
      const others = (payload(change) as { putAway?: string[] }).putAway ?? [];
      // A Wield's put-away: their versions taken at send time from the same read (PR #1076).
      return own && others.length > 0 ? { ...own, versions: versionsOnScene(others) } : own;
    },
    undo: (change, was) => undo(payload(change), was),
    row: (change) => lineRow(payload(change).lineId),
  };
}

export const group: PredictionGroup = {
  'inventory.equip': onOneLine<EquipChange>(equipOnScene, (change, was) => {
    // The Wield's line and each line it put away, in one Undo on the one slice.
    const back = [...fieldsBack(change.lineId, change.equipped ? ['equipped', 'containerLineId'] : ['equipped'], was), ...(change.putAway ?? []).flatMap((id) => fieldsBack(id, ['equipped'], was))];
    return back.length <= 1 ? back : [{ screen: SCENE_SLICE, apply: back.reduce<StorePrediction>((all, { apply }) => (value) => apply(all(value)), (value) => value) }];
  }),
  'inventory.atHand': onOneLine<AtHandChange>(atHandOnScene, (change, was) => fieldsBack(change.lineId, ['atHandHidden'], was)),
  'inventory.setQty': onOneLine<QtyChange>(qtyOnScene, (change, was) => fieldsBack(change.lineId, ['qty'], was)),
  'inventory.giveAway': onOneLine<LeaveChange>(leaveOnScene, (change, was) => {
    const back = leaveBack(change.lineId, was);
    return back ? [{ screen: SCENE_SLICE, apply: back }] : [];
  }),
  'item.use': onOneLine<UseChange>(useOnScene, (change, was) => {
    const back = leaveBack(change.lineId, was);
    const mode = change.keepModeOf ? fieldsBack(change.keepModeOf.id, ['modeId'], was) : [];
    // Both on the one slice, in one Undo: the weapon's mode is put back after its stack is.
    if (!back) return mode;
    const modeBack = mode[0]?.apply;
    return [{ screen: SCENE_SLICE, apply: modeBack ? (value) => modeBack(back(value)) : back }];
  }),
};
