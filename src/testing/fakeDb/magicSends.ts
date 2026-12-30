// The stand-in's copy of what a send writes down (#2113; …_scene_2113_sent_items_written_down.sql): which magic item each
// thing is, read from the pack itself while it is the version the device read. Held to the database by
// sentItems.scenario.ts (src/testing/scenarios).
// mirrors: private.write_down_sent from 20261226021638_scene_2113_sent_items_written_down.sql
import { cut, keepItem, magicPlaceOf, tieLine, type MagicTables } from './magicRows.ts';
import { isObject, itemIdOf, nameOf, words } from './magicWords.ts';

type Row = Record<string, unknown>;

/** private.write_down_sent: the item the thing a send made `line` of is, its line tied to the record; nothing when it is none or not sure. */
export function writeDownSent(tables: MagicTables, campaign: unknown, place: unknown, thing: Row, line: Row, rowKeys: readonly string[], newId: () => string): Row[] {
  const said = thing.from;
  if (!isObject(said) || !rowKeys.includes(String(said.row))) return [];
  const pack = tables.packs.find((p) => p.id === said.pack && tables.campaign_packs.some((a) => a.campaign_id === campaign && a.pack_id === p.id));
  if (!pack || (pack.content_rev ?? 0) !== said.rev) return [];
  const where = magicPlaceOf(tables, campaign, place, String(said.row));
  if (!where || where.pack !== said.pack) return [];
  const book = where.list[where.at];
  if (!isObject(book) || !nameOf(book)) return [];
  const own = cut(words(book.text));
  if (own ? String(thing.name ?? '').trim() !== own : line.source_entry_id !== itemIdOf(book)) return [];
  const item = keepItem(tables, campaign, where, newId);
  tieLine(tables, item, String(line.id));
  return [{ row: said.row, line: line.id, item: item.id, pack: item.pack_id, name: item.name, properties: [...(item.property_ids as string[])] }];
}
