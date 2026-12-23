import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { urgentItems, type UrgentItem } from '../../core/urgent.ts';
import { Icon } from '../../ui/icons.tsx';
import { WarningSign } from '../../ui/parts.tsx';
import type { NoLightView } from '../Darkness.tsx';
import { useAppUpdateNotice } from '../AppUpdate.tsx';
import { usePlayerView } from '../playerView.ts';
import { useWeatherNotice, type HeldRoll } from '../WeatherCard.tsx';
import { LEVEL_NOTICE_KEY, NoticesSheet, type Notice } from './NoticesSheet.tsx';
import './PlayerNotices.css';

/** The box's words (page M1, frame M1c, (A)): the count in words, never a badge; past 99, "99+ notices". */
export function noticesWords(count: number): string {
  if (count === 0) return 'No notices';
  if (count === 1) return '1 notice';
  return count > 99 ? '99+ notices' : `${count} notices`;
}

/**
 * What the box says and does (fx2-9, B4; page 72, frames 72-A1, A3, A3b, P1, approved 2026-12-07), one choice for
 * the box's words, its spoken name and its tap: no notice, "No notices" (a tap opens "Nothing new."); one notice with a
 * one-tap action, the notice and the action, "No light, Light a torch" (a comma where page 72 draws a middle dot: words rule 11 stands over the frames, as ruled for page 65 on 2026-12-05), heard with its count, and a tap runs it; one
 * with none, the notice's own words, and a tap opens the sheet; two or more, the count, and a tap opens the sheet.
 */
export type NoticesBox =
  | { kind: 'none'; words: string; heard: string }
  | { kind: 'do'; words: string; action: string; heard: string; run: () => void }
  | { kind: 'say'; words: string; heard: string }
  | { kind: 'count'; words: string; heard: string };

export function noticesBoxOf(notices: readonly Notice[]): NoticesBox {
  if (notices.length === 0) return { kind: 'none', words: noticesWords(0), heard: 'No notices, nothing new' };
  if (notices.length > 1) {
    const words = noticesWords(notices.length);
    return { kind: 'count', words, heard: `${words}, open them` };
  }
  const one = notices[0]!;
  const words = typeof one.title === 'string' ? one.title : (one.said ?? noticesWords(1));
  // The notice and its action, "No light, Light a torch": a notice's own full stop goes (review: "ready.. Reload").
  if (one.quick) {
    const bare = words.replace(/\.$/, '');
    return { kind: 'do', words: bare, action: one.quick.words, heard: `${bare}. ${one.quick.heard}`, run: one.quick.run };
  }
  return { kind: 'say', words, heard: `${words}, open it` };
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

/**
 * What the box keeps above itself (in `PlayerSheetParts`): turning a tablet moves the box's place, which draws the box
 * afresh, so an open sheet and a half-typed weather roll are held where the move doesn't reach.
 */
export type NoticesHeld = {
  open: boolean;
  setOpen: (open: boolean) => void;
  roll: HeldRoll | null;
  setRoll: (roll: HeldRoll) => void;
};

/**
 * Where the notices show on a tablet and a PC (the Menu bar, mpd-3, mpd-8): `strip`, the place in the head for each
 * notice with a one-tap action; `onCount`, told how many notices there are, so the screen's own Notices in the bar
 * counts them on every tab (0 once the list is no longer drawn), and how many besides the level's, which the Scene has as
 * a tile of its own (#1689). The bar's Notices is the screen's, never drawn here:
 * this list sits in the Player tab, which keeps its last draw while hidden (SB-5), and a button drawn here would freeze.
 */
export type NoticesInBar = { strip: HTMLElement | null; onCount: (count: number, besideLevel: number) => void };

/**
 * A notice with a one-tap action, in the head on a tablet and a PC (mpd-8): its sign and words in the warning colour,
 * then its action in ink ("No light, Light a torch"); one tap runs it, with its toast and Undo as built. It wraps, never
 * cut; its spoken name gives the count ("No light. Light a torch, 3 left").
 */
export function NoticeStrip({ notice }: { notice: Notice & { quick: NonNullable<Notice['quick']> } }) {
  // A notice's own full stop goes before its action (review: "ready.. Reload").
  const words = (typeof notice.title === 'string' ? notice.title : (notice.said ?? '')).replace(/\.$/, '');
  return (
    <button type="button" className="notice-strip" aria-label={`${words}. ${notice.quick.heard}`} onClick={notice.quick.run}>
      <span className="notice-strip__sign" aria-hidden="true">
        {notice.sign === 'warning' ? <WarningSign size={20} /> : <Icon name="info" size={20} />}
      </span>
      <span className="notice-strip__words" aria-hidden="true">
        <span className="notice-strip__notice">{words}</span>, {notice.quick.words}
      </span>
    </button>
  );
}

/** The notices with a one-tap action, for the head's strip (mpd-8). */
export const quickNotices = (notices: readonly Notice[]) => notices.filter((n): n is Notice & { quick: NonNullable<Notice['quick']> } => n.quick !== undefined);

/**
 * The Player tab's notices box (row C1, tfn-1, tfn-2; page M1, frames M1a to M1e, approved 2026-11-19): the herald's
 * trumpet and the count in words. With nothing it stays in place, quiet; with something the trumpet sits on a glowing
 * patch, the edge turns heavy and the words bold, so the glow is never the only sign; the glow is still. A tap opens
 * the notices one at a time (`NoticesSheet`); with none the sheet says "Nothing new." (never a dead button). `low`: the
 * phone's shorter box under the head's line (frame M1c). `held`: the open sheet and the typed roll, kept above (without
 * it, kept here).
 */
export function PlayerNotices({
  db,
  user,
  notices,
  sheetNotices,
  characterId,
  campaignId,
  low = false,
  held,
  bar,
}: {
  db: Db;
  user: CurrentUser;
  /** The screen's own ("No light"). */
  notices: readonly Notice[];
  /** The hosted sheet's: its changes, oldest first, then "To finish". */
  sheetNotices: readonly Notice[];
  characterId: string;
  campaignId: string;
  low?: boolean;
  held?: NoticesHeld;
  /** A tablet and a PC (mpd-3, mpd-8): no box; Notices in the bar and the one-tap strip in the head instead. */
  bar?: NoticesInBar;
}) {
  const [ownOpen, setOwnOpen] = useState(false);
  const open = held ? held.open : ownOpen;
  const setOpen = held ? held.setOpen : setOwnOpen;
  const close = useCallback(() => setOpen(false), [setOpen]);
  // The weather is read here, so only while the Player tab shows (as the urgent strip did).
  const asked = useWeatherNotice(db, user, campaignId, held && { roll: held.roll, onRoll: held.setRoll });
  // The weather due is a roll the GM asks for now: it is the player's "!"'s (notices-for-the-gm); "no season set yet" stays.
  // The GM's view of a player draws no "!", so there the box keeps it, and his roll is his (pg32-3).
  const inView = usePlayerView() !== null;
  const weather = asked && (inView || !asked.act) ? asked : null;
  const urgent = useUrgentNotices(characterId, campaignId);
  // "A new version is ready" with Reload (notices-for-the-gm, table 92-T: no toast); the GM's view of a player leaves it
  // to the GM's own Notices.
  const app = useAppUpdateNotice();
  const all = orderNotices([...notices, ...(weather ? [weather] : []), ...sheetNotices, ...urgent, ...(app && !inView ? [app] : [])]);
  const box = noticesBoxOf(all);
  const onCount = bar?.onCount;
  const besideLevel = all.filter((n) => n.key !== LEVEL_NOTICE_KEY).length;
  useEffect(() => {
    onCount?.(all.length, besideLevel);
  }, [onCount, all.length, besideLevel]);
  // No reset when this goes away: the kept Player tab lets it go on a turned tablet, and the bar keeps the last count
  // until Player opens again (PR 1182 delta review, nit).
  if (bar) {
    return (
      <>
        {bar.strip &&
          createPortal(
            quickNotices(all).map((n) => <NoticeStrip key={n.key} notice={n} />),
            bar.strip,
          )}
        {open && <NoticesSheet notices={all} onClose={close} />}
      </>
    );
  }
  // The box keeps its place and its height whatever it says (B15): nothing under it moves when a notice comes or goes.
  return (
    <>
      <button
        type="button"
        className={`notices-box${all.length > 0 ? ' notices-box--lit' : ''}${low ? ' notices-box--low' : ''}`}
        aria-label={box.heard}
        {...(box.kind === 'do' ? {} : { 'aria-haspopup': 'dialog' as const })}
        onClick={box.kind === 'do' ? box.run : () => setOpen(true)}
      >
        <span className="notices-box__patch" aria-hidden="true">
          <Icon name="trumpet-flag" size={low ? 24 : 28} />
        </span>
        <span className={`notices-box__words${box.kind === 'do' ? ' notices-box__words--warning' : ''}`}>{box.words}</span>
        {box.kind === 'do' && (
          <span className="notices-box__action">
            <span className="notices-box__sep">, </span>
            {box.action}
          </span>
        )}
      </button>
      {open && <NoticesSheet notices={all} onClose={close} />}
    </>
  );
}
