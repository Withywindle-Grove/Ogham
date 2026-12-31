// The stand-in's copy of what the GM has shown of a place's book text (M1 of the Scene build, #1657;
// …_m1_1657_place_rows_shown.sql): the row's words copied from the pack, the show and the hide, a group made from
// another, and the players' read. Held to the database by src/testing/scenarios/bookRowShows.scenario.ts and its case
// table, src/testing/bookRowCases.ts. The copies, checked by the function-lineage check:
// mirrors: private.book_block from 20270102001571_scene_2415_small_arrow_rows.sql
// mirrors: private.place_row_words from 20270102001390_batch3_old_ids_and_camps.sql
// mirrors: private.put_place_rows_aside from 20270102001572_scene_2388_eyes_ahead.sql
// mirrors: private.carry_place_rows from 20261226021613_fix_1956_split_shows.sql
// mirrors: public.show_place_row from 20261226021613_fix_1956_split_shows.sql
// mirrors: public.scene_place_rows from 20261226021613_fix_1956_split_shows.sql
import { readRuleText, type RuleBlock } from '../../modules/library/ruleText.ts';
import { oldIdsIn } from './library.ts';
import { markedText } from './playerLinks.ts';
import { attachedPacks, creatureTitle, misshapen, personForPlayers, playersAlias, wordsForPlayers } from './personNames.ts';

type Row = Record<string, unknown>;

export interface BookRowTables {
  places: Row[];
  group_places: Row[];
  expeditions: Row[];
  library_entries: Row[];
  library_entry_secrets: Row[];
  campaign_packs: Row[];
  place_row_shows: Row[];
  place_rows_ahead: Row[];
}

/** What decides which visits count for a group at a place. */
type VisitTables = Pick<BookRowTables, 'places' | 'group_places' | 'expeditions' | 'place_row_shows'>;

const isObject = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const isWords = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

type EntryTables = Pick<BookRowTables, 'library_entries' | 'library_entry_secrets'>;

/** private.place_claims: the old ids an entry lists in `replaces`, by the whole entry (the part kept for the GM) and trimmed. */
export function placeClaims(tables: EntryTables, entry: Row): string[] {
  const kept = tables.library_entry_secrets.find((s) => s.id === entry.id)?.data;
  const said = isObject(kept) && 'replaces' in kept ? kept.replaces : isObject(entry.data) ? entry.data.replaces : undefined;
  return list(said).filter(isWords).map((id) => id.trim());
}

/** private.location_now: the entry by its own id, else the one entry that claims it as an old id (two: neither). */
export function locationNow(tables: EntryTables, pack: unknown, entryId: unknown): Row | undefined {
  const locations = tables.library_entries.filter((e) => e.pack_id === pack && e.kind === 'location');
  const own = locations.find((e) => e.pack_entry_id === entryId);
  if (own) return own;
  const claimed = typeof entryId === 'string' ? locations.filter((e) => placeClaims(tables, e).includes(entryId)) : [];
  return claimed.length === 1 ? claimed[0] : undefined;
}

/**
 * private.place_in_doubt: this id finds no place that is still in the pack, and another place of the pack claims it, or the
 * place it finds claims the id of one that is.
 */
export function placeInDoubt(tables: EntryTables, pack: unknown, stored: unknown): boolean {
  const found = locationNow(tables, pack, stored);
  if (found && found.removed !== true) return false;
  const claims = found ? placeClaims(tables, found) : [];
  return tables.library_entries.some(
    (e) => e !== found && e.pack_id === pack && e.kind === 'location' && (placeClaims(tables, e).includes(String(stored)) || (e.removed !== true && claims.includes(String(e.pack_entry_id)))),
  );
}

/** What the pack writes of a place, by the entry it has now. */
function placeData(tables: BookRowTables, place: Row): Row {
  const data = locationNow(tables, place.pack_id, place.pack_entry_id)?.data;
  return isObject(data) ? data : {};
}

/** The blocks of a place's book text, as the pack wrote them. */
function bookBlocks(tables: BookRowTables, place: Row): unknown[] {
  const { gm } = placeData(tables, place);
  const text = isObject(gm) ? gm.text : undefined;
  return isObject(text) ? list(text.blocks) : [];
}

const readBlock = (raw: unknown): RuleBlock | undefined => {
  const { value } = readRuleText({ blocks: [raw] });
  return value !== null && typeof value !== 'string' ? value.blocks[0] : undefined;
};

/** A read block as the database keeps it: its own words alone, each link its label, the book's marks kept in its texts (#2367). */
function kept(block: RuleBlock, plain: (words: string) => string): Row {
  const say = (words: string) => plain(words).trim();
  const mark = (words: string) => markedText(words).trim();
  switch (block.kind) {
    case 'p':
      return { p: mark(block.text), ...(block.sub ? { sub: true } : {}) };
    case 'h':
    case 'source':
    case 'statLine':
      return { [block.kind]: say(block.text) };
    case 'tableRef':
      return { tableRef: say(block.tableId) };
    case 'lead':
      return { lead: say(block.lead), text: mark(block.text), ...(block.sub ? { sub: true } : {}), ...(block.asPrinted ? { asPrinted: true } : {}) };
    case 'list':
      return { list: block.items.map(mark), ...(block.numbered ? { numbered: true } : {}) };
    case 'table':
      return { table: { title: plain(block.title), columns: block.columns.map(plain), rows: block.rows.map((r) => r.map(markedText)), ...(block.die ? { die: plain(block.die) } : {}) } };
    case 'box':
      return { ...(block.title ? { title: say(block.title) } : {}), box: block.blocks.map((b) => kept(b, plain)) };
  }
}

/** One table row after its table's title for players (#2092; else the printed one), or null: no die, no roll column, no range. `raw`: the block as the pack wrote it. */
function tappedWords(tables: BookRowTables, place: Row, raw: Row, block: Extract<RuleBlock, { kind: 'table' | 'tableRef' }>, tapped: number, plain: (words: string) => string): { title: string; columns: string[]; cells: string[] } | null {
  if (block.kind === 'table') {
    const cells = block.rows[tapped];
    if (!cells) return null;
    const from = block.die !== null || /^(roll|\d*d\d+%?)$/i.test(plain(block.columns[0] ?? '').trim()) ? 1 : 0;
    const said = cells.slice(from);
    const view = isObject(raw.table) ? raw.table.playerView : undefined;
    const title = misshapen(view, 'title') ? '' : (wordsForPlayers(isObject(view) ? view.title : undefined, plain) ?? block.title);
    return said.length === 0 ? null : { title, columns: block.columns.slice(from), cells: said };
  }
  const attached = new Map(tables.campaign_packs.filter((c) => c.campaign_id === place.campaign_id).map((c) => [c.pack_id, Number(c.priority ?? 0)]));
  const replaces = (e: Row) => oldIdsIn(e.data).includes(block.tableId);
  const [entry] = tables.library_entries
    .filter((e) => e.kind === 'table' && attached.has(e.pack_id) && (e.pack_entry_id === block.tableId || replaces(e)))
    .sort(
      (a, b) =>
        Number(b.pack_id === place.pack_id) - Number(a.pack_id === place.pack_id) ||
        Number(b.pack_entry_id === block.tableId) - Number(a.pack_entry_id === block.tableId) ||
        attached.get(b.pack_id)! - attached.get(a.pack_id)! ||
        String(a.pack_id).localeCompare(String(b.pack_id)),
    );
  if (!entry || !isObject(entry.data)) return null;
  const row = list(entry.data.rows)[tapped];
  if (!isObject(row)) return null;
  // The importer names a table with no name by its id, which players never read.
  const printed = entry.name === entry.pack_entry_id ? '' : String(entry.name);
  const title = misshapen(entry.data.playerView, 'name') ? '' : (playersAlias(tables, entry, plain) ?? printed);
  const cellsOf = (values: unknown[]) => values.map((v) => (typeof v === 'string' || typeof v === 'number' ? String(v) : ''));
  const cells = row.results ?? row.cells ?? row.values;
  if (Array.isArray(cells)) return cells.length === 0 ? null : { title, columns: cellsOf(list(entry.data.columns)), cells: cellsOf(cells) };
  const said = row.result ?? row.value;
  return isWords(said) || typeof said === 'number' ? { title, columns: [], cells: cellsOf([said]) } : null;
}

/** private.place_row_words: a row's words as players may read them and its place in the text, or the refusal's words. */
export function rowWords(tables: BookRowTables, place: Row, rowId: string, tapped: number | null, plain: (words: string) => string): { words: Row; at: number } | string {
  const blocks = bookBlocks(tables, place);
  const index = /^[a-z0-9-]+$/.test(rowId) ? blocks.findIndex((raw) => isObject(raw) && typeof raw.id === 'string' && raw.id.trim() === rowId && readBlock(raw) !== undefined) : -1;
  const raw = blocks[index];
  const block = readBlock(raw);
  if (!isObject(raw) || !block || block.kind === 'source' || block.kind === 'statLine') return "That row isn't in the book's text any more.";
  const tap = isObject(raw.tap) ? raw.tap : {};
  if ('fight' in tap) return 'Players never see a Danger box.';
  const aloud = raw.aloud === true && (block.kind === 'p' || block.kind === 'box') ? { aloud: true } : {};
  const answer = (said: Row) => ({ words: { blocks: [{ ...said, ...aloud }] }, at: index + 1 });
  if (block.kind === 'table' || block.kind === 'tableRef') {
    if (tapped === null) return 'Pick a row of the table first.';
    const said = tappedWords(tables, place, raw, block, tapped, plain);
    if (!said) return "That row isn't in the table any more.";
    return answer({ table: { title: plain(said.title).trim(), columns: said.columns.map(plain), rows: [said.cells.map(markedText)] } });
  }
  if (tapped !== null) return "That row isn't a table.";
  if (block.kind !== 'box') return answer(kept(block, plain));
  if ('npc' in tap) {
    const person = personForPlayers(tables, place.pack_id, tap.npc, plain);
    return person ? { words: { blocks: [{ ...person, named: true }] }, at: index + 1 } : "The pack doesn't have this person, or keeps their name from players.";
  }
  const creature = block.blocks.some((b) => b.kind === 'statLine');
  const namesCreature = list(raw.box).some((b) => isObject(b) && 'statLine' in b && isWords(b.statBlockId));
  const item = Object.keys(tap).length === 1 && isWords(tap.item);
  const ids = list(raw.box).flatMap((b) => (isObject(b) && typeof b.statBlockId === 'string' ? [b.statBlockId] : []));
  const title = block.title ? creatureTitle(tables, place.pack_id, attachedPacks(tables, place.campaign_id), block.title, ids, plain) : block.title;
  const named = title && raw.aloud !== true && ((namesCreature && Object.keys(tap).length === 0) || item) ? { named: true } : {};
  const left = creature ? ['p', 'h'] : ['p', 'h', 'lead', 'list'];
  const inner = block.blocks.filter((b) => left.includes(b.kind));
  if (inner.length === 0 && !title) return 'That row has no words players may read.';
  if (inner.length === 0) return { words: { blocks: [{ h: plain(title!).trim(), ...named }] }, at: index + 1 };
  return answer({ ...kept({ ...block, title, blocks: inner }, plain), ...named });
}

/** private.town_part_of: the place is one level under the town that visit is in, and on the town's list. */
function townPartOf(tables: Pick<BookRowTables, 'places'>, place: Row, visit: Row): Row | null {
  const town = tables.places.find((t) => t.id === visit.place_id && !t.undone && (t.safety != null || t.settlement != null));
  if (!town || !isObject(town.town) || place.pack_entry_id == null) return null;
  const listed = town.town[`place:${String(place.pack_entry_id)}`];
  return isObject(listed) && place.pack_id === town.pack_id && place.pack_parent_id != null && place.pack_parent_id === town.pack_entry_id ? listed : null;
}

const live = (s: Row) => !s.undone && !s.replaced;

/**
 * private.record_visits: the live visits that count for the group at the place (not undone, on an expedition not undone):
 * its own, there or to the town the place is in, and those its rows of the place stand on (#1956).
 */
export function recordVisits(tables: VisitTables, place: Row, group: number): Row[] {
  const rows = tables.place_row_shows.filter((s) => s.campaign_id === place.campaign_id && s.place_id === place.id && Number(s.group_number) === group && live(s));
  const kept = rows.flatMap((s) => list(s.stands_on));
  return tables.group_places.filter(
    (v) =>
      v.campaign_id === place.campaign_id &&
      !v.undone &&
      !tables.expeditions.some((x) => x.id === v.expedition_id && x.undone) &&
      (Number(v.group_number) === group || kept.includes(v.id)) &&
      (v.place_id === place.id || townPartOf(tables, place, v) !== null),
  );
}

/** Whether the group has been to the place, or to the town it is in. */
export const beenThere = (tables: BookRowTables, place: Row, group: number): boolean => !place.undone && recordVisits(tables, place, group).length > 0;

/** The one live record of a row for a group. */
export const liveShow = (tables: BookRowTables, place: Row, group: number, rowId: string, tapped: number | null): Row | undefined =>
  tables.place_row_shows.find((s) => s.place_id === place.id && Number(s.group_number) === group && s.row_id === rowId && (s.table_row ?? null) === tapped && live(s));

/** A moment as the stand-in tells it for these rows: the log's newest line number, so a row and a line can be set side by side. */
export const rowMoment = (seq: number): string => new Date(seq).toISOString();

/** private.put_place_rows_aside: whoever has the group number next may be others, so nothing waits for it either (#2388). */
export function putBookRowsAside(tables: BookRowTables, campaign: unknown, group: number, now: number): void {
  for (const s of tables.place_row_shows) if (s.campaign_id === campaign && Number(s.group_number) === group && live(s)) Object.assign(s, { replaced: true, replaced_at: rowMoment(now) });
  for (const a of tables.place_rows_ahead) if (a.campaign_id === campaign && a.group_number === group && live(a)) a.replaced = true;
}

/**
 * private.carry_place_rows: the first character into an empty group brings their old group's record along; on an Undo
 * of a move (`backTo`, the line's number) the group gets its own record as it stood then. A row brought along keeps
 * the visits that count for the old group at its place now (`stands_on`).
 */
export function carryBookRows(tables: BookRowTables, campaign: unknown, from: number, to: number, now: number, backTo: number | null, newId: () => string): void {
  putBookRowsAside(tables, campaign, to, now);
  const start = tables.place_row_shows.filter((s) => {
    if (s.campaign_id !== campaign || s.undone) return false;
    if (backTo === null) return Number(s.group_number) === from && live(s);
    return Number(s.group_number) === to && String(s.created_at) < rowMoment(backTo) && s.replaced === true && String(s.replaced_at) >= rowMoment(backTo);
  });
  const standing = (s: Row) => {
    const place = tables.places.find((p) => p.id === s.place_id);
    return place ? recordVisits(tables, place, from).map((v) => v.id) : [];
  };
  tables.place_row_shows.push(...start.map((s) => ({ ...structuredClone(s), id: newId(), group_number: to, stands_on: backTo === null ? standing(s) : list(s.stands_on), carried: true, created_at: rowMoment(now), replaced: false, replaced_at: null })));
}

/** public.scene_place_rows, for the groups the reader is in. */
export function shownBookRows(tables: BookRowTables, campaign: unknown, groups: readonly number[], plain: (words: string) => string): Row[] {
  return tables.place_row_shows
    .filter((s) => s.campaign_id === campaign && groups.includes(Number(s.group_number)) && s.shown === true && live(s))
    .flatMap((s) => {
      const place = tables.places.find((p) => p.id === s.place_id && !p.undone);
      const known = place && recordVisits(tables, place, Number(s.group_number)).some((v) => v.place_id === place.id || townPartOf(tables, place, v)?.shown === true);
      if (!place || !known) return [];
      const now = bookBlocks(tables, place).findIndex((raw) => isObject(raw) && typeof raw.id === 'string' && raw.id.trim() === s.row_id);
      return [{ show: s, place, order: now === -1 ? Number(s.book_order) : now + 1 }];
    })
    .sort(
      (a, b) =>
        Number(a.show.group_number) - Number(b.show.group_number) ||
        String(a.place.id).localeCompare(String(b.place.id)) ||
        a.order - b.order ||
        Number(a.show.table_row ?? -1) - Number(b.show.table_row ?? -1),
    )
    .map(({ show, place }) => ({
      group_number: Number(show.group_number),
      place_id: place.id,
      place_name: plain(String(place.players_name || place.name)),
      show_id: show.id,
      words: structuredClone(show.words),
    }));
}
