// How many languages a character may still learn ("2 more to choose"): the Languages step's own plan (`languagesPlan`)
// over what the sheet holds, and one more for each level reached at which the class learns one (#2569). 0 where the pack
// gives no number, or the character has no class yet.
import { languagesRule } from '../modules/characters/creationRules.ts';
import { languageList, settingLanguages } from '../modules/characters/creationGuide.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { languagesPlan, picksFromSaved } from '../modules/characters/languagesStep.ts';
import type { TraitList } from '../modules/characters/traitLists.ts';
import { languageLevelsOf } from '../modules/library/levelUpRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';

export function moreLanguages(
  setting: CampaignSetting | null,
  character: { raceRef: string | null; classRef: string | null; level: number },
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
  // A class with levels of its own counts even where the score says no number.
  const byLevel = languageLevelsOf(klass.data)?.levels.filter((level) => level <= character.level).length ?? 0;
  return Math.max(0, (plan.count ?? 0) + byLevel - chosen.length - others.length);
}

/**
 * The languages a class may pick one of at its level (#2569), as a list to pick from: the class's `from`, else what the
 * Languages step offers this character; with its `also`; without those the sheet holds. Other… takes a typed one.
 */
export function levelLanguages(setting: CampaignSetting, character: { raceRef: string | null; fields: unknown }, klass: Record<string, unknown> | null): TraitList {
  const rule = languagesRule(setting.rulesSets);
  const learns = languageLevelsOf(klass);
  const race = entryByRef(setting.all, 'race', character.raceRef) ?? null;
  const fields = typeof character.fields === 'object' && character.fields !== null ? (character.fields as Record<string, unknown>) : {};
  const key = Object.keys(fields).find((k) => k.toLowerCase() === 'languages');
  const plan = languagesPlan({
    rulesSets: setting.rulesSets,
    race,
    klass: { name: '', data: klass ?? {} },
    scores: {},
    alignment: typeof fields.alignment === 'string' ? fields.alignment : null,
    fields: [],
    legacy: [],
    creatureType: typeof race?.data.creatureType === 'string' ? race.data.creatureType : '',
  });
  const open = learns && learns.from.length > 0 ? learns.from : plan.offered.map((l) => l.id);
  const wanted = new Set([...open, ...(learns?.also ?? [])]);
  const held = [...languageList(key ? fields[key] : null), ...plan.given.map((g) => g.name)].map((name) => name.trim().toLowerCase());
  const entries = (rule?.list ?? [])
    .filter((l) => wanted.has(l.id) && !held.includes(l.name.toLowerCase()) && !held.includes(l.id.toLowerCase()))
    .map((l) => ({ id: l.id, name: l.name, min: null, max: null, blurb: l.blurb, notes: [plan.offered.find((o) => o.id === l.id)?.leave, l.note].filter(Boolean).join('. '), source: l.source, items: [] }));
  return { id: 'languages', name: 'Languages', die: '', notes: '', help: '', option: '', excludeRaces: [], source: '', rolls: 1, distinct: true, yours: held, entries };
}
