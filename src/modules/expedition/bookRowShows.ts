// What the GM has shown of a place's own book text (M1 of the Scene build, #1657; docs/specs/scene-build.md, SB3). Data
// and logic only: the place card's eyes and the player's card come with their own tickets.
// A row is a block of the place's `gm.text` that carries an `id` (07 §2; bookRows.ts reads them for the GM). The GM
// shows or hides one row to one group; the database copies the row's words from the pack itself (public.show_place_row),
// so a device names a row and never sends its words, and a pack update changes nothing shown. Each tap is one Verbose
// line of the GM's, with Undo. Players read the words alone, through public.scene_place_rows: never a row's id, nor
// that other rows exist (hard rule 5).
// In a town, and at a place in one, a row has one eye for the whole campaign (#2244; docs/specs/town.md, TWN4): the
// database keeps it under the group number 0 (EVERYONE), whichever group the tap names, and asks for no visit. A line of a
// merchant's services that the book marks as special has such an eye too (serviceRowId).
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Database } from '../../core/database.types.ts';
import type { Db } from '../../core/supabase.ts';
import { readRuleText, type RuleBlock } from '../library/ruleText.ts';
import { bookRowSentence } from './placeLog.ts';
import { readsAs, showIdOf } from './placePlay.ts';

const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);

/** The group number of a row that is open to the whole campaign: a town's (#2244). No group has it. */
export const EVERYONE = 0;

/** The row id of a merchant's service line that the book marks as special (`ShopService.special`): it starts shut. */
export const serviceRowId = (shopId: string, lineId: string): string => `service:${shopId}:${lineId}`;

export interface BookRowInput {
  campaignId: string;
  /** The place (its places row): one the group has been to, a town, or one in a town. */
  placeId: string;
  /** The group on the page (1 is the party). In a town the tap is for everyone. */
  group: number;
  /** The row's id in the pack's book text, or a special service line's (`serviceRowId`). */
  rowId: string;
  /**
   * A table's row, counted from 0 in the list the pack wrote (`rows`, a row the app can't read counted too): the one the
   * GM tapped. Left out for any other row.
   */
  tableRow?: number;
}

/** Show / Hide one row. Its answer is the row's record, which its toast's Undo is on; null: hidden, never shown. */
const rowShowing = (name: string, show: boolean) =>
  defineCommand({
    name,
    describe: bookRowSentence(show),
    // The first show makes the record, and Undo marks it undone; a hide, or a show after one, is a change of it.
    ...(show ? { undo: ['making'] as const } : {}),
    log: 'verbose',
    target: (input: BookRowInput) => ({ campaignId: input.campaignId }),
    allowed: gmOnly,
    wrote: (_input, showId: string | null) => (showId ? { table: 'place_row_shows', id: showId } : null),
    run: async (db, _user, input): Promise<CommandResult<string | null>> => {
      const { data, error } = await db.rpc('show_place_row', {
        the_place: input.placeId,
        party_group: input.group,
        book_row: input.rowId,
        show_it: show,
        ...(input.tableRow === undefined ? {} : { tapped_row: input.tableRow }),
      });
      return error ? fromError(error) : ok(showIdOf(data));
    },
  });

/** Show one row of a place's book text to a group. */
export const showBookRow = rowShowing('place.showRow', true);
/** Hide it again. */
export const hideBookRow = rowShowing('place.hideRow', false);

export const BOOK_ROW_COMMANDS = [showBookRow, hideBookRow] as const;

/** A row shown now, as the GM's eyes read it. */
export interface BookRowEye {
  showId: string;
  rowId: string;
  /** The table's row shown; null for any other row. */
  tableRow: number | null;
}

/** The rows of a place's book text one group is shown now (the GM's), those open to everyone among them; null if they couldn't be loaded. */
export async function loadBookRowEyes(db: Db, placeId: string, group: number): Promise<BookRowEye[] | null> {
  const { data, error } = await db
    .from('place_row_shows')
    .select('id, row_id, table_row')
    .eq('place_id', placeId)
    .in('group_number', [EVERYONE, group])
    .eq('shown', true)
    .eq('undone', false)
    .eq('replaced', false)
    .order('group_number');
  if (error) return null;
  // A row shown to the group before the GM opened it to everyone is one eye, not two.
  const eyes = data.map((row): BookRowEye => ({ showId: row.id, rowId: row.row_id, tableRow: row.table_row }));
  return eyes.filter((eye, i) => eyes.findIndex((e) => e.rowId === eye.rowId && e.tableRow === eye.tableRow) === i);
}

/** A row of a place's book text, as a player reads it. */
export interface ShownBookRow {
  /** The show's own id: a key for the screen, not the pack's row id. */
  showId: string;
  /** The words, in the shape every rule text is drawn from. */
  block: RuleBlock;
  aloud: boolean;
  /** The words name a magic item, and a row of it is shown (#1665): the spark. Left out otherwise. */
  spark?: true;
  /** The title is an entry's name: a person's, an item's or a creature's (#2058). Left out otherwise. */
  named?: true;
}

/** What a group's players were shown of one place, in the book's order. */
export interface ShownBookPlace {
  group: number;
  placeId: string;
  placeName: string;
  rows: ShownBookRow[];
}

/** A row of public.scene_place_rows. */
export type ShownBookRowSent = Database['public']['Functions']['scene_place_rows']['Returns'][number];

/** The rows of public.scene_place_rows by place, in the order sent; a place with nothing shown isn't in it. Pure. */
export function readShownBookRows(rows: readonly ShownBookRowSent[]): ShownBookPlace[] {
  const places = new Map<string, ShownBookPlace>();
  for (const row of rows) {
    const text = readRuleText(row.words).value;
    const block = text !== null && typeof text !== 'string' ? text.blocks[0] : undefined;
    if (!block) continue;
    const key = `${row.group_number}|${row.place_id}`;
    const place = places.get(key) ?? { group: row.group_number, placeId: row.place_id, placeName: row.place_name, rows: [] };
    place.rows.push({ showId: row.show_id, block, aloud: firstBlockHas(row.words, 'aloud'), ...(hasSpark(row.words) ? { spark: true as const } : {}), ...(firstBlockHas(row.words, 'named') ? { named: true as const } : {}) });
    places.set(key, place);
  }
  return [...places.values()];
}

/**
 * What a player may read of each place's book text, for each of their groups. Null if it couldn't be loaded. `asPlayer`:
 * the GM's view as that player (see `readsAs`).
 */
export async function loadShownBookRows(db: Db, campaignId: string, asPlayer?: string): Promise<ShownBookPlace[] | null> {
  const { data, error } = await db.rpc('scene_place_rows', readsAs(campaignId, asPlayer));
  return error ? null : readShownBookRows(data);
}

/** Whether the database says a row of a magic item these words name is shown (`spark`, private.place_words_read). */
const hasSpark = (words: unknown): boolean => typeof words === 'object' && words !== null && 'spark' in words && words.spark === true;

/** Whether the stored words carry a mark the database keeps beside the block: the read-aloud text, an entry's name. */
function firstBlockHas(words: unknown, mark: 'aloud' | 'named'): boolean {
  if (typeof words !== 'object' || words === null || !('blocks' in words) || !Array.isArray(words.blocks)) return false;
  const [first] = words.blocks as unknown[];
  return typeof first === 'object' && first !== null && (first as Record<string, unknown>)[mark] === true;
}
