// The armour class penalty for worn armour or a shield that the class does not allow, while the option for disallowed gear
// is on (07 `disallowedGear`, #2643): once, however much of it is worn, named by what is forbidden.
import type { Value } from '../modules/library/expression.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { settledChoices, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { AcPenalty, WornGear } from '../modules/characters/play.ts';
import { disallowedGearOf } from '../modules/inventory/disallowedGear.ts';
import { equipBlocksApart } from '../modules/inventory/equipWarnings.ts';
import { asItem } from './equipAsItem.ts';

/**
 * The penalty that the option opened (the equip check's own test, `equipBlocksApart`), or null. `race` is the kindred as
 * the class plays it. The class is read in its first form: the figures do not know the form a character is in.
 */
export function armourPenalty(setting: CampaignSetting | null, { klass, race }: { klass: Record<string, unknown> | null; race: Record<string, unknown> | null }, worn: readonly WornGear[] | null): AcPenalty | null {
  const rule = setting && klass && worn ? disallowedGearOf(setting.rulesSets, settledChoices(setting)) : null;
  if (!setting || !rule || rule.armourClass === 0) return null;
  const entry = (id: string): Value | null => {
    const found = entryByRef(setting.all, 'item', id);
    return found ? ({ ...found.data, id: found.packEntryId, name: found.name } as Value) : null;
  };
  const character = { class: klass, race } as Value;
  const opened = (worn ?? []).filter((gear) => {
    if ((gear.slot !== 'armour' && gear.slot !== 'shield') || !gear.details) return false;
    const line = { id: gear.line?.id ?? '', name: gear.name, category: gear.category ?? '', details: gear.details, sourceEntryId: gear.entryId ?? null, baseArmourId: gear.baseArmourId ?? null, equipped: true };
    const item = asItem(line, { hooks: [], character, item: entry });
    const refused = (armourOpen: boolean) => equipBlocksApart({ ...(character as Record<string, Value>), armourOpen }, item).length > 0;
    return refused(false) && !refused(true);
  });
  if (opened.length === 0) return null;
  return { label: opened.some((gear) => gear.slot === 'armour') ? 'Not your class’s armour' : 'Not your class’s shield', value: rule.armourClass };
}
