// The pop-up of a class's roll at each level (#2569, part 1; sheets 2-a-roll-that-can-miss, approved 30 Dec 2026): the
// roll to make, the table's own note, the tapped table; a row that leads to a second table opens it under the first, in
// the same pop-up. "Already yours" stands under a row the character has, which can be tapped all the same. A miss is a
// made choice. Done stands alone, the whole foot wide (#2404), and says what to roll while a table waits.
import { useEffect, useRef, useState } from 'react';
import { spellBookEntry } from '../modules/characters/firstSpells.ts';
import { rollCount, type SpellChoice } from '../modules/characters/firstSpells.ts';
import { levelRolled, rowWords, tapLevelRoll, type LevelRollPlan, type LevelRollStep } from '../modules/characters/levelRoll.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { BookTapTable, EntryPanel } from '../ui/creation.tsx';
import { dieOf, RollRow } from '../ui/dice.tsx';
import { scrollIntoViewOwn } from '../ui/ownScroll.ts';
import { useRefusal } from '../ui/refusal.tsx';

export function useLevelRollPicker({ plan, start, level, onDone }: { plan: LevelRollPlan; start: readonly LevelRollStep[]; level: number; onDone: (steps: LevelRollStep[]) => void }) {
  const { tip, refuse } = useRefusal();
  const [steps, setSteps] = useState<LevelRollStep[]>([...start]);
  const [reading, setReading] = useState<SpellChoice | null>(null);
  const rolled = levelRolled(plan, steps);
  // A second table opens under the first, often below the pop-up's foot: it comes into view.
  const last = useRef<HTMLDivElement>(null);
  const count = rolled.shown.length;
  const opened = useRef(count);
  useEffect(() => {
    if (count > opened.current) scrollIntoViewOwn(last.current, { block: 'nearest' });
    opened.current = count;
  }, [count]);
  const book = reading && spellBookEntry(reading, [], level);
  return {
    body: (
      <>
        {rolled.shown.map(({ table, row: picked }, at) => (
          <div key={table.id} className="level-roll" ref={at === count - 1 ? last : undefined}>
            <RollRow die={dieOf(table.die)}>{rollCount(table.die)}</RollRow>
            {table.note && <p className="reading">{plainLinks(table.note)}</p>}
            <BookTapTable
              title={table.name}
              die={table.die}
              column={table.column}
              label={table.name}
              rows={table.rows.map((row) => ({
                key: row.key,
                range: row.range,
                name: rowWords(row),
                line: row.spells.length > 0 && row.spells.every((s) => plan.held.includes(s.id)) ? 'Already yours' : undefined,
                warn: row.lacks ? `Not among your setting's ${row.lacks === 'spell' ? 'spells' : 'tables'}` : undefined,
                picked: picked?.key === row.key,
                onPick: () => {
                  const next = tapLevelRoll(plan, steps, table.id, row);
                  if ('problem' in next) refuse(next.problem);
                  else setSteps(next);
                },
                onOpen: row.spells.length === 1 && !row.lacks ? () => setReading(row.spells[0]!) : undefined,
              }))}
            />
          </div>
        ))}
        {reading && book && <EntryPanel name={reading.name} meta={reading.line} headings={book.headings} lead={book.rules ?? undefined} source={book.source} onClose={() => setReading(null)} asSheet />}
        {tip}
      </>
    ),
    done: () => (rolled.done ? onDone(steps) : refuse(rollCount(rolled.shown.at(-1)?.table.die))),
  };
}
