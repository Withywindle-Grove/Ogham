// A trait-list step on the creation step shell (M5b step 0c, slice 6; design/rulings/m5b-0c-creation-rebuild-2026-11-01.md
// cr-17; mockup creation/08 §2; first built in M5b step 0b): one step per trait list the sheet fields point at
// (backgrounds, signs…). The list's name is the title, its notes the why-line; with a die, "roll, then tap — or pick"
// and each row's range first. Pick rows: the ✓ picks (one pick), the row opens the entry's full notes and the gear it
// grants, with Pick / Unpick. Other… takes a typed entry with an optional note. Decide later unless the pack requires
// the step. The same step opens from the To finish card (no counter there).
// A list rolled more than once (07 `rolls`, pf-16, ruled 2026-11-13) asks for N picks: the fold's line reads "1 of 2
// picked", Next waits for N, a tap past N says so; without `distinct` an entry may be taken twice or more (its Pick reads "Picked ✓✓", one tick a take),
// with it a second take is refused. Decide later keeps the picks made so far.
// An entry with a spell roll (rc-2 `spells.roll`; bq3-18 A, 2026-11-04) opens the roll under its pick: "From <entry> ·
// roll d12 for one cantrip", the list level's spells numbered for the die, tapped or typed in What you rolled; Next
// asks for it while the level has spells. With N picks, the roll is the first picked entry's that has one.
// An entry that grants powers (07 `abilities`, G-213) lists them under a Powers sub-heading, after Rules (mg-12; as the
// Advantages are since #706, finding 6, frame 70-A1): a bullet a power, its name in bold closed by a full stop, its uses
// in words, and "Casts <spell>." with the spell's name a Link in text to the spell's entry, whose way back returns to
// the trait's entry. The entry has no "In short" (cef-4): the row keeps the blurb.
// The body (the rows, the roll, Other…, the entry's pop-up) is `useTraitListPicker` (`traitListPicker.tsx`, LU8), so a
// sheet outside creation draws the same picker; this step is that body on the creation step shell.
import type { SpellChoice } from '../modules/characters/firstSpells.ts';
import type { TraitEntry, TraitList, TraitPick } from '../modules/characters/traitLists.ts';
import type { RolledSpell, SpellRollPlan } from '../modules/characters/traitSpellRoll.ts';
import { CreationStep } from '../ui/creation.tsx';
import { tablesOf } from '../modules/expedition/placeRules.ts';
import { dieOf, RollRow } from '../ui/dice.tsx';
import { useTraitListPicker } from './traitListPicker.tsx';

export function TraitListStep({
  list,
  chosen,
  keeps,
  why,
  roll = null,
  help,
  counter,
  itemName,
  rollPlan,
  powerSpell,
  rolled,
  onPicks,
  onSave,
  onLater,
  onBack,
  tables,
}: {
  list: TraitList;
  /** The picks so far (one on a list rolled once; up to its `rolls`, pf-16). */
  chosen: readonly TraitPick[];
  /** Approved: a pick switched off since stays (`useTraitListPicker`). */
  keeps?: boolean;
  why: string;
  /** The step's Roll row words (traitLines; retest 4 S1), with the list's die; null for a list that is picked. */
  roll?: string | null;
  help: string | null;
  /** "Step 6 of 8" in creation; left out from the To finish card. */
  counter?: { at: number; of: number };
  /** An item's name in the setting, for the gear an entry grants. */
  itemName?: (itemId: string) => string | undefined;
  /** An entry's spell roll in the setting (bq3-18), or null when it has none. */
  rollPlan?: (entry: TraitEntry) => SpellRollPlan | null;
  /** The spell a power casts (mg-12), by its id, or null when the setting has no such spell. */
  powerSpell?: (spellId: string) => SpellChoice | null;
  /** The spell rolled so far for the pick, or null. */
  rolled?: RolledSpell | null;
  /** Told of every change, so Back keeps the picks and the roll (cr-2). */
  onPicks?: (picks: TraitPick[], rolled: RolledSpell | null) => void;
  /** Saves the picks and the spell rolled under one; resolves false when it couldn't (the caller says why). */
  onSave: (picks: TraitPick[], rolled: RolledSpell | null) => Promise<boolean>;
  /**
   * Decide later, with the picks made so far (pf-16: kept) and the spell rolled under one, as Next would save it (the
   * look-back review of #663: a roll handed back as none took the saved one off); left out when the step is required.
   */
  onLater?: (picks: TraitPick[], rolled: RolledSpell | null) => void | Promise<void>;
  onBack: () => void;
  /**
   * The setting's entries, so a table a spell's notes name by id (`tableRef`) draws in the spell's entry (a power's
   * spell, a rolled spell), from the spell's own pack first (ruling C on ⚑ #623, #706; pp-9). Left out, nothing.
   */
  tables?: Parameters<typeof tablesOf>[0];
}) {
  const picker = useTraitListPicker({ list, chosen, keeps, itemName, rollPlan, powerSpell, rolled, onPicks, onDone: onSave, onLater, tables });
  return (
    <CreationStep
      title={list.name}
      counter={counter}
      why={why}
      roll={roll ? <RollRow die={dieOf(list.die)}>{roll}</RollRow> : undefined}
      help={help}
      helpChoices={list.entries.filter((e) => !e.off).map((e) => ({ name: e.name, blurb: e.blurb }))}
      onBack={onBack}
      decideLater={picker.later ? { onPick: picker.later } : undefined}
      hint={picker.hint}
      busy={picker.busy}
      onNext={picker.done}
    >
      {picker.body}
    </CreationStep>
  );
}
