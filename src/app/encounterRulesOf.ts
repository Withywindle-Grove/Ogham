// The setting's encounter rules for the encounter run's counter link (encounter steps, ET3; es-3): ES1's reader given
// each rules set in play with its pack. Pure.
import { encounterRules, type EncounterRules } from '../modules/library/encounterRules.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { resolveRules } from '../modules/library/options.ts';
import { settledChoices, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import { stackOrder } from '../modules/library/stack.ts';

/**
 * The setting's encounter rules (ES1's `encounterRules`): each rules set in play with its pack's short name and sources
 * map, top pack first, its optional rules read with the setting's settled choices; null with none.
 */
export function encounterRulesOf(setting: CampaignSetting | null): EncounterRules | null {
  if (!setting) return null;
  const choices = settledChoices(setting);
  const sets = entriesInPlay(setting.all).filter((e) => e.kind === 'rulesSet');
  return encounterRules(
    stackOrder(setting.packs).flatMap((pack) =>
      sets.filter((e) => e.packId === pack.packId).map((e) => ({ shortName: pack.shortName, rules: resolveRules(e.data as Record<string, unknown>, choices), titles: pack.sourceTitles ?? {} })),
    ),
  );
}
