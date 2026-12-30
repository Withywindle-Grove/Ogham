// The stand-in's copy of the read behind Draw (#1871; …_pt_1871_who_reads_coin.sql): a thing's own table, by the names of
// its rows, or the words of one row. Who may ask is decided by the caller for the GM; the holder is decided here. Held to
// the database by itemTable.scenario.ts (src/testing/scenarios).
// mirrors: public.item_table from 20261230000010_pt_1871_who_reads_coin.sql
// mirrors: private.without_gm_parts from 20261230000010_pt_1871_who_reads_coin.sql
import { isRumoursTable } from '../../modules/library/rumours.ts';
import { trimBlanks } from './library.ts';
import { playerLinkMarks } from './playerLinks.ts';

type Row = Record<string, unknown>;

export interface ItemTableTables {
  inventory_lines: Row[];
  actors: Row[];
  library_entries: Row[];
  library_entry_secrets: Row[];
  campaign_packs: Row[];
  packs: Row[];
}

const isObject = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const word = (value: unknown): string | null => (typeof value === 'string' || typeof value === 'number' ? trimBlanks(String(value)) || null : null);
/** A row's fields that are there, the rest left out (jsonb_strip_nulls). */
const stripped = (row: Row): Row => Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null && value !== undefined));

/** private.without_gm_parts: the words less every part marked for the GM, at any depth; undefined when all of it is. */
function withoutGmParts(body: unknown): unknown {
  if (Array.isArray(body)) return body.map(withoutGmParts).filter((part) => part !== undefined);
  if (!isObject(body)) return body;
  const mark = body.gmOnly;
  if (mark !== undefined && mark !== false && !Array.isArray(mark)) return undefined;
  const keptBack = ['gmOnly', ...list(mark).map((m) => String(m).split('.')[0])];
  return Object.fromEntries(Object.entries(body).filter(([key]) => !keptBack.includes(key)).map(([key, value]) => [key, withoutGmParts(value)]).filter(([, value]) => value !== undefined));
}

/** `me`: the reader; `asGm`: the GM who may read the line; `isMember`: a member of the line's campaign. */
export function itemTable(tables: ItemTableTables, reader: { me: unknown; asGm: boolean; isMember: boolean }, line: Row, rowAt: number | null): Row | null {
  const { asGm } = reader;
  const holder = tables.actors.find((a) => a.id === line.actor_id);
  const knowsName = line.identified !== false || list(line.revealed_fields).includes('name');
  if (!asGm && !(reader.isMember && knowsName && holder && (holder.owner_type ?? 'user') === 'user' && holder.owner_user_id === reader.me)) return null;

  const wholeOf = (entry: Row): Row => ({ ...(entry.data as Row), ...((tables.library_entry_secrets.find((s) => s.id === entry.id)?.data ?? {}) as Row) });
  const readOf = (entry: Row): Row => (asGm ? wholeOf(entry) : (entry.data as Row));
  const links = tables.campaign_packs.filter((cp) => cp.campaign_id === line.campaign_id);
  const item = tables.library_entries.find((e) => e.kind === 'item' && e.pack_id === line.source_pack_id && e.pack_entry_id === line.source_entry_id && links.some((cp) => cp.pack_id === e.pack_id));
  const refs = item ? readOf(item).refs : null;
  const tableId = isObject(refs) ? word(refs.tableId) : null;
  const rank = (entry: Row): number[] => {
    const link = links.find((cp) => cp.pack_id === entry.pack_id)!;
    return [tables.packs.find((p) => p.id === entry.pack_id)?.kind === 'homebrew' ? 1 : 0, entry.pack_id === line.source_pack_id ? 1 : 0, Number(link.priority ?? 0)];
  };
  const [found] = tables.library_entries
    .filter((e) => e.kind === 'table' && e.pack_entry_id === tableId && links.some((cp) => cp.pack_id === e.pack_id))
    .sort((a, b) => rank(b).map((n, i) => n - rank(a)[i]!).find((d) => d !== 0) ?? 0);
  if (!found) return null;

  const whole = wholeOf(found);
  const table = readOf(found);
  const uses = [whole.uses, whole.use].flatMap((use) => (typeof use === 'string' ? [use] : list(use)));
  if (!uses.includes('treasure.itemUse')) return null;
  const gmTable = whole.gmOnly !== undefined && whole.gmOnly !== false && !Array.isArray(whole.gmOnly);
  if (!asGm && (uses.includes('treasure.itemFound') || uses.includes('treasure.itemReference') || gmTable || isRumoursTable(whole))) return null;

  const rows = list(table.rows).flatMap((written, at) => {
    const v = asGm ? written : withoutGmParts(written);
    if (!isObject(v) || (rowAt !== null && at !== rowAt)) return [];
    const span = typeof v.min === 'number' ? `${v.min}${typeof v.max === 'number' && v.max !== v.min ? `–${v.max}` : ''}` : null;
    const mark = word(v.roll) ?? word(v.key) ?? word(v.level);
    const said = word(v.result) ?? word(v.value);
    const cells = [v.cells, v.values, v.results].find(Array.isArray) ?? [];
    const byLabel = span === null && mark !== null && !/^≤?\s*\d+\s*([-–—/]\s*\d+|\+)?$/.test(mark);
    const name = byLabel ? mark : (said ?? word(cells[0]));
    const row = stripped({ at, roll: span ?? (byLabel ? null : (mark?.replaceAll('-', '–') ?? null)), name });
    if (rowAt === null) return [row];
    const words = [
      ...(byLabel ? [{ lead: null, text: said as unknown }] : []),
      ...cells.map((cell, i) => ({ lead: word(list(table.columns)[i]), text: word(cell) as unknown })).filter((_, i) => byLabel || said !== null || i > 0),
      ...['text', 'description', 'note', 'notes'].map((key) => ({ lead: null, text: v[key] })),
    ].filter((w) => w.text !== null && w.text !== undefined && w.text !== '');
    return [{ ...row, ...stripped({ source: v.source ?? table.source }), words: words.map(stripped) }];
  });
  if (rows.length === 0) return null;
  const answer: Row = rowAt === null ? { ...stripped({ die: table.die }), rows } : rows[0]!;
  return asGm ? answer : (playerLinkMarks(answer, []) as Row);
}
