// The glow of an on/off control after its tap (page 92 part 2, 92-6; spec notices-for-the-gm, "Toasts (part 2)"): no
// toast; the control carries the reveal glow (spd-4, `reveal-glow` in parts.css) once, and its words change as built.
// A second tap undoes; the log keeps the change's Undo.
import { useCallback, useEffect, useRef, useState } from 'react';
import { REVEAL_GLOW, REVEAL_GLOW_MS } from './revealGlow.ts';

/**
 * The ids glowing after a tap: `glow(id)` lights one for `REVEAL_GLOW_MS`; `glowClass(className, id)` adds the reveal
 * glow's class while it glows. A second tap on the same id starts its glow again.
 */
export function useTapGlow(): { glow: (id: string) => void; glowClass: (className: string, id: string) => string } {
  const [glowing, setGlowing] = useState<ReadonlyMap<string, number>>(new Map());
  const [timers] = useState(() => new Set<ReturnType<typeof setTimeout>>());
  const shown = useRef(false);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
      for (const timer of timers) clearTimeout(timer);
    };
  }, [timers]);
  const glow = useCallback(
    (id: string) => {
      // A save can answer after its part has gone: nothing is left to glow, and nobody would clear the timer.
      if (!shown.current) return;
      const mark = Date.now() + Math.random();
      setGlowing((had) => new Map([...had, [id, mark]]));
      const timer = setTimeout(() => {
        timers.delete(timer);
        setGlowing((had) => (had.get(id) === mark ? new Map([...had].filter(([key]) => key !== id)) : had));
      }, REVEAL_GLOW_MS);
      timers.add(timer);
    },
    [timers],
  );
  const glowClass = (className: string, id: string) => (glowing.has(id) ? `${className} ${REVEAL_GLOW}` : className);
  return { glow, glowClass };
}
