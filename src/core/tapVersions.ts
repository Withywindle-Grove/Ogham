// The seen version a versioned tap sends (perf P7a, #730; the driver's advisor, option (b)), taken at send time: moved
// from commandQueue.ts by DC2 (#886), to keep each file to one module. The queue hands its last answer; nothing here
// waits on its own beyond the one read a queued move needs.
import { campaignStore, type CampaignStore } from './campaignStore.ts';
import type { QueuedCommand, StoreChange, StoreMapping } from './commandQueue.ts';

/**
 * The latest tap of a queue that changed, or may have changed, the database (agreed, or no answer): its store, the
 * reads it had sent by then, and the row and version it answered.
 */
export interface LastAnswer {
  store: CampaignStore;
  mark: number;
  version: { key: string; version: number } | null;
}

/**
 * The seen version a versioned tap sends, taken at send time; undefined: the tap's own (its screen's copy). The command
 * sends the newer of this and its copy's: on a device with no slice of the version, this stays the last answer's. After a
 * command of the queue answered, and before a read sent after that answer has answered: the answer's version when it is
 * of the same row, else the version in the first read sent after it. Undefined when that read has no such row.
 */
export function versionAtSend<O>(queue: { last: LastAnswer | null }, job: QueuedCommand<O>, change: StoreChange, map: StoreMapping, signal: AbortSignal): number | undefined | Promise<number | undefined> {
  const where = change.versioned === undefined ? null : map.version(change);
  const last = queue.last;
  const store = campaignStore(job.db, job.userId, change.campaignId);
  // A store cleared and made again since (sign-out, sign-in) counts its reads afresh: its marks are not the last's.
  if (!where || !last || last.store !== store) return undefined;
  if (store.answeredSeq(where.screen) > last.mark) return undefined;
  if (last.version !== null && last.version.key === change.versioned) return last.version.version;
  return valueReadAfter(store, where.screen, last.mark, signal).then((read) => (read === undefined ? undefined : where.read(read.value)));
}

/** The value of the first read of `screen` sent after `mark` that answers; undefined if refused, cleared or cancelled. */
async function valueReadAfter(store: CampaignStore, screen: string, mark: number, signal: AbortSignal): Promise<{ value: unknown } | undefined> {
  let after = mark;
  for (;;) {
    const read = await store.afterRead(screen, { after, signal });
    if (read === null || read.answer === 'refused') return undefined;
    // No answer: the next read sent.
    if (read.answer === null) {
      after = read.seq;
      continue;
    }
    return { value: read.answer.value };
  }
}

/**
 * The other rows' versions a tap sends (`versions`: a Wield's put-away, #1064), from the slice once a read after the last
 * answer is in. Never waited for on their own: without that read, the tap sends its copy's, as before.
 */
export function versionsAtSend<O>(queue: { last: LastAnswer | null }, job: QueuedCommand<O>, change: StoreChange, map: StoreMapping): Record<string, number> | undefined {
  const where = change.versioned === undefined ? null : map.version(change);
  const versions = where?.versions;
  const last = queue.last;
  const store = campaignStore(job.db, job.userId, change.campaignId);
  if (!where || !versions || !last || last.store !== store) return undefined;
  if (store.answeredSeq(where.screen) <= last.mark) return undefined;
  const now = store.snapshot(where.screen);
  return now.status === 'read' ? versions(now.value) : undefined;
}
