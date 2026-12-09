// Bonus hit points on the screen (pp-33, ticket #637; page 66 of december, approved 2026-12-06): what a character holds
// now, with an end on the campaign clock applied at the read (pp-32: nobody sees them after it), and how a trait's
// grant ends when taken (a rest, a time on the clock, or neither).
import { useEffect, useState } from 'react';
import type { KeptBonusHp } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { durationWords } from '../modules/characters/countsLine.ts';
import { bonusHpNow, type BonusHp, type BonusHpEnd } from '../modules/characters/hp.ts';
import { toSeconds, type TimeUnits } from '../modules/expedition/clock.ts';
import { loadClockNow } from '../modules/expedition/lightPlay.ts';

/**
 * Bonus hit points held, marked `unread` while they have an end on the clock and the clock is not known; with an end on
 * the clock and the clock known, `left`, the seconds to it (#715: the band says the time left).
 */
export type HeldBonusHp = BonusHp & { unread?: true; left?: number };

/**
 * The bonus hit points a character holds now, or null with none. `clockNow`, when the screen already keeps the clock
 * (the Player screen's status book, read again as the clock moves), is used as it changes. Without it the clock is read
 * here, only when they have an end on it (most end at a rest, which the database applies), and again each time the
 * character is read again. Until it is read (or when the read fails) they show as kept but marked `unread`: the HP box
 * draws them and takes nothing from them, since they may have ended (review of #651, finding 1).
 */
export function useBonusHpHeld(db: Db, campaignId: string, kept: KeptBonusHp | undefined, clockNow?: number | null): HeldBonusHp | null {
  const endsAt = kept?.bonus_hp_ends_at ?? null;
  const given = clockNow !== undefined;
  const [clock, setClock] = useState<{ endsAt: number; now: number } | null>(null);
  useEffect(() => {
    if (endsAt === null || given) return;
    let current = true;
    void loadClockNow(db, campaignId).then((now) => current && now !== null && setClock({ endsAt, now }));
    return () => {
      current = false;
    };
  }, [db, campaignId, endsAt, given, kept]);
  if (!kept) return null;
  return heldAt(kept, given ? clockNow : endsAt !== null && clock?.endsAt === endsAt ? clock.now : null);
}

/** The bonus held at a clock reading (null: not known), marked `unread` when it has an end on the clock not read. */
export function heldAt(kept: KeptBonusHp, now: number | null): HeldBonusHp | null {
  const held = bonusHpNow(kept, now);
  if (!held || held.endsAt === null) return held;
  return now === null ? { ...held, unread: true } : { ...held, left: held.endsAt - now };
}

/**
 * How a trait's grant ends (pp-28, "How they end"), from its `duration` as written: a rest's length ends at the rest; a
 * length on the clock ("1 turn", "6 turns") ends that long after the clock now; none, or a length the app can't read
 * ("until dawn"), has no end it can keep (⚑ in #637's pull request text).
 */
export function bonusEndOf(duration: string, units: TimeUnits | null, now: number | null): BonusHpEnd {
  const words = duration.trim();
  if (!words) return null;
  // A rest's length as the Counts line reads it ("until rest", "rest", "until the next rest").
  if (durationWords(words) === 'until you rest') return 'rest';
  const length = /^(\d+)\s+([a-z]+)$/i.exec(words);
  if (!length || !units || now === null) return null;
  const seconds = toSeconds({ value: Number(length[1]), unit: length[2]! }, units);
  return seconds && seconds > 0 ? { atClock: now + seconds } : null;
}

/** Whether a duration is a length on the clock as the app reads one ("6 turns"), which needs the clock to give its end. */
export const lengthOnClock = (duration: string): boolean => /^(\d+)\s+([a-z]+)$/i.test(duration.trim());

/** Whether a duration is a rest's length (no clock is needed to keep it). */
export const endsAtRest = (duration: string): boolean => bonusEndOf(duration, null, null) === 'rest';
