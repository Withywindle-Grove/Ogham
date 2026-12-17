// One reading of a character's carried load (EN-4, #1084; ruling ap5-8, docs/design/rulings/arch-pass-5-2026-12-11.md;
// spec docs/specs/pack-tab-encumbrance.md, Further Notes). Every reader of the load (the Pack tab, the Player tab, the
// characters list, creation's Gear step, the full sheet, travel) asks this one reading; none passes the encumbrance
// mode or the GM's Carrying treasure switch (eq-3) to the load itself. EN-1 (#1037) changes coin and strength here.
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { speedOf, type CarriedLoad, type EncumbranceRules } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import { carrierLoad } from './packView.ts';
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

/**
 * A character's carried load from the pack's lines (the campaign's, or already the character's): the character's own,
 * approved, none kept apart, in the campaign's mode, with their Carrying treasure switch (`carrierLoad`, C-D1).
 */
export function readCarried(campaign: CampaignLoad, lines: readonly InventoryLine[], carrierId: string): CarriedReading {
  const treasureSwitch = campaign.treasure.get(carrierId) ?? null;
  const load = carrierLoad(lines, carrierId, campaign.rules, campaign.mode, treasureSwitch);
  return { load, weight: load.mode === 'none' ? null : load.load, tier: tierOf(load), speed: speedOf(load), treasureSwitch };
}

function tierOf(load: CarriedLoad): string | null {
  if (load.mode !== 'coin' && load.mode !== 'slot') return null;
  if (load.over) return load.overMax || null;
  return load.tier?.label ?? null;
}

/**
 * With slot bands (ga-1) a character's speed is the slower band's, read from what they carry: bands are a slot rule,
 * and the GM's Carrying treasure switch counts only in armour mode (eq-3), so none is asked. Null: the pack has none.
 */
export function bandedSpeed(rules: EncumbranceRules, lines: readonly InventoryLine[], carrierId: string): number | null {
  if (!rules.slot?.bands) return null;
  return readCarried(campaignLoad(rules, 'slot'), lines, carrierId).speed;
}

/**
 * A traveller's speed from the load line the database keeps for them (carrier_loads.tier): in coin and slot modes the
 * tier's label as the pack wrote it (`rawLabel` when renamed), read as the first whole number in that tier's movement;
 * in armour mode the line is "Move " and the movement, read the same way. Null when the line is unknown or says no speed.
 */
export function speedFromTier(rules: EncumbranceRules, mode: EncumbranceMode, tier: string | null): number | null {
  if (tier === null) return null;
  if (mode === 'armour') {
    const moved = /^Move\s.*?(\d+)/.exec(tier);
    return moved ? Number(moved[1]) : null;
  }
  const tiers = mode === 'coin' ? rules.coin?.tiers : mode === 'slot' ? rules.slot?.tiers : undefined;
  // The database's word is the label as the pack wrote it, before `nameLevels` renamed it (#764); a word that matches no
  // such label is read as the level's name.
  const level = tiers?.find((t) => (t.rawLabel ?? t.label) === tier) ?? tiers?.find((t) => t.label === tier);
  const found = level?.movement?.match(/\d+/);
  return found ? Number(found[0]) : null;
}
