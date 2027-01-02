// Whether a character not yet approved has a talent that an optional rule has switched off since it was picked (#2817;
// ruling sot-6): Send to the GM and the GM's Approve hold it, as they hold a patron no longer open to the class.
import { classRace } from '../modules/characters/creation.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { madeFreeform } from '../modules/characters/freeform.ts';
import { layoutHints, offPickProblem, traitListsOf, traitPicksOf, traitSteps } from '../modules/characters/traitLists.ts';
import { entryByRef, idsOfRef } from '../modules/library/stack.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { campaignChoices } from './weaponSetup.ts';

/** Why the character is held, and what to do (the player's words, or the GM's `todo`), or null. Freeform creation checks no requirement (docs/05), so it is never held. */
export function switchedOffPick(setting: CampaignSetting | null, fieldDefs: readonly FieldDefinition[], character: { classRef: string | null; raceRef: string | null; fields: unknown; creation: unknown }, todo?: string): string | null {
  if (!setting || madeFreeform(character.creation)) return null;
  const values = (character.fields ?? {}) as Record<string, unknown>;
  const klass = entryByRef(setting.all, 'class', character.classRef);
  const raceId = character.raceRef ?? (klass ? (classRace(klass.data, setting.all.filter((e) => e.kind === 'race'))?.packEntryId ?? null) : null);
  const steps = traitSteps(fieldDefs, traitListsOf(setting.all), { layout: layoutHints(setting.all), raceId: idsOfRef(setting.all, 'race', raceId), choices: campaignChoices(setting) });
  return steps.map((step) => offPickProblem(step.list, traitPicksOf(step, values[step.field.key]), todo)).find((why) => why !== null) ?? null;
}
