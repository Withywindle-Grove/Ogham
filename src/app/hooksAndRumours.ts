// What the GM's Hooks and rumours sheet reads, and its words (scene-build SB13; #1685; page 97, 97-G41 to 97-G44).
// The hooks, the rumours, the sends and who may hear them are Calls to adventure's own reads (`loadCalls`,
// `loadHearers`); with them come where each was given (`loadSendPlaces`) and which hooks the GM has ended
// (`loadSentHooks`). All of it is the GM's: a rumour's truth and a hook's "may suit" line never reach a player (hard rule 5).
import type { Db } from '../core/supabase.ts';
import { readClock, type TimeUnits } from '../modules/expedition/clock.ts';
import { loadSendPlaces, type SendPlace } from '../modules/expedition/playerMarks.ts';
import { loadCalls, loadHearers, type Adventure, type Calls, type Hearer } from '../modules/library/callsToAdventure.ts';
import { readEntries, rowsOf } from '../modules/library/entryRead.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { rumoursPlaceId, type RumourTable, type Truth } from '../modules/library/rumours.ts';
import { loadSentHooks } from '../modules/library/sentHooks.ts';

export interface HooksAndRumours {
  calls: Calls;
  /** The sends the GM has ended. */
  ended: ReadonlySet<string>;
  /** Where the party was at each send. */
  places: ReadonlyMap<string, SendPlace>;
  hearers: readonly Hearer[];
  /** The names of the places the rumours tables are heard at, by `placeKey`. */
  placeNames: ReadonlyMap<string, string>;
}

const placeKey = (packId: string, placeId: string) => `${packId}/${placeId}`;

/** The names of the places these tables are heard at; null if they couldn't be read. Asks nothing when no table names one. */
async function loadPlaceNames(db: Db, adventures: readonly Adventure[]): Promise<Map<string, string> | null> {
  const heardAt = adventures.flatMap((a) => a.rumours).flatMap((t) => {
    const placeId = rumoursPlaceId(t);
    return placeId === null ? [] : [{ packId: t.packId, placeId }];
  });
  if (heardAt.length === 0) return new Map();
  const read = rowsOf(
    await readEntries(db, { packIds: [...new Set(heardAt.map((h) => h.packId))], kinds: ['location'], entryIds: [...new Set(heardAt.map((h) => h.placeId))], fields: [] }),
  );
  return read && new Map(read.map((e) => [placeKey(e.packId, e.packEntryId), plainLinks(e.name).trim()]));
}

/** Everything the sheet shows; null if any of it couldn't be read, so a hook given never reads as "Not given". */
export async function loadHooksAndRumours(db: Db, campaignId: string, userId: string): Promise<HooksAndRumours | null> {
  const [calls, sent, places, hearers] = await Promise.all([loadCalls(db, campaignId), loadSentHooks(db, campaignId), loadSendPlaces(db, campaignId), loadHearers(db, campaignId, userId)]);
  if (!calls || !sent || !places || !hearers) return null;
  const placeNames = await loadPlaceNames(db, calls.adventures);
  return placeNames && { calls, ended: sent.ended, places, hearers, placeNames };
}

/** A rumours table's row: the place it is heard at over its own name; with no one place, its name over its adventure's. */
export function tableRow(table: RumourTable, adventure: Adventure, placeNames: ReadonlyMap<string, string>): { title: string; under: string } {
  const placeId = rumoursPlaceId(table);
  const place = placeId && placeNames.get(placeKey(table.packId, placeId));
  return place ? { title: place, under: table.name } : { title: table.name, under: adventure.name };
}

/** One send of a hook or give of a rumour, as the sheet says it. */
type Told = { id: string; actorId: string | null; clockSeconds: number };

/** "the party", or the character's name; one no longer in play has none here. */
export const hearerName = (actorId: string | null, hearers: readonly Hearer[]): string => (actorId === null ? 'the party' : (hearers.find((h) => h.id === actorId)?.name ?? 'a character'));

export const dayWords = (told: Told, units: TimeUnits): string => `Day ${readClock(told.clockSeconds, units).day}`;

/** A hook's lines under its name: "Given to the party, Day 1", a line each, "ended" after one the GM ended; else "Not given". */
export function givenLines(sends: readonly Told[], read: Pick<HooksAndRumours, 'ended' | 'hearers'>, units: TimeUnits): string[] {
  if (sends.length === 0) return ['Not given'];
  return sends.map((s) => `Given to ${hearerName(s.actorId, read.hearers)}, ${dayWords(s, units)}${read.ended.has(s.id) ? ', ended' : ''}`);
}

/** A hook's name with its number in its adventure's list ("2. Old Sedge asks after his brother"), unless the book numbers it itself. */
export const numbered = (name: string, index: number): string => (/^\d+[.)]\s/.test(name) ? name : `${index + 1}. ${name}`);

/** The words with a full stop, unless they end in a mark of their own. */
export const sentence = (words: string): string => (/[.!?…]$/.test(words) ? words : `${words}.`);

/** A rumour's truth in the table's narrow column, and in words. */
export const TRUTH: Record<Truth, { letter: string; words: string }> = {
  True: { letter: 'T', words: 'True' },
  False: { letter: 'F', words: 'False' },
  Partly: { letter: 'P', words: 'Partly true' },
};
