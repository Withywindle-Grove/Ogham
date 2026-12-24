// This device's own put-aways and their Undo, on the Scene's notices and pictures and on the Quest sheet's hooks (#1689,
// #1673, #1691): what a tap changes shows at once and holds until a read begun after the last tap answers, so a read already on its way never brings a tile back.
import { useCallback, useRef, useState } from 'react';
import { useToast } from '../ui/ToastHost.tsx';

export interface OwnTaps {
  /** What this device's own taps say, by key, over what was read. */
  tapped: ReadonlyMap<string, boolean>;
  /** Goes up after each tap is answered: a read names it, to read again. */
  again: number;
  /** Called as a read begins; what it gives back is called when that read answers. */
  reading: () => () => void;
  /** Shows `away` at once, sends it, and puts it back if it was refused or got no answer. True once done. */
  tap: (key: string, away: boolean, send: () => Promise<string | null>) => Promise<boolean>;
}

export function useOwnTaps(): OwnTaps {
  const show = useToast();
  const [tapped, setTapped] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [again, setAgain] = useState(0);
  const taps = useRef({ begun: 0, waiting: 0 });

  const reading = useCallback(() => {
    const begun = taps.current.begun;
    const settled = taps.current.waiting === 0;
    return () => {
      if (settled && begun === taps.current.begun) setTapped(new Map());
    };
  }, []);

  const tap = useCallback(async (key: string, away: boolean, send: () => Promise<string | null>) => {
    taps.current.begun += 1;
    taps.current.waiting += 1;
    setTapped((now) => new Map(now).set(key, away));
    const refused = await send();
    taps.current.waiting -= 1;
    if (refused !== null) {
      setTapped((now) => new Map(now).set(key, !away));
      show({ text: refused, error: true });
    }
    setAgain((n) => n + 1);
    return refused === null;
  }, [show]);

  return { tapped, again, reading, tap };
}
