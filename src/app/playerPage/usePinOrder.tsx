// The player's own order of the pins of one kind at the left (#1835; euf-4; pg28-7): hold to move, and Move up and Move
// down at the foot of a pinned thing's pop-up. A move shows at once; one that did not save goes back and says why.
import { useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import type { MyCharacter } from '../../core/myCharacters.ts';
import type { Db } from '../../core/supabase.ts';
import { movePin } from '../../modules/characters/pins.ts';
import type { CharacterPlay, Pin } from '../../modules/characters/playState.ts';
import { moved } from '../../ui/SortableList.tsx';
import { useToast } from '../../ui/ToastHost.tsx';
import { registry } from '../services.ts';
import { PinMoves } from '../player/PlayerTraits.tsx';

export function usePinOrder({ db, user, character, play, onChanged, shown }: { db: Db; user: CurrentUser; character: MyCharacter; play: Pick<CharacterPlay, 'pins'>; onChanged: () => void; shown: readonly Pin[] }) {
  const toast = useToast();
  const stored = play.pins.map((p) => `${p.kind}:${p.key}`).join('|');
  const [moving, setMoving] = useState<{ order: Pin[]; from: string } | null>(null);
  // The stored order arrived: it takes over from the move shown at once.
  if (moving && moving.from !== stored) setMoving(null);
  const order = moving && moving.from === stored ? moving.order : [...shown];

  async function move(from: number, to: number) {
    const pin = order[from];
    const beside = order[to];
    if (!pin || !beside || from === to) return;
    setMoving({ order: moved(order, from, to), from: stored });
    // The place in the stored list of the one it lands beside, so the pins between that are not shown keep theirs.
    const at = play.pins.findIndex((p) => p.kind === beside.kind && p.key === beside.key);
    const result = await runCommand(registry, db, user, movePin, { character, kind: pin.kind, key: pin.key, at });
    if (!result.ok) {
      setMoving(null);
      return toast({ text: result.message, error: true });
    }
    onChanged();
  }

  /** Move up and Move down for one pin, named for it; nothing when it is the only one. */
  const moves = (key: string, name: string): ReactNode => {
    const own = order.findIndex((p) => p.key === key);
    // By its place, not its name: two spells may share a name.
    return own < 0 ? null : <PinMoves name={name} live={order.map((p, i) => (i === own ? name : `${i}:${p.key}`))} onMove={(from, to) => void move(from, to)} />;
  };
  return { order, move: (from: number, to: number) => void move(from, to), moves };
}
