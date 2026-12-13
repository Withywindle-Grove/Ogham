// The GM's encounter card that fades when a tap on it went back (ST4, #1237; docs/specs/speed-table.md, ST4; pst-8;
// page 71's states, approved 2026-12-06), as each value shown at once does (`ValueReturn`, `useTapState`).
import type { ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import type { EncounterCard } from '../modules/expedition/encounterPlay.ts';
import { ValueReturn } from '../ui/parts.tsx';
import { useTapState } from './tapShown.tsx';
import './EncounterCard.css';

/** The GM's campaign's queue, and the values each card shows, by the keys its taps name them by. */
export interface CardTaps {
  db: Db;
  campaignId: string;
  keys: (card: EncounterCard) => readonly string[];
}

/**
 * `children` (the card) as one block that fades when a tap on `card`'s values went back. No `taps` (the gallery, a
 * player's view): the card as it is, with no block around it, so its parent's rules still reach it.
 */
export function CardReturn({ taps, card, children }: { taps: CardTaps | undefined; card: EncounterCard; children: ReactNode }) {
  const { returnedAt } = useTapState(taps?.db ?? null, taps?.campaignId ?? '', taps ? taps.keys(card) : []);
  if (!taps) return children;
  return (
    <ValueReturn at={returnedAt} className="waiting-encounter__return">
      {children}
    </ValueReturn>
  );
}
