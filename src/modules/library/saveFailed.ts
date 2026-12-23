// Why a pack did not save (#2059): every save of a pack is one call of public.import_pack, and its refusal is said here in
// words its owner can act on (Francis, 23 Dec 2026). A pack over a limit (#1609) never saves, so "try again" would send
// its owner in a circle.
import { failed, notAllowed, type CommandResult } from '../../core/commands.ts';
import type { PackEntry } from './packFile.ts';

/** The code of a pack over one of its limits, and the database's own sentence for each (public.import_pack). */
const TOO_LARGE = 'GR413';
const ENTRY_LIMIT = 'One entry of a pack can be at most 256 KB.';
const COUNT_LIMIT = 'A pack can hold at most 20,000 entries.';
const PACK_LIMIT = 'A pack can be at most 25 MB.';
/** The code of a call the database stopped at its time limit. */
const OUT_OF_TIME = '57014';

/** The largest entry the save sent, which the database does not name. A rules set has no limit of its own. */
function largestEntry(entries: readonly PackEntry[]): PackEntry | undefined {
  let largest: PackEntry | undefined;
  let most = -1;
  for (const entry of entries) {
    const size = entry.kind === 'rulesSet' ? -1 : new TextEncoder().encode(JSON.stringify(entry.data)).length;
    if (size > most) [largest, most] = [entry, size];
  }
  return largest;
}

/** The words for a pack over a limit; undefined for a sentence this app does not know. */
function overLimit(message: string, entries: readonly PackEntry[]): string | undefined {
  if (message === PACK_LIMIT) return 'This pack is too large to save. A pack can be at most 25 MB. Nothing was saved.';
  if (message === COUNT_LIMIT) return 'This pack has too many entries to save. A pack can have at most 20,000. Nothing was saved.';
  const entry = message === ENTRY_LIMIT ? largestEntry(entries) : undefined;
  return entry && `"${entry.name}" is too large to save. One entry can be at most 256 KB. Nothing was saved.`;
}

/**
 * A failed save of a pack, as a command's result. `status` is the answer's: 0 when none came, and then the app can't
 * know whether the save went through, so it doesn't say that nothing was saved. `otherwise`: the save's own words for
 * any other cause.
 */
export function saveFailed<T>(error: { code?: string; message: string }, status: number | undefined, entries: readonly PackEntry[], otherwise: string): CommandResult<T> {
  if (error.code === '42501') return notAllowed();
  if (error.code === TOO_LARGE) return failed(overLimit(error.message, entries) ?? otherwise);
  if (error.code === OUT_OF_TIME) return failed('Saving took too long. Nothing was saved. Wait a minute, then try again.');
  if (status === 0) return failed("Couldn't save the setting rules. Check your connection and try again.");
  return failed(otherwise);
}
