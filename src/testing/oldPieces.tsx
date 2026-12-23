// The GM's old rows of a place, one a piece, with the sheets behind them: a find's, a person's and Edit piece, for those
// sheets' own tests. The Scene's card draws the book's words instead (#1671) and opens the same sheets from a box's tap
// (gmPlacePage.test.tsx, "a box's tap"), so here the pieces stay the sheets' door until #1693 takes
// the pieces out. Since #1672 a find's sheet is Treasure here.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AddPiece, PieceRow, usePieceNames, type DroppedWords } from '../app/PlaceCard.tsx';
import type { OpenCampaign } from '../app/Campaigns.tsx';
import { entryWordsOf } from '../app/entryWords.ts';
import { useHoards } from '../app/HoardSheet.tsx';
import { personIdOf, usePersonThings } from '../app/PersonSheet.tsx';
import { usePlaceActions } from '../app/placeActions.ts';
import { useCardLines } from '../app/placeLinesAtHand.ts';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { TurnClock } from '../modules/expedition/placeKnowledge.ts';
import { loadPackPlaceEntry, loadPackPlaces, type GroupPlace, type Piece } from '../modules/expedition/placePlay.ts';
import { placeOf, type PackPlace } from '../modules/expedition/placeTree.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';

const nothing = () => undefined;

export interface OldPiecesProps {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  row: GroupPlace;
  turns?: TurnClock | null;
  /** The Scene's read again after a change. */
  onChanged?: () => void;
}

export function OldPieces({ db, user, campaign, row, turns = null, onChanged = nothing }: OldPiecesProps) {
  const { place, pieces } = row;
  const packId = place?.pack?.packId ?? null;
  const entryId = place?.pack?.entryId ?? null;
  const [places, setPlaces] = useState<readonly PackPlace[]>([]);
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    void loadPackPlaces(db, campaign.id).then((found) => found && setPlaces(found));
    if (packId !== null && entryId !== null) void loadPackPlaceEntry(db, packId, entryId).then((found) => found && setData(found.data));
  }, [db, campaign.id, packId, entryId]);

  const blocked = useBlockedSheet();
  const actions = usePlaceActions({ db, user, campaign, group: 1, groupLabel: null, row, onChanged, explain: blocked.explain });
  const { editing, setEditing, who } = actions;
  const [kept, setKept] = useState<(DroppedWords & { pieceId: string }) | null>(null);
  const edit = (piece: Piece) => {
    setKept(null);
    setEditing(piece);
  };
  const sheets = { db, user, campaign, row, turns, onEdit: edit, onChanged };
  const hoards = useHoards({ ...sheets, place: data });
  const person = usePersonThings({ ...sheets, pieces, placePack: packId, keyOf: (pack, id) => placeOf(places, pack, id)?.key ?? null });
  const names = usePieceNames(db, campaign.id, pieces, packId);
  const linesPlace = useMemo(() => (packId !== null && entryId !== null ? { packId, entryId, data: data ?? {} } : null), [packId, entryId, data]);
  const lines = useCardLines(db, campaign.id, pieces, linesPlace);
  /** The person's sheet as the Scene opens it from a box's tap (#1673). */
  const openPerson = (piece: Piece) => {
    const words = lines && entryWordsOf(lines.read, packId, 'npc', personIdOf(piece) ?? '');
    if (words) person.open({ words, piece, at: { db, user, campaignId: campaign.id, group: 1, explain: blocked.explain, held: null, eyeHeld: null }, onFight: nothing });
  };

  // Read by the Undo of "Changes dropped." when it is tapped, not when its toast was shown.
  const now = useRef({ busy: false, pieces });
  useEffect(() => {
    now.current = { busy: editing !== null || hoards.isOpen || person.isOpen, pieces };
  });
  const reopen = (pieceId: string, words: DroppedWords) => {
    const piece = now.current.busy ? undefined : now.current.pieces.find((p) => p.id === pieceId);
    if (!piece) return;
    setKept({ ...words, pieceId });
    setEditing(piece);
  };

  return (
    <>
      <ul className="place-page__rows place-page__pieces">
        {pieces.map((piece, at) => (
          <PieceRow
            key={piece.id}
            page
            piece={piece}
            details={lines?.pieces[at]}
            names={names}
            onToggle={(e) => void (!piece.shown && hoards.isMagic(piece) ? hoards.showTruth(piece) : actions.togglePiece(piece, e.currentTarget))}
            eyeClass={actions.eyeGlow(piece.id)}
            onEdit={() => edit(piece)}
            find={hoards.findOf(piece)}
            onOpen={person.opens(piece) ? () => openPerson(piece) : undefined}
            note={hoards.noteOf(piece)}
            carries={person.carriesOf(piece) ? { line: person.carriesOf(piece), first: false } : null}
          />
        ))}
      </ul>
      {editing && (
        <AddPiece
          key={`edit:${editing.id}:${editing.version}`}
          page
          first={false}
          editing={editing}
          who={who}
          onAdd={(kind, text) => actions.edit(editing, kind, text)}
          onRemove={() => void actions.remove(editing)}
          kept={kept?.pieceId === editing.id ? kept : undefined}
          onReopen={(words) => reopen(editing.id, words)}
          onClose={() => setEditing(null)}
        />
      )}
      {blocked.sheet}
      {hoards.sheets}
      {person.sheets}
    </>
  );
}
