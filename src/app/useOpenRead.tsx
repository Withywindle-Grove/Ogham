// What a pop-up of a town reads when it opens (docs/specs/town.md; docs/12, cs-38 and cs-55): nothing of it stands in the
// page's own read. It reads again when the log moves, and at `again`. An older answer never replaces a newer one, and a
// later read that got no answer leaves what stands.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLogVersion } from './campaignLog.tsx';

export interface OpenRead<T> {
  /** Null until the first answer. */
  value: T | null;
  /** The first read got no answer: the pop-up says so, with Try again. */
  failed: boolean;
  again: () => void;
}

/** `load` answers null when it couldn't be read. `of` names all that it reads: another `of` starts over. */
export function useOpenRead<T>(of: string, load: () => Promise<T | null>): OpenRead<T> {
  const version = useLogVersion();
  const [tries, setTries] = useState(0);
  const [read, setRead] = useState<{ of: string; value: T | null; failed: boolean }>({ of, value: null, failed: false });
  const newest = useRef(0);
  useEffect(() => {
    const mine = ++newest.current;
    const answer = (value: T | null) => {
      if (mine !== newest.current) return;
      setRead((was) => {
        const stands = was.of === of ? was.value : null;
        return { of, value: value ?? stands, failed: value === null && stands === null };
      });
    };
    void load().then(answer, () => answer(null));
    const counter = newest;
    return () => {
      counter.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `of` names all that `load` reads
  }, [of, version, tries]);
  const again = useCallback(() => {
    setRead((was) => ({ ...was, failed: false }));
    setTries((n) => n + 1);
  }, []);
  const now = read.of === of ? read : null;
  return { value: now?.value ?? null, failed: now?.failed ?? false, again };
}
