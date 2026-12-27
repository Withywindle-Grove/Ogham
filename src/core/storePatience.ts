// The campaign store's patience with changes that are another character's alone (#2328): on a screen that lets them wait
// (`let`), such a change is not read at once by every device at the table; one read a while later serves all of them
// (storeAskAgain.ts). Which changes may wait is the app's word (src/app/othersChanges.ts); that nothing unexplained
// waits is heardChanges.ts's.
import { HeardChanges, onLineHeard, type MayWait } from './heardChanges.ts';
import type { Slice } from './storeSlice.ts';
import type { Db } from './supabase.ts';

export class Patience {
  readonly heard = new HeardChanges();
  private readonly screens = new Map<string, MayWait>();
  private readonly slices: ReadonlyMap<string, Slice>;
  private readonly readNow: (slice: Slice) => void;
  constructor(slices: ReadonlyMap<string, Slice>, readNow: (slice: Slice) => void) {
    [this.slices, this.readNow] = [slices, readNow];
  }

  /**
   * Lets the screen's reads wait for the changes `mayWait` says may; null: none may, and one that waits is read now: once
   * the parts that close with this one have closed too, so a screen that goes (a sign-out) sends no read.
   */
  let(screen: string, mayWait: MayWait | null): void {
    if (mayWait) return void this.screens.set(screen, mayWait);
    this.screens.delete(screen);
    queueMicrotask(() => {
      const slice = this.slices.get(screen);
      if (slice && slice.askAgain.othersUpTo !== null && !this.screens.has(screen)) this.readNow(slice);
    });
  }

  /** The changes since the slice's answer, up to tick `upTo`, may all wait: they do from now on. */
  waits(slice: Slice, upTo: number): boolean {
    if (!this.othersAlone(slice, upTo)) return false;
    slice.askAgain.waitForOthers(upTo);
    return true;
  }

  /** Hears the lines of the log: a second line of a change that waits may come late, and show that it must not. */
  listen(db: Db, campaignId: string): () => void {
    return onLineHeard(db, campaignId, (line) => {
      this.heard.line(line);
      for (const slice of this.slices.values()) {
        const upTo = slice.askAgain.othersUpTo;
        if (upTo !== null && !this.othersAlone(slice, upTo)) this.readNow(slice);
      }
    });
  }

  /** Nothing of this device's own waits for a read either: no tap shown at once, no failed or unanswered content. */
  private othersAlone(slice: Slice, upTo: number): boolean {
    const mayWait = this.screens.get(slice.screen);
    if (!mayWait || slice.state.status !== 'read' || slice.state.failed || slice.fromCopy || !slice.held.none || !slice.afters.none) return false;
    return this.heard.explained(slice.tick, upTo, (line) => mayWait(line, slice.state.value));
  }
}
