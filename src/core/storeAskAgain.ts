// Asking again by itself after a read of the campaign store got no answer (#2317; src/core/campaignStore.ts keeps one of
// these for each slice). The database stops a read at its limit of 8 s when many devices ask at once: without this the
// screen kept its old content until the next change or a tap on Try again.

/**
 * How long after each no answer in a row the read is sent again (ms), before the random part. After the last one it
 * waits for the next change.
 */
export const ASK_AGAIN_AFTER: readonly number[] = [1000, 3000, 8000];

/** Each wait is this share of itself, at random, so devices whose reads failed together do not all come back together. */
const spread = () => 0.5 + Math.random();

/** Nobody looks, or nothing can be sent: the return reads at once instead (comingBack.ts). */
const away = () => (typeof document !== 'undefined' && document.visibilityState === 'hidden') || (typeof navigator !== 'undefined' && navigator.onLine === false);

export class AskAgain {
  private step = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly ask: () => void;
  constructor(ask: () => void) {
    this.ask = ask;
  }

  /** A read got no answer: asks after the next wait, if any is left. `changed`: a change was heard while it was out. */
  noAnswer(changed: boolean): void {
    if (this.step === ASK_AGAIN_AFTER.length && changed) this.step = 0;
    const wait = ASK_AGAIN_AFTER[this.step];
    if (wait === undefined) return;
    this.step += 1;
    this.timer = setTimeout(() => {
      if (!away()) this.ask();
    }, wait * spread());
  }

  /** Forgets a waiting read, and starts from the first wait next time. */
  startAnew(): void {
    clearTimeout(this.timer);
    this.step = 0;
  }
}
