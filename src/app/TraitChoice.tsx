// A pick's second choice, asked under the pick (07 `entries[].choose`, 11 G-207; #2107; Francis, 2026-12-24): a box for
// each take of the entry, "First kind of foe", "Second kind of foe". Drawn by the trait-list picker (`traitListPicker.tsx`)
// under the entry's row, so creation's step, the To finish card and the level-up preview ask it alike.
import { useId } from 'react';
import { chooseLabel, chooseWord, withChoiceAt, type TraitEntry, type TraitPick } from '../modules/characters/traitLists.ts';
import { PickGroup, StepField } from '../ui/creation.tsx';

export function TraitChoice({ entry, picks, onPicks }: { entry: TraitEntry; picks: readonly TraitPick[]; onPicks: (picks: TraitPick[]) => void }) {
  const id = useId();
  const { choose } = entry;
  const takes = picks.flatMap((p, at) => ('entryId' in p && p.entryId === entry.id ? [{ at, choice: p.choice ?? '' }] : []));
  if (!choose || takes.length === 0) return null;
  return (
    <div className="pick-choice">
      <PickGroup title={`${entry.name}: ${chooseWord(choose)}`} meta={takes.length > 1 ? 'one for each time you picked it' : undefined}>
        {takes.map(({ at, choice }, take) => (
          <StepField key={take} id={`${id}-${take}`} label={chooseLabel(choose, take, takes.length)}>
            <input id={`${id}-${take}`} className="field__input" type="text" autoComplete="off" maxLength={60} value={choice} onChange={(event) => onPicks(withChoiceAt(picks, at, event.target.value))} />
          </StepField>
        ))}
      </PickGroup>
    </div>
  );
}
