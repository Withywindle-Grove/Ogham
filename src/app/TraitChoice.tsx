// A pick's second choice, asked under the pick (07 `entries[].choose`, 11 G-207; #2107; Francis, 2026-12-24): a box for
// each take of the entry, "First kind of foe", "Second kind of foe"; or, when the pack names a list for it, that list's
// rows with a Pick each (picture g207-tablet-blade). Drawn by the trait-list picker (`traitListPicker.tsx`) under the
// entry's row, so creation's step, the To finish card and the level-up preview ask it alike.
import { useId } from 'react';
import { chooseLabel, chooseWord, isChoice, tapChoice, withChoiceAt, type TraitEntry, type TraitPick } from '../modules/characters/traitLists.ts';
import { PickGroup, PickRow, StepField } from '../ui/creation.tsx';

export function TraitChoice({ entry, picks, held = [], onPicks, refuse }: { entry: TraitEntry; picks: readonly TraitPick[]; /** An earlier level's picks: a row among them is not picked again. */ held?: readonly TraitPick[]; onPicks: (picks: TraitPick[]) => void; /** Says why a tap can't be done, from the tapped button. */ refuse: (why: string) => void }) {
  const id = useId();
  const { choose } = entry;
  const takes = picks.flatMap((p, at) => ('entryId' in p && p.entryId === entry.id ? [{ at, pick: p }] : []));
  if (!choose || takes.length === 0) return null;
  const tap = (option: string) => {
    const mine = (p: TraitPick) => 'entryId' in p && p.entryId === entry.id && isChoice(p, option);
    if (held.some(mine) && !picks.some(mine)) return refuse(`You have ${option} already.`);
    const out = tapChoice(picks, entry.id, choose, option);
    if ('problem' in out) return refuse(out.problem);
    onPicks(out.picks);
  };
  return (
    <div className="pick-choice">
      <PickGroup title={`${entry.name}: ${chooseWord(choose)}`} meta={takes.length > 1 ? 'one for each time you picked it' : undefined}>
        {choose.options
          ? choose.options.map((option) => <PickRow key={option} name={option} picked={takes.some(({ pick }) => isChoice(pick, option))} onPick={() => tap(option)} />)
          : takes.map(({ at, pick }, take) => (
              <StepField key={take} id={`${id}-${take}`} label={chooseLabel(choose, take, takes.length)}>
                <input id={`${id}-${take}`} className="field__input" type="text" autoComplete="off" maxLength={60} value={pick.choice ?? ''} onChange={(event) => onPicks(withChoiceAt(picks, at, event.target.value))} />
              </StepField>
            ))}
      </PickGroup>
    </div>
  );
}
