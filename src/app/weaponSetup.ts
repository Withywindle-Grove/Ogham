// What the weapon skills step needs from the campaign's setting (M5b-0b): the class's proficiency (only while its
// option is on), the weapons it offers, those the class or the race (#2638) may not use, and how many picks the level
// allows. Null: no step.
import { weaponDamageRule, type DamageRule } from '../modules/characters/weaponDamage.ts';
import { allowedPicks, NOT_CLASS_WEAPON, proficiencyFor, weaponApprovals, type WeaponSkill, weaponChoices, type Proficiency } from '../modules/characters/weaponSkills.ts';
import { raceAsPlayed } from '../modules/characters/creation.ts';
import { equipBlocks, kindredBlock, weaponRulesIn } from '../modules/inventory/equipWarnings.ts';
import type { Value } from '../modules/library/expression.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { type CampaignSetting, settledChoices } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';

/** The campaign's choice for each optional rule (its default when not chosen), as the ruleKey groups resolve it. */
export const campaignChoices = (setting: CampaignSetting): Readonly<Record<string, string>> => settledChoices(setting);

export interface RaceRefused {
  name: string;
  /** The words on those that stay refused. */
  note: string;
  /** The words on those that can be picked as an exception (#2666). */
  openNote: string;
  weapons: ResolvedEntry[];
}

export interface WeaponSetup {
  proficiency: Proficiency;
  groups: { name: string; items: ResolvedEntry[] }[];
  restricted: ResolvedEntry[];
  /** The weapons the race may not use (#2638), its name and the pack's own words on that; null when it may use them all. */
  raceRefused: RaceRefused | null;
  /**
   * Those of `restricted` and `raceRefused` that can be picked, each with the GM's special approval: the ones Wield
   * accepts while the option for restricted weapons is on (#2666); none while it is off.
   */
  exceptions: ResolvedEntry[];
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
  const open = { ...(character as Record<string, Value>), restrictedOpen: true };
  const forbidden = [...restricted, ...raceRefused.filter((w) => !restricted.includes(w))].sort((a, b) => a.name.localeCompare(b.name));
  const exceptions = proficiency.restricted ? forbidden.filter((w) => equipBlocks(open, as(w), weaponRules).length === 0) : [];
  // Each fold of the step says the words on its own weapons: a rule's bar and the race's limit may both be in play.
  const raceNote = (list: typeof raceRefused) => [...new Set(list.map((w) => block(w)?.note ?? ''))].filter(Boolean).join(' ');
  // A character who may use no weapon has no step.
  if (groups.length === 0) return null;
  return {
    proficiency,
    groups: groups as WeaponSetup['groups'],
    restricted: restricted as ResolvedEntry[],
    raceRefused: race && raceRefused.length > 0 ? { name: race.name, note: raceNote(raceRefused.filter((w) => !exceptions.includes(w))), openNote: raceNote(raceRefused.filter((w) => exceptions.includes(w))), weapons: raceRefused as ResolvedEntry[] } : null,
    exceptions: exceptions as ResolvedEntry[],
    allowed: allowedPicks(proficiency, level),
    damage: weaponDamageRule(setting.rulesSets, setting.all, campaignChoices(setting)),
  };
}

/** The picks that the GM must approve specially (R3-5): the class's exceptions and the race's (#2666), as the record keeps them. */
export const setupApprovals = (setup: WeaponSetup, picks: readonly WeaponSkill[]) =>
  weaponApprovals(picks, setup.exceptions, setup.proficiency, (id) => (entryByRef(setup.restricted, 'item', id) ? NOT_CLASS_WEAPON : `Not a weapon for ${setup.raceRefused?.name ?? 'your kindred'}`));
