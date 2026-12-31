// The spells step's rolled tables, in the book's tapped table (split from firstSpellsPicker.tsx, cs-10): a roll's group,
// all of them under whose they are, and the class's powers of later levels on the same table (#2379). No picks here: the picker hands in the rows.
import { useState, type ReactNode } from 'react';
import { fromWords, groupCount, rollCount, rollLine, type FirstSpellsPlan, type GrantSource, type ReadableRoll, type RollGroup, type RollRow } from '../modules/characters/firstSpells.ts';
import { BookTapTable, PickGroup, type BookTapRow } from '../ui/creation.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { dieOf, RollRow as DieRoll } from '../ui/dice.tsx';
import { InfoButton } from '../ui/parts.tsx';

/**
 * A rolled group (dec-10 E; pictures 20-E1, 20-E2): the Roll row, then the table in the book's style, its own name on its
 * bar. Whose it is, when a kindred grants magic, the picker's heading over all of a source's tables says (#2501).
 */
function RolledTable({ group, rows }: { group: ReadableRoll; rows: BookTapRow[] }) {
  return (
    <div className="pick-group">
      <DieRoll die={dieOf(group.die)}>{rollLine(group.die)}</DieRoll>
      <BookTapTable title={group.name} die={group.die} column={group.column} label={group.name} rows={rows} />
    </div>
  );
}

/** The powers of later levels on the class's own roll table (#2379): the heading says the level, a tap marks each one rolled. `heading` null (level up, #2404; 106-7): the pop-up's title says it, and the line over the table is the roll alone (#2457). */
export function LaterTable({ heading, group, rows, picked, count }: { heading: string | null; group: ReadableRoll; rows: BookTapRow[]; picked: number; count: number }) {
  const body = (
    <>
      <DieRoll die={dieOf(group.die)}>{heading ? rollLine(group.die, count) : rollCount(group.die, count)}</DieRoll>
      <BookTapTable title={group.name} die={group.die} column={group.column} label={heading ? `${group.name}, ${heading}` : group.name} rows={rows} multiple={count > 1} />
    </>
  );
  return heading ? <PickGroup title={heading} meta={groupCount(picked, count)}>{body}</PickGroup> : body;
}

/** A first spell rolled on a table players can't read: the how-to, behind its group's ⓘ (#1133 R4-57, Francis 2026-12-19). */
function unsharedTableWords(from: string, table: string): string {
  return `Your ${from} rolls for a first spell on a table this setting doesn't share with players ("${table}"). Roll it with your GM at the table; it can't be recorded on this step until the pack opens the table.`;
}

/**
 * Every roll of the step (#2501): with a kindred's grant, one heading over all of a source's tables, the class's, then the
 * kindred's with its rule (`kindredRules`) under it; without one, each table alone. A table the pack names but this
 * setting doesn't share with players (fs-1: a table players read says "gmOnly": false) says so, its how-to behind an ⓘ
 * beside the group's title (#1133 R4-57, Francis, 2026-12-19).
 */
export function RollTables({ plan, rowOf, kindredRules }: { plan: FirstSpellsPlan; rowOf: (tableId: string, row: RollRow) => BookTapRow; kindredRules: ReactNode }) {
  const [unshared, setUnshared] = useState<{ from: string; table: string } | null>(null);
  const rolled = (g: RollGroup) =>
    g.unreadable ? (
      <PickGroup
        key={`roll:${g.tableId}`}
        title={fromWords(plan, g.from, 'Rolled at the table')}
        meta="not shared with players"
        info={<InfoButton label="Rolled at the table" onOpen={() => setUnshared({ from: g.from, table: g.table })} />}
      >
        {null}
      </PickGroup>
    ) : (
      g.rows.length > 0 && <RolledTable key={`roll:${g.tableId}`} group={g} rows={g.rows.map((r) => rowOf(g.tableId, r))} />
    );
  const rollsOf = (from: GrantSource) => {
    const mine = plan.rolls.filter((g) => g.from === from);
    const shared = mine.filter((g) => !g.unreadable && g.rows.length > 0);
    const rules = from === 'kindred' && mine.length > 0 && kindredRules;
    return (
      <>
        {(shared.length > 0 || rules) && (
          <PickGroup title={`From your ${from}`}>
            {rules}
            {shared.map(rolled)}
          </PickGroup>
        )}
        {mine.filter((g) => g.unreadable).map(rolled)}
      </>
    );
  };
  return (
    <>
      {plan.fromKindred ? (
        <>
          {rollsOf('class')}
          {rollsOf('kindred')}
        </>
      ) : (
        plan.rolls.map(rolled)
      )}
      {unshared && (
        <Dialog label="Rolled at the table" onClose={() => setUnshared(null)}>
          <p className="reading">{unsharedTableWords(unshared.from, unshared.table)}</p>
        </Dialog>
      )}
    </>
  );
}
