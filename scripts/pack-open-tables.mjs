// What pack:check says of a table in a rules part (#553). Players read such a table without a mark of its own, unless it
// holds something they may not read, or a GM-only panel names it: then it stays the GM's, and this says so. A note: the exit code stays. The rule is the
// app's own (src/modules/library/openTables.ts).
import { keptInTable, tablesInRulesParts, tablesOfGmPanels } from '../src/modules/library/openTables.ts';
import { isRumoursTable } from '../src/modules/library/rumours.ts';

/** One note for each table in a rules part that stays the GM's for what it holds or who names it; none for a table of rumours, which always does. */
export function heldTableNotes(file) {
  const ofGmPanels = tablesOfGmPanels(file);
  return tablesInRulesParts(file).flatMap((table) => {
    const why = keptInTable(table, ofGmPanels);
    if (why === null || isRumoursTable(table)) return [];
    return [`tables: "${String(table.id ?? table.name)}" is in a rules part, but ${why}, so it stays the GM's. Write "gmOnly": true if that is right, or "gmOnly": false to open it to players.`];
  });
}
