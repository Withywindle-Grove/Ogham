// First spells (M5b step 0c, slice 4; design/rulings/m5b-0c-creation-rebuild-2026-11-01.md cr-13; mockup
// creation/05-first-spells), on the creation step shell: the Spell picker's groups (docs/06 Components) as pick rows:
// Given by your class (ticked, a tap says why it can't be unticked) · Pick N from the class list · Roll dN at the table
// (ranges first, tapped, never rolled here; a duplicate says "already yours · roll again") · Cantrips (the class's
// `known` block; named by the class's list for powers or runes, F45) · Learned at level N (dec-1b: a character made above level 1, one group per level of the class's
// `learnByLevel`, the same pick rows and counts). A row opens the spell's full rules with Pick / Unpick. Next checks every count; Decide later puts
// First spells on the To finish card. Next writes the spell book (creation.spellBook.set). A list only: prepare and
// cast are M7's. A class with a choice of spell lists (cl-4, cl-12, cl-13; mockup december/63, 63-A1 to A6): "Your
// spell list" at the top, one Option row a list; until one is picked the step holds the pick alone, and a change of
// list puts back the spells picked from the other, with Undo.
// The body (every group and pop-up) is `useFirstSpellsPicker` (`firstSpellsPicker.tsx`, LU8), so a sheet outside
// creation draws the same picker; this step is that body on the creation step shell.
import type { FirstSpellsPicks, FirstSpellsPlan } from '../modules/characters/firstSpells.ts';
import { tablesOf } from '../modules/expedition/placeRules.ts';
import { CreationStep } from '../ui/creation.tsx';
import { useFirstSpellsPicker } from './firstSpellsPicker.tsx';

export function FirstSpellsStep({
  plan,
  picks,
  onPicks,
  title,
  counter,
  why,
  help,
  level,
  onBack,
  onSave,
  onLater,
  onReturn,
  tables,
}: {
  plan: FirstSpellsPlan;
  /** The picks, kept by the caller so Back keeps them. */
  picks: FirstSpellsPicks;
  onPicks: (picks: FirstSpellsPicks) => void;
  title: string;
  /** Left out when the step opens from the review (m5b-0c slice 7). */
  counter?: { at: number; of: number };
  why: string;
  help: string | null;
  /** The character's level, for durations worked out from it. */
  level: number;
  onBack: () => void;
  /** Writes the book (the ids in order); resolves false when it couldn't (the caller says why). */
  onSave: (book: string[]) => Promise<boolean>;
  /** Decide later: writes what's picked so far and puts First spells on the To finish card; left out when required. */
  onLater?: (book: string[]) => Promise<void>;
  /**
   * The Undo of a Pick that moved on (ct-1, a rolled book): the caller shows this step again. Left out, a Pick never
   * moves on (the step waits for Next).
   */
  onReturn?: () => void;
  /**
   * The setting's entries, so a table a spell's notes name by id (`tableRef`) draws in its entry, from the spell's own
   * pack first (ruling C on ⚑ #623, #706; pp-9). Left out, such a table draws nothing.
   */
  tables?: Parameters<typeof tablesOf>[0];
}) {
  const picker = useFirstSpellsPicker({ plan, picks, onPicks, title, level, onDone: onSave, onLater, onReturn, tables, tiles: true });
  return (
    <CreationStep
      title={title}
      counter={counter}
      // The class's own words on casting stand in a rules tile in place of the step's line (std-40, #2501).
      why={plan.rules.length > 0 ? null : why}
      help={help}
      onBack={onBack}
      decideLater={picker.later ? { onPick: picker.later } : undefined}
      hint={picker.hint}
      busy={picker.busy}
      waitsOnline
      onNext={picker.done}
    >
      {picker.body}
    </CreationStep>
  );
}
