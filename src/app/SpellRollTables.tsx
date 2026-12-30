// The spells step's rolled tables, in the book's tapped table (split from firstSpellsPicker.tsx, cs-10): a roll's group,
// and the class's powers of later levels on the same table (#2379). No picks here: the picker hands in the rows.
import { groupCount, type RollGroup } from '../modules/characters/firstSpells.ts';
import { BookTapTable, PickGroup, type BookTapRow } from '../ui/creation.tsx';
import { dieOf, RollRow as DieRoll } from '../ui/dice.tsx';

type Readable = Extract<RollGroup, { die: string }>;

/**
 * A rolled group (dec-10 E; pictures 20-E1, 20-E2): whose it is when a kindred grants magic ("From your kindred"; the
 * table's own name is on its bar, so it is not said twice), the Roll row, then the table in the book's style.
 */
export function RolledTable({ heading, group, rows }: { heading: string | null; group: Readable; rows: BookTapRow[] }) {
  const body = (
    <>
      <DieRoll die={dieOf(group.die)}>{`Roll ${group.die || 'the dice'}, then tap the row.`}</DieRoll>
      <BookTapTable title={group.name} die={group.die} column={group.column} label={group.name} rows={rows} />
    </>
  );
  return heading ? <PickGroup title={heading}>{body}</PickGroup> : <div className="pick-group">{body}</div>;
}

/** The powers of later levels on the class's own roll table (#2379): the heading says the level, a tap marks each one rolled. */
export function LaterTable({ heading, group, rows, picked, count }: { heading: string; group: Readable; rows: BookTapRow[]; picked: number; count: number }) {
  const die = group.die || 'the dice';
  return (
    <PickGroup title={heading} meta={groupCount(picked, count)}>
      <DieRoll die={dieOf(group.die)}>{count > 1 ? `Roll ${die} ${count} times, then tap each row.` : `Roll ${die}, then tap the row.`}</DieRoll>
      <BookTapTable title={group.name} die={group.die} column={group.column} label={`${group.name}, ${heading}`} rows={rows} multiple={count > 1} />
    </PickGroup>
  );
}
