// The stand-in's copy of the rule for link marks in the words an item line, a status and a check keep (#2157; hard rule 5;
// one file per module, arch3-1): the triggers named words_for_players. A line's name, look and "noticed" are plain words,
// and its item keeps the marks a player may open, none while it is unidentified; a status's name, note and levels, and a
// check's name, note and row, are plain words. Only words a write changes. (A name that is nothing but a blank label gets
// a stand-in word in the database only.) Shared with the real database by src/testing/scenarios/lineMarks.scenario.ts,
// and checked by the function-lineage check:
// mirrors: private.line_links_open from 20261226021541_fix_2157_link_marks_on_lines.sql
// mirrors: private.line_words_for_players from 20261226021541_fix_2157_link_marks_on_lines.sql
// mirrors: private.status_words_for_players from 20261226021541_fix_2157_link_marks_on_lines.sql
// mirrors: private.check_words_for_players from 20261226021541_fix_2157_link_marks_on_lines.sql
import { unidentifiedCategories, type ItemCopyTables } from './inventory.ts';
import { holdsMark, linksOpenToPlayers, linkTargets, playerLinkMarks, playerLinkText } from './playerLinks.ts';

type Row = Record<string, unknown>;

const changed = (row: Row, was: Row | null, key: string) => !was || JSON.stringify(row[key]) !== JSON.stringify(was[key]);

/** The columns as plain words, each only where this write changes it. */
function plainColumns(row: Row, was: Row | null, keys: readonly string[]): Row {
  return Object.fromEntries(keys.filter((key) => typeof row[key] === 'string' && changed(row, was, key)).map((key) => [key, playerLinkText(row[key] as string, [])]));
}

/** An item line as the database stores it: a new one (`was` null), or one changed. */
export function lineWords(row: Row, was: Row | null, tables: ItemCopyTables, itemOpen: (campaign: unknown, item: string) => boolean): Row {
  const out: Row = { ...row, ...plainColumns(row, was, ['name', 'appears_as', 'noticed']) };
  // Its item's words also when the name is hidden again: an unidentified line keeps no mark.
  if (holdsMark(row.item_data) && (changed(row, was, 'item_data') || (row.identified === false && was?.identified !== false))) {
    const campaign = row.campaign_id;
    const open = row.identified === false ? [] : linksOpenToPlayers(tables, campaign, linkTargets(JSON.stringify(row.item_data)), (id) => itemOpen(campaign, id), unidentifiedCategories(tables, campaign));
    out.item_data = playerLinkMarks(row.item_data, open);
  }
  if (Array.isArray(row.revealed_fields) && changed(row, was, 'revealed_fields')) out.revealed_fields = playerLinkMarks(row.revealed_fields, []);
  return out;
}

/** A status as the database stores it. */
export const statusWords = (row: Row, was: Row | null): Row => ({
  ...row,
  ...plainColumns(row, was, ['name', 'note']),
  ...(holdsMark(row.levels) && changed(row, was, 'levels') ? { levels: playerLinkMarks(row.levels, []) } : {}),
});

/** A check's record as the database stores it. */
export const checkWords = (row: Row, was: Row | null): Row => ({ ...row, ...plainColumns(row, was, ['name', 'note', 'row_text']) });
