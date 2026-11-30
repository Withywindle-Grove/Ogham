// The keeper's box on a place's sheet (loop 5b piece H, TC4; spec docs/specs/town-rest.md "Piece H"; page 19 TW2, TW3,
// approved ap-8; the short form np-1, ap-15; people stacked ap-22; l5-3). What the GM's sheet reads of a place's people:
// the pack's people (`npcs`, library entries of kind `npc`, the GM's alone) whose `locationId` is the place, in the
// pack's own order (the importer's `order`, 07 §5: the pack's writer puts the keeper first; a pack imported before it
// lists its people by name). Each as the box draws them: "Name—Role", the description, then the pack's lead-in lines,
// the alignment after "Demeanour" only (pf-27). No "Carries" line (l5-3). Nothing is written.
import type { Db } from '../../core/supabase.ts';

/** One labelled line of a person's box, its label as drawn ("Demeanour (Lantern):"). */
export interface KeeperLine {
  label: string;
  text: string;
}

/** One person of a place, as the keeper's box draws them. */
export interface Keeper {
  /** The person's id in the pack. */
  id: string;
  /** "Name—Role", the dash kept on the name's line. */
  heading: string;
  /** The person's description (`playerView.description`); '' when the pack gives none. */
  description: string;
  /** The pack's lead-in lines (`gm.leads`), in the pack's order. */
  lines: KeeperLine[];
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

// U+2060, the word joiner: no line may break between the name and the dash, so the dash never starts a line; a line may
// still end "Name—" with the role on the next (TW2c).
const JOIN = '⁠';

/** A person's box heading: "Name—Role", the dash joined to the name; the name alone when the pack gives no role. */
export const keeperHeading = (name: string, role: string): string => (role ? `${name}${JOIN}—${role}` : name);

/**
 * A line's label as the box draws it: the pack's lead-in with a colon added when it ends without punctuation; the
 * person's own `alignment` in brackets after "Demeanour" only (pf-27), never lifted from the line's prose.
 */
export function keeperLabel(lead: string, alignment: string): string {
  const bare = lead.trim();
  const withAlignment = alignment && /^demeanour$/i.test(bare.replace(/[.:]$/, '')) ? `${bare.replace(/[.:]$/, '')} (${alignment})` : bare;
  return /[.:!?]$/.test(withAlignment) ? withAlignment : `${withAlignment}:`;
}

/** A person's place in the pack's list, as the importer kept it; none for a pack imported before (sorted after, by name). */
const orderOf = (data: Record<string, unknown>): number =>
  typeof data.order === 'number' && Number.isInteger(data.order) && data.order >= 0 ? data.order : Number.MAX_SAFE_INTEGER;

/** The people of one place, from the pack's `npc` entries: those whose `locationId` is the place, in the pack's order. */
export function keepersOf(rows: readonly { packEntryId: string; name: string; data: Record<string, unknown> }[], placeEntryId: string): Keeper[] {
  return rows
    .filter((row) => text(row.data.locationId) === placeEntryId)
    .sort((a, b) => orderOf(a.data) - orderOf(b.data) || a.name.localeCompare(b.name))
    .map((row) => {
      const view = isObject(row.data.playerView) ? row.data.playerView : {};
      const gm = isObject(row.data.gm) ? row.data.gm : {};
      const alignment = text(row.data.alignment);
      const lines = (Array.isArray(gm.leads) ? gm.leads : []).flatMap((line): KeeperLine[] =>
        isObject(line) && text(line.lead) && text(line.text) ? [{ label: keeperLabel(text(line.lead), alignment), text: text(line.text) }] : [],
      );
      return { id: row.packEntryId, heading: keeperHeading(row.name, text(row.data.role)), description: text(view.description), lines };
    });
}

/** A pack's place's people, for its sheet: null when they couldn't be read (the box says so; the rest of the sheet opens). */
export async function loadTownPlacePeople(db: Db, packId: string, placeEntryId: string): Promise<Keeper[] | null> {
  const { data, error } = await db.from('library_entries').select('pack_entry_id, name, data').eq('pack_id', packId).eq('kind', 'npc');
  if (error) return null;
  const rows = (data ?? []).flatMap((row) => {
    const r = row as { pack_entry_id?: unknown; name?: unknown; data?: unknown };
    return isObject(r.data) ? [{ packEntryId: String(r.pack_entry_id ?? ''), name: typeof r.name === 'string' ? r.name : '', data: r.data }] : [];
  });
  return keepersOf(rows, placeEntryId);
}
