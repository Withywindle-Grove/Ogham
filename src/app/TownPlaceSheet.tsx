// A place in town opened (loop 5b piece G, TC3; spec docs/specs/town-rest.md "Piece G"; page 19 TW2, TW2 at 375, TW3,
// approved 2026-11-14, ap-8). A tap on a row of Places in town opens the place in the Sheet's Wide card: centred
// at 720 px from 700 px, from the foot on a phone (the Side, wide panel until fx3-7, #813). The book's heading once: the town's name over the
// place's numbered name and its kind. Two columns from 960 px when there is something at the left (the picture; piece H
// adds the keeper's box under it); else one. At the right the description and each part, parted by the dotted rule, then
// "Open today" as the switch (`town.openPlace`, at once, with Undo; the parent's) and "Inside" for a place one level in,
// opening the same sheet with the way back to its parent. A setting's service or lodging opens the same sheet with what
// it does and its note. ✕, Escape and a tap outside close it, and focus goes back to the row (the shared Dialog). The
// eyes are piece I's (below). A shop's stock (piece J, `StockTable`) stands under the words, before Open today; in two
// columns the three stand under both (FX3-3). The place's people (piece H, `PlacePeople`) stand in the left column under
// the picture, last on a phone; the words wait for them, so the columns are settled once, and a failed read of the
// people says so while the rest opens.
// The eyes (piece I, TC5; tri-2 to tri-4): on a pack's place one level under the town, an eye on the description, each
// part and the picture's row, in the line's slot at its end (the built Eye toggle); a tap is the parent's (`onFlip`),
// at once, and the words and eyes are read again on the parent's `version` (the old ones stay until then). A part's row
// (the picture's too) glows once after its eye's tap, in place of a toast (page 92 part 2, 92-6; #1393).
// Between expeditions an eye opens "Not shown yet" and writes nothing. With no description, the pack's one line for the
// place (`identity`, as the town's list shows it) stands first with the crossed eye, "Only you see this." (tri-3):
// never sent. A place inside a place has no eyes (two levels down, tr-1).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import { GM_ONLY_LABEL } from '../modules/expedition/personHolds.ts';
import { leadWords } from '../modules/expedition/placeFacts.ts';
import { keyedName, listedInside, placeOf, type PackPlace } from '../modules/expedition/placeTree.ts';
import { inTownOrder, type TownPlace } from '../modules/expedition/town.ts';
import { loadTownPlaceWords, type TownPlaceWords } from '../modules/expedition/townPlaceSheet.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { PlacePeople, usePlacePeople } from './KeeperBox.tsx';
import { EyeToggle, ListRow, RowList, SkeletonRows, Switch } from '../ui/parts.tsx';
import { useTapGlow } from './tapGlow.ts';
import { NOT_SHOWN_YET } from './GmPlacePage.tsx';
import { PlacePicture } from './PlaceCard.tsx';
import { short } from './placeActions.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import './TownPlaceSheet.css';

/** A part an eye shows (piece I): the description, a part, or the picture, and its place in the sheet's list. */
export interface EyePart {
  id: string;
  kind: string;
  text: string;
  lead?: string;
  /** Its place among the description and parts (-1 for the picture): found again there once the place is made. */
  index: number;
}

/** The key a row glows by after its eye's tap (#1393): the place's entry and the row's place among its parts (-1 for
 *  the picture), so a step to another place on the same sheet lights none of its rows. */
const glowKey = (entryId: string | null, index: number) => `${entryId ?? ''}:${index}`;

/** The sheet's eyes (piece I): the group's visit to the town, whether it is between expeditions, and the tap. */
export interface SheetEyes {
  visitId: string;
  between: boolean;
  /** Counts the parent's writes (a tap, its Undo): the sheet reads its words and eyes again on each. */
  version: number;
  /**
   * Show or hide the part, at once, with the toast and its Undo (the parent's). True once the change has landed; false
   * when it was refused, or ignored because another eye's change was still being written.
   */
  onFlip: (part: EyePart, show: boolean) => Promise<boolean>;
}

/** A part in an eye's spoken name and a plain toast: "the picture", "the description", its lead, or its first words. */
export function partLabel(part: Pick<EyePart, 'kind' | 'text' | 'lead'>): string {
  if (part.kind === 'picture') return 'the picture';
  if (part.kind === 'description') return 'the description';
  return part.lead?.trim() ? part.lead.trim() : short(part.text);
}

/** A part after its place's name, in the toast of a tap that shows both (tri-2): "its description", "“The lantern”". */
export function partOfPlace(part: Pick<EyePart, 'kind' | 'text' | 'lead'>): string {
  if (part.kind === 'picture' || part.kind === 'description') return `its ${part.kind}`;
  return `“${partLabel(part)}”`;
}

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
  /** The eyes (piece I), for the town's own row of a pack's place; none without a visit. */
  eyes?: SheetEyes | null;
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

/**
 * The words of a pack's place (with what its eyes show on `visitId`), or null while they come; 'failed' when they
 * couldn't be read. Read again on `tries`; on `again` (after an eye's tap) too, keeping the words drawn until then.
 */
function usePlaceWords(db: Db, campaignId: string, packId: string, entryId: string | null, visitId: string | null, tries: number, again: number): TownPlaceWords | 'failed' | null {
  const at = `${packId}/${entryId ?? ''}#${tries}`;
  const [read, setRead] = useState<{ at: string; words: TownPlaceWords | 'failed' } | null>(null);
  useEffect(() => {
    if (!entryId || !packId) return;
    let live = true;
    void loadTownPlaceWords(db, campaignId, packId, entryId, visitId).then(
      (words) => live && setRead({ at, words: words ?? 'failed' }),
      () => live && setRead({ at, words: 'failed' }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `at` names the pack, the entry and the try; `again` an eye's tap
  }, [db, campaignId, at, visitId, again]);
  if (!entryId || !packId) return { pieces: [], pictureAssetId: null, picturePieceId: null, shown: new Set() };
  return read?.at === at ? read.words : null;
}

export function TownPlaceSheet({ db, campaignId, townName, packId, packPlaces, path, open, onOpenToday, inn, onInside, stock, eyes: given, onBack, onClose }: TownPlaceSheetProps) {
  // A sheet always opens on a path of at least the town's own row (its props), so the last is there.
  const here = path[path.length - 1]!;
  const [tries, setTries] = useState(0);
  const entryId = entryIdOf(here);
  // Eyes only on the town's own row of a pack's place (a place inside one is two levels down: never sent, tr-1).
  const eyes = here.kind === 'town' && entryId ? (given ?? null) : null;
  const blocked = useBlockedSheet();
  const people = usePlacePeople(db, packId, entryId, tries);
  // The words wait for the people, so the sheet takes its one or two columns once.
  const read = usePlaceWords(db, campaignId, packId, entryId, eyes?.visitId ?? null, tries, eyes?.version ?? 0);
  const words = people === null ? null : read;
  const title = sheetTitle(here);
  const service = here.kind === 'town' && !entryId ? here.place : null;
  const inside = entryId && packId ? inTownOrder(packPlaces.filter((p) => p.packId === packId && p.parentId === entryId && listedInside(p, placeOf(packPlaces, packId, entryId))), (p) => p.key, (p) => p.name) : [];
  const picture = words && words !== 'failed' ? words.pictureAssetId : null;
  const back = path.length > 1 ? onBack : undefined;
  const withPeople = words !== null && people !== null && (people === 'failed' || people.length > 0);
  // The pack's one line for the place, the GM's alone, only when it has no description (tri-3).
  const gmLine = here.kind === 'town' && entryId && words && words !== 'failed' && !words.pieces.some((p) => p.kind === 'description') ? here.place.words : '';

  // An eye's tap: no toast for the part alone (92-6); once the change has landed its row glows once, and the eye's
  // look changes. A tap refused, or ignored while another eye's change is written, does not glow. A row glows by its
  // place in the list (the picture's -1): a pack's place made by the tap reads its parts again under new ids.
  const { glow, glowClass } = useTapGlow();
  const flip = (part: EyePart, show: boolean) => {
    if (!eyes) return;
    if (eyes.between) return blocked.explain(NOT_SHOWN_YET.title, NOT_SHOWN_YET.why);
    const at = entryId;
    void eyes.onFlip(part, show).then((landed) => {
      if (landed) glow(glowKey(at, part.index));
    });
  };
  const eyeOf = (part: EyePart) => {
    if (!eyes || !words || words === 'failed') return null;
    const on = words.shown.has(part.id);
    return <EyeToggle label={`Shown to players: ${partLabel(part)}`} shown={on} onChange={() => flip(part, !on)} />;
  };

  // A step down or back moves focus into the sheet (the row tapped has gone); the first opening is the Dialog's.
  const body = useRef<HTMLDivElement>(null);
  const depth = useRef(path.length);
  useEffect(() => {
    if (depth.current === path.length) return;
    depth.current = path.length;
    body.current?.closest<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true });
  }, [path.length]);

  // A shop's stock, Open today and Inside: under the words, or, beside a picture or people from 960 px, under both
  // columns, so the stock table keeps TW3's one row in the 720 px card (fx3-7, FX3-3).
  const shopStock = here.kind === 'town' ? stock : null;
  const after = (
    <>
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
    </>
  );

  return (
    <SheetScope.Provider value>
      <Dialog wide bookHeading label={title} over={townName} onClose={onClose} onBack={back} onEscape={back}>
        {/* A pop-up opened from the sheet (the picture opened large) keeps its own form. */}
        <SheetScope.Provider value={false}>
          <div ref={body} className={`town-sheet${picture || withPeople ? ' town-sheet--two' : ''}`}>
            {picture && (
              <div className="town-sheet__left">
                <div className={glowClass('town-sheet__picture', glowKey(entryId, -1))}>
                  <PlacePicture db={db} campaignId={campaignId} assetId={picture} name={title} />
                  {words && words !== 'failed' && words.picturePieceId && eyeOf({ id: words.picturePieceId, kind: 'picture', text: '', index: -1 })}
                </div>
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
              ) : words.pieces.length === 0 && !gmLine ? (
                <p className="place-page__hint town-sheet__none">The pack gives no description or parts for this place.</p>
              ) : (
                <ul className="town-sheet__parts">
                  {gmLine && (
                    <li className="town-sheet__part town-sheet__part--eye">
                      <span className="town-sheet__words">{plainLinks(gmLine)}</span>
                      <span className="town-sheet__gm-eye" role="img" aria-label={GM_ONLY_LABEL}>
                        <Icon name="eye-off" size={28} />
                      </span>
                    </li>
                  )}
                  {words.pieces.map((piece, index) => (
                    <li key={piece.id} className={glowClass(`town-sheet__part${eyes ? ' town-sheet__part--eye' : ''}`, glowKey(entryId, index))}>
                      <span className="town-sheet__words">
                        {piece.lead && <strong className="town-sheet__lead">{`${leadWords(piece.lead)} `}</strong>}
                        {plainLinks(piece.text)}
                      </span>
                      {eyeOf({ id: piece.id, kind: piece.kind, text: piece.text, ...(piece.lead ? { lead: piece.lead } : {}), index })}
                    </li>
                  ))}
                </ul>
              )}
              {!shopStock && after}
            </div>
            {shopStock && (
              <div className="town-sheet__foot">
                {shopStock}
                {after}
              </div>
            )}
            {withPeople && <PlacePeople people={people} placeName={title} onTryAgain={() => setTries((n) => n + 1)} />}
          </div>
          {blocked.sheet}
        </SheetScope.Provider>
      </Dialog>
    </SheetScope.Provider>
  );
}
