// First spells put off with Decide later, finished from the To finish card: creation's groups in a pop-up. Done writes
// the book and takes the step off the card.
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { raceAsPlayed } from '../modules/characters/creation.ts';
import { bookOf, firstSpellsPlan, firstSpellsProblem, picksFromBook, spellsStepTitle, type FirstSpellsPlan } from '../modules/characters/firstSpells.ts';
import { setSpellBook, spellsKnown, type SpellBookCharacter } from '../modules/characters/spellBook.ts';
import { pickedListOf } from '../modules/characters/spellListPick.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { SpellPicker } from './levelUpPickers.tsx';
import { classListOf, patronInSetting } from './patronGarb.ts';
import { registry } from './services.ts';
import { saveToFinish } from './toFinish.ts';
import { campaignChoices } from './weaponSetup.ts';

export interface SpellsLeft {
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
export function spellsLeftPlan(setting: CampaignSetting, of: SpellsLeft): FirstSpellsPlan | null {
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

export function FinishSpells({ db, user, character, plan, left, tables, onClose, onSaved }: { db: Db; user: CurrentUser; character: SpellBookCharacter; plan: FirstSpellsPlan; left: SpellsLeft; tables: CampaignSetting['all']; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const book = spellsKnown(left.spellBook);
  const start = picksFromBook(plan, book);
  async function save(picked: readonly string[]) {
    // Only what stood ticked can go out of the book again: any other spell (one the GM gave, one copied since) stays.
    const ticked = new Set(bookOf(plan, start));
    const saved = await runCommand(registry, db, user, setSpellBook, { character, spellIds: [...picked, ...book.filter((id) => !ticked.has(id) && !picked.includes(id))] });
    const done = saved.ok ? await saveToFinish(db, user, character, 'spells', false) : saved;
    // The pop-up closes first, so an error is a late one (92-10).
    if (!done.ok) toast({ text: done.message, error: true });
    onSaved();
  }
  return (
    <SpellPicker
      title={spellsStepTitle(plan, 'First spells')}
      plan={plan}
      start={start}
      level={left.level}
      tables={tables}
      onDone={(picked) => {
        onClose();
        void save(picked);
      }}
      onClose={onClose}
    />
  );
}
