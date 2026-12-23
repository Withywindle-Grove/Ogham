// A dungeon's levels as the first row of the GM's map (spec scene-build, SB20; pts-35; 97-G60, 97-G103, 97-H21, 97-H52;
// #1792): the button group's tabs. Levels that don't fit slide sideways, fade at a cut edge, and open with the level
// shown in the middle. On a phone up to three levels share the line, a long name on two lines; a name that needs a
// third makes them slide too.
import { useLayoutEffect, useRef } from 'react';
import './ButtonGroup.css';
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
      el.toggleAttribute('data-share', levels.length <= SHARE_MOST);
      if (levels.length <= SHARE_MOST && !fitsWrapped(el)) el.removeAttribute('data-share');
      const tab = el.children[current] as HTMLElement | undefined;
      // In the middle; a name too long to stand whole there starts clear of the faded edge.
      if (tab) el.scrollLeft = tab.offsetLeft - Math.max(FADE, (el.clientWidth - tab.offsetWidth) / 2);
      fade();
    };
    place();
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
    let open = true;
    void document.fonts?.ready.then(() => open && place());
    el.addEventListener('scroll', fade, { passive: true });
    return () => {
      open = false;
      size?.disconnect();
      el.removeEventListener('scroll', fade);
    };
  }, [names, current, levels.length]);
  return (
    <div ref={ref} className="button-group button-group--track button-group--tabs level-tabs" role="group" aria-label="Levels">
      {levels.map((level, i) => (
        <button key={`${i}:${level.name}`} type="button" className="button-secondary" aria-pressed={level.current} onClick={() => onLevel(i)}>
          {level.name}
        </button>
      ))}
    </div>
  );
}
