// One reading of a character's carried load (#1084; ruling ap5-8, docs/design/rulings/arch-pass-5-2026-12-11.md;
// spec docs/specs/pack-tab.md, PKT11). Every reader of the load (the Pack tab, the Player tab, the
// characters list, creation's Gear step, the full sheet, a give's warning, travel) asks this one reading; none passes the encumbrance
// mode or the GM's Carrying treasure switch (eq-3) to the load itself. Coin in
// slot mode and the score that moves the limit are counted here for all of them (#1872).
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { storedScore, type ScoreRecord } from '../characters/scores.ts';
import { speedOf, type CarriedLoad, type EncumbranceRules, type Tier } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import type { LimitScores } from './limitScores.ts';
import { carrierLoad } from './packView.ts';
import type { Coins } from './purse.ts';
import type { TreasureSwitch } from './treasureSwitch.ts';

/**
 * What a campaign's loads are read with: the pack's encumbrance rules, the campaign's encumbrance mode, and each
 * character's Carrying treasure switch (actor id → the switch; a character not in it follows the pack).
 */
export interface CampaignLoad {
  readonly rules: EncumbranceRules;
  readonly mode: EncumbranceMode;
  readonly treasure: ReadonlyMap<string, TreasureSwitch>;
}

/** The campaign's load rules from what a screen has read: the rules, the settings' mode, and the switches it read. */
export function campaignLoad(rules: EncumbranceRules, mode: EncumbranceMode, treasure: ReadonlyMap<string, TreasureSwitch> = new Map()): CampaignLoad {
  return { rules, mode, treasure };
}

/** The same, for a screen that has read one character's switch only (the Player tab, creation, the full sheet). */
export function characterLoad(rules: EncumbranceRules, mode: EncumbranceMode, actorId: string, treasureSwitch: TreasureSwitch): CampaignLoad {
  return campaignLoad(rules, mode, new Map([[actorId, treasureSwitch]]));
}

/** One character's load, read once: the load itself, its weight, its level's word, its speed, and the switch read. */
export interface CarriedReading {
  load: CarriedLoad;
  /** What is carried in the mode's unit (coins or slots, or armour mode's coin weight); null with no tracking. */
  weight: number | null;
  /** The level's word in coin and slot modes (the pack's label; past the max, its words); null in armour and none. */
  tier: string | null;
  /** The first whole number of the load's movement (`speedOf`); null when there's none. */
  speed: number | null;
  /** The GM's Carrying treasure switch for this character (eq-3): null follows the pack. */
  treasureSwitch: TreasureSwitch;
}

/** Whose load is read, and from what. */
export interface CarriedInput {
  readonly campaign: CampaignLoad;
  /** The pack's lines: the campaign's, or already the character's. */
  readonly lines: readonly InventoryLine[];
  readonly carrierId: string;
  /** The character's own coin (FB-11); null with none, or one the reader can't see. Asked for, never defaulted. */
  readonly purse: Coins | null;
  /** What holds the character's scores, for the score that moves the limit (#1872); null when unread. Asked for, never defaulted. */
  readonly scores: ScoreRecord | null;
}

/**
 * A character's carried load: their own lines, approved, none kept apart, and their own coin, in the campaign's mode,
 * with their Carrying treasure switch and the score that moves the limit (`carrierLoad`, C-D1).
 */
export function readCarried({ campaign, lines, carrierId, purse, scores }: CarriedInput): CarriedReading {
  const treasureSwitch = campaign.treasure.get(carrierId) ?? null;
  const ability = campaign.rules.scoreLimit?.ability;
  const score = ability !== undefined && scores ? storedScore(ability, scores) : null;
  const load = carrierLoad(lines, carrierId, campaign.rules, campaign.mode, treasureSwitch, purse, score);
  return { load, weight: load.mode === 'none' ? null : load.load, tier: tierOf(load), speed: speedOf(load), treasureSwitch };
}

function tierOf(load: CarriedLoad): string | null {
  if (load.mode !== 'coin' && load.mode !== 'slot') return null;
  if (load.over) return load.overMax || null;
  return load.tier?.label ?? null;
}

/** What travel read of the campaign's packs: the lines, each character's coin and what holds their scores; null: unread. */
export interface LoadReads {
  readonly lines: readonly InventoryLine[] | null;
  readonly purses: ReadonlyMap<string, Coins> | null;
  readonly scores: LimitScores | null;
}

/** Whether coin counts in the load: by weight always, in slots where the setting says so (#1872). Only then is a purse asked for. */
export const loadCountsCoin = (rules: EncumbranceRules, mode: EncumbranceMode): boolean => mode === 'coin' || (mode === 'slot' && rules.slot?.coinsPerSlot !== undefined);

/**
 * A character's speed in coin or slot mode, read from what they carry, their coin (#1872) and the score that moves the
 * limit. The GM's Carrying treasure switch counts only in armour mode (eq-3), so it isn't asked. Null: something the
 * rules count wasn't read (unknown, never empty).
 */
export function carriedSpeed(rules: EncumbranceRules, mode: 'coin' | 'slot', reads: LoadReads, carrierId: string): number | null {
  if (!reads.lines) return null;
  const purse = reads.purses?.get(carrierId) ?? null;
  const scores = reads.scores?.get(carrierId) ?? null;
  if ((loadCountsCoin(rules, mode) && !purse) || (rules.scoreLimit && !scores)) return null;
  return readCarried({ campaign: campaignLoad(rules, mode), lines: reads.lines, carrierId, purse, scores }).speed;
}

/** With slot bands (ga-1) a character's speed is the slower band's. Null: the pack has none, or it isn't known. */
export const bandedSpeed = (rules: EncumbranceRules, reads: LoadReads, carrierId: string): number | null => (rules.slot?.bands ? carriedSpeed(rules, 'slot', reads, carrierId) : null);

/** A level's speed: the first whole number in its movement; null when it says none. */
const levelSpeed = (level: Tier): number | null => {
  const found = level.movement?.match(/\d+/);
  return found ? Number(found[0]) : null;
};

/**
 * The levels the database's word may mean: those whose label as the pack wrote it is the word, before `nameLevels`
 * renamed them (#764); a word that matches no such label is read as the level's name.
 */
function levelsOfWord(rules: EncumbranceRules, mode: EncumbranceMode, word: string): Tier[] {
  const tiers = (mode === 'coin' ? rules.coin?.tiers : mode === 'slot' ? rules.slot?.tiers : undefined) ?? [];
  const written = tiers.filter((t) => (t.rawLabel ?? t.label) === word);
  return written.length > 0 ? written : tiers.filter((t) => t.label === word);
}

/**
 * Whether the database's word leaves the speed open (#1020): two levels answer to it (two with no name, say) and their
 * speeds differ. The load itself then tells the level (`carriedSpeed`).
 */
export const wordLeavesSpeedOpen = (rules: EncumbranceRules, mode: EncumbranceMode, word: string | null): boolean =>
  word !== null && new Set(levelsOfWord(rules, mode, word).map(levelSpeed)).size > 1;

/**
 * A traveller's speed from the load line the database keeps for them (carrier_loads.tier): in coin and slot modes the
 * tier's label as the pack wrote it (`rawLabel` when renamed), read as the first whole number in that tier's movement;
 * in armour mode the line is "Move " and the movement, read the same way. Null when the line is unknown, says no speed,
 * or leaves it open (`wordLeavesSpeedOpen`): no figure is better than another level's.
 */
export function speedFromTier(rules: EncumbranceRules, mode: EncumbranceMode, tier: string | null): number | null {
  if (tier === null) return null;
  if (mode === 'armour') {
    const moved = /^Move\s.*?(\d+)/.exec(tier);
    return moved ? Number(moved[1]) : null;
  }
  if (wordLeavesSpeedOpen(rules, mode, tier)) return null;
  const level = levelsOfWord(rules, mode, tier)[0];
  return level ? levelSpeed(level) : null;
}
