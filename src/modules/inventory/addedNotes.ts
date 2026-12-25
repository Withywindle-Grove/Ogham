// The GM's note on what a player added (PLT10; ptb-26; #1825, migration PM2). The tile: src/app/GmAddedNotes.tsx (#1843).
// A player's coin and items count at once. The GM reads one note for each player, worked out by the database from the
// log (public.added_notes): only that it was put away is stored. No player reads any of it.
//   added.putAway   the GM puts a player's note away (✕), on all the GM's devices; Undo opens it again
//   added.takeBack  the note's Undo: what is left of what the player added goes, in one step
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import { coinChange, groupEntries, loadCommandLog, type LogEntry, type LogEvent, type LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';

/** What kind of thing was added; `points`: skill points the player moved (#1826). */
export type AddedKind = 'coin' | 'item' | 'points';

/** One thing in a note, its adds summed: twenty quick adds of one thing in one pack are one of these. */
export interface AddedThing {
  kind: AddedKind;
  /** A coin's key (the setting's `currency[].key`), the item's name, or the skill's code. */
  what: string;
  /** Of points: how many went on the skill; below 0, how many came off it. */
  qty: number;
  /** Whose it was at the add: a character, else (null) the Party stash's place. */
  actorId: string | null;
  locationId: string | null;
}

/** One player's open note. */
export interface AddedNote {
  playerUserId: string;
  /** The newest line of the log it holds: ✕ and Undo name it, so an add the GM hasn't read yet stays open. */
  through: number;
  /** Oldest first. */
  things: AddedThing[];
}

const kindOf = (kind: string): AddedKind | null => (kind === 'coin' || kind === 'item' || kind === 'points' ? kind : null);

/** The GM's open notes, one a player, the oldest first; none for anyone else. Null if they couldn't be read. */
export async function loadAddedNotes(db: Db, campaignId: string): Promise<AddedNote[] | null> {
  const { data, error } = await db.rpc('added_notes', { campaign: campaignId });
  if (error) return null;
  const notes = new Map<string, AddedNote>();
  for (const row of [...data].sort((a, b) => Number(a.first_seq) - Number(b.first_seq))) {
    const kind = kindOf(row.kind);
    // Points moved and moved back by the player leave nothing to tell.
    if (!kind || Number(row.qty) === 0) continue;
    const note = notes.get(row.player_user_id) ?? { playerUserId: row.player_user_id, through: 0, things: [] };
    note.through = Math.max(note.through, Number(row.through));
    note.things.push({ kind, what: row.what, qty: Number(row.qty), actorId: row.actor_id, locationId: row.location_id });
    notes.set(row.player_user_id, note);
  }
  return [...notes.values()];
}

/** One thing the note's Undo took back: "20 of 30 silver came back". */
export interface TakenBack {
  kind: AddedKind;
  what: string;
  /** Of points: below 0 for a skill they came off. `back` is all of `added`, or 0: a character's points go back together. */
  added: number;
  back: number;
}

type NoteTarget = { campaignId: string };
type NoteInput = NoteTarget & Pick<AddedNote, 'playerUserId' | 'through'>;
const gmOnly = (user: CurrentUser, target: NoteTarget) => isGm(user, target.campaignId);

/** ✕ on a player's note. Already put away by another tap, it stays so. */
export const putAddedAway = defineCommand({
  name: 'added.putAway',
  describe: (_entry, { by }) => by('put away a note on what a player added'),
  undo: ['making'],
  log: 'verbose',
  target: (input: NoteInput): NoteTarget => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, markId: string) => ({ table: 'added_note_marks', id: markId }),
  run: async (db, _user, input): Promise<CommandResult<string>> => {
    const { data, error } = await db.rpc('put_added_away', { campaign: input.campaignId, player: input.playerUserId, through: input.through });
    return error ? fromError(error) : ok(data.id);
  },
});

/** What a take-back's line keeps of the add: how much was added, and of an item the line it was added on. */
function addedOf(e: LogEvent): { added: unknown; of: string } {
  try {
    const kept = JSON.parse(e.reason ?? '') as { added?: unknown; of?: unknown } | null;
    return { added: kept?.added, of: typeof kept?.of === 'string' ? kept.of : String(e.targetId) };
  } catch {
    return { added: null, of: String(e.targetId) };
  }
}

// "Your GM took back 20 herons (of 30) and Rope from Wren." Another player reads the items' lines alone, as of a drop;
// the coin's line is its player's and the GM's.
const takeBackSentence: LogSentence = (entry, words) => {
  const { names, by, item, counted, carrier, listWords } = words;
  const some = (said: string, back: number, added: unknown) => (typeof added === 'number' && added > back ? `${said} (of ${added})` : said);
  const said: string[] = [];
  let from: string | null = null;
  const things = new Map<string, { row: Record<string, unknown>; id: unknown; back: number; added: unknown }>();
  for (const e of entry.events) {
    if (e.targetTable === 'purses') {
      const { added } = addedOf(e);
      for (const { key, n } of coinChange(e)) {
        said.push(some(names.coinAmount?.(key, -n) ?? `${-n} ${key}`, -n, (added as Record<string, unknown> | null)?.[key]));
      }
      const actorId = typeof e.targetId === 'string' ? names.purses?.get(e.targetId)?.actorId : null;
      if (actorId) from ??= words.named(names.characters, actorId, 'a character');
    }
    if (e.targetTable === 'actors') {
      said.push('the moved skill points');
      from ??= words.named(names.characters, e.targetId, 'a character');
    }
    // What was inside a bag that went stays, loose: its line changes no count, and is not named.
    if (e.targetTable === 'inventory_lines' && e.before && 'qty' in e.before) {
      const { added, of } = addedOf(e);
      const thing = things.get(of) ?? { row: e.before, id: e.targetId, back: 0, added };
      thing.back += Number(e.before.qty) - Number(e.after?.qty ?? 0);
      if (e.after === null) {
        thing.row = e.before;
        from ??= carrier(e.before);
      }
      things.set(of, thing);
    }
  }
  for (const { row, id, back, added } of things.values()) said.push(some(counted(item(row, id), back), back, added));
  if (said.length === 0) return by('took back what a player added: none of it was left');
  return by(`took back ${listWords(said)}${from ? ` from ${from}` : ''}`);
};

/**
 * The note's Undo: of each thing in it, what is left where the player put it goes, up to what they added; what was
 * spent, used or passed on stays as it is. Moved points go back while the character still has room for them where they were. The note is put away with it. It has no Undo of its own, as an Undo of coin
 * has none: the GM gives the thing again instead.
 */
export const takeBackAdded = defineCommand({
  name: 'added.takeBack',
  describe: takeBackSentence,
  target: (input: NoteInput): NoteTarget => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: async (db, _user, input): Promise<CommandResult<TakenBack[]>> => {
    const { data, error } = await db.rpc('take_back_added', { campaign: input.campaignId, player: input.playerUserId, through: input.through });
    if (error) return fromError(error);
    const things = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
    return ok(
      things.flatMap((thing) => {
        const kind = kindOf(String(thing.kind));
        return kind && Number(thing.added) !== 0 ? [{ kind, what: String(thing.what), added: Number(thing.added), back: Number(thing.back) }] : [];
      }),
    );
  },
});

/**
 * The lines of one take-back as a player reads them, when it took what they had added themselves; null for anyone else,
 * and when nothing was left to take. A line in the log says what went and from where, never whose note it was.
 */
export async function loadTakenFrom(db: Db, campaignId: string, requestId: string, playerUserId: string): Promise<LogEntry | null> {
  const lines = await loadCommandLog(db, campaignId, 'added.takeBack');
  const [entry] = groupEntries((lines ?? []).filter((e) => e.requestId === requestId));
  if (!entry) return null;
  const rows = [...new Set(entry.events.map((e) => (e.targetTable === 'inventory_lines' ? addedOf(e).of : String(e.targetId))))];
  const { data } = await db.from('events').select('id').eq('campaign_id', campaignId).eq('actor_user_id', playerUserId).in('type', ['inventory.add', 'purse.add', 'character.movePoints']).in('target_id', rows).limit(1);
  return data && data.length > 0 ? entry : null;
}
