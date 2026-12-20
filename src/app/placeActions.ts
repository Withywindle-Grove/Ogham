// What the GM does to the place a group is in, shared by today's place card (a town, until 5t) and the GM's place page
// (dec-7 piece 5b): show and hide a piece, Hide all, + Piece, Edit piece, Remove this piece, go somewhere (place.set),
// and save the place's own words (players' name, notes). Each through its command, at once; Undo is in the log. Moved
// here from PlaceCard.tsx (5b), so both screens act the same way: build once, change once.
// Toasts (page 92 part 2, nfg-7g, table 92-T): a piece's eye glows and its toast goes (92-6); Hide all, + Piece, Edit
// piece and Where now? say themselves in place (92-7: no toast, the log's Undo); Remove this piece keeps its toast with
// Undo (it leaves the view); a refusal known at once is a pop-up (from the tapped button where there is one, 92-8); a
// command refused with the eye still on screen points at it; a refusal with no button left, and an Undo that failed,
// keep the error toast.
import { useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { whyNotUndone } from './undoWords.ts';
import { loadReadablePlaceEntry } from '../modules/expedition/placePlay.ts';
import { PLACE_NAME_MAX, shownAgainWords } from '../modules/expedition/play.ts';
import {
  addPiece,
  editPiece,
  editPlace,
  hideAllPieces,
  hidePiece,
  removePiece,
  setPlace,
  showPiece,
  shownCount,
  type GroupPlace,
  type NoteHeading,
  type Piece,
  type PieceKind,
} from '../modules/expedition/placePlay.ts';
import { useToast } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import type { PickedPlace } from './PlacePicker.tsx';
import { useTapGlow } from './tapGlow.ts';
import { registry } from './services.ts';
import { countTreasureOnArrival } from './partyXpFeed.ts';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';

/** A piece's words in a toast: its first 60 characters. */
export function short(text: string): string {
  const line = text.trim().replace(/\s+/g, ' ');
  return line.length > 60 ? `${line.slice(0, 59)}…` : line;
}

export function usePlaceActions({
  db,
  user,
  campaign,
  group,
  groupLabel,
  row,
  regionalTables,
  onChanged,
  explain,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  group: number;
  groupLabel: string | null;
  row: GroupPlace | null;
  regionalTables?: Record<string, unknown>;
  onChanged: () => void;
  /** The screen's blocked-action pop-up (`useBlockedSheet`'s `explain`): from `button` when given, else centred. */
  explain: (title: string, why: string, button?: Element | null) => void;
}) {
  const show = useToast();
  const { glow, glowClass } = useTapGlow();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Piece | null>(null);
  const place = row?.place ?? null;
  const pieces = row?.pieces ?? [];
  const who = groupLabel ?? 'the party';

  /**
   * Undoes this person's newest change of a kind on one row (#711: a piece, a piece's show, or the group's visit): the
   * row the command answered (FX3-15, #938). None (a change that wrote no row): nothing to undo, never any row's.
   */
  const undoNewest = async (type: string, on: ChangeTarget | null) => {
    const notUndone = whyNotUndone(on ? await undoLatest(registry, db, user, campaign.id, type, on) : { kind: 'nothing' });
    onChanged();
    if (notUndone) show({ text: notUndone, error: true });
  };

  /** A command refused: the pop-up from the tapped button while it is on the page, else the error toast (late, 92-10). */
  const refused = (words: string, button?: Element | null) => (sayFailed(explain, show, words, button));

  /** A piece's eye (`button`: the eye tapped): no toast, the eye glows once (92-6); a second tap hides it again. */
  async function togglePiece(piece: Piece, button?: Element | null) {
    if (!row || busy) return;
    setBusy(true);
    const command = piece.shown ? hidePiece : showPiece;
    const result = await runCommand(registry, db, user, command, { campaignId: campaign.id, row, piece });
    setBusy(false);
    onChanged();
    if (!result.ok) return refused(result.message, button);
    glow(piece.id);
  }

  /**
   * Hide all: every eye shuts in place and Hide all goes; its toast stays, with Undo (⚑ 4 of the review, kept: a log
   * Undo behind Verbose alone was too far for a tap that hides a whole place from the players).
   */
  async function hideAll(button?: Element | null) {
    if (!row || busy) return;
    // The picture counts too (it's hidden by Hide all like a piece). Hide all is offered only while something is shown
    // (hx-2), so nothing shown is no tap of anyone's: nothing to say.
    if (shownCount(pieces) === 0 && !row.picture?.shown) return;
    setBusy(true);
    const result = await runCommand(registry, db, user, hideAllPieces, { campaignId: campaign.id, row });
    setBusy(false);
    onChanged();
    if (!result.ok) return refused(result.message, button);
    // One show Hide all hid (#711): Undo takes back this visit's Hide all, not another group's.
    show({ text: `Hidden from ${who}: ${result.value.count === 1 ? '1 piece' : `${result.value.count} pieces`}`, onUndo: () => void undoNewest(hideAllPieces.name, result.target ?? null) });
  }

  async function add(kind: PieceKind, text: string): Promise<boolean> {
    if (!place || busy) return false;
    if (!text.trim()) {
      explain('Write what players will see.', '', tappedButton());
      return false;
    }
    const button = tappedButton();
    setBusy(true);
    const result = await runCommand(registry, db, user, addPiece, { campaignId: campaign.id, placeId: place.id, kind, text });
    setBusy(false);
    onChanged();
    if (!result.ok) {
      refused(result.message, button);
      return false;
    }
    // No toast (92-7): the new piece stands in the list, hidden; its Undo is the log's.
    return true;
  }

  async function edit(piece: Piece, kind: PieceKind, text: string): Promise<boolean> {
    if (busy) return false;
    if (!text.trim()) {
      explain('Write what players will see.', '', tappedButton());
      return false;
    }
    if (kind === piece.kind && text.trim() === piece.text) {
      setEditing(null);
      return true;
    }
    setBusy(true);
    const result = await runCommand(registry, db, user, editPiece, { campaignId: campaign.id, piece, kind, text });
    setBusy(false);
    onChanged();
    if (!result.ok) {
      show({ text: result.message, error: true });
      return false;
    }
    // No toast (92-7): the piece reads its new words in place; its Undo is the log's.
    setEditing(null);
    return true;
  }

  async function remove(piece: Piece) {
    if (busy) return;
    setBusy(true);
    const result = await runCommand(registry, db, user, removePiece, { campaignId: campaign.id, piece });
    setBusy(false);
    onChanged();
    if (!result.ok) return show({ text: result.message, error: true });
    setEditing(null);
    // Kept (92-9): the piece leaves the view, so its toast keeps the Undo.
    show({ text: `Piece removed: ${short(piece.text)}`, onUndo: () => void undoNewest(removePiece.name, result.target ?? null) });
  }

  /**
   * Where now? (place.set): a typed name, unnamed, a place the campaign has, or a pack's place (made or found in the
   * same request: one line, one Undo). A tap on a place up the trail moves at once (ruled A, 2026-11-06).
   */
  async function move(picked: PickedPlace, then?: (picked: PickedPlace) => Promise<{ name: string; target: ChangeTarget | null } | null>) {
    if (busy) return;
    if (picked.kind === 'other' && picked.name.trim().length > PLACE_NAME_MAX) return explain(`A place's name is at most ${PLACE_NAME_MAX} characters.`, '', tappedButton());
    setEditing(null);
    setBusy(true);
    const entry = picked.kind === 'pack' ? await loadReadablePlaceEntry(db, picked.place.packId, picked.place.entryId) : null;
    if (picked.kind === 'pack' && !entry) {
      setBusy(false);
      return explain("That place isn't in an attached pack any more.", '');
    }
    const result = await runCommand(registry, db, user, setPlace, {
      campaignId: campaign.id,
      group,
      name: picked.kind === 'other' ? picked.name : '',
      placeId: picked.kind === 'place' ? picked.place.id : null,
      packEntry: entry,
      regionalTables,
    });
    setBusy(false);
    onChanged();
    if (!result.ok) return show({ text: result.message, error: true });
    // Arrived at a settlement: the group's treasure counts for party XP, once each (LU3, lu-3), in its own logged lines.
    // Before the step after the move, so a step that throws never skips it (#1417 item 2).
    if (result.value.placeId) void countTreasureOnArrival(registry, db, user, { campaignId: campaign.id, placeId: result.value.placeId, group });
    // What the caller does after the move (#960: the marker set down at the room's number on a dungeon level), taken back
    // first by the same Undo.
    const after = then ? await then(picked) : null;
    if (after) onChanged();
    // No toast (92-7): the page is the new place's; the Undo is the log's. But pieces shown again to the players is an
    // effect the GM can't see from here: "N shown again", with Undo, as Depart says it (review ⚑ 5). Its Undo takes back
    // the step after the move first (a step with no row to take back leaves the move's own Undo to run; PR 972, nit 9).
    const again = shownAgainWords(result.value.backShown);
    if (again)
      show({
        text: `${again.slice(2, 3).toUpperCase()}${again.slice(3)}`,
        onUndo: () =>
          void (async () => {
            if (after?.target) {
              const notUndone = whyNotUndone(await undoLatest(registry, db, user, campaign.id, after.name, after.target));
              if (notUndone) return show({ text: notUndone, error: true });
            }
            await undoNewest(setPlace.name, result.target ?? null);
          })(),
      });
  }

  async function save(changes: { description?: string; playersName?: string; notes?: Partial<Record<NoteHeading, string>> }) {
    if (!place) return;
    const result = await runCommand(registry, db, user, editPlace, { campaignId: campaign.id, place, ...changes });
    if (!result.ok) show({ text: result.message, error: true });
    onChanged();
  }

  return { busy, editing, setEditing, who, undoNewest, togglePiece, hideAll, add, edit, remove, move, save, eyeGlow: (pieceId: string) => glowClass('', pieceId).trim() };
}
