import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { CharacterSheet, type LevelFigures, type PageFigures, type PinnableRow, type SheetParts, type SheetPins, type StoredSheet, type UsesOnPage } from '../CharacterSheet.tsx';
import { BookPopUpScope } from '../../ui/Dialog.tsx';
import type { SheetEditing } from '../playerPage/EditBook.tsx';
import { PlayerDetails } from './PlayerDetails.tsx';
import type { LimitedAbility } from '../../modules/characters/playState.ts';
import type { PartyXpPart } from '../../modules/characters/partyXpRead.ts';
import type { LastShare } from '../useLastShare.ts';
import { PlayerLevel } from './PlayerLevel.tsx';
import { PlayerNotices, type NoticesHeld, type NoticesInBar } from './PlayerNotices.tsx';
import type { HeldRoll } from '../WeatherCard.tsx';
import type { Notice } from './NoticesSheet.tsx';

/** Where the Player screen takes the sheet's parts: empty places in its columns, filled here (null until drawn). */
export type PlayerSlots = {
  /** On a phone or a portrait tablet: the saves, directly under hit points and armour class (ps-2a). */
  saves: HTMLElement | null;
  /** The level block, on the left above Details (ps-8). */
  level: HTMLElement | null;
  /** Details, last on the left (ps-3). */
  details: HTMLElement | null;
  /** The right's top: the scores, the saves (beside only), movement and load. */
  top: HTMLElement | null;
  /**
   * The notices box (row C1; page M1): beside, the top of the right column over Scores (frame M1a); in one column, under
   * the head's line (frames M1c, M1f). Without it (or a campaign) no box is drawn.
   */
  notices?: HTMLElement | null;
  /**
   * A tablet and a PC (the Menu bar, mpd-3, mpd-8): no box; Notices goes in the bar and the one-tap strip in the head
   * (`NoticesInBar`). Over `notices`.
   */
  noticesBar?: NoticesInBar;
  /**
   * The right column's list, "Abilities and traits" (row P3), between Movement and Skills: drawn with the sheet's foot
   * rows (`traits`), so a pinned ability without uses can stand in it.
   */
  traits?: HTMLElement | null;
  /** The right after the abilities and traits: skills, languages and, beside, the full character sheet's section. */
  more: HTMLElement | null;
};

/**
 * The full sheet's parts on the Player screen (dec-13 C1, ps-2, ps-2a): the sheet is read once, as beside it before,
 * and its blocks (scores, saves, movement and load, skills, languages, the level block, Details) are placed into the
 * screen's columns, hosted and never rebuilt. A part the character doesn't have is left out, as on the sheet. The rest
 * of the sheet's rows follow skills and languages, with no heading and no Edit, in one column as beside (tfr-4, tfr-5).
 */
export function PlayerSheetParts({
  db,
  user,
  characterId,
  campaignId,
  refreshKey,
  onSaved,
  beside,
  slots,
  notices = [],
  onPhase,
  pins,
  usesOnPage,
  itemPowers,
  traits,
  figures,
  right,
  stored,
  partyXp = null,
  lastShare = null,
  noticesOpen,
  levelTile,
  edit,
}: {
  /** Party XP for the level block's row (LU3, 75-A1); null or absent, no row. */
  partyXp?: PartyXpPart | null;
  /** The level block's Last share-out row (LU13, 86-C1); null or absent, no row. */
  lastShare?: LastShare | null;
  /** The new Player tab's level tile (#1842), drawn in the level's place instead of today's block. */
  levelTile?: (part: LevelFigures) => ReactNode;
  /** The new Player tab's Edit while it is open (#1844): given what the sheet has read, or its "Opening…" or error. */
  edit?: ((editing: SheetEditing | null, status: ReactNode) => ReactNode) | undefined;
  /**
   * The Notices sheet's open state, held by the screen (the bar's Notices on another tab opens the Player tab with it
   * open, mpd-3); left out, held here.
   */
  noticesOpen?: { open: boolean; setOpen: (open: boolean) => void };
  /** The sheet's reads from the campaign store (a player's own Player tab, perf P4); left out, it reads its own. */
  stored?: StoredSheet | null | undefined;
  /** The pins (row P3): a pinned ability or trait leaves the foot's rows' lines, and its pop-up ends with Move up and Move down. */
  pins?: SheetPins | undefined;
  /** The new Player tab (#2210): an ability's uses on its page in the Abilities book, to tap. */
  usesOnPage?: UsesOnPage | undefined;
  /** The new Player tab (#2220): the carried items' powers with uses, for the Abilities book. */
  itemPowers?: readonly LimitedAbility[] | undefined;
  /**
   * The new Player tab (#1834), in place of the saves', the scores' and Movement's blocks: what draws the sheet's figures
   * into the page's places (null until they are read, with the sheet's "Opening…" or its error).
   */
  figures?: (figures: PageFigures | null, status: ReactNode) => ReactNode;
  /**
   * The new Player tab (#1837), in place of the traits', `more`'s and Details' blocks: what draws the right from the
   * sheet's parts, once they are read, and the section with the rest of the sheet, which it must keep drawn.
   */
  right?: (parts: SheetParts, fullSheet: ReactNode) => ReactNode;
  /** The right column's list, given the sheet's foot rows (none while it opens): placed in `slots.traits`. */
  traits?: ((pinnable: readonly PinnableRow[]) => ReactNode) | undefined;
  db: Db;
  user: CurrentUser;
  characterId: string;
  /** The character's campaign: the notices box reads its other urgent sources by it. */
  campaignId?: string;
  /** The screen's own notices for the box ("No light", the weather), before the sheet's. */
  notices?: readonly Notice[];
  /** Changes when something outside the sheet (the HP buttons) saved new values. */
  refreshKey: number;
  onSaved?: (() => void) | undefined;
  /** Two columns (a landscape tablet): the saves sit on the right. */
  beside: boolean;
  slots: PlayerSlots;
  /** Told where the sheet's read stands (opening, failed, ready): the screen's one loading state waits for it (C11). */
  onPhase?: ((phase: 'opening' | 'error' | 'ready') => void) | undefined;
}) {
  // Held here, above the box's portal: turning a tablet moves the box's place and draws the box afresh, and an open
  // Notices sheet or a half-typed weather roll must survive that.
  const [ownOpen, setOwnOpen] = useState(false);
  const [roll, setRoll] = useState<HeldRoll | null>(null);
  const held: NoticesHeld = { open: noticesOpen ? noticesOpen.open : ownOpen, setOpen: noticesOpen ? noticesOpen.setOpen : setOwnOpen, roll, setRoll };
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
          {/* The notices box (row C1, tfn-2): the screen's notices, then the sheet's (its changes, "To finish"). */}
          {/* On a tablet and a PC, Notices in the bar and the one-tap strip in the head (mpd-3, mpd-8). */}
          {slots.noticesBar && campaignId && (
            <PlayerNotices db={db} user={user} notices={notices} sheetNotices={sheetNotices} characterId={characterId} campaignId={campaignId} held={held} bar={slots.noticesBar} />
          )}
          {!slots.noticesBar &&
            slots.notices &&
            campaignId &&
            createPortal(<PlayerNotices db={db} user={user} notices={notices} sheetNotices={sheetNotices} characterId={characterId} campaignId={campaignId} low={!beside} held={held} />, slots.notices)}
          {/* In one column the sheet's "Opening…", or its error with Try again, stands where the saves will be: beside,
              the full sheet's own section says it. */}
          {!beside && slots.saves && createPortal(parts ? parts.saves : status, slots.saves)}
          {slots.level && createPortal(levelTile ? parts && levelTile(parts.level) : <PlayerLevel part={parts?.level} partyXp={partyXp} lastShare={lastShare} />, slots.level)}
          {slots.details && createPortal(<PlayerDetails part={parts?.details} characterId={characterId} />, slots.details)}
          {slots.top &&
            createPortal(
              <>
                {parts?.scores}
                {beside && parts?.saves}
                {parts?.movement}
              </>,
              slots.top,
            )}
          {figures?.(parts?.figures ?? null, status)}
          {edit?.(editing, status)}
          {parts && right?.(parts, fullSheet)}
          {slots.traits && traits && createPortal(traits(parts?.pinnable ?? []), slots.traits)}
          {slots.more &&
            createPortal(
              <>
                {parts?.skills}
                {parts?.languages}
                {/* In one column the section waits for the sheet: its "Opening…" already stands where the saves go.
                    Beside the tab, the sheet's edit form is not one of the tab's book pop-ups (tfb-1; the review of
                    #1079): while editing, its pop-ups keep the Sheet's own heading. Its rest (Notes, the lists) keeps
                    the book's. */}
                {(beside || parts) &&
                  (parts ? fullSheet : <BookPopUpScope.Provider value={false}>{fullSheet}</BookPopUpScope.Provider>)}
              </>,
              slots.more,
            )}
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
