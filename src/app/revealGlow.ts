// The reveal glow (spd-4; spec ST5; page 90, approved 2026-12-12; docs/06 Components "Reveal glow"): the one shared
// way a reveal arrives on a player's device. A part that first reaches the device while its screen shows carries the
// `reveal-glow` class (parts.css): the Selected fill and ring fade to the part's own look over `--reveal-glow`, once;
// under reduced motion they hold for `--reveal-glow-still`, then go at once. No toast; the content is drawn in the same
// frame, so the glow never delays it.
//   - A part present when the screen opened does not glow: the first list read (not null) is the screen's own.
//   - Each id glows once while the screen is open: an id taken away and shown again does not glow again.
//   - The GM's screen never glows: inside his view as a player (`usePlayerView`) nothing does, and a part the GM also
//     draws passes `null` for him.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePlayerView } from './playerView.ts';

/** The class a glowing part carries (parts.css, `.reveal-glow`). */
export const REVEAL_GLOW = 'reveal-glow';
/** How long a part carries the class: the longer of the two looks (`--reveal-glow-still`, 1 s, in tokens.css). */
export const REVEAL_GLOW_MS = 1000;

const NONE: ReadonlySet<string> = new Set();

/**
 * The ids, among `ids`, that glow now: those first seen after the screen's first read, for `REVEAL_GLOW_MS`. `ids`:
 * the reveals the part draws, or null while they are still being read (and for the GM). `scope`: what the ids belong
 * to (a campaign); a new scope is a new first read, so nothing glows on a switch.
 */
export function useRevealGlow(ids: readonly string[] | null, scope = ''): ReadonlySet<string> {
  const inView = usePlayerView() !== null;
  const seen = useRef<{ scope: string; ids: Set<string> } | null>(null);
  const [timers] = useState(() => new Set<ReturnType<typeof setTimeout>>());
  const [glowing, setGlowing] = useState<ReadonlySet<string>>(NONE);
  const key = ids === null || inView ? null : JSON.stringify(ids);

  // Before the paint, so the glow starts in the frame the reveal lands.
  useLayoutEffect(() => {
    if (key === null) return;
    const now = JSON.parse(key) as string[];
    const was = seen.current;
    if (!was || was.scope !== scope) {
      seen.current = { scope, ids: new Set(now) };
      setGlowing(NONE);
      return;
    }
    const added = now.filter((id) => !was.ids.has(id));
    if (added.length === 0) return;
    for (const id of added) was.ids.add(id);
    setGlowing((had) => new Set([...had, ...added]));
    const timer = setTimeout(() => {
      timers.delete(timer);
      setGlowing((had) => new Set([...had].filter((id) => !added.includes(id))));
    }, REVEAL_GLOW_MS);
    timers.add(timer);
  }, [key, scope, timers]);

  useEffect(
    () => () => {
      for (const timer of timers) clearTimeout(timer);
    },
    [timers],
  );

  return inView ? NONE : glowing;
}

/** A part's class with the glow added when it glows. Pure. */
export const withRevealGlow = (className: string, glows: boolean): string => (glows ? `${className} ${REVEAL_GLOW}` : className);
