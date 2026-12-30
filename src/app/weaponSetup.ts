// What the weapon skills step needs from the campaign's setting (M5b-0b): the class's proficiency (only while its
// option is on), the weapons it offers, those the class or the race (#2638) may not use, and how many picks the level
// allows. Null: no step.
import { weaponDamageRule, type DamageRule } from '../modules/characters/weaponDamage.ts';
import { allowedPicks, proficiencyFor, weaponChoices, type Proficiency } from '../modules/characters/weaponSkills.ts';
import { raceAsPlayed } from '../modules/characters/creation.ts';
import { kindredBlock, weaponRulesIn } from '../modules/inventory/equipWarnings.ts';
import type { Value } from '../modules/library/expression.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { type CampaignSetting, settledChoices } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';

/** The campaign's choice for each optional rule (its default when not chosen), as the ruleKey groups resolve it. */
export const campaignChoices = (setting: CampaignSetting): Readonly<Record<string, string>> => settledChoices(setting);

export interface RaceRefused {
  name: string;
  note: string;
  weapons: ResolvedEntry[];
}

export interface WeaponSetup {
  proficiency: Proficiency;
  groups: { name: string; items: ResolvedEntry[] }[];
  restricted: ResolvedEntry[];
  /** The weapons the race may not use (#2638), its name and the pack's own words on that; null when it may use them all. */
  raceRefused: RaceRefused | null;
  allowed: number;
  /** A rule that sets every weapon's die (of-8), for the weapons' lines; null when the setting has none. */
  damage: DamageRule | null;
}

export function weaponSetup(setting: CampaignSetting | null, classRef: string | null, raceRef: string | null, level: number): WeaponSetup | null {
  if (!setting || !classRef) return null;
  const klass = entryByRef(setting.all, 'class', classRef);
  if (!klass) return null;
  const proficiency = proficiencyFor(setting.rulesSets, klass.data, campaignChoices(setting));
  if (!proficiency) return null;
  // The race as the class plays it (cs-4), read by the equip check's own test, so a pick and a weapon in hand agree.
  const race = raceAsPlayed(entryByRef(setting.all, 'race', raceRef) ?? null, klass);
  // Pack data is JSON, so it is a Value as it stands. The race goes by the character's own id for it, as at equipping.
  const as = (entry: { packEntryId: string; name: string; data: Record<string, unknown> }) => ({ ...entry.data, id: entry.packEntryId, name: entry.name }) as Value;
  const character: Value = { class: as(klass), race: race ? ({ ...race.data, id: raceRef, name: race.name } as Value) : null };
  const weaponRules = weaponRulesIn(setting);
  const block = (item: { packEntryId: string; name: string; data: Record<string, unknown> }) => kindredBlock(character, as(item), weaponRules);
  // Only the weapons in play: one an option switches off (optionOff) isn't offered (of-3).
  const { groups, restricted, raceRefused } = weaponChoices(entriesInPlay(setting.items), klass.data, (id) => setting.itemCategories.get(id), (item) => block(item) !== null);
  const raceNotes = [...new Set(raceRefused.map((w) => block(w)?.note ?? ''))].filter(Boolean);
  // A character who may use no weapon has no step.
  if (groups.length === 0) return null;
  return {
    proficiency,
    groups: groups as WeaponSetup['groups'],
    restricted: restricted as ResolvedEntry[],
    raceRefused: race && raceRefused.length > 0 ? { name: race.name, note: raceNotes.join(' '), weapons: raceRefused as ResolvedEntry[] } : null,
    allowed: allowedPicks(proficiency, level),
    damage: weaponDamageRule(setting.rulesSets, setting.all, campaignChoices(setting)),
  };
}
