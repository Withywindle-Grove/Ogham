// A pinned skill's name and its check, side by side (Francis, 29 Dec 2026: "use A, except where text would go to two
// lines, then use B"; #2532). A is the whole roll, "6+ on [die] 1d6"; B its short form, "[die] 6+". A target that holds only
// at times ("5+ when foraging") stands under the number, or on a line of its own where it would make the name wrap.
// Copies that nobody sees or hears are what is measured, never what is shown, so A and B never flip each other; the
// measure runs before the first paint, and again when the tile or the text size changes. While the book's font is still
// on its way the words are another width, so the roll waits for it unseen, a second at most: a tile never jumps from A to
// B as the page loads.
import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { CheckFigure } from '../../ui/CheckFigure.tsx';
import type { PinnedTile } from './pinnedAtRight.ts';

type Check = NonNullable<PinnedTile['check']>;

/** "5+ when foraging", one line for each target that holds only at times. */
export const atTimesWords = (check: Check) => (check.atTimes ?? []).map((t) => `${t.shown} when ${t.when}`);

interface Fit {
  /** B in place of A. */
  short: boolean;
  /** The lines for a situation under both the name and the roll, not under the number. */
  under: boolean;
  /** The name on a line of its own over the roll: a word of it is too long to stand beside even B. */
  over: boolean;
}

/** How a tile sets its parts, from their widths; `word` is the name's longest word. */
export function pinnedFit({ room, gap, name, word, whole, short, atTimes }: { room: number; gap: number; name: number; word: number; whole: number; short: number; atTimes: number }): Fit {
  // A pixel to spare: browsers round a cell and its words apart.
  const beside = (width: number, of = name) => of + gap + width + 1 <= room;
  const useShort = !beside(whole);
  const over = useShort && !beside(short, word);
  return { short: useShort, under: atTimes > 0 && (over || !beside(Math.max(useShort ? short : whole, atTimes))), over };
}

const FONT_WAIT_MS = 1000;

/** The fonts of what is measured, once in; null when they are already, or the browser can't say. */
function fontsOf(box: HTMLElement): Promise<unknown> | null {
  const { fonts } = document;
  if (!fonts) return null;
  // With the words themselves: letters such as "ő" come from a file of their own. (A font too odd to name is left out.)
  const words = box.textContent;
  const missing = [...new Set([...box.querySelectorAll('*')].map((el) => getComputedStyle(el).font))].filter((font) => font !== '' && !fonts.check(font, words));
  if (missing.length === 0) return null;
  return Promise.race([Promise.allSettled(missing.map((font) => fonts.load(font, words))), new Promise((done) => setTimeout(done, FONT_WAIT_MS))]);
}

export function PinnedCheck({ name, check }: { name: string; check: Check }) {
  const ruler = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState<Fit>({ short: false, under: false, over: false });
  const [waits, setWaits] = useState(false);
  const lines = atTimesWords(check);
  const words = lines.join('\n');
  useLayoutEffect(() => {
    const box = ruler.current;
    if (!box) return;
    const parts = [...box.children];
    const measure = () => {
      const room = box.getBoundingClientRect().width;
      // A page not shown has no width: it is measured when it is.
      if (room === 0) return;
      const [nameWidth = 0, word = 0, whole = 0, short = 0, ...others] = parts.map((part) => part.getBoundingClientRect().width);
      const next = pinnedFit({ room, gap: parseFloat(getComputedStyle(box).columnGap) || 0, name: nameWidth, word, whole, short, atTimes: Math.max(0, ...others) });
      setFit((was) => (was.short === next.short && was.under === next.under && was.over === next.over ? was : next));
    };
    let open = true;
    measure();
    const fonts = fontsOf(box);
    setWaits(fonts !== null);
    void fonts?.then(() => {
      if (!open) return;
      measure();
      setWaits(false);
    });
    // In the frame that changed the size, so the old form is never painted at the new one.
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => flushSync(measure));
    for (const part of [box, ...parts]) watch?.observe(part);
    return () => {
      open = false;
      watch?.disconnect();
    };
  }, [name, check.shown, check.chance?.sides, words]);
  return (
    <>
      <span ref={ruler} className="pinned-check__ruler" aria-hidden="true">
        <span>{name}</span>
        <span className="pinned-check__word">{name}</span>
        <span className="pinned-check__figure">
          <CheckFigure shown={check.shown} chance={check.chance} />
        </span>
        <span className="pinned-check__figure">
          <CheckFigure shown={check.shown} chance={check.chance} short />
        </span>
        {lines.map((line) => (
          <span key={line} className="pinned-check__at-times">
            {line}
          </span>
        ))}
      </span>
      <span className={fit.over ? 'pinned-check__name pinned-check__name--over' : lines.length > 0 && !fit.under ? 'pinned-check__name pinned-check__name--tall' : 'pinned-check__name'}>{name}</span>
      <span className={waits ? 'pinned-check__figure pinned-check__figure--waits' : 'pinned-check__figure'}>
        <CheckFigure shown={check.shown} chance={check.chance} short={fit.short} />
      </span>
      {lines.length > 0 && (
        <span className={fit.under ? 'pinned-check__at-times pinned-check__at-times--under' : 'pinned-check__at-times'}>
          {lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
      )}
    </>
  );
}
