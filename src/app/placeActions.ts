// What the GM does to the place a group is in, shared by today's place card (a town, until 5t) and the GM's place page
// (dec-7 piece 5b): show and hide a piece, Hide all, + Piece, Edit piece, Remove this piece, go somewhere (place.set),
// and save the place's own words (players' name, notes). Each through its command, at once, with an Undo toast. Moved
// here unchanged from PlaceCard.tsx (5b), so both screens act the same way: build once, change once.
import { useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { whyNotUndone } from './undoWords.ts';
import { loadReadablePlaceEntry } from '../modules/expedition/placePlay.ts';
import { wordsFor, type PackPlace } from '../modules/expedition/placeTree.ts';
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
import { placeWords, type PickedPlace } from './PlacePicker.tsx';
import { registry } from './services.ts';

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
  packPlaces,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  group: number;
  groupLabel: string | null;
  row: GroupPlace | null;
  regionalTables?: Record<string, unknown>;
  packPlaces: readonly PackPlace[] | null;
  onChanged: () => void;
}) {
  const show = useToast();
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

  async function togglePiece(piece: Piece) {
    if (!row || busy) return;
    setBusy(true);
    const command = piece.shown ? hidePiece : showPiece;
    const result = await runCommand(registry, db, user, command, { campaignId: campaign.id, row, piece });
    setBusy(false);
    onChanged();
    if (!result.ok) return show({ text: result.message, error: true });
    show({ text: `${piece.shown ? `Hidden from ${who}` : `Shown to ${who}`}: ${short(piece.text)}`, onUndo: () => void undoNewest(command.name, result.target ?? null) });
  }

  async function hideAll() {
    if (!row || busy) return;
    // The picture counts too (it's hidden by Hide all like a piece). Hide all is offered only while something is shown
    // (hx-2), so nothing shown is no tap of anyone's: nothing to say.
    if (shownCount(pieces) === 0 && !row.picture?.shown) return;
    setBusy(true);
    const result = await runCommand(registry, db, user, hideAllPieces, { campaignId: campaign.id, row });
    setBusy(false);
    onChanged();
    if (!result.ok) return show({ text: result.message, error: true });
    // One show Hide all hid (#711): Undo takes back this visit's Hide all, not another group's.
    show({ text: `Hidden from ${who}: ${result.value.count === 1 ? '1 piece' : `${result.value.count} pieces`}`, onUndo: () => void undoNewest(hideAllPieces.name, result.target ?? null) });
  }

  async function add(kind: PieceKind, text: string): Promise<boolean> {
    if (!place || busy) return false;
    if (!text.trim()) {
      show({ text: 'Write what players will see.', error: true });
      return false;
    }
    setBusy(true);
    const result = await runCommand(registry, db, user, addPiece, { campaignId: campaign.id, placeId: place.id, kind, text });
    setBusy(false);
    onChanged();
    if (!result.ok) {
      show({ text: result.message, error: true });
      return false;
    }
    show({ text: `Piece added (hidden): ${short(text)}`, onUndo: () => void undoNewest(addPiece.name, result.target ?? null) });
    return true;
  }

  async function edit(piece: Piece, kind: PieceKind, text: string): Promise<boolean> {
    if (busy) return false;
    if (!text.trim()) {
      show({ text: 'Write what players will see.', error: true });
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
    setEditing(null);
    show({ text: `Piece changed: ${short(text)}`, onUndo: () => void undoNewest(editPiece.name, result.target ?? null) });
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
    show({ text: `Piece removed: ${short(piece.text)}`, onUndo: () => void undoNewest(removePiece.name, result.target ?? null) });
  }

  /**
   * Where now? (place.set): a typed name, unnamed, a place the campaign has, or a pack's place (made or found in the
   * same request: one line, one Undo). A tap on a place up the trail moves at once (ruled A, 2026-11-06).
   */
  async function move(picked: PickedPlace, then?: (picked: PickedPlace) => Promise<{ name: string; target: ChangeTarget | null } | null>) {
    if (busy) return;
    if (picked.kind === 'other' && picked.name.trim().length > PLACE_NAME_MAX) return show({ text: `A place's name is at most ${PLACE_NAME_MAX} characters.`, error: true });
    setEditing(null);
    setBusy(true);
    const entry = picked.kind === 'pack' ? await loadReadablePlaceEntry(db, picked.place.packId, picked.place.entryId) : null;
    if (picked.kind === 'pack' && !entry) {
      setBusy(false);
      return show({ text: "That place isn't in an attached pack any more.", error: true });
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
    // What the caller does after the move (#960: the marker set down at the room's number on a dungeon level), taken back
    // first by the same Undo.
    const after = then ? await then(picked) : null;
    if (after) onChanged();
    const where = picked.kind === 'other' ? picked.name.trim() : picked.kind === 'place' ? placeWords(picked.place, packPlaces) : picked.kind === 'pack' ? wordsFor(packPlaces ?? [picked.place], picked.place) : 'somewhere unnamed';
    const again = shownAgainWords(result.value.backShown);
    show({
      text: `${groupLabel ? `${groupLabel} is at ${where}` : `The party is at ${where}`}${again}`,
      onUndo: () =>
        void (async () => {
          // A step with no row to take back (no target) leaves the move's own Undo to run (nit 9 of the PR 972 review).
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

  return { busy, editing, setEditing, who, undoNewest, togglePiece, hideAll, add, edit, remove, move, save };
}
