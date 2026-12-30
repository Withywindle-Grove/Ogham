// The stand-in's copy of the look a thing that starts unidentified arrives under (#2285;
// …_items_2285_found_look.sql): the place's own words, where they tell nothing of its secret. Held to the database by
// foundLook.scenario.ts (src/testing/scenarios).
// mirrors: private.found_look from 20270102001080_items_2285_found_look.sql
// mirrors: private.keep_book_name from 20270102001080_items_2285_found_look.sql
import { tellingWords } from '../../modules/inventory/foundLook.ts';
import { categoriesInForce, faceName } from './inventory.ts';
import { cut, magicPlaceOf, type MagicTables } from './magicRows.ts';
import { isObject, nameOf, words } from './magicWords.ts';

type Row = Record<string, unknown>;

/** private.found_look: the words a thing was found under, and the real name of the magic item its line carries ('' for none); null when they are not surely that line's own. */
function foundLook(tables: MagicTables, campaign: unknown, place: unknown, thing: Row, rowKeys: readonly string[]): { look: string; name: string } | null {
  const look = cut(words(thing.name ?? thing.look));
  const said = thing.from;
  if (!look || !isObject(said) || !rowKeys.includes(String(said.row))) return null;
  const pack = tables.packs.find((p) => p.id === said.pack && tables.campaign_packs.some((a) => a.campaign_id === campaign && a.pack_id === p.id));
  const where = pack && (pack.content_rev ?? 0) === said.rev ? magicPlaceOf(tables, campaign, place, String(said.row)) : null;
  const book = where?.pack === said.pack ? where!.list[where!.at] : null;
  return isObject(book) && cut(words(book.text)) === look ? { look, name: nameOf(book) } : null;
}

/** private.keep_book_name's part for a line that starts unidentified: under the place's words, unless they tell more than it shows. */
export function underFoundLook(tables: MagicTables & Parameters<typeof categoriesInForce>[0], campaign: unknown, place: unknown, thing: Row, line: Row, rowKeys: readonly string[]): Row {
  const found = foundLook(tables, campaign, place, thing, rowKeys);
  const entry = tables.library_entries.find((e) => e.id === line.library_entry_id);
  if (!found || !entry || line.identified !== false) return line;
  const whole: Row = { ...(entry.data as Row), ...(tables.library_entry_secrets.find((s) => s.id === entry.id)?.data as Row | undefined) };
  const truths = [entry.name, whole.unitName, whole.pluralName, found.name].filter((name): name is string => typeof name === 'string');
  const category = String(line.category ?? '');
  if (tellingWords(found.look, truths, [String(line.name), category, faceName('', category, categoriesInForce(tables, campaign))]).length > 0) return line;
  return { ...line, appears_as: found.look, name: found.look };
}
