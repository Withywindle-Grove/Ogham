import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { CharacterSheet, type LevelFigures, type PageFigures, type SheetParts, type SheetPins, type StoredSheet, type UsesOnPage } from '../CharacterSheet.tsx';
import type { LimitedAbility } from '../../modules/characters/playState.ts';
import type { SheetEditing } from '../playerPage/EditBook.tsx';
import type { HeldRoll } from '../WeatherCard.tsx';
import type { Notice } from './NoticesSheet.tsx';
import { PlayerNotices, type NoticesHeld } from './PlayerNotices.tsx';

/**
 * The full sheet's parts on the Player tab (dec-13 C1; page 99): the sheet is read once, hosted, and its figures, its
 * level, its books and its notices are handed to the page, which draws them in its own places. What the sheet opens (an
 * entry, how a figure is worked out) stays the sheet's.
 */
export function PlayerSheetParts({
  db,
  user,
  characterId,
  campaignId,
  refreshKey,
  onSaved,
  notices,
  noticesOpen,
  onNoticesCount,
  onPhase,
  pins,
  usesOnPage,
  itemPowers,
  figures,
  right,
  stored,
  level,
  levelTile,
  edit,
}: {
  db: Db;
  user: CurrentUser;
  characterId: string;
  /** The character's campaign: the notices read their other urgent sources by it. */
  campaignId: string;
  /** Changes when something outside the sheet (the HP buttons) saved new values. */
  refreshKey: number;
  onSaved?: (() => void) | undefined;
  /** The screen's own notices ("No light", the level), before the sheet's. */
  notices: readonly Notice[];
  /** The Notices sheet's open state, held by the screen: the bar's banner opens it from any tab (mpd-3). */
  noticesOpen: { open: boolean; setOpen: (open: boolean) => void };
  /** Told how many notices there are, for the bar's banner (`PlayerNotices`). */
  onNoticesCount: (count: number, besideLevel: number) => void;
  /** Told where the sheet's read stands (opening, failed, ready): the screen's one loading state waits for it (C11). */
  onPhase?: ((phase: 'opening' | 'error' | 'ready') => void) | undefined;
  /** The pins (row P3): a pinned ability's or trait's own pop-up ends with Move up and Move down. */
  pins?: SheetPins | undefined;
  /** An ability's uses on its page in the Abilities book, to tap (#2210). */
  usesOnPage?: UsesOnPage | undefined;
  /** The carried items' powers with uses, for the Abilities book (#2220). */
  itemPowers?: readonly LimitedAbility[] | undefined;
  /** Draws the sheet's figures into the page's places (#1834): null until they are read, with the sheet's "Opening…" or its error. */
  figures: (figures: PageFigures | null, status: ReactNode) => ReactNode;
  /** Draws the right from the sheet's parts, once they are read, and the sheet's own section, which it must keep drawn (#1837). */
  right: (parts: SheetParts, fullSheet: ReactNode) => ReactNode;
  /** The sheet's reads from the campaign store (a player's own Player tab, perf P4); left out, it reads its own. */
  stored?: StoredSheet | null | undefined;
  /** The level tile's place in the page, and the tile (#1842). */
  level: HTMLElement | null;
  levelTile: (part: LevelFigures) => ReactNode;
  /** Edit while it is open (#1844): given what the sheet has read, or its "Opening…" or error. */
  edit?: ((editing: SheetEditing | null, status: ReactNode) => ReactNode) | undefined;
}) {
  const [roll, setRoll] = useState<HeldRoll | null>(null);
  const held: NoticesHeld = { ...noticesOpen, roll, setRoll };
  return (
    <CharacterSheet
      db={db}
      user={user}
      characterId={characterId}
      refreshKey={refreshKey}
      {...(onSaved ? { onSaved } : {})}
      {...(pins ? { pins } : {})}
      {...(usesOnPage ? { usesOnPage } : {})}
      {...(itemPowers ? { itemPowers } : {})}
      {...(stored !== undefined ? { stored } : {})}
      host={({ parts, fullSheet, notices: sheetNotices, status, phase, editing }) => (
        <>
          <Phase phase={phase} onPhase={onPhase} />
          {/* The screen's notices, then the sheet's (its changes, "To finish"). */}
          <PlayerNotices db={db} user={user} notices={notices} sheetNotices={sheetNotices} characterId={characterId} campaignId={campaignId} held={held} onCount={onNoticesCount} />
          {level && parts && createPortal(levelTile(parts.level), level)}
          {figures(parts?.figures ?? null, status)}
          {edit?.(editing, status)}
          {parts && right(parts, fullSheet)}
        </>
      )}
    />
  );
}

/** Reports where the sheet's read stands up to the screen when it changes (nothing drawn). */
function Phase({ phase, onPhase }: { phase: 'opening' | 'error' | 'ready'; onPhase: ((phase: 'opening' | 'error' | 'ready') => void) | undefined }) {
  useEffect(() => {
    onPhase?.(phase);
  }, [phase, onPhase]);
  return null;
}
