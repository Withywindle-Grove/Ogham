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
/** The code of a write over one person's limit a minute (#1606): the database's sentence is the one every write shows. */
const TOO_MANY_WRITES = 'GR429';
/** The code of a call the database stopped at its time limit. */
const OUT_OF_TIME = '57014';

/** The words of a save that got no answer; the import's card knows the case by them and shows its own (ImportCard.tsx). */
export const NO_ANSWER = "Couldn't save the setting rules. Check your connection and try again.";

type SaveError = { code?: string; message: string; details?: string | null };

/** The words for a pack over a limit; undefined for a sentence this app does not know. The database names the entry. */
function overLimit({ message, details }: SaveError, entries: readonly PackEntry[]): string | undefined {
  if (message === PACK_LIMIT) return 'This pack is too large to save. A pack can be at most 25 MB. Nothing was saved.';
  if (message === COUNT_LIMIT) return 'This pack has too many entries to save. A pack can have at most 20,000. Nothing was saved.';
  const entry = message === ENTRY_LIMIT ? entries.find((sent) => `${sent.kind}/${sent.packEntryId}` === details) : undefined;
  return entry && `"${entry.name}" is too large to save. One entry can be at most 256 KB. Nothing was saved.`;
}

/**
 * A failed save of a pack, as a command's result. `status` is the answer's: 0 when none came, and then the app can't
 * know whether the save went through, so it doesn't say that nothing was saved. `otherwise`: the save's own words for
 * any other cause.
 */
export function saveFailed<T>(error: SaveError, status: number | undefined, entries: readonly PackEntry[], otherwise: string): CommandResult<T> {
  if (error.code === '42501') return notAllowed();
  if (error.code === TOO_LARGE) return failed(overLimit(error, entries) ?? otherwise);
  if (error.code === TOO_MANY_WRITES) return failed(error.message);
  if (error.code === OUT_OF_TIME) return failed('Saving took too long. Nothing was saved. Wait a minute, then try again.');
  if (status === 0) return failed(NO_ANSWER);
  return failed(otherwise);
}
