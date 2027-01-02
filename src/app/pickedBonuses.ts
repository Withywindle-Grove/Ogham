// What a character's picked traits count into its figures, read from the campaign's setting (ZS-T8, pp-14; #2597, #2662).
import type { PickedBonuses } from '../modules/characters/bonuses.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { layoutHints, pickedTraitEntries, traitListsOf, traitSteps } from '../modules/characters/traitLists.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { idsOfRef } from '../modules/library/stack.ts';
import { campaignChoices } from './weaponSetup.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * What the character's picked trait-list entries count into the figures (ZS-T8, pp-14, pp-23): each entry once, named
 * by the entry, with its bonuses and its better chances at skills; the same steps the sheet's trait powers read.
 */
export function pickedBonuses(setting: CampaignSetting, character: { fields: unknown; raceRef: string | null }, fieldDefs: readonly FieldDefinition[]): PickedBonuses[] {
  const steps = traitSteps(fieldDefs, traitListsOf(setting.all), { layout: layoutHints(setting.all), raceId: idsOfRef(setting.all, 'race', character.raceRef), choices: campaignChoices(setting) });
  return pickedTraitEntries(steps, isRecord(character.fields) ? character.fields : {}).map(({ entry }) => ({
    name: entry.name,
    ...(entry.acBonus !== undefined ? { acBonus: entry.acBonus } : {}),
    ...(entry.saveBonus !== undefined ? { saveBonus: entry.saveBonus } : {}),
    ...(entry.xpBonus !== undefined ? { xpBonus: entry.xpBonus } : {}),
    ...(entry.retainerLoyaltyBonus !== undefined ? { retainerLoyaltyBonus: entry.retainerLoyaltyBonus } : {}),
    ...(entry.bonuses !== undefined ? { bonuses: entry.bonuses } : {}),
    ...(entry.attacks !== undefined ? { attacks: entry.attacks } : {}),
    ...(entry.abilities ? { abilities: entry.abilities } : {}),
    ...(entry.skillTargets ? { skillTargets: entry.skillTargets } : {}),
  }));
}
