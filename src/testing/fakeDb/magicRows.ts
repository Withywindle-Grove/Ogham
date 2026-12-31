// The stand-in's copy of a magic item's rows (M2 of the Scene build, #1665; …_m2_1665_magic_rows_shown.sql): which item
// is which across a pack update, the lines that are it, the GM's eyes, the players' read, and a magic item's name in a
// place's book text; that name covered in the item's own properties (#1960, …_fix_1960_magic_item_names.sql), and every
// other magic item's in each shown row (#2027, …_fix_2027_names_in_shown_rows.sql). Held to the database by magicRows,
// magicRowsWhere, magicRowsNamed and magicRowsElsewhere.scenario.ts (src/testing/scenarios).
// The copies, checked by the function-lineage check:
// mirrors: private.magic_key from 20270102001390_batch3_old_ids_and_camps.sql
// mirrors: private.magic_spot from 20261226021638_scene_2113_sent_items_written_down.sql
// mirrors: private.magic_item_for from 20261226021638_scene_2113_sent_items_written_down.sql
// mirrors: private.keep_magic_item from 20261226021638_scene_2113_sent_items_written_down.sql
// mirrors: private.tie_magic_line from 20261226021549_m2_1665_magic_rows_shown.sql
// mirrors: private.tie_sent_magic from 20261226021638_scene_2113_sent_items_written_down.sql
// mirrors: public.show_magic_row from 20261226021549_m2_1665_magic_rows_shown.sql
// mirrors: public.magic_item_rows from 20261226021549_m2_1665_magic_rows_shown.sql
// mirrors: public.magic_rows_shown from 20261226021608_fix_2027_names_in_shown_rows.sql
// mirrors: private.keep_magic_names from 20261226021604_fix_1960_magic_item_names.sql
// mirrors: private.keep_names_in_place_row from 20261226021608_fix_2027_names_in_shown_rows.sql
// mirrors: private.place_words_read from 20261226021608_fix_2027_names_in_shown_rows.sql
import { magicRowsOf, type MagicRow } from '../../modules/library/magicRows.ts';
import { locationNow, type BookRowTables } from './bookRowShows.ts';
import { oldIdsIn } from './library.ts';
import { covered, faceOf, isObject, itemIdOf, list, nameOf, patternOf, says, words, type Named } from './magicWords.ts';

type Row = Record<string, unknown>;

export interface MagicTables extends BookRowTables {
  inventory_lines: Row[];
  place_pieces: Row[];
  piece_shows: Row[];
  events: Row[];
  magic_items: Row[];
  magic_row_shows: Row[];
  packs: Row[];
  library_entry_secrets: Row[];
  waiting_encounters: Row[];
}

/** The GM's alone to read; written by the functions only. */
export const MAGIC_TABLES: readonly string[] = ['magic_items', 'magic_row_shows'];

const ids = (item: Row): string[] => item.line_ids as string[];
const namesOf = (item: Row): string[] => list(item.names).map(String);
/** Where a magic item is in the pack as it is now. */
export interface MagicPlace {
  source: string;
  pack: unknown;
  placeId: unknown;
  list: unknown[];
  at: number;
}

/** private.magic_rows: the rows of the magic item a pack's line carries. */
const rowsOf = (line: unknown): MagicRow[] => (isObject(line) ? (magicRowsOf(line)?.rows ?? []) : []);

/** private.magic_list: the list a magic item sits in, from the pack as it is now. */
function listOf(tables: MagicTables, source: string, pack: unknown, placeId: unknown): unknown[] {
  if (source === 'place') {
    const place = tables.places.find((p) => p.id === placeId);
    const data = place && locationNow(tables, place.pack_id, place.pack_entry_id)?.data;
    return isObject(data) ? list(data.treasure) : [];
  }
  const kind = source.startsWith('npc:') ? 'npc' : 'table';
  const data = tables.library_entries.find((e) => e.pack_id === pack && e.kind === kind && e.pack_entry_id === source.slice(kind.length + 1))?.data;
  if (!isObject(data)) return [];
  return kind === 'npc' ? list(data.holds) : list(data.rows).flatMap((r) => (isObject(r) ? list(r.treasure) : []));
}

/** private.magic_key: where a key points now; null when nothing is there. */
export function magicPlaceOf(tables: MagicTables, campaign: unknown, placeId: unknown, key: string): MagicPlace | null {
  const place = tables.places.find((p) => p.id === placeId && p.campaign_id === campaign);
  const thing = /^(\d{1,4}):thing$/.exec(key);
  if (thing) return place?.pack_id == null ? null : { source: 'place', pack: place.pack_id, placeId, list: listOf(tables, 'place', place.pack_id, placeId), at: Number(thing[1]) };
  // An encounter's treasure is its table's item (#2090). The stand-in's ids are no uuids, so any id is looked up.
  const met = /^held:([a-z0-9-]+):(\d{1,4})\.(\d{1,4})\.thing\.([a-z0-9][a-z0-9_.-]*)$/.exec(key);
  const attached = new Map(tables.campaign_packs.filter((c) => c.campaign_id === campaign).map((c) => [c.pack_id, Number(c.priority ?? 0)]));
  const answering = (kind: string, id: string | undefined) => tables.library_entries.filter((e) => e.kind === kind && attached.has(e.pack_id) && (e.pack_entry_id === id || (id !== undefined && oldIdsIn(e.data).includes(id))));
  /** Whether these lines are one thing, in the item, the words and the magic. */
  const oneThing = (lines: unknown[]) => new Set(lines.map((l) => JSON.stringify(isObject(l) ? [l.itemId, l.itemRef, l.text, l.magicItem] : []))).size === 1;
  if (met && key.split(':')[2]!.length < 80 && tables.waiting_encounters.some((w) => w.id === met[1] && w.campaign_id === campaign)) {
    const things = answering('table', met[4]).map((e) => {
      const row = isObject(e.data) ? list(e.data.rows)[Number(met[2])] : null;
      return isObject(row) ? list(row.treasure)[Number(met[3])] : null;
    });
    return oneThing(things) ? magicPlaceOf(tables, campaign, null, `table:${met[4]}:${met[2]}:${met[3]}`) : null;
  }
  const part = /^(held|table):([a-z0-9][a-z0-9_.-]{0,79}):([a-z0-9][a-z0-9_.-]{0,79})(?::(\d{1,4}))?$/.exec(key);
  if (!part || (part[1] === 'table') !== (part[4] !== undefined) || (part[1] === 'table' && !/^\d{1,4}$/.test(part[3]!))) return null;
  const kind = part[1] === 'held' ? 'npc' : 'table';
  const [entry] = answering(kind, part[2]).sort(
    (a, b) =>
      Number(b.pack_id === place?.pack_id) - Number(a.pack_id === place?.pack_id) ||
      Number(b.pack_entry_id === part[2]) - Number(a.pack_entry_id === part[2]) ||
      attached.get(b.pack_id)! - attached.get(a.pack_id)! ||
      String(a.pack_id).localeCompare(String(b.pack_id)),
  );
  if (!entry || !isObject(entry.data)) return null;
  const source = `${kind}:${String(entry.pack_entry_id)}`;
  const all = listOf(tables, source, entry.pack_id, placeId);
  if (kind === 'table') {
    const counts = list(entry.data.rows).map((r) => (isObject(r) ? list(r.treasure).length : 0));
    const row = Number(part[3]);
    if (Number(part[4]) >= (counts[row] ?? 0)) return null;
    return { source, pack: entry.pack_id, placeId, list: all, at: counts.slice(0, row).reduce((n, c) => n + c, 0) + Number(part[4]) };
  }
  const nth = /^holds-(\d{1,4})$/.exec(part[3]!);
  const spotIn = (holds: unknown[]) => (nth ? (Number(nth[1]) <= holds.length ? Number(nth[1]) - 1 : -1) : holds.findIndex((h) => itemIdOf(h) === part[3]));
  const at = spotIn(all);
  const held = answering('npc', part[2]).flatMap((e) => {
    const holds = isObject(e.data) ? list(e.data.holds) : [];
    return holds[spotIn(holds)] === undefined ? [] : [holds[spotIn(holds)]];
  });
  return at < 0 || !oneThing(held) ? null : { source, pack: entry.pack_id, placeId, list: all, at };
}

/** private.magic_spot: where an item on record is in its list now, whatever the pack's next version did to the order. */
function spotOf(tables: MagicTables, item: Row, all: readonly unknown[]): number {
  const [best] = all
    .flatMap((line, at) => {
      if (!nameOf(line)) return [];
      const sameName = nameOf(line) === item.name;
      const sameFace = faceOf(tables, line, item.pack_id) === item.face;
      const sameIds = JSON.stringify(rowsOf(line).flatMap((r) => (r.id ? [r.id] : [])).sort()) === JSON.stringify([...(item.property_ids as string[])].sort());
      const stands = at === item.spot && item.twin !== true && (item.list_length ?? all.length) === all.length && sameIds && (item.property_ids as string[]).length > 0;
      return (sameName && sameFace) || ((sameName || sameFace) && stands) ? [{ at, both: sameName && sameFace, sameIds }] : [];
    })
    .sort((a, b) => Number(b.both) - Number(a.both) || Number(b.sameIds) - Number(a.sameIds) || Number(b.at === item.spot) - Number(a.at === item.spot) || a.at - b.at);
  return best?.at ?? -1;
}

/** private.magic_item_for: the item on record at that spot, one whose name and face both are the line's first. */
function itemAt(tables: MagicTables, campaign: unknown, where: MagicPlace): Row | undefined {
  const line = where.list[where.at];
  const sure = (m: Row) => Number(m.name === nameOf(line) && m.face === faceOf(tables, line, where.pack));
  return tables.magic_items
    .filter((m) => m.campaign_id === campaign && m.source === where.source && m.pack_id === where.pack && (m.place_id ?? null) === (where.source === 'place' ? where.placeId : null))
    .filter((m) => spotOf(tables, m, where.list) === where.at)
    .sort((a, b) => sure(b) - sure(a) || Number(b.spot === where.at) - Number(a.spot === where.at))[0];
}

/** private.keep_magic_item: the same, made when there is none, brought up to the pack's version of it. */
export function keepItem(tables: MagicTables, campaign: unknown, where: MagicPlace, newId: () => string): Row {
  const line = where.list[where.at];
  const [face, name] = [faceOf(tables, line, where.pack), nameOf(line)];
  const twin = where.list.some((l, at) => at !== where.at && nameOf(l) && (faceOf(tables, l, where.pack) === face || nameOf(l) === name));
  const now = { spot: where.at, list_length: where.list.length, twin, face, name, property_ids: rowsOf(line).flatMap((r) => (r.id ? [r.id] : [])) };
  const known = itemAt(tables, campaign, where);
  if (known) return Object.assign(known, now);
  const made: Row = { id: newId(), campaign_id: campaign, source: where.source, place_id: where.source === 'place' ? where.placeId : null, pack_id: where.pack, ...now, names: [], line_ids: [] };
  tables.magic_items.push(made);
  return made;
}

/** private.magic_in_full: the whole item was shown at once (public.show_item_truth). */
const inFull = (tables: MagicTables, placeId: unknown, name: string): boolean =>
  tables.place_pieces.some(
    (p) => placeId != null && p.place_id === placeId && p.kind === 'other' && !p.undone && String(p.lead ?? '').trim() === name.slice(0, 200).trim() && tables.piece_shows.some((s) => s.piece_id === p.id && !s.undone),
  );

/** private.tie_magic_line: a line and every part split off it so far, unless it is another item's. */
export function tieLine(tables: MagicTables, item: Row, lineId: string): void {
  if (tables.magic_items.some((m) => m !== item && ids(m).includes(lineId))) return;
  const parts = [lineId];
  for (const id of parts) {
    // The source as it is named now, or as it was when made (it may be gone).
    const as = [tables.inventory_lines.find((l) => l.id === id), tables.events.find((e) => e.target_table === 'inventory_lines' && e.target_id === id && !e.before)?.after].filter(isObject);
    const cuts = tables.events.filter((e) => e.target_table === 'inventory_lines' && e.target_id === id && e.request_id && isObject(e.before) && isObject(e.after) && Number(e.before.qty) > Number(e.after.qty) && !e.reverts_event_id);
    for (const made of tables.events) {
      const after = made.after;
      if (made.target_table !== 'inventory_lines' || made.before || !isObject(after) || made.reverts_event_id) continue;
      if (as.some((l) => after.name === l.name && (after.source_entry_id ?? null) === (l.source_entry_id ?? null)) && cuts.some((c) => c.request_id === made.request_id && c.actor_user_id === made.actor_user_id) && !parts.includes(String(made.target_id))) parts.push(String(made.target_id));
    }
  }
  item.line_ids = [...new Set([...ids(item), ...parts.filter((id) => !tables.magic_items.some((m) => m !== item && ids(m).includes(id)))])];
}

/** A name as the database keeps it: 200 letters at most, trimmed after the cut. */
export const cut = (name: string): string => [...name].slice(0, 200).join('').trim();

/** private.tie_sent_magic: the lines one send of the GM's made, tied to the magic items on record. */
export function tieSentMagic(tables: MagicTables, sent: Row): void {
  // A send that wrote down its items tied them itself (#2113; magicSends.ts).
  if ((isObject(sent.after) && Array.isArray(sent.after.items)) || tables.magic_items.every((m) => m.campaign_id !== sent.campaign_id)) return;
  const said = isObject(sent.after) && Array.isArray(sent.after.rows) ? sent.after.rows : list((JSON.parse(String(sent.reason ?? '{}')) as { find?: Row }).find?.rows);
  const made = tables.events
    .filter((e) => e.campaign_id === sent.campaign_id && e.request_id === sent.request_id && e.type === 'find.give' && e.target_table === 'inventory_lines' && !e.before && !e.reverts_event_id)
    .flatMap((e) => (isObject(e.after) ? [{ id: String(e.target_id), name: e.after.name, entry: e.after.source_entry_id ?? null, pack: e.after.source_pack_id ?? null }] : []));
  const wanted = [...new Set(said.map(String).filter((k) => !k.endsWith(':coin')))].flatMap((key) => {
    const where = magicPlaceOf(tables, sent.campaign_id, sent.target_id, key);
    const line = where?.list[where.at];
    if (!where || !isObject(line)) return [];
    const itemId = itemIdOf(line);
    const text = cut(words(line.text));
    return [{ where, line, itemId, text, thing: itemId || text }];
  });
  // Several of one thing go by their order, and only when the send made as many lines of it as it names rows.
  for (const w of wanted) {
    const same = wanted.filter((o) => o.thing === w.thing);
    const got = made.filter((l) => (w.itemId !== '' && l.entry === w.itemId) || (l.entry === null && l.name === w.text));
    const item = nameOf(w.line) ? itemAt(tables, sent.campaign_id, w.where) : undefined;
    const its = got[same.indexOf(w)];
    if (!item || !its || got.length !== same.length) continue;
    const inPlace = w.where.source === 'place';
    const byRef = words(w.line.itemId) === '';
    const itsPack = !w.where.source.startsWith('npc:') || byRef || its.pack === w.where.pack;
    const savedSince = (id: unknown) => String(tables.packs.find((p) => p.id === id)?.updated_at ?? '') >= String(sent.created_at);
    const ofCampaign = (row: Row) => row.campaign_id === sent.campaign_id;
    const changes = (e: Row) =>
      inPlace
        ? e.type === 'library.update' && tables.campaign_packs.some((a) => ofCampaign(a) && a.pack_id === w.where.pack && a.id === e.target_id)
        : !['rules.setOptions', 'rules.homebrew', 'homebrew.save'].includes(String(e.type));
    const own = w.text !== '' && its.name === w.text;
    const twin = w.where.list.some((o, at) => at !== w.where.at && isObject(o) && (its.entry === null || itemIdOf(o) === w.itemId) && cut(words(o.text)) === its.name);
    const counts = (pack: unknown) => w.where.source.startsWith('table:') || !tables.packs.find((p) => p.id === pack)?.campaign_id;
    const keyTells = () =>
      !savedSince(w.where.pack) &&
      (inPlace || !tables.campaign_packs.some((a) => ofCampaign(a) && counts(a.pack_id) && savedSince(a.pack_id))) &&
      !tables.events.some((e) => ofCampaign(e) && e.target_table === 'campaign_packs' && Number(e.seq) > Number(sent.seq) && changes(e));
    if ((its.entry === null || itsPack) && (own === twin ? keyTells() : own)) tieLine(tables, item, its.id);
  }
}

/** private.tie_magic_split: a part split off a line is the same item. */
export function tieMagicSplit(tables: MagicTables, from: unknown, part: unknown): void {
  for (const m of tables.magic_items) if (ids(m).includes(String(from))) m.line_ids = [...ids(m), String(part)];
}

const live = (tables: MagicTables, item: Row | undefined): Row[] => tables.magic_row_shows.filter((s) => item !== undefined && s.magic_item_id === item.id && !s.undone);

export interface MagicAsk {
  campaign: unknown;
  the_place?: unknown;
  item_key?: unknown;
  the_line?: unknown;
}

/** What public.show_magic_row settles before it writes: the item, its record of the row, and the row's words; or the refusal; or nothing. */
export function magicRowAsked(tables: MagicTables, ask: MagicAsk, rowId: string, show: boolean, newId: () => string): string | null | { item: Row; now: Row | undefined; copied: Row | undefined } {
  let item: Row | undefined;
  if (typeof ask.item_key === 'string') {
    const where = magicPlaceOf(tables, ask.campaign, ask.the_place, ask.item_key);
    if (!where || !nameOf(where.list[where.at])) return "That magic item isn't in the book any more.";
    item = itemAt(tables, ask.campaign, where);
    if (show) {
      item = keepItem(tables, ask.campaign, where, newId);
      for (const e of tables.events) {
        if (e.campaign_id === ask.campaign && e.type === 'find.give' && e.target_table === 'places' && !e.reverts_event_id && (e.target_id === ask.the_place || where.source !== 'place')) tieSentMagic(tables, e);
      }
      if (typeof ask.the_line === 'string') {
        tieLine(tables, item, ask.the_line);
        if (!ids(item).includes(ask.the_line)) return 'That thing is another magic item.';
      }
    }
  } else if (typeof ask.the_line === 'string') {
    item = tables.magic_items.find((m) => m.campaign_id === ask.campaign && ids(m).includes(String(ask.the_line)));
    if (!item && show) return "The book doesn't say what that thing is. Show it from the place it was found.";
  } else return 'Say which magic item.';
  if (!item) return null;
  if (inFull(tables, item.place_id, String(item.name))) return 'Players already know all of this item.';
  const now = live(tables, item).find((s) => s.row_id === rowId);
  if (!show || now?.shown === true) return { item, now, copied: undefined };
  const all = listOf(tables, String(item.source), item.pack_id, item.place_id);
  const rows = rowsOf(all[spotOf(tables, item, all)]);
  const at = rows.findIndex((r) => r.id === rowId);
  if (at < 0) return "That row isn't in the book any more.";
  // private.keep_magic_names: the names the copied words may say, on record and in the pack now.
  item.names = [...new Set([...namesOf(item), String(item.name), rows[0]!.text])];
  const { lead, text } = rows[at]!;
  // private.keep_other_names: any other magic item of the pack that the copied words name.
  const others = rowId === '' ? [] : otherNamesIn(tables, item.pack_id, item.campaign_id, { lead, text });
  return { item, now, copied: { lead, words: text, face: item.face, book_order: at, others } };
}

/** public.magic_item_rows: the GM's eyes on one item's rows. */
export function magicItemRows(tables: MagicTables, ask: MagicAsk): Row | null {
  let line: unknown;
  let item: Row | undefined;
  let placeId: unknown;
  let face: unknown;
  if (typeof ask.item_key === 'string') {
    const where = magicPlaceOf(tables, ask.campaign, ask.the_place, ask.item_key);
    if (!where) return null;
    line = where.list[where.at];
    item = itemAt(tables, ask.campaign, where);
    placeId = where.source === 'place' ? where.placeId : null;
    face = item?.face ?? faceOf(tables, line, where.pack);
  } else {
    item = tables.magic_items.find((m) => m.campaign_id === ask.campaign && ids(m).includes(String(ask.the_line)));
    if (!item) return null;
    const all = listOf(tables, String(item.source), item.pack_id, item.place_id);
    line = all[spotOf(tables, item, all)];
    placeId = item.place_id;
    face = item.face;
  }
  const shown = live(tables, item).filter((s) => s.shown === true);
  const book = rowsOf(line);
  const say = (id: string, lead: unknown, text: unknown, on: boolean) => ({ id, lead, text, shown: on });
  const rows = [
    ...book.map((r) => {
      const s = shown.find((x) => x.row_id === r.id);
      return s ? say(r.id, s.lead, s.words, true) : say(r.id, r.lead, r.text, false);
    }),
    ...shown
      .filter((s) => !book.some((r) => r.id === s.row_id))
      .sort((a, b) => Number(a.book_order) - Number(b.book_order))
      .map((s) => say(String(s.row_id), s.lead, s.words, true)),
  ];
  return rows.length === 0 ? null : { face, inFull: inFull(tables, placeId, String(item?.name ?? nameOf(line))), rows };
}

/** One of an item that isn't on record for the row: found by its name when players read. */
interface Other extends Named {
  pack: unknown;
  campaign: unknown;
}

/** private.magic_names_in: the magic items of a pack whose real name these words say, each name once. */
function otherNamesIn(tables: MagicTables, pack: unknown, campaign: unknown, said: Row): Other[] {
  const found = new Map<string, Other>();
  const entries = tables.library_entries.filter((e) => e.pack_id === pack && isObject(e.data)).sort((a, b) => String(a.kind).localeCompare(String(b.kind)) || String(a.pack_entry_id).localeCompare(String(b.pack_entry_id)));
  for (const { kind, data } of entries as { kind: unknown; data: Row }[]) {
    const lines = kind === 'location' ? list(data.treasure) : kind === 'npc' ? list(data.holds) : kind === 'table' ? list(data.rows).flatMap((r) => (isObject(r) ? list(r.treasure) : [])) : [];
    for (const line of lines) {
      const name = nameOf(line);
      const face = faceOf(tables, line, pack);
      if (name && !found.has(name) && !patternOf(name).test(face) && says(said, name)) found.set(name, { name, face, pack, campaign });
    }
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** private.magic_name_known: its name row is shown, of any item that has or had it, or the whole item is. */
const nameKnown = (tables: MagicTables, { campaign, pack, name }: Other): boolean =>
  tables.magic_items.some((m) => m.campaign_id === campaign && m.pack_id === pack && [...namesOf(m), String(m.name)].some((n) => same(n, name)) && live(tables, m).some((s) => s.row_id === '' && s.shown === true)) ||
  tables.places.some((p) => p.campaign_id === campaign && p.pack_id === pack && inFull(tables, p.id, name));

/** public.magic_rows_shown, for the lines `mayRead` says the reader may read. */
export function magicRowsShown(tables: MagicTables, campaign: unknown, mayRead: (line: Row) => boolean): Row[] {
  return tables.magic_items.flatMap((item) => {
    const shown = live(tables, item)
      .filter((s) => s.shown === true && s.campaign_id === campaign)
      .sort((a, b) => Number(a.book_order) - Number(b.book_order) || String(a.shown_at).localeCompare(String(b.shown_at)));
    if (shown.length === 0) return [];
    const name = shown.find((s) => s.row_id === '')?.words ?? null;
    const own = [...new Set([...namesOf(item), String(item.name)])];
    const secret = name === null && !inFull(tables, item.place_id, String(item.name));
    const properties = shown
      .filter((s) => s.row_id !== '')
      .map((s) => {
        const face = String(s.face);
        const others = (list(s.others) as Other[]).filter((o) => !own.some((n) => same(n, o.name)) && !nameKnown(tables, o));
        // A name in the thing's plain name is no secret.
        return covered({ lead: s.lead, text: s.words }, [...(secret ? own.filter((n) => !patternOf(n).test(face)).map((n) => ({ name: n, face })) : []), ...others]);
      });
    return tables.inventory_lines.filter((l) => l.campaign_id === campaign && ids(item).includes(String(l.id)) && mayRead(l)).map((l) => ({ line_id: l.id, name, properties }));
  });
}

/** private.keep_names_in_place_row: a copied row's words, with the magic items whose real names are in them. */
export function withMagicNames(tables: MagicTables, place: Row, said: Row, newId: () => string): Row {
  const entry = locationNow(tables, place.pack_id, place.pack_entry_id);
  // Every id the place's entry has or had: an update may rename it, and the place keeps the id it was made with.
  const hereIds = [place.pack_entry_id, entry?.pack_entry_id, ...(isObject(entry?.data) ? list(entry.data.replaces) : [])].map(words).filter((id) => id !== '');
  const sources = [
    'place',
    ...tables.library_entries.filter((e) => e.pack_id === place.pack_id && e.kind === 'npc' && isObject(e.data) && hereIds.includes(words(e.data.locationId))).map((e) => `npc:${String(e.pack_entry_id)}`),
  ];
  const magic = sources.flatMap((source) => {
    const all = listOf(tables, source, place.pack_id, place.id);
    return all.flatMap((line, at) => {
      const name = nameOf(line);
      const face = faceOf(tables, line, place.pack_id);
      if (!name || patternOf(name).test(face) || !says(said, name)) return [];
      return [{ name, face, item: keepItem(tables, place.campaign_id, { source, pack: place.pack_id, placeId: place.id, list: all, at }, newId).id }];
    });
  });
  const others = otherNamesIn(tables, place.pack_id, place.campaign_id, said).filter((o) => !magic.some((m) => same(m.name, o.name)));
  return magic.length + others.length > 0 ? { ...said, magic: [...magic, ...others] } : said;
}

/** private.place_words_read: a row's words as players read them now. */
export function placeWordsRead(tables: MagicTables, kept: Row): Row {
  if (!Array.isArray(kept.magic)) return kept;
  const { magic, ...said } = kept as Row & { magic: ((Named & { item: string }) | Other)[] };
  let spark = false;
  const hidden = magic.filter((one) => {
    // Not one of the place's own things: it marks no row.
    if (!('item' in one)) return !nameKnown(tables, one);
    const item = tables.magic_items.find((m) => m.id === one.item);
    const shown = live(tables, item).filter((s) => s.shown === true);
    spark ||= shown.length > 0;
    return !(item && inFull(tables, item.place_id, String(item.name))) && !shown.some((s) => s.row_id === '');
  });
  return { ...covered(said, hidden), ...(spark ? { spark: true } : {}) };
}
