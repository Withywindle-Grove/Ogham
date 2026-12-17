// The group "Magic and abilities" of docs/specs/device-copy.md, The taps (DC5, #889): five taps shown at once on the
// campaign store, each declared by its command (hard rule 3) and made here on the slices that show it.
//
//   - a cast and its Undo (`character.castSpell`, `character.uncastSpell`): one casting more or less on the character's
//     play row in the Scene's slice (`shared.play`), which the Magic tab and the pinned spells At hand read. Whether a
//     casting is left, and the light a cast starts, are the database's: they show with the read that follows.
//   - a use marked (`character.useAbility`): the ability's uses spent on the same play row, as the tap sends it.
//   - bonus hit points taken (`character.grantBonusHp`): the four bonus columns on the host's character row in the
//     Scene's slice, and the Player tab's sheet.
//   - a charge spent (`inventory.useCharge`): the line in the Scene's slice (`shared.inventory.lines`), which the Pack,
//     At hand and the item's sheet read: one charge off a count shown, one more use counted on hidden charges. A count
//     not set, or at 0, is left as it is: the database refuses it.
//
// The toast's Undo of a cast and of a use is its own tap (an uncast, a use marked back), shown at once as a tap. The
// Undo of bonus hit points and of a charge is `event.undo` of the tap (DC1's mechanism): `undo` puts back, on each
// slice, the values the tap set as the slice held them before the tap.
import { keptBonusHpOf } from '../../core/myCharacters.ts';
import type { StoreChange } from '../../core/commandQueue.ts';
import type { StorePrediction } from '../../core/storeHeld.ts';
import type { BonusChange } from '../../modules/characters/hp.ts';
import type { CastChange } from '../../modules/characters/magicState.ts';
import type { AbilityChange, CharacterPlay } from '../../modules/characters/playState.ts';
import type { PlayersScene } from '../../modules/expedition/sceneForPlayers.ts';
import type { ChargeChange } from '../../modules/inventory/charges.ts';
import type { InventoryLine } from '../../modules/inventory/inventory.ts';
import type { PlayerTab } from '../playerTabForPlayers.ts';
import { PLAYER_TAB_SLICE, SCENE_SLICE, type PredictionGroup, type SlicePrediction } from '../storeSlices.ts';

/** The Scene's play row of the character changed by `change`; a character with no row in the slice is left alone. */
function onPlay(characterId: string, change: (play: CharacterPlay) => CharacterPlay): StorePrediction {
  return (value) => {
    const scene = value as PlayersScene;
    const shared = scene.shared;
    const play = shared?.play.get(characterId);
    if (!shared || !play) return scene;
    const plays = new Map(shared.play);
    plays.set(characterId, change(play));
    return { ...scene, shared: { ...shared, play: plays } };
  };
}

/** A count by name with one name's count set; 0 leaves the name out, as the play row reads (`readPlay`). */
function withCount(counts: Record<string, number>, name: string, count: number): Record<string, number> {
  const next = { ...counts };
  if (count > 0) next[name] = count;
  else delete next[name];
  return next;
}

/** A cast (+1) or an uncast (-1) on today's castings of the spell, never below 0. */
export function castOnScene(change: CastChange): StorePrediction {
  return onPlay(change.characterId, (play) => ({ ...play, spellsCast: withCount(play.spellsCast, change.key, (play.spellsCast[change.key] ?? 0) + change.by) }));
}

/** The ability's uses spent, as the tap sends them. */
export function abilityOnScene(change: AbilityChange): StorePrediction {
  return onPlay(change.characterId, (play) => ({ ...play, usesSpent: withCount(play.usesSpent, change.ability, change.spent) }));
}

/** The host's own character's row with the four bonus columns written. */
function bonusOnScene(characterId: string, columns: Record<string, unknown>): StorePrediction {
  return (value) => {
    const scene = value as PlayersScene;
    const shared = scene.shared;
    if (!shared || !shared.host.characters.some((row) => row.id === characterId)) return scene;
    const characters = shared.host.characters.map((row) => (row.id === characterId ? { ...row, ...columns } : row));
    return { ...scene, shared: { ...shared, host: { ...shared.host, characters } } };
  };
}

/** The Player tab's sheet of the character with its bonus as kept (`bonusHp`, the four columns). */
function bonusOnPlayerTab(characterId: string, bonusHp: ReturnType<typeof keptBonusHpOf>): StorePrediction {
  return (value) => {
    const tab = value as PlayerTab;
    const sheet = tab.sheets.get(characterId);
    if (!sheet) return tab;
    const sheets = new Map(tab.sheets);
    sheets.set(characterId, { ...sheet, bonusHp });
    return { ...tab, sheets };
  };
}

/** Bonus hit points taken: the four columns on the host's row and the Player tab's sheet. */
export function bonusOnSlices(change: BonusChange): SlicePrediction[] {
  return [
    { screen: SCENE_SLICE, apply: bonusOnScene(change.characterId, { ...change.columns }) },
    { screen: PLAYER_TAB_SLICE, apply: bonusOnPlayerTab(change.characterId, keptBonusHpOf(change.columns as Parameters<typeof keptBonusHpOf>[0])) },
  ];
}

/** The Scene's lines with `change` made on one line; a line not there is left to the read. */
function onLine(lineId: string, change: (line: InventoryLine) => InventoryLine): StorePrediction {
  return (value) => {
    const scene = value as PlayersScene;
    const inventory = scene.shared?.inventory;
    if (!scene.shared || !inventory || !inventory.lines.some((line) => line.id === lineId)) return scene;
    const lines = inventory.lines.map((line) => (line.id === lineId ? change(line) : line));
    return { ...scene, shared: { ...scene.shared, inventory: { ...inventory, lines } } };
  };
}

/** One charge spent: off a count shown (not when unset or at 0: refused), or one more use counted on hidden charges. */
export function chargeOnScene(change: ChargeChange): StorePrediction {
  return onLine(change.lineId, (line) => {
    if (change.hidden) return { ...line, chargesUsed: line.chargesUsed + 1 };
    return line.chargesLeft === null || line.chargesLeft <= 0 ? line : { ...line, chargesLeft: line.chargesLeft - 1 };
  });
}

// The Undos. Each reads the slice's value before the tap (`was`); a slice it did not hold then is left as it is.

const BONUS_COLUMNS = ['bonus_hp', 'bonus_hp_source', 'bonus_hp_until_rest', 'bonus_hp_ends_at'] as const;

/** Bonus hit points' Undo: the four columns back as the Scene's row held them, and the sheet's bonus as it was. */
function bonusBack(change: BonusChange, was: ReadonlyMap<string, unknown>): SlicePrediction[] {
  const back: SlicePrediction[] = [];
  const row = (was.get(SCENE_SLICE) as PlayersScene | undefined)?.shared?.host.characters.find((r) => r.id === change.characterId);
  if (row) back.push({ screen: SCENE_SLICE, apply: bonusOnScene(change.characterId, Object.fromEntries(BONUS_COLUMNS.map((column) => [column, row[column] ?? null]))) });
  const sheet = (was.get(PLAYER_TAB_SLICE) as PlayerTab | undefined)?.sheets.get(change.characterId);
  if (sheet) back.push({ screen: PLAYER_TAB_SLICE, apply: bonusOnPlayerTab(change.characterId, sheet.bonusHp ?? keptBonusHpOf({})) });
  return back;
}

/** A charge's Undo: the line's count (or hidden uses) back as the Scene held it. */
function chargeBack(change: ChargeChange, was: ReadonlyMap<string, unknown>): SlicePrediction[] {
  const before = (was.get(SCENE_SLICE) as PlayersScene | undefined)?.shared?.inventory?.lines.find((line) => line.id === change.lineId);
  if (!before) return [];
  return [{ screen: SCENE_SLICE, apply: onLine(change.lineId, (line) => (change.hidden ? { ...line, chargesUsed: before.chargesUsed } : { ...line, chargesLeft: before.chargesLeft })) }];
}

const cast = (change: StoreChange) => change.payload as CastChange;
const bonus = (change: StoreChange) => change.payload as BonusChange;
const charge = (change: StoreChange) => change.payload as ChargeChange;

export const group: PredictionGroup = {
  'character.castSpell': { slices: (change) => [{ screen: SCENE_SLICE, apply: castOnScene(cast(change)) }] },
  'character.uncastSpell': { slices: (change) => [{ screen: SCENE_SLICE, apply: castOnScene(cast(change)) }] },
  'character.useAbility': { slices: (change) => [{ screen: SCENE_SLICE, apply: abilityOnScene(change.payload as AbilityChange) }] },
  'character.grantBonusHp': {
    slices: (change) => bonusOnSlices(bonus(change)),
    undo: (change, was) => bonusBack(bonus(change), was),
    row: (change) => ({ table: 'actors', id: bonus(change).characterId }),
  },
  'inventory.useCharge': {
    slices: (change) => [{ screen: SCENE_SLICE, apply: chargeOnScene(charge(change)) }],
    undo: (change, was) => chargeBack(charge(change), was),
    row: (change) => ({ table: 'inventory_lines', id: charge(change).lineId }),
  },
};
