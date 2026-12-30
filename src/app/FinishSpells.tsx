// First spells put off with Decide later, finished from the To finish card: creation's groups in a pop-up. Done writes
// the book and takes the step off the card.
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { raceAsPlayed } from '../modules/characters/creation.ts';
import { firstSpellsPlan, picksFromBook, rollRows, spellsStepTitle, type FirstSpellsPlan } from '../modules/characters/firstSpells.ts';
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

/** Every spell the step offers or gives: what its Done may take out of the book again. */
const offered = (plan: FirstSpellsPlan) =>
  new Set([...plan.given, ...plan.kindredGiven, ...(plan.choose?.options ?? []), ...(plan.cantrips?.options ?? []), ...plan.learned.flatMap((g) => g.options), ...rollRows(plan).flatMap((r) => r.spells)].map((s) => s.id));

export function FinishSpells({ db, user, character, plan, left, tables, onClose, onSaved }: { db: Db; user: CurrentUser; character: SpellBookCharacter; plan: FirstSpellsPlan; left: SpellsLeft; tables: CampaignSetting['all']; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const book = spellsKnown(left.spellBook);
  async function save(picked: readonly string[]) {
    const mine = offered(plan);
    // A spell the step doesn't offer (one the GM gave) stays.
    const saved = await runCommand(registry, db, user, setSpellBook, { character, spellIds: [...picked, ...book.filter((id) => !mine.has(id))] });
    const done = saved.ok ? await saveToFinish(db, user, character, 'spells', false) : saved;
    // The pop-up closes first, so an error is a late one (92-10).
    if (!done.ok) toast({ text: done.message, error: true });
    onSaved();
  }
  return (
    <SpellPicker
      title={spellsStepTitle(plan, 'First spells')}
      plan={plan}
      start={picksFromBook(plan, book)}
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
