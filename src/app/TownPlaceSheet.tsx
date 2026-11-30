// A place in town opened (loop 5b piece G, TC3; spec docs/specs/town-rest.md "Piece G"; page 19 TW2, TW2 at 375, TW3,
// approved 2026-11-14, ap-8). A tap on a row of Places in town opens the place in the Sheet's variant "Side, wide":
// beside the folded rail from 1,024 px, the whole screen under it. The book's heading once: the town's name over the
// place's numbered name and its kind. Two columns from 960 px when there is something at the left (the picture; piece H
// adds the keeper's box under it); else one. At the right the description and each part, parted by the dotted rule, then
// "Open today" as the switch (`town.openPlace`, at once, with Undo; the parent's) and "Inside" for a place one level in,
// opening the same sheet with the way back to its parent. A setting's service or lodging opens the same sheet with what
// it does and its note. ✕, Escape and a tap outside close it, and focus goes back to the row (the shared Dialog). The
// eyes are piece I's. A shop's stock (piece J, `StockTable`) stands under the words, before Open today. The place's
// people (piece H, `PlacePeople`) stand in the left column under the picture, last on a phone; the words wait for them,
// so the columns are settled once, and a failed read of the people says so while the rest opens.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import { leadWords } from '../modules/expedition/placeFacts.ts';
import { keyedName, type PackPlace } from '../modules/expedition/placeTree.ts';
import type { TownPlace } from '../modules/expedition/town.ts';
import { loadTownPlaceWords, type TownPlaceWords } from '../modules/expedition/townPlaceSheet.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { PlacePeople, usePlacePeople } from './KeeperBox.tsx';
import { ListRow, RowList, SkeletonRows, Switch } from '../ui/parts.tsx';
import { PlacePicture } from './PlaceCard.tsx';
import './TownPlaceSheet.css';

/** One place in the sheet's way down: a row of the town's list, or a place inside the one before it. */
export type SheetPlace = { kind: 'town'; place: TownPlace } | { kind: 'inside'; place: PackPlace };

export interface TownPlaceSheetProps {
  db: Db;
  campaignId: string;
  /** The town's name, over the heading. */
  townName: string;
  /** The town's pack (a pack's place in town is read from it); '' for a town made by hand. */
  packId: string;
  /** Every pack place of the campaign (for what is inside a place). */
  packPlaces: readonly PackPlace[];
  /** The way down: the row that opened the sheet first, then each place opened inside it. */
  path: readonly SheetPlace[];
  /** Whether the town's row is open today, as the GM set it. */
  open: boolean;
  onOpenToday: (open: boolean) => void;
  /** A lodging's inn, named in words ('' when none). */
  inn: string;
  onInside: (place: PackPlace) => void;
  /** A shop's stock as the book's table (piece J), under the words; drawn for the town's own row only. */
  stock?: ReactNode;
  onBack: () => void;
  onClose: () => void;
}

/** A place's kind in its heading, where the app knows one: a shop or a lodging (a pack names no other). */
function kindOf(place: SheetPlace): string {
  if (place.kind === 'inside') return '';
  return place.place.group === 'shop' ? 'Shop' : place.place.group === 'lodging' ? 'Lodging' : '';
}

/** The place's numbered name (p2p-3) and its kind, as the sheet's heading reads it. */
export function sheetTitle(place: SheetPlace): string {
  const name = place.kind === 'town' ? keyedName(place.place.mapNumber, place.place.name) : keyedName(place.place.key, place.place.name);
  const kind = kindOf(place);
  return kind ? `${name} (${kind})` : name;
}

/** A setting's service's few words, less the kind the heading already names ("Shop, pays half" → "Pays half"). */
function doesOf(place: TownPlace): string {
  const kind = kindOf({ kind: 'town', place });
  const rest = kind && place.words.startsWith(kind) ? place.words.slice(kind.length).replace(/^,\s*/, '') : place.words;
  return rest ? `${rest.charAt(0).toUpperCase()}${rest.slice(1)}` : '';
}

/** The pack entry a place in the sheet stands for, or null (a setting's service or lodging). */
function entryIdOf(place: SheetPlace): string | null {
  if (place.kind === 'inside') return place.place.entryId;
  return place.place.key.startsWith('place:') ? place.place.key.slice('place:'.length) : null;
}

/** The words of a pack's place, or null while they come; 'failed' when they couldn't be read. Read again on `tries`. */
function usePlaceWords(db: Db, campaignId: string, packId: string, entryId: string | null, tries: number): TownPlaceWords | 'failed' | null {
  const at = `${packId}/${entryId ?? ''}#${tries}`;
  const [read, setRead] = useState<{ at: string; words: TownPlaceWords | 'failed' } | null>(null);
  useEffect(() => {
    if (!entryId || !packId) return;
    let live = true;
    void loadTownPlaceWords(db, campaignId, packId, entryId).then(
      (words) => live && setRead({ at, words: words ?? 'failed' }),
      () => live && setRead({ at, words: 'failed' }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `at` names the pack, the entry and the try
  }, [db, campaignId, at]);
  if (!entryId || !packId) return { pieces: [], pictureAssetId: null };
  return read?.at === at ? read.words : null;
}

export function TownPlaceSheet({ db, campaignId, townName, packId, packPlaces, path, open, onOpenToday, inn, onInside, stock, onBack, onClose }: TownPlaceSheetProps) {
  const here = path[path.length - 1]!;
  const [tries, setTries] = useState(0);
  const entryId = entryIdOf(here);
  const people = usePlacePeople(db, packId, entryId, tries);
  // The words wait for the people, so the sheet takes its one or two columns once.
  const read = usePlaceWords(db, campaignId, packId, entryId, tries);
  const words = people === null ? null : read;
  const title = sheetTitle(here);
  const service = here.kind === 'town' && !entryId ? here.place : null;
  const inside = entryId && packId ? packPlaces.filter((p) => p.packId === packId && p.parentId === entryId).sort((a, b) => (a.key ?? '').localeCompare(b.key ?? '', undefined, { numeric: true }) || a.name.localeCompare(b.name)) : [];
  const picture = words && words !== 'failed' ? words.pictureAssetId : null;
  const back = path.length > 1 ? onBack : undefined;
  const withPeople = words !== null && people !== null && (people === 'failed' || people.length > 0);

  // A step down or back moves focus into the sheet (the row tapped has gone); the first opening is the Dialog's.
  const body = useRef<HTMLDivElement>(null);
  const depth = useRef(path.length);
  useEffect(() => {
    if (depth.current === path.length) return;
    depth.current = path.length;
    body.current?.closest<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true });
  }, [path.length]);

  return (
    <Dialog side="wide" bookHeading label={title} over={townName} onClose={onClose} onBack={back} onEscape={back}>
      {/* A pop-up opened from the sheet (the picture opened large) keeps its own form. */}
      <SheetScope.Provider value={false}>
        <div ref={body} className={`town-sheet${picture || withPeople ? ' town-sheet--two' : ''}`}>
          {picture && (
            <div className="town-sheet__left">
              <PlacePicture db={db} campaignId={campaignId} assetId={picture} name={title} />
            </div>
          )}
          <div className="town-sheet__right">
            {words === null ? (
              <SkeletonRows rows={3} label={`Reading ${title}`} />
            ) : words === 'failed' ? (
              <div className="town-sheet__failed" role="alert">
                <p className="place-page__hint">{`Couldn't read the words of ${title}. Check your connection and try again.`}</p>
                <button type="button" className="button-secondary button-secondary--small" onClick={() => setTries((n) => n + 1)}>
                  Try again
                </button>
              </div>
            ) : service ? (
              <ul className="town-sheet__parts">
                {doesOf(service) && <li className="town-sheet__part">{doesOf(service)}</li>}
                {inn && <li className="town-sheet__part">{`At ${inn}`}</li>}
                {service.note && <li className="town-sheet__part">{service.note}</li>}
              </ul>
            ) : words.pieces.length === 0 ? (
              <p className="place-page__hint town-sheet__none">The pack gives no description or parts for this place.</p>
            ) : (
              <ul className="town-sheet__parts">
                {words.pieces.map((piece) => (
                  <li key={piece.id} className="town-sheet__part">
                    {piece.lead && <strong className="town-sheet__lead">{`${leadWords(piece.lead)} `}</strong>}
                    {piece.text}
                  </li>
                ))}
              </ul>
            )}
            {here.kind === 'town' && stock}
            {here.kind === 'town' && (
              <div className="town-sheet__open">
                <Switch label="Open today" on={open} onChange={onOpenToday} />
              </div>
            )}
            {inside.length > 0 && (
              <div className="town-sheet__inside" role="group" aria-label="Inside">
                <h3 className="label">Inside</h3>
                <RowList dotted>
                  {inside.map((p) => (
                    <ListRow key={p.entryId} title={keyedName(p.key, p.name)} openLabel={`Open ${keyedName(p.key, p.name)}`} onOpen={() => onInside(p)} />
                  ))}
                </RowList>
              </div>
            )}
          </div>
          {withPeople && <PlacePeople people={people} placeName={title} onTryAgain={() => setTries((n) => n + 1)} />}
        </div>
      </SheetScope.Provider>
    </Dialog>
  );
}
