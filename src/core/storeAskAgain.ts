// The one wait of a slice of the campaign store before it reads by itself (src/core/campaignStore.ts keeps one of these
// for each slice). Any other read of the slice ends the wait. It waits for one of two things:
//   - After a read that got no answer (#2317): the database stops a read at its limit of 8 s when many devices ask at
//     once, and without this the screen kept its old content until the next change or a tap on Try again.
//   - After changes that are another character's alone (#2328): one read, a while later, for all of them.

/**
 * How long after each no answer in a row the read is sent again (ms), before the random part. After the last one it
 * waits for the next change.
 */
export const ASK_AGAIN_AFTER: readonly number[] = [1000, 3000, 8000];

/** The shortest wait for another character's changes, and the most that chance adds to it (ms): 20 to 40 s. */
export const OTHERS_WAIT = 20_000;

/** Each wait is this share of itself, at random, so devices whose reads failed together do not all come back together. */
const spread = () => 0.5 + Math.random();

/** Nobody looks, or nothing can be sent: the return reads at once instead (comingBack.ts). */
const away = () => (typeof document !== 'undefined' && document.visibilityState === 'hidden') || (typeof navigator !== 'undefined' && navigator.onLine === false);

export class AskAgain {
  /** The newest tick of the other characters' changes that wait; null: none waits. */
  othersUpTo: number | null = null;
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
    this.askAfter(wait * spread());
  }

  /** Another character's changes, up to tick `upTo`, wait from the first of them: more of them do not move the wait. */
  waitForOthers(upTo: number): void {
    if (this.othersUpTo === null) this.askAfter(OTHERS_WAIT * (1 + Math.random()));
    this.othersUpTo = Math.max(this.othersUpTo ?? upTo, upTo);
  }

  /** An answer of tick `tick` came with no read of its own (storeFirst.ts): changes newer than it go on waiting. */
  answeredAt(tick: number): void {
    if (this.othersUpTo === null || this.othersUpTo <= tick) this.startAnew();
  }

  /** Forgets a waiting read, and starts from the first wait next time. */
  startAnew(): void {
    clearTimeout(this.timer);
    this.othersUpTo = null;
    this.step = 0;
  }

  private askAfter(wait: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.othersUpTo = null;
      if (!away()) this.ask();
    }, wait);
  }
}
