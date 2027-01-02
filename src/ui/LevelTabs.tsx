// A dungeon's levels as the first row of the GM's map (spec scene-build, SB20; pts-35; 97-G60, 97-G103, 97-H21, 97-H52;
// #1792): the row of choices. Levels that don't fit slide sideways, fade at a cut edge, and open with the level
// shown in the middle. On a phone up to three levels share the line, a long name on two lines; a name that needs a
// third makes them slide too.
import { useLayoutEffect, useRef } from 'react';
import { endGlide, useGlide } from './glide.ts';
import { onFonts, wordWidths } from './wordWidths.ts';
import './ButtonRow.css';
import './LevelTabs.css';

/** The most levels that share a phone's line. */
const SHARE_MOST = 3;
/** A faded edge's width (LevelTabs.css, `--tap`). */
const FADE = 44;

/** Whether each name stands whole on two lines at most. */
const fitsWrapped = (el: HTMLElement) =>
  el.scrollWidth <= el.clientWidth + 1 &&
  [...el.children].every((tab) => {
    const line = parseFloat(getComputedStyle(tab).lineHeight);
    const words = document.createRange();
    words.selectNodeContents(tab);
    return tab.scrollWidth <= tab.clientWidth + 1 && !(words.getBoundingClientRect?.().height > line * 2.5);
  });

export function LevelTabs({ levels, onLevel }: { levels: readonly { name: string; current: boolean }[]; onLevel: (index: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const names = levels.map((l) => l.name).join('\n');
  const current = levels.findIndex((l) => l.current);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // The look follows what is measured, so it is set on the element and not kept in state.
    const fade = () => {
      el.toggleAttribute('data-cut-start', el.scrollLeft > 1);
      el.toggleAttribute('data-cut-end', el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    };
    const place = () => {
      endGlide(el);
      el.toggleAttribute('data-share', levels.length <= SHARE_MOST);
      el.toggleAttribute('data-measure', true);
      if (levels.length <= SHARE_MOST && !fitsWrapped(el)) el.removeAttribute('data-share');
      el.removeAttribute('data-measure');
      const tab = el.children[current] as HTMLElement | undefined;
      // In the middle; a name too long to stand whole there starts clear of the faded edge.
      if (tab) el.scrollLeft = tab.offsetLeft - Math.max(FADE, (el.clientWidth - tab.offsetWidth) / 2);
      fade();
    };
    place();
    let words = wordWidths(el.children);
    let width = el.clientWidth;
    const size =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (el.clientWidth === width) return;
            width = el.clientWidth;
            place();
          })
        : null;
    size?.observe(el);
    // A webfont that came in later: only words of another width are placed again, or each pick would end its own glide.
    const fontsDone = onFonts(() => {
      const now = wordWidths(el.children);
      if (now === words) return;
      words = now;
      place();
    });
    el.addEventListener('scroll', fade, { passive: true });
    return () => {
      fontsDone();
      size?.disconnect();
      el.removeEventListener('scroll', fade);
    };
  }, [names, current, levels.length]);
  // After the row is placed: the glide is read from where the levels then stand.
  useGlide(ref, current);
  return (
    <div ref={ref} className="button-row button-row--choice level-tabs" data-picked={current < 0 ? undefined : ''} role="group" aria-label="Levels">
      {levels.map((level, i) => (
        <button key={`${i}:${level.name}`} type="button" aria-pressed={level.current} onClick={() => onLevel(i)}>
          {/* The words hold the width of their bold face (ButtonRow.css), so a pick moves no level. */}
          <span className="button-row__words" data-words={level.name}>
            {level.name}
          </span>
        </button>
      ))}
    </div>
  );
}
