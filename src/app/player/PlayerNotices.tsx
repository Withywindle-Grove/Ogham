import { useCallback, useEffect, useState } from 'react';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { urgentItems, type UrgentItem } from '../../core/urgent.ts';
import type { NoLightView } from '../Darkness.tsx';
import { useAppUpdateNotice } from '../AppUpdate.tsx';
import { usePlayerView } from '../playerView.ts';
import { useWeatherNotice, type HeldRoll } from '../WeatherCard.tsx';
import { LEVEL_NOTICE_KEY, PATRON_NOTICE_KEY, NoticesSheet, type Notice } from './NoticesSheet.tsx';
import './PlayerNotices.css';

/** The menu row's words: the count in words, never a badge; past 99, "99+ notices". */
export function noticesWords(count: number): string {
  if (count === 0) return 'No notices';
  if (count === 1) return '1 notice';
  return count > 99 ? '99+ notices' : `${count} notices`;
}

/**
 * The order in the sheet (frame M1e): what asks for an act first, then the rest in the order given (the screen's, then
 * the sheet's oldest first, then the app's other sources). Stable: notices of one kind keep their order.
 */
export function orderNotices(notices: readonly Notice[]): Notice[] {
  return [...notices.filter((n) => n.act), ...notices.filter((n) => !n.act)];
}

/** "No light" as a notice (frame M1d): its one-tap light the sheet's one accent; with nothing to light, the words alone. */
export function noLightNotice(view: NoLightView): Notice {
  const { option, words } = view;
  return option && words
    ? {
        key: 'no-light',
        sign: 'warning',
        act: true,
        title: 'No light',
        // The box's one tap (fx2-9): the same light, with its toast and Undo as built (useCharacterLight's lightIt).
        ...(view.quick ? { quick: { ...view.quick, run: view.lightIt } } : {}),
        action: (
          <button type="button" className="button-primary" onClick={view.lightIt}>
            {words}
          </button>
        ),
      }
    : { key: 'no-light', sign: 'warning', title: 'No light', body: 'Nothing to light in your pack.' };
}

/** The app's other urgent sources (core/urgent.ts: a status ending, "Ready to level", once built), as notices. */
function useUrgentNotices(characterId: string, campaignId: string): Notice[] {
  const [items, setItems] = useState<(UrgentItem & { sourceId: string })[]>([]);
  const load = useCallback(() => urgentItems({ characterId, campaignId }), [characterId, campaignId]);
  useEffect(() => {
    let current = true;
    void load().then((found) => current && setItems(found));
    return () => {
      current = false;
    };
  }, [load]);
  return items.map((item) => ({
    key: `urgent-${item.sourceId}:${item.key}`,
    title: item.text,
    ...(item.action
      ? {
          action: (
            <button
              type="button"
              className="button-secondary"
              onClick={async () => {
                await item.action!.run();
                setItems(await load());
              }}
            >
              {item.action.label}
            </button>
          ),
        }
      : {}),
  }));
}

/** What is kept above the list (in `PlayerSheetParts`): the open sheet and a half-typed weather roll. */
export type NoticesHeld = {
  open: boolean;
  setOpen: (open: boolean) => void;
  roll: HeldRoll | null;
  setRoll: (roll: HeldRoll) => void;
};

/**
 * The Player tab's notices (tfn-1, tfn-2; ptb-9): their sheet, one at a time (`NoticesSheet`), opened by the banner in the
 * bar, which is the screen's (`held`). `onCount`: told how many there are, so the banner counts them on every tab, and how
 * many besides the level's, which the Scene has as a tile of its own (#1689).
 */
export function PlayerNotices({
  db,
  user,
  notices,
  sheetNotices,
  characterId,
  campaignId,
  held,
  onCount,
}: {
  db: Db;
  user: CurrentUser;
  /** The screen's own ("No light"). */
  notices: readonly Notice[];
  /** The hosted sheet's: its changes, oldest first, then "To finish". */
  sheetNotices: readonly Notice[];
  characterId: string;
  campaignId: string;
  held: NoticesHeld;
  onCount?: ((count: number, besideLevel: number) => void) | undefined;
}) {
  const { setOpen } = held;
  const close = useCallback(() => setOpen(false), [setOpen]);
  // The weather is read here, so only while the Player tab shows (as the urgent strip did).
  const asked = useWeatherNotice(db, user, campaignId, { roll: held.roll, onRoll: held.setRoll }, { playsNow: characterId });
  // The weather due is a roll the GM asks for now: it is the player's "!"'s (notices-for-the-gm); "no season set yet" stays.
  // The GM's view of a player draws no "!", so there the list keeps it, and his roll is his (pg32-3).
  const inView = usePlayerView() !== null;
  const weather = asked && (inView || !asked.act) ? asked : null;
  const urgent = useUrgentNotices(characterId, campaignId);
  // "A new version is ready" with Reload (notices-for-the-gm, table 92-T: no toast); the GM's view of a player leaves it
  // to the GM's own Notices.
  const app = useAppUpdateNotice();
  const all = orderNotices([...notices, ...(weather ? [weather] : []), ...sheetNotices, ...urgent, ...(app && !inView ? [app] : [])]);
  const counted = all.filter((n) => n.key !== PATRON_NOTICE_KEY);
  const besideLevel = counted.filter((n) => n.key !== LEVEL_NOTICE_KEY).length;
  useEffect(() => {
    onCount?.(counted.length, besideLevel);
  }, [onCount, counted.length, besideLevel]);
  // No reset when this goes away: the kept Player tab lets it go on a turned tablet, and the bar keeps the last count
  // until Player opens again (PR 1182 delta review, nit).
  return held.open ? <NoticesSheet notices={all} onClose={close} /> : null;
}
