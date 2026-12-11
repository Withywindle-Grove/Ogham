// The player's Last share-out (the level-up loop, LU13, #1090; ruling lu-37; page 86, frames 86-C1 to C4, P2 and P3,
// approved 2026-12-11): the character's last share-out record not undone, read on its own, again only when a log line
// about party XP comes (`usePartyXpVersion`: a share-out, or its Undo) or on Try again, so a tap on the Player tab adds no
// read; with where-from's rows (`whereFromOf`, LU5) from the record as kept.
import { useEffect, useMemo, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { loadLastShare, type XpShare } from '../modules/characters/partyXp.ts';
import { whereFromOf, type WhereFrom } from '../modules/characters/split.ts';
import { xpSourcesOf } from '../modules/library/levelUpRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';

/** The Last share-out row and the where-from it opens. */
export interface LastShare {
  /** The character's name, for where-from's title ("Wren’s 77 XP"). */
  name: string;
  given: number;
  /** The day and place it was given out ("Day 14, in Brindle"); null on a record that kept none. */
  when: string | null;
  read: WhereFrom;
}

/** A record as the row reads it: its where-from by the setting's source names (a source no pack names by its id). */
export function lastShareOf(share: XpShare, name: string, setting: CampaignSetting | null): LastShare {
  const names = new Map(xpSourcesOf(setting?.rulesSets ?? []).map((s) => [s.id, s.name]));
  const when = typeof share.parts.when === 'string' && share.parts.when.trim() ? share.parts.when.trim() : null;
  return { name, given: share.given, when, read: whereFromOf({ given: share.given, parts: share.parts }, (id) => names.get(id) ?? id) };
}

/**
 * The Last share-out, or null: before the first share-out, until read, or when the read failed (no row, never an
 * error on the Player tab). `actorId` null: not read (the Player tab is not showing).
 */
export function useLastShare(db: Db, actorId: string | null, name: string, setting: CampaignSetting | null, { xpVersion, readAgain }: { xpVersion: number; readAgain: number }): LastShare | null {
  const [share, setShare] = useState<XpShare | null>(null);
  useEffect(() => {
    if (!actorId) return;
    let current = true;
    void loadLastShare(db, actorId).then(
      // A failed read keeps the last one read: the row never flickers away on a blip.
      (read) => current && read !== 'unread' && setShare(read),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [db, actorId, xpVersion, readAgain]);
  return useMemo(() => (share && share.actorId === actorId ? lastShareOf(share, name, setting) : null), [share, actorId, name, setting]);
}
