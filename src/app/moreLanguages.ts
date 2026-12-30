// How many languages a character may still learn ("2 more to choose"): the Languages step's own plan (`languagesPlan`)
// over what the sheet holds. 0 where the pack gives no number, or the character has no class yet.
import { settingLanguages } from '../modules/characters/creationGuide.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { languagesPlan, picksFromSaved } from '../modules/characters/languagesStep.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';

export function moreLanguages(
  setting: CampaignSetting | null,
  character: { raceRef: string | null; classRef: string | null },
  fieldDefs: readonly FieldDefinition[],
  values: Readonly<Record<string, unknown>>,
  scores: Record<string, number>,
): number {
  const klass = entryByRef(setting?.all, 'class', character.classRef);
  if (!setting || !klass) return 0;
  const race = entryByRef(setting.all, 'race', character.raceRef) ?? null;
  const plan = languagesPlan({
    rulesSets: setting.rulesSets,
    race,
    klass,
    scores,
    alignment: typeof values.alignment === 'string' ? values.alignment : null,
    fields: fieldDefs,
    legacy: settingLanguages(setting.all.filter((e) => e.kind === 'race' || e.kind === 'class'), fieldDefs.map((f) => f.label)),
    creatureType: typeof race?.data.creatureType === 'string' ? race.data.creatureType : '',
  });
  const { chosen, others } = picksFromSaved(plan, values.languages);
  return Math.max(0, (plan.count ?? 0) - chosen.length - others.length);
}
