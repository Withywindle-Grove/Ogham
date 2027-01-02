// The attack's own name on the creation review and the GM's card (#2657; clw-11, 124-7). Pure.
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { attackLabelOf } from '../modules/characters/sheetCombat.ts';
import { acDirectionStated } from '../modules/characters/play.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { acStyleOf } from './fromSetting.ts';

/** The fields with the attack's named as the sheet's tile names it (clw-11): not "THAC0" where a higher armour class is better. */
export function attackNamed(setting: CampaignSetting | null, fieldDefs: readonly FieldDefinition[]): FieldDefinition[] {
  const direction = setting ? acDirectionStated(setting.rulesSets, acStyleOf(setting)) : null;
  return fieldDefs.map((f) => (f.fill?.trim() === 'attack' ? { ...f, label: attackLabelOf(direction, f.label) } : f));
}
