// First spells put off with Decide later: whether the book now holds all that the step asks for.
import { raceAsPlayed } from '../modules/characters/creation.ts';
import { firstSpellsPlan, firstSpellsProblem, picksFromBook, type FirstSpellsPlan } from '../modules/characters/firstSpells.ts';
import { spellsKnown } from '../modules/characters/spellBook.ts';
import { pickedListOf } from '../modules/characters/spellListPick.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { classListOf, patronInSetting } from './patronGarb.ts';
import { campaignChoices } from './weaponSetup.ts';

interface SpellsLeft {
  classRef: string | null;
  raceRef: string | null;
  level: number;
  creation: unknown;
  spellBook: unknown;
}

/**
 * The step as creation gives it to this character, or null where it can't be finished here: no step, or a choice of
 * spell lists not made yet (cl-4: the list goes on the creation record, which is the GM's after approval).
 */
function spellsLeftPlan(setting: CampaignSetting, of: SpellsLeft): FirstSpellsPlan | null {
  const klass = entryByRef(setting.all, 'class', of.classRef) ?? null;
  const inPlay = entriesInPlay(setting.all);
  const plan = firstSpellsPlan(
    klass,
    of.level,
    { spells: setting.all.filter((e) => e.kind === 'spell'), lists: inPlay.filter((e) => e.kind === 'spellList'), tables: inPlay.filter((e) => e.kind === 'table'), choices: campaignChoices(setting) },
    raceAsPlayed(entryByRef(setting.all, 'race', of.raceRef) ?? null, klass),
    patronInSetting(setting, of.creation),
    classListOf(setting, of),
    pickedListOf(of.creation),
  );
  return plan && (plan.lists.length === 0 || plan.listPicked) ? plan : null;
}

/** Whether the book holds all that the step asks for: it then leaves To finish. */
export function spellsDone(setting: CampaignSetting, of: SpellsLeft): boolean {
  const plan = spellsLeftPlan(setting, of);
  return !!plan && !firstSpellsProblem(plan, picksFromBook(plan, spellsKnown(of.spellBook)));
}
