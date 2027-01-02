// What the GM does to the place a group is in, from the GM's place page: Edit piece, Remove this piece, and go somewhere
// (place.set). Each through its command, at once; Undo is in the log.
// Toasts (page 92 part 2, nfg-7g, table 92-T): Edit piece and Where now? say themselves in place (92-7: no toast, the
// log's Undo); Remove this piece keeps its toast with Undo (it leaves the view); a refusal known at once is a pop-up (from
// the tapped button where there is one, 92-8); a refusal with no button left, and an Undo that failed, keep the error toast.
import { useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { whyNotUndone } from './undoWords.ts';
import { groupArrived } from '../modules/expedition/arrival.ts';
import { groundEntered } from '../modules/expedition/hexGround.ts';
import { PLACE_NAME_MAX, shownAgainWords } from '../modules/expedition/play.ts';
import {
  editPiece,
  loadPackPlaces,
  readableEntryAtHand,
  removePiece,
  setPlace,
  type Piece,
  type PieceKind,
} from '../modules/expedition/placePlay.ts';
import type { PackPlace } from '../modules/expedition/placeTree.ts';
import { useToast } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import type { PickedPlace } from './PlacePicker.tsx';
import { registry } from './services.ts';
import { countTreasureOnArrival } from './partyXpFeed.ts';
import { tappedButton } from '../ui/onScreen.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';

/** A piece's words in a toast: its first 60 characters. */
export function short(text: string): string {
  const line = plainLinks(text).trim().replace(/\s+/g, ' ');
  return line.length > 60 ? `${line.slice(0, 59)}…` : line;
}

export function usePlaceActions({
  db,
  user,
  campaign,
  group,
  groupLabel,
  regionalTables,
  standing,
  onChanged,
  explain,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  group: number;
  groupLabel: string | null;
  regionalTables?: Record<string, unknown>;
  /** Where the group is on its expedition (#2808), so a move into another hex stores that hex's terrain; `places`: the page's own list, null before it is read. */
  standing?: { expeditionId: string | null; from: { packId: string; entryId: string } | null; places: readonly PackPlace[] | null };
  onChanged: () => void;
  /** The screen's blocked-action pop-up (`useBlockedSheet`'s `explain`): from `button` when given, else centred. */
  explain: (title: string, why: string, button?: Element | null) => void;
}) {
  const show = useToast();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Piece | null>(null);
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
   * same request: one line, one Undo), and Relocate while reading ahead (SB5). `ask`: the caller's ask it answers (#2288).
   * Answers whether the group moved.
   */
  async function move(picked: PickedPlace, then?: (picked: PickedPlace) => Promise<{ name: string; target: ChangeTarget | null } | null>, ask: string | null = null): Promise<boolean> {
    if (busy) return false;
    if (picked.kind === 'other' && picked.name.trim().length > PLACE_NAME_MAX) {
      explain(`A place's name is at most ${PLACE_NAME_MAX} characters.`, '', tappedButton());
      return false;
    }
    setEditing(null);
    setBusy(true);
    const entry = picked.kind === 'pack' ? await readableEntryAtHand(db, { userId: user.id, campaignId: campaign.id }, picked.place.packId, picked.place.entryId) : null;
    if (picked.kind === 'pack' && !entry) {
      setBusy(false);
      explain("That place isn't in an attached pack any more.", '');
      return false;
    }
    const to = picked.kind === 'pack' ? picked.place : picked.kind === 'place' ? picked.place.pack : null;
    const places = to && standing?.expeditionId ? (standing.places ?? (await loadPackPlaces(db, campaign.id))) : null;
    const ground = to && places && standing?.expeditionId ? groundEntered(places, standing.from, to, standing?.expeditionId) : null;
    const result = await runCommand(registry, db, user, setPlace, {
      campaignId: campaign.id,
      group,
      name: picked.kind === 'other' ? picked.name : '',
      placeId: picked.kind === 'place' ? picked.place.id : null,
      place: picked.kind === 'place' ? picked.place : null,
      packEntry: entry,
      regionalTables,
      ask,
      ground,
    });
    setBusy(false);
    onChanged();
    groupArrived({ registry, db, user, campaignId: campaign.id, group }, result, countTreasureOnArrival);
    if (!result.ok) {
      show({ text: result.message, error: true });
      return false;
    }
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
    return true;
  }

  return { editing, setEditing, who, edit, remove, move };
}
