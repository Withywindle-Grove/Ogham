// A pack's save that got no answer, and the same pack saved again by its person ("Try again"; #2758). The first may
// have been saved, so the second is the same request: it carries the first one's id, and the database answers a request it
// has done with the pack and writes nothing (public.import_pack, #2206). Held by the pack as it was read from its file, so
// the file picked again, or another one, is a new request; a save that the database did, or refused, ends it.
import type { CommandResult } from '../../core/commands.ts';
import type { PackEntry, ReadPack } from './packFile.ts';
import { NO_ANSWER } from './saveFailed.ts';

/** The stored pack as it was before an Update, for its Undo (`loadBeforeUpdate`). */
export type BeforeUpdate = { pack: ReadPack; kept: PackEntry[] };

/** Where a pack is saved: 'new', or the id of the pack it updates. */
type Into = string;

/** `before`: what the last try that could have been saved found. Read after a save that did arrive, it is the new version, and an Undo would put back nothing. */
interface LostSave {
  into: Into;
  requestId: string;
  before?: BeforeUpdate;
}

const lost = new WeakMap<ReadPack, LostSave>();

/** The save of this very pack that got no answer; undefined with none, or when it went elsewhere. */
export function lostSave(pack: ReadPack, into: Into): LostSave | undefined {
  const first = lost.get(pack);
  return first?.into === into ? first : undefined;
}

/**
 * Notes how a save of the pack ended, and gives that result back. One that never came to the save (its reads had
 * no connection) after a save with no answer says so too: whether the first was saved is still not known.
 */
export function noteSave<T>(pack: ReadPack, into: Into, result: CommandResult<T>, before?: BeforeUpdate): CommandResult<T> {
  if (result.ok || result.noAnswer === false) {
    lost.delete(pack);
    return result;
  }
  const first = lostSave(pack, into);
  // This try may be the one that was saved, over a version saved since the first try: the Undo goes back to that one.
  if (first && result.noAnswer && before && !sameContents(before.pack, pack)) first.before = before;
  if (first) return { ...result, noAnswer: true, message: NO_ANSWER };
  if (result.noAnswer && result.requestId) lost.set(pack, { into, requestId: result.requestId, before });
  return result;
}

/** Whether a stored pack holds what this file holds: its version and its entries, whatever their order. */
export function sameContents(stored: ReadPack, sent: ReadPack): boolean {
  const said = ({ meta, entries }: ReadPack) => JSON.stringify([meta.version, ...entries.map((e) => JSON.stringify(sorted([e.kind, e.packEntryId, e.name, e.data]))).sort()]);
  return said(stored) === said(sent);
}

/** A value with the keys of its records in one order (the database keeps its own). */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, held]) => [key, sorted(held)]),
  );
}
