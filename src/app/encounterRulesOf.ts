// The setting's encounter rules for the encounter run's counter link (encounter steps, ET3; es-3): ES1's reader given
// each rules set in play with its pack. Pure.
import { encounterRules, type EncounterRules } from '../modules/library/encounterRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { stackOrder } from '../modules/library/stack.ts';

/**
 * The setting's encounter rules (ES1's `encounterRules`): the rules sets the setting reads for the steps
 * (`rulesSetsByPack`, its optional rules read as there), each with its pack's short name and sources map, top pack
 * first; one an option switches off is left out. Null with none.
 */
export function encounterRulesOf(setting: CampaignSetting | null): EncounterRules | null {
  if (!setting) return null;
  const sets = (setting.rulesSetsByPack ?? []).filter((s) => !s.optionOff);
  return encounterRules(
    stackOrder(setting.packs).flatMap((pack) =>
      sets.filter((s) => s.packId === pack.packId).map((s) => ({ shortName: pack.shortName, rules: s.rules, titles: pack.sourceTitles ?? {} })),
    ),
  );
}
