// The second that a read of a screen of the campaign store may take before the screen says it is catching up (pst-3,
// P8), and who is told of it. A signal of its own, beside the snapshot, so the screens' slices stay the same object while
// they wait. src/core/campaignStore.ts keeps one of these for all its slices (moved from there for cs-10, #2318).
import type { Slice } from './storeSlice.ts';

/** How long a read with last content on screen is out before the screen says it is catching up (ms; pst-3, ⚑ 12). */
export const CATCHING_UP_AFTER = 1000;

export class CatchingUp {
  /** Told when a screen starts or stops catching up, or a read of it gets no answer, by screen (watching shows nothing). */
  private readonly watchers = new Map<string, Set<() => void>>();

  watch(screen: string, listener: () => void): () => void {
    const watchers = this.watchers.get(screen) ?? new Set<() => void>();
    this.watchers.set(screen, watchers.add(listener));
    return () => void watchers.delete(listener);
  }

  /** A read just sent: with last content on screen, a second starts counting, unless one already counts. */
  waiting(slice: Slice): void {
    if (slice.state.status !== 'read' || slice.slowTimer !== null || slice.catchingUp) return;
    slice.slowTimer = setTimeout(() => {
      slice.slowTimer = null;
      slice.catchingUp = true;
      this.tell(slice);
    }, CATCHING_UP_AFTER);
  }

  /** No read out any more: the second stops, and a screen that was catching up is not any more. */
  over(slice: Slice): void {
    if (slice.slowTimer !== null) clearTimeout(slice.slowTimer);
    slice.slowTimer = null;
    if (!slice.catchingUp) return;
    slice.catchingUp = false;
    this.tell(slice);
  }

  tell(slice: Slice): void {
    for (const watcher of [...(this.watchers.get(slice.screen) ?? [])]) watcher();
  }
}
