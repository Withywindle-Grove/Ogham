// First spells put off with Decide later: the step as creation gives it, its name, and whether the book now holds all that
// it asks for.
import { raceAsPlayed } from '../modules/characters/creation.ts';
import { stepTitle, toFinishName } from '../modules/characters/creationGuide.ts';
import { firstSpellsPlan, firstSpellsProblem, knownOnTable, picksFromBook, spellIdNow, spellsStepTitle, withoutRolled, type FirstSpellsPlan, type PickPlan } from '../modules/characters/firstSpells.ts';
import type { KindredMagic } from '../modules/characters/kindredPowers.ts';
import { classSpellsUnmade } from '../modules/characters/newChoices.ts';
import { spellBookRuleOf, withFirstSpells } from '../modules/characters/spellBookRule.ts';
import { spellsKnown } from '../modules/characters/spellBook.ts';
import { pickedListOf } from '../modules/characters/spellListPick.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { scoresOf } from './fromSetting.ts';
import { kindredMagic } from './listLevelGroup.ts';
import { classListOf, patronInSetting } from './patronGarb.ts';
import { campaignChoices } from './weaponSetup.ts';

export interface SpellsLeft {
  classRef: string | null;
  raceRef: string | null;
  level: number;
  creation: unknown;
  /** The sheet's fields, where they hold the scores; left out, the creation record's are read. */
  fields?: unknown;
  spellBook: unknown;
}

/** The class with as many first spells as the campaign's spell-book rule gives for these scores (`withFirstSpells`). */
export const classByBookRule = <T extends { data: Record<string, unknown> }>(setting: CampaignSetting, klass: T, scores: Readonly<Record<string, number>>): T => ({ ...klass, data: withFirstSpells(spellBookRuleOf(setting), klass.data, scores) });

/** The step as creation gives it to this character; null for no step. */
export function stepPlan(setting: CampaignSetting, of: Omit<SpellsLeft, 'spellBook'>): FirstSpellsPlan | null {
  const klass = entryByRef(setting.all, 'class', of.classRef) ?? null;
  const inPlay = entriesInPlay(setting.all);
  return firstSpellsPlan(
    klass && classByBookRule(setting, klass, scoresOf(setting, of.fields, of.creation)),
    of.level,
    { spells: setting.all.filter((e) => e.kind === 'spell'), lists: inPlay.filter((e) => e.kind === 'spellList'), tables: inPlay.filter((e) => e.kind === 'table'), choices: campaignChoices(setting) },
    raceAsPlayed(entryByRef(setting.all, 'race', of.raceRef) ?? null, klass),
    patronInSetting(setting, of.creation),
    classListOf(setting, of),
    pickedListOf(of.creation),
  );
}

/**
 * The step to finish here; null for no step, and for a choice of spell lists not made yet (cl-4: the list goes on the
 * creation record, which is the GM's after approval). A list already picked is not offered again, for the same reason.
 */
export function spellsLeftPlan(setting: CampaignSetting, of: SpellsLeft): FirstSpellsPlan | null {
  const plan = stepPlan(setting, of);
  return plan && (plan.lists.length === 0 || plan.listPicked) ? { ...plan, lists: [] } : null;
}

/**
 * The level-0 spells that the class gives at this level and the book lacks, as a step with that one group; null for none.
 * Worked out, never stored: a campaign may switch the rule for them on after the character was made. So are a class's
 * powers at a higher list level, where nothing else of the class is picked from that list (2027-01-01); one rolled on a
 * table is not asked here. What the class itself gives is no pick, as at creation.
 */
export function cantripsOwedPlan(setting: CampaignSetting, of: SpellsLeft): (FirstSpellsPlan & { cantrips: PickPlan }) | null {
  const plan = spellsLeftPlan(setting, of);
  if (!plan?.cantrips || knownOnTable(plan) || (plan.knownLevel !== 0 && (plan.choose || plan.learned.length > 0))) return null;
  const spells = setting.all.filter((e) => e.kind === 'spell');
  const book = spellsKnown(of.spellBook).map((id) => spellIdNow(spells, id));
  const options = plan.cantrips.options.filter((o) => !book.includes(o.id));
  const count = Math.min(plan.cantrips.count - picksFromBook(plan, book).cantrips.length, options.length);
  const alone = { note: '', kindredNote: '', rules: [], kindredRules: [], fromKindred: false, given: [], kindredGiven: [], choose: null, rolls: [], learned: [] };
  return count > 0 ? { ...plan, ...alone, cantrips: { count, options } } : null;
}

/** What the setting calls the step, else the app's "First spells". */
export const spellsStepName = (setting: CampaignSetting): string => stepTitle(setting.rulesSets, 'spells', toFinishName('spells'));
/**
 * First spells as a whole, for a class that gives them since the character was made: null unless the class asks for a pick
 * and the book holds nothing of it (`classSpellsUnmade`). The kindred's part stands in it only while that is owed too.
 */
export function firstSpellsOwedPlan(setting: CampaignSetting, of: SpellsLeft): FirstSpellsPlan | null {
  const plan = spellsLeftPlan(setting, of);
  const spells = setting.all.filter((e) => e.kind === 'spell');
  if (!plan || !classSpellsUnmade(plan, spellsKnown(of.spellBook), (id) => spellIdNow(spells, id))) return null;
  if (!plan.fromKindred || kindredOwed(setting, of)) return plan;
  return { ...plan, fromKindred: false, kindredNote: '', kindredRules: [], kindredGiven: [], rolls: plan.rolls.filter((g) => g.from === 'class') };
}

/** The power that the kindred still owes (`kindredMagicOf`), as on the Magic tab; null for none. */
export function kindredOwed(setting: CampaignSetting, of: SpellsLeft): KindredMagic['owed'] {
  const klass = entryByRef(setting.all, 'class', of.classRef) ?? null;
  const race = raceAsPlayed(entryByRef(setting.all, 'race', of.raceRef) ?? null, klass);
  return race ? kindredMagic(setting, { klass: klass?.data ?? null, race: race.data }, of).owed : null;
}

/** The name of this character's creation step: its line on To finish and its pop-up have the one name (Francis, 2026-12-30). */
export const spellsLeftName = (setting: CampaignSetting, of: Omit<SpellsLeft, 'spellBook'>): string => spellsStepTitle(stepPlan(setting, of), spellsStepName(setting));

/** Whether the book holds all that the step asks for, `rolled` (what a level's roll gave) not counted: it then leaves To finish. */
export function spellsDone(setting: CampaignSetting, of: SpellsLeft, rolled: readonly string[]): boolean {
  const whole = spellsLeftPlan(setting, of);
  const plan = whole && withoutRolled(whole, rolled);
  return !!plan && !firstSpellsProblem(plan, picksFromBook(plan, spellsKnown(of.spellBook).filter((id) => !rolled.includes(id))));
}
