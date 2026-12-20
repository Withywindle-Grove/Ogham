// Where a group is (M5 step 11; ruled 2026-10-30, DG9, DG11; Francis's ruling of 2026-10-31: a shown place is for its
// group's players only; docs/05 "Places for players", "The room's GM layer"; docs/06 "Dungeon play", Components
// "Room GM layer"):
//   PlaceCard, the GM's room GM layer for the group in focus: the place's name, whether players see it (in words),
//   what players notice (the description, saved as typed), Show players / Hide (at once, with Undo), Where now?
//   (a recent place or a typed name), the checks it triggers (the mode's, until adventure rooms in M8b), the GM's
//   notes under five headings (R1 text). Rules lookup is the GM reference screen's (the top row's open book, M5 gate
//   B4); the card's GM screen button went (R3 audit 27, M5b g5). Messages replace Send to players… (M5b g4).
//   PlaceLine, a player's "where you are": the place's name and the pieces the GM shows.
// Pieces (M5b step g2; ruled 2026-11-01, M5 gate B1; mockup design/mockups/m5-gate/b1-show-pieces.html): the card is
// a list of pieces, each with a 44 × 44 eye button at its right that shows it to the group in focus (open eye and the
// pressed look: shown; an eye struck through: hidden; no word; the accessible label "Show players" / "Hide from
// players"); "+ Piece" adds one line by hand with its kind; "Hide all" takes everything back; each change at once with
// Undo; the header counts "N of M pieces shown". The whole-place Show players / Hide and "What players notice" are
// gone (a place's description is its description piece). PlaceLine shows a player the place's name with the shown
// pieces, in the order shown, and nothing else.
// After they're added (M5b step g2b; ruled 2026-11-02, gp-1 … gp-6; mockup design/mockups/m5-gate/b1b-edit-piece.html):
// a row's text is a button ("Edit piece: …") that opens the same form filled in, titled Edit piece, with Save and a
// quiet Remove this piece (retired by its flag, Undo brings it back); a shown piece that changes reaches its players
// quietly. Where now? to a place visited before brings back what was shown at the end of its last visit (the toast
// counts them; the log's "back at" line has its own Undo).
// On a phone (M5b step 1, build order 7; ruled bq-4, 2026-11-03; 06 "Wilderness day", S7): in a wilderness day the
// location view opens as a sheet. Both PlaceCard and PlaceLine take `phone`: the card is then an Open card (the place's
// name and a summary line) whose tap opens the same card in a sheet (Dialog, variant Wide: the whole screen, ✕ at the
// top right). The empty state is "Where are we? · Set place" (not "Somewhere unnamed"); Set place opens Where now?.
import { Fragment, useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { couldNotRead, loadPackPlaceEntry, loadPackPlaces, loadPackTables, loadStatBlockName } from '../modules/expedition/placePlay.ts';
import type { WholePlaceEntry } from '../modules/expedition/placeFromPack.ts';
import { idsInFacts, namedFacts, pieceNamesFrom, type HandRow, type PieceNames } from '../modules/expedition/pieceNames.ts';
import { BookHandRow, type BookDetail } from './BookDetail.tsx';
import { useLogUserId, useLogVersion } from './campaignLog.tsx';
import { loadCampaignPacksAndEntries } from './campaignSetting.ts';
import { hasPlaceFacts, leadWords, readPlaceFacts } from '../modules/expedition/placeFacts.ts';
import type { ReadTable } from '../modules/expedition/tables.ts';
import { NoteLines, PlaceFactLines, PlaceFactsBody, PlaceIdentity, PlaceTable } from './PlaceFacts.tsx';
import { ancestorsOf, childrenOf, placeOf, wordsFor, type PackPlace } from '../modules/expedition/placeTree.ts';
import { PlacePicker, placeWords, type PickedPlace } from './PlacePicker.tsx';
import { short, usePlaceActions } from './placeActions.ts';
import { CallsLine } from './CallsToAdventure.tsx';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { assetPath, fileLinks, forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { whyNotUndone } from './undoWords.ts';
import type { Check } from '../modules/expedition/modes.ts';
import { addPlacePicture, PLACE_PICTURE_SIZE, setPlacePicture } from '../modules/expedition/placePicture.ts';
import { chanceWords } from '../modules/expedition/play.ts';
import {
  hidePiece,
  NOTE_HEADINGS,
  NOTE_WORDS,
  PIECE_KIND_WORDS,
  PIECE_KINDS,
  PIECE_TEXT_MAX,
  PLACE_TEXT_MAX,
  showPiece,
  shownCount,
  type GroupPlace,
  type NoteHeading,
  type Piece,
  type PicturePiece,
  type Place,
  type PieceKind,
  type ScenePlace,
} from '../modules/expedition/placePlay.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon, StepIcon } from '../ui/icons.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Chip, OpenCard, SourceLine, StackedButton, WarningLine } from '../ui/parts.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { registry } from './services.ts';
import { useTapGlow } from './tapGlow.ts';
import { PhotoError, shrinkImage } from './image.ts';
import { isEncounterCheck } from '../modules/expedition/checks.ts';
import { loadPlaceChain, placeCheckOf, readPlaceRules, type ChainEntry, type PlayersRule } from '../modules/expedition/placeRules.ts';
import { PlaceRuleButtons, PlaceRulesSheet } from './PlaceRules.tsx';
import './PlaceCard.css';
import { sayFailed } from '../ui/onScreen.ts';

/** The how-to lines behind the ⓘ beside + Picture and + Piece (#1133 C-55, Francis 2026-12-19). */
export const PLACE_ADD_WORDS = {
  picture: 'From this device; hidden until you show it.',
  piece: 'One line players will see; show it when you say it.',
} as const;

/** What the GM's card needs around the group's place. */
export interface PlaceCardProps {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** The group it's for, and its name when the party is split ("Group 2"), else null. */
  group: number;
  groupLabel: string | null;
  /** The group's current place row (null: none yet in this expedition). */
  row: GroupPlace | null;
  /** The mode's checks (what the place triggers until adventure rooms, M8b). */
  checks: readonly Check[];
  /** The campaign's places named or picked before, newest first (the picker's Recently visited). */
  recent: readonly Place[];
  /** The rules sets' regional encounter tables (⚑ 7): a picked place remembers its region. */
  regionalTables?: Record<string, unknown>;
  /** The ground around the group (M5b step 1, Q1): the terrain's name from its travel row; null outside a budget mode. */
  terrain?: string | null;
  /** A phone in a wilderness day (S7): an Open card that opens the location view as a sheet. */
  phone?: boolean;
  /** At a settlement place (one marked Safe or Hostile before m8b-0 delivery 5; M5b step 6c, ST3): the town screen's sections. */
  town?: ReactNode;
  onChanged: () => void;
}

export function PlaceCard({ db, user, campaign, group, groupLabel, row, checks, recent, regionalTables, terrain = null, phone = false, town = null, onChanged }: PlaceCardProps) {
  const [moving, setMoving] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [hereOpen, setHereOpen] = useState(false);
  const place = row?.place ?? null;
  const pieces = row?.pieces ?? [];
  const names = usePieceNames(db, campaign.id, pieces, place?.pack?.packId ?? null);
  const who = groupLabel ?? 'the party';
  // A place from a pack (pull request 2): the pack's places, for its words, its parent and the places under it.
  const [packPlaces, setPackPlaces] = useState<readonly PackPlace[] | null>(null);
  const fromPack = !!place?.pack;
  useEffect(() => {
    if (!fromPack) return;
    let live = true;
    void loadPackPlaces(db, campaign.id).then((found) => live && setPackPlaces(found));
    return () => {
      live = false;
    };
  }, [db, campaign.id, fromPack]);
  const current = place?.pack && packPlaces ? (placeOf(packPlaces, place.pack.packId, place.pack.entryId) ?? null) : null;
  const parent = current && packPlaces ? (ancestorsOf(packPlaces, current)[0] ?? null) : null;
  const here = current && packPlaces ? childrenOf(packPlaces, current) : [];
  // December piece 2c: what the pack's entry says about the place (the GM's: identity, facts, headed prose, tables,
  // the watch), read on the GM's device; null while it loads or for a typed place, and a pack without it reads as before.
  const packKey = place?.pack ? `${place.pack.packId}/${place.pack.entryId}` : '';
  const [entry, setEntry] = useState<{ key: string; entry: WholePlaceEntry | null } | null>(null);
  useEffect(() => {
    if (!packKey || !place?.pack) return;
    let live = true;
    void loadPackPlaceEntry(db, place.pack.packId, place.pack.entryId).then((found) => live && setEntry({ key: packKey, entry: found }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack and entry
  }, [db, packKey]);
  const facts = entry?.key === packKey && entry.entry ? readPlaceFacts(entry.entry.data) : null;
  const tableKey = facts && place?.pack ? `${place.pack.packId}:${facts.tableIds.join(',')}:${facts.watch?.statBlockId ?? ''}` : '';
  const [packTables, setPackTables] = useState<{ key: string; tables: Map<string, ReadTable>; watch: string } | null>(null);
  useEffect(() => {
    if (!tableKey || !facts || !place?.pack) return;
    let live = true;
    const packId = place.pack.packId;
    // A read that failed shows as before, without the tables or the name (#969 shows the warning on the place page only).
    void Promise.all([loadPackTables(db, packId, facts.tableIds), loadStatBlockName(db, packId, facts.watch?.statBlockId ?? '')]).then(
      ([tables, watch]) => live && setPackTables({ key: tableKey, tables: couldNotRead(tables) ? new Map() : tables, watch: couldNotRead(watch) ? '' : watch }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack, the tables and the stat block
  }, [db, tableKey]);
  const loaded = packTables?.key === tableKey ? packTables : null;
  const [openTable, setOpenTable] = useState<ReadTable | null>(null);
  // December dec-7 piece 3: the place's rules and its own check, and those of the places it sits in (rg-4, mc-51),
  // read from the pack on the GM's device; the Rules button shows only when there is something to list.
  const [chain, setChain] = useState<{ key: string; chain: ChainEntry[] } | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  useEffect(() => {
    if (!packKey || !place?.pack) return;
    let live = true;
    void loadPlaceChain(db, place.pack.packId, place.pack.entryId).then((found) => live && setChain({ key: packKey, chain: found ?? [] }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack and entry
  }, [db, packKey]);
  const placeChain = chain?.key === packKey ? chain.chain : [];
  // The nearest place's check decides (07): Rules shows for a rule anywhere in the chain, or a deciding check that
  // stands in (review of #726), never for a check further up that a nearer one overrides.
  const hasRules = placeChain.some((e) => readPlaceRules(e.data).length > 0) || placeCheckOf(placeChain, [])?.replaces === true;
  const settingCheck = checks.find((c) => isEncounterCheck(c, 'dot'))?.name ?? null;

  // The pop-up from the tapped button (page 92 part 2, 92-8), for the refusals that were toasts.
  const blocked = useBlockedSheet();
  const { editing, setEditing, togglePiece, hideAll, add, edit, remove, move: moveTo, save, eyeGlow } = usePlaceActions({ db, user, campaign, group, groupLabel, row, regionalTables, onChanged, explain: blocked.explain });
  const move = (picked: PickedPlace) => {
    setMoving(false);
    void moveTo(picked);
  };

  const whereNow = moving && (
    <PlacePicker db={db} campaignId={campaign.id} title={place ? 'Where now?' : 'Where are we?'} recent={recent} current={place} allowUnnamed onPick={(picked) => void move(picked)} onClose={() => setMoving(false)} />
  );
  const name = place ? placeWords(place, packPlaces) : 'Where are we?';
  // The pack's line under the name: the pack, the terrain it names, and the count (the mockup's meta line).
  const packLine = place?.pack ? [current?.packName ?? null, place.terrainId || null].filter((part): part is string => !!part).join(', ') : '';
  const card = (
    <section className="place-card" aria-label={`Where ${who} is`}>
      <div className="place-card__head">
        {/* The empty state (S6, bq-4): no place yet, or the party moved on without naming one. */}
        <h3 className="place-card__name">{name}</h3>
        {facts && <PlaceIdentity identity={facts.identity} />}
        {terrain && <p className="place-card__state">{`Around them: ${terrain}`}</p>}
        {/* B16 (M5 gate): no "Only you see this" (the card is the GM's by construction). B1: the count says it. */}
        {place && (pieces.length > 0 || packLine) && (
          <p className="place-card__state">
            {`${groupLabel ? `${groupLabel}: ` : ''}${[packLine || null, pieces.length > 0 ? `${shownCount(pieces)} of ${pieces.length} ${pieces.length === 1 ? 'piece' : 'pieces'} shown` : null].filter(Boolean).join(', ')}`}
          </p>
        )}
      </div>
      {/* No "Players see" and no Rename for players, on any card (p2p-11, 2026-11-18): players see the pack's name for a
          place, or a name the GM gave before, kept as it is (⚑ 3, "Keep it"). */}
      {/* Calls to adventure (dec-12 B, mc-61): a line of its own with what is left to give; none without a hook. */}
      {place && <CallsLine db={db} user={user} campaign={campaign} placeName={place.playersName || place.name} />}
      {facts && <PlaceFactLines facts={facts} />}
      {/* Up and down from here (delivery 6; ruled A: a tap moves the party at once, with Undo; no "›", an icon each). */}
      {(parent || here.length > 0) && packPlaces && (
        <div className="place-card__related">
          {parent && (
            <button type="button" className="button-secondary place-pick__row" onClick={() => void move({ kind: 'pack', place: parent })}>
              <Icon name="within" size={20} />
              <span className="place-pick__words">{`Part of ${wordsFor(packPlaces, parent)}`}</span>
            </button>
          )}
          {here.length > 0 && (
            <div className="place-pick__group">
              <div className="place-pick__group-head">
                <Icon name="inside" size={20} />
                <div className="place-pick__group-words">
                  <span>{`Here: ${here.length === 1 ? '1 place' : `${here.length} places`}`}</span>
                </div>
                <button type="button" className="button-secondary place-pick__fold" aria-expanded={hereOpen} aria-label={hereOpen ? 'Fold the places here' : 'Show the places here'} onClick={() => setHereOpen((o) => !o)}>
                  <Icon name={hereOpen ? 'minus' : 'plus'} size={20} />
                </button>
              </div>
              {hereOpen && (
                <div className="place-pick__group-body">
                  {here.map((p) => (
                    <button key={p.entryId} type="button" className="button-secondary place-pick__row" onClick={() => void move({ kind: 'pack', place: p })}>
                      <span className="place-pick__words">{wordsFor(packPlaces, p)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {place && row && <PictureSection key={place.id} db={db} user={user} campaign={campaign} place={place} row={row} picture={row.picture ?? null} onChanged={onChanged} />}
      {place && (
        <div className="place-card__pieces">
          <h4 className="label">Pieces</h4>
          {pieces.length > 0 && (
            <ul className="place-card__piece-list">
              {pieces.map((piece) => (
                <PieceRow key={piece.id} piece={piece} names={names} onToggle={(e) => void togglePiece(piece, e.currentTarget)} eyeClass={eyeGlow(piece.id)} onEdit={() => setEditing(piece)} />
              ))}
            </ul>
          )}
          {editing ? (
            <AddPiece
              key={`edit:${editing.id}:${editing.version}`}
              first={false}
              editing={editing}
              who={who}
              onAdd={(kind, text) => edit(editing, kind, text)}
              onRemove={() => void remove(editing)}
              onClose={() => setEditing(null)}
            />
          ) : (
            <AddPiece key={place.id} first={!pieces.some((p) => p.kind === 'description')} onAdd={add} />
          )}
        </div>
      )}
      <div className="place-card__actions">
        {/* One button group (la-4; page 79, 79-4 G2; #1121): each with its icon beside its word, Hide all's closed eye
            as on the place page; Change place the pin, Set place the footprints, as the place page's Set place. */}
        <ButtonGroup>
          {/* hx-2: offered only while something is shown (a piece or the picture). */}
          {place && (shownCount(pieces) > 0 || !!row?.picture?.shown) && (
            <button type="button" className="button-secondary" onClick={(e) => void hideAll(e.currentTarget)}>
              <Icon name="eye-shut" size={20} />
              Hide all
            </button>
          )}
          <button type="button" className="button-secondary" onClick={() => setMoving(true)}>
            {place ? <Icon name="pin" size={20} /> : <StepIcon name="travel" size={20} />}
            {place ? 'Change place' : 'Set place'}
          </button>
          {place && hasRules && (
            <button type="button" className="button-secondary" onClick={() => setRulesOpen(true)}>
              <Icon name="scales" size={20} />
              Rules
            </button>
          )}
        </ButtonGroup>
      </div>
      {rulesOpen && <PlaceRulesSheet db={db} user={user} campaignId={campaign.id} chain={placeChain} settingCheck={settingCheck} onChanged={onChanged} onClose={() => setRulesOpen(false)} />}

      {facts && hasPlaceFacts(facts) && (
        <PlaceFactsBody facts={facts} town={!!place?.settlement} tables={loaded?.tables ?? null} watchFightsAs={loaded?.watch ?? ''} onOpenTable={setOpenTable} />
      )}
      {openTable && <PlaceTable table={openTable} onClose={() => setOpenTable(null)} />}
      {/* A settlement place (bq3-1): the town screen's sections; its Encounters list the checks, so they show once. */}
      {place && town}
      {checks.length > 0 && !(place && town) && (
        <div className="place-card__checks">
          <h4 className="label">Checks here</h4>
          <ul className="place-card__list">
            {checks.map((c) => (
              <li key={c.id}>{`${c.name}, ${c.byTerrain ? 'by terrain' : chanceWords(c.chance)}`}</li>
            ))}
          </ul>
        </div>
      )}

      {place?.notes && <NotesFold place={place} onSave={(notes) => void save({ notes })} />}

    </section>
  );
  if (!phone) {
    return (
      <>
        {card}
        {whereNow}
        {blocked.sheet}
      </>
    );
  }
  // A phone (S7): the Open card; with no place, it is the empty state and its tap is Set place.
  const around = terrain ? `Around them: ${terrain}` : null;
  const summary = place
    ? [around, pieces.length > 0 ? `${shownCount(pieces)} of ${pieces.length} ${pieces.length === 1 ? 'piece' : 'pieces'} shown` : 'Nothing shown yet'].filter(Boolean).join(', ')
    : [around, 'Set place'].filter(Boolean).join(', ');
  const heading = `${groupLabel ? `${groupLabel}: ` : ''}${name}`;
  return (
    <>
      <OpenCard title={heading} summary={summary} label={`${heading}: ${summary}`} onOpen={() => (place ? setSheet(true) : setMoving(true))} />
      {sheet && (
        <Dialog wide label={`Where ${who} is`} onClose={() => setSheet(false)}>
          {card}
        </Dialog>
      )}
      {whereNow}
      {blocked.sheet}
    </>
  );
}

/** Where a place's picture is: its file in a campaign. */
export type PictureSource = { db: Db; campaignId: string; assetId: string };

/**
 * A place's picture on its way (TC8, page 52): `link` is null while it is asked for, the link once given, or 'failed'
 * when no link comes (a failed link) or the image itself fails (`broke`, its error). `retry` asks once more: the still
 * block alone while it asks. No automatic retry. A null source asks for nothing (the picture is someone else's).
 */
export type PictureLoad = { link: string | null | 'failed'; retry: () => void; broke: () => void };

export function usePlacePicture(source: PictureSource | null): PictureLoad {
  const db = source?.db;
  const path = source ? assetPath(source.campaignId, source.assetId) : null;
  const [attempt, setAttempt] = useState(0);
  // What came for this path and this try (anything for an earlier picture, or an earlier try, reads as still asking).
  const ask = `${path ?? ''}#${attempt}`;
  const [got, setGot] = useState<{ ask: string; link: string | 'failed' } | null>(null);
  const link = path && got?.ask === ask ? got.link : null;
  useEffect(() => {
    if (!db || !path) return;
    let current = true;
    void fileLinks(db, [path]).then(
      (links) => current && setGot({ ask, link: links.get(path) ?? 'failed' }),
      () => current && setGot({ ask, link: 'failed' }),
    );
    return () => {
      current = false;
    };
  }, [db, path, ask]);
  return {
    link,
    retry: () => {
      // A link the file failed on is not asked for again from the cache.
      if (path) forgetFileLinks(path);
      setAttempt((n) => n + 1);
    },
    broke: () => setGot({ ask, link: 'failed' }),
  };
}

/** The failed picture's line (TC8, page 52; l5-4): the warning line and Try again, a plain 44 px button. `stacked`
 *  puts Try again under the line (the GM's picture row, 52-1); otherwise it stands at the line's right, wrapping.
 *  `words`: the same line for another read that failed (the players' town, 54-5 E and 54-6 D). */
export function PictureFailed({ onRetry, stacked = false, words = 'The picture couldn’t load.' }: { onRetry: () => void; stacked?: boolean; words?: string }) {
  return (
    <div className={`place-picture-failed${stacked ? ' place-picture-failed--stacked' : ''}`} role="alert">
      <WarningLine>{words}</WarningLine>
      <button type="button" className="button-secondary" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

/**
 * A place's picture (M5b step 1 follow-up, build order 7): the picture across the card, its whole height kept in
 * bounds; a tap opens it full screen. Loading shows a quiet block; a picture that fails (no link, or the image's own
 * error) keeps the still block and says so with Try again (TC8, page 52). The GM's card and a player's PlaceLine both
 * use it (a player's link exists only while the place is shown to their group). `load` is its parent's, where the
 * parent draws the failed line itself (the GM's row: `bare`; the players' card: `small`, which leaves the square out).
 */
export function PlacePicture({
  db,
  campaignId,
  assetId,
  name,
  bare = false,
  large = false,
  small = false,
  load = null,
}: {
  db: Db;
  campaignId: string;
  assetId: string;
  name: string;
  /** The picture alone, with no tap of its own (the place page's picture row is the tap: TW13). */
  bare?: boolean;
  /** Drawn large, as in the picture's pop-up (TW13). */
  large?: boolean;
  /** The **small** variant (ppf-6 c, PL1b): a square button the rule's icon button's size, at a card's head. */
  small?: boolean;
  load?: PictureLoad | null;
}) {
  const own = usePlacePicture(load ? null : { db, campaignId, assetId });
  const { link, retry, broke } = load ?? own;
  const [full, setFull] = useState(false);
  const label = `The picture of ${name || 'this place'}`;
  const size = small ? ' place-picture--small' : large ? ' place-picture--large' : '';
  if (link === 'failed') {
    // The still block keeps the picture's place; the players' card leaves its square out (52-3) and the GM's row draws
    // the line under "Picture." (52-1).
    if (small) return null;
    const still = <span className={`place-picture place-picture--loading${size}`} aria-hidden="true" />;
    if (bare) return still;
    return (
      <div className="place-picture-wait">
        {still}
        <PictureFailed onRetry={retry} />
      </div>
    );
  }
  if (link === null) return <span className={`place-picture place-picture--loading${size}`} role="img" aria-label={`${label}, loading`} />;
  if (bare || large) return <img className={large ? 'place-picture__full' : 'place-picture__img'} src={link} alt={large ? label : ''} onError={broke} />;
  return (
    <>
      <button type="button" className={`place-picture${size}`} aria-label={`Open ${label.charAt(0).toLowerCase()}${label.slice(1)}`} onClick={() => setFull(true)}>
        <img className="place-picture__img" src={link} alt="" onError={broke} />
      </button>
      {full && (
        <Dialog label={label} onClose={() => setFull(false)}>
          <img
            className="place-picture__full"
            src={link}
            alt={label}
            onError={() => {
              setFull(false);
              broke();
            }}
          />
        </Dialog>
      )}
    </>
  );
}

/**
 * The GM's picture section on the place card: the picture with its own eye (ruled B, 2026-11-03: players get it only
 * when the GM shows the picture itself, like a piece), Change picture and Take it off; or + Picture. A picture from
 * the device is shrunk, uploaded (place.addPicture) and made the place's picture piece, hidden (place.setPicture);
 * Undo puts the one before back. The eye is the pieces' own (place.showPiece / place.hidePiece), for this visit.
 */
export function PictureSection({
  db,
  user,
  campaign,
  place,
  row,
  picture,
  onChanged,
  page,
  onEyeBlocked,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  place: Place;
  row: GroupPlace;
  picture: PicturePiece | null;
  /** No longer read (#1133 C-54: the "Shown to …" line under the picture is gone); the GM place page still passes it. */
  who?: string;
  onChanged: () => void;
  /** The eye can't act here (in town between expeditions; piece E): a tap on it opens this pop-up and writes nothing. */
  onEyeBlocked?: () => void;
  /**
   * The GM's place page (5b, page 11): `row` is the picture as the first row of Pieces (the picture, "Picture.", Change
   * picture and Take it off, its bare eye at the right; no heading, no state line: the eye says it); `add` is "+ Picture"
   * alone, beside "+ Piece", while there is none. Today's card (a town) leaves it out.
   */
  page?: 'row' | 'add';
}) {
  const show = useToast();
  const blocked = useBlockedSheet();
  const { glow, glowClass } = useTapGlow();
  const picker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  // The place page's picture opened large in the standing pop-up (TW13, ic-4).
  const [opened, setOpened] = useState(false);
  // The row's thumbnail (52-1): while it fails, the row says so under "Picture." and opens no pop-up.
  const thumb = usePlacePicture(page === 'row' && picture ? { db, campaignId: campaign.id, assetId: picture.assetId } : null);

  /**
   * Undoes this person's newest change of a kind on one row (#711: the picture's piece, or its show on this visit): the
   * row the command answered (FX3-15, #938). None (a change that wrote no row): nothing to undo, never any row's.
   */
  const undoNewest = async (type: string, on: ChangeTarget | null) => {
    const notUndone = whyNotUndone(on ? await undoLatest(registry, db, user, campaign.id, type, on) : { kind: 'nothing' });
    onChanged();
    if (notUndone) show({ text: notUndone, error: true });
  };

  async function pick(file: File | undefined) {
    if (!file || uploading) return;
    setUploading(true);
    let image: Blob;
    try {
      image = await shrinkImage(file, PLACE_PICTURE_SIZE);
    } catch (problem) {
      setUploading(false);
      return show({ text: problem instanceof PhotoError ? problem.message : "Couldn't read that picture. Try a JPEG or PNG.", error: true });
    }
    const added = await runCommand(registry, db, user, addPlacePicture, { campaignId: campaign.id, place, image });
    if (!added.ok) {
      setUploading(false);
      return show({ text: added.message, error: true });
    }
    const linked = await runCommand(registry, db, user, setPlacePicture, { campaignId: campaign.id, place, assetId: added.value });
    setUploading(false);
    onChanged();
    if (!linked.ok) return show({ text: linked.message, error: true });
    // No toast (page 92 part 2, 92-7): the picture stands in its row, hidden; its Undo is the log's.
    setOpened(false);
  }

  async function takeOff() {
    if (uploading || busy) return;
    setBusy(true);
    const result = await runCommand(registry, db, user, setPlacePicture, { campaignId: campaign.id, place, assetId: null });
    setBusy(false);
    onChanged();
    if (!result.ok) return show({ text: result.message, error: true });
    setOpened(false);
    // The place page's words (TW13); today's card keeps its own.
    show({ text: page === 'row' ? 'Picture taken off.' : `Picture taken off: ${short(place.name || 'this place')}`, onUndo: () => void undoNewest(setPlacePicture.name, result.target ?? null) });
  }

  // The eye (92-6): no toast; it glows once and a second tap hides it again. Refused while it is on the page: the
  // pop-up from it (92-8).
  async function toggle(button: Element) {
    if (onEyeBlocked) return onEyeBlocked();
    if (!picture || busy) return;
    setBusy(true);
    const command = picture.shown ? hidePiece : showPiece;
    const result = await runCommand(registry, db, user, command, { campaignId: campaign.id, row, piece: { id: picture.id } });
    setBusy(false);
    onChanged();
    if (!result.ok) return sayFailed(blocked.explain, show, result.message, button);
    glow(picture.id);
  }

  const input = (
    <input
      ref={picker}
      type="file"
      accept="image/*"
      hidden
      aria-label="Choose a picture"
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        void pick(file);
      }}
    />
  );
  if (page === 'add') {
    if (picture) return null;
    return uploading ? (
      <p className="place-page__hint" role="status">
        Uploading the picture…
      </p>
    ) : (
      <>
        {/* #1133 B, I1 (Francis, 2026-12-17): the easel at the left of its word, no "+"; its name for a screen reader
            stays "+ Picture". */}
        <StackedButton icon="easel" label="Picture" aria-label="+ Picture" onClick={() => picker.current?.click()} />
        {input}
      </>
    );
  }
  if (page === 'row') {
    if (!picture) return null;
    // TW13 (ic-4, for first play): the row keeps the thumbnail, "Picture." and its eye; a tap on it opens the picture
    // large in the standing pop-up titled "Picture", whose foot carries Change (the easel) and Take it off (the cross) as
    // one button group across the foot (ic-1; la-4, #1121). Take it off happens at once, with Undo in the toast.
    return (
      <li className="place-page__piece place-page__piece--picture">
        {thumb.link === 'failed' ? (
          <div className="place-page__picture-open place-page__picture-open--failed">
            <span className="place-page__thumb">
              <PlacePicture bare load={thumb} db={db} campaignId={campaign.id} assetId={picture.assetId} name={place.name} />
            </span>
            <span className="place-page__picture-words">
              <span className="book-label">Picture.</span>
              <PictureFailed stacked onRetry={thumb.retry} />
            </span>
          </div>
        ) : (
          <button type="button" className="place-page__picture-open" aria-label="Picture: open it" onClick={() => setOpened(true)}>
            <span className="place-page__thumb">
              <PlacePicture bare load={thumb} db={db} campaignId={campaign.id} assetId={picture.assetId} name={place.name} />
            </span>
            <span className="book-label">Picture.</span>
          </button>
        )}
        <EyeButton shown={picture.shown} show="Show players the picture" hide="Hide the picture from players" onToggle={(e) => void toggle(e.currentTarget)} className={glowClass('', picture.id).trim()} />
        {input}
        {blocked.sheet}
        {opened && (
          <Dialog label="Picture" onClose={() => setOpened(false)}>
            <PlacePicture large db={db} campaignId={campaign.id} assetId={picture.assetId} name={place.name} />
            {uploading ? (
              <p className="place-page__hint" role="status">
                Uploading the picture…
              </p>
            ) : (
              <div className="dialog__actions">
                {/* One button group in the foot's own box (la-4; 79-4 G2; #1121): the icon beside the word. */}
                <ButtonGroup>
                  <StackedButton icon="easel" label="Change" aria-label="Change the picture" onClick={() => picker.current?.click()} />
                  <StackedButton icon="cancel" label="Take it off" aria-label="Take the picture off" onClick={() => void takeOff()} />
                </ButtonGroup>
              </div>
            )}
          </Dialog>
        )}
      </li>
    );
  }
  return (
    <div className="place-card__picture">
      {/* Sections appear only with data (06, S6): no heading until there's a picture; + Picture alone before. */}
      {picture && <h4 className="label">Picture</h4>}
      {picture && (
        <div className="place-card__picture-row">
          <PlacePicture db={db} campaignId={campaign.id} assetId={picture.assetId} name={place.name} />
          <button
            type="button"
            className={glowClass(`button-secondary place-card__eye${picture.shown ? ' place-card__eye--shown' : ''}`, picture.id)}
            aria-label={picture.shown ? 'Hide the picture from players' : 'Show players the picture'}
            title={picture.shown ? 'Players see it' : 'Hidden'}
            onClick={(e) => void toggle(e.currentTarget)}
          >
            <Icon name={picture.shown ? 'eye' : 'eye-off'} />
          </button>
        </div>
      )}
      {uploading ? (
        <p className="place-card__hint" role="status">
          Uploading the picture…
        </p>
      ) : picture ? (
        <>
          {/* #1133 C-54 (Francis, 2026-12-19): no line under the picture; the eye says whether players see it. */}
          <div className="place-card__actions">
            {/* One button group (la-4; 79-4 G2; #1121), the pop-up's icons: the easel, the cross. */}
            <ButtonGroup>
              <button type="button" className="button-secondary button-secondary--small" onClick={() => picker.current?.click()}>
                <Icon name="easel" size={20} />
                Change picture
              </button>
              <button type="button" className="button-secondary button-secondary--small" onClick={() => void takeOff()}>
                <Icon name="cancel" size={20} />
                Take it off
              </button>
            </ButtonGroup>
          </div>
        </>
      ) : (
        <p className="place-card__add">
          <button type="button" className="button-secondary button-secondary--small" onClick={() => picker.current?.click()}>
            + Picture
          </button>
          {/* #1133 C-55 (Francis, 2026-12-19): the how-to line behind an ⓘ beside the button. */}
          <InfoWords title="Picture" words={PLACE_ADD_WORDS.picture} />
        </p>
      )}
      {input}
    </div>
  );
}

/**
 * The bare eye (ds-2; page 11): the open eye while players see it, the closed eye while they don't, no word beside it;
 * its spoken label says what a tap does and `aria-pressed` says the state. 44 x 44.
 */
/** A piece's eye. `className`: added to its own, the reveal glow after its tap (page 92 part 2, 92-6). */
export function EyeButton({ shown, show, hide, onToggle, className = '' }: { shown: boolean; show: string; hide: string; onToggle: (event: MouseEvent<HTMLButtonElement>) => void; className?: string }) {
  return (
    <button type="button" className={`place-page__eye${shown ? ' place-page__eye--shown' : ''}${className ? ` ${className}` : ''}`} aria-label={shown ? hide : show} aria-pressed={shown} onClick={onToggle}>
      <Icon name={shown ? 'eye' : 'eye-shut'} />
    </button>
  );
}

const NO_NAMES: PieceNames = { byId: new Map(), packId: null };

/**
 * The names of the pack entries the pieces' GM facts name (Q7, F20 c), read on the GM's device as the hoard sheet reads
 * the campaign's entries (`loadCampaignPacksAndEntries`: the kept copy, else the device's store, so offline too), the
 * place's own pack (`packId`; null: made by hand) first. Read again when the ids change, and when the log ticks (a change
 * to the setting rules forgets the kept copy first). While they load, a pack-made place leaves its ids out.
 */
export function usePieceNames(db: Db, campaignId: string, pieces: readonly Piece[], packId: string | null): PieceNames {
  const userId = useLogUserId();
  const version = useLogVersion();
  const ids = pieces.flatMap((p) => idsInFacts(p.gm).map((w) => `${w.kind}/${w.id}`)).sort().join(' ');
  const key = `${packId ?? ''}|${version}|${ids}`;
  const [found, setFound] = useState<{ key: string; names: PieceNames } | null>(null);
  useEffect(() => {
    if (!ids) return;
    let live = true;
    const settle = (rows: Awaited<ReturnType<typeof loadCampaignPacksAndEntries>>) =>
      live && setFound({ key, names: pieceNamesFrom(rows?.entries ?? [], (rows?.packs ?? []).map((p) => p.packId), pieces.map((p) => p.gm), packId) });
    // A read that fails settles as one that found nothing (#109's review): no unhandled rejection, and the line reads
    // as with no names, the unknown ids left out on a pack-made place.
    void loadCampaignPacksAndEntries(db, userId, campaignId).then(settle, () => settle(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack, the log's tick and every id the pieces name
  }, [db, userId, campaignId, key]);
  if (found?.key === key) return found.names;
  // Still loading, or nothing named: the names known so far (none while the first read runs).
  return found && found.names.packId === packId ? found.names : { byId: NO_NAMES.byId, packId };
}

/**
 * The GM's alone fact of a piece, as its own small line on the place page (page 11): "Value stays yours (40 herons).";
 * '' when it keeps none. A pack's id in it is named as a person would (Q7): "Value stays yours (Item: Silver-tipped
 * arrows)."; an id `names` doesn't know stays as stored on a hand-made place and is left out on a pack-made one.
 */
export function gmFactLine(piece: Piece, names: PieceNames = NO_NAMES): string {
  const gm = namedFacts(piece.gm, names);
  if (piece.kind === 'treasure' && gm.value) return `Value stays yours (${gm.value}).`;
  if (piece.kind === 'hazard' && gm.trigger) return `Look only; trigger stays yours (${gm.trigger}).`;
  if (piece.kind === 'person' && gm.statLine) return `The stat line never shows (${gm.statLine}).`;
  return '';
}

/**
 * The small line beside a piece's detail rows (sf-6b): only what the rows don't say. A treasure keeps its value without
 * the thing its row names ("Value stays yours (40 gp)."); a person's stat line is the row itself, unless it carries a
 * creature's note, kept as before; anything else as `gmFactLine`.
 */
function factBesideRows(piece: Piece, names: PieceNames): string {
  // A creature's note ("asleep") is not on its row: the line that carries it stays, so the note is never lost.
  if (piece.kind === 'person') return /\(.+\)$/.test(piece.gm.statLine.trim()) ? gmFactLine(piece, names) : '';
  if (piece.kind !== 'treasure') return gmFactLine(piece, names);
  const value = piece.gm.value.replace(/(^|, )Item: \S+$/, '').trim();
  return value ? `Value stays yours (${namedFacts({ ...piece.gm, value }, names).value}).` : '';
}

/** What a piece is, and the GM-only facts it keeps (never shown), named as `gmFactLine` names them: "Treasure, value stays yours (40 gp)". */
export function kindLine(piece: Piece, names: PieceNames = NO_NAMES): string {
  const kind = PIECE_KIND_WORDS[piece.kind];
  const gm = namedFacts(piece.gm, names);
  if (piece.kind === 'treasure' && gm.value) return `${kind}, value stays yours (${gm.value})`;
  if (piece.kind === 'hazard' && gm.trigger) return `${kind}, look only; trigger stays yours (${gm.trigger})`;
  if (piece.kind === 'person' && gm.statLine) return `${kind}, the stat line never shows (${gm.statLine})`;
  return kind;
}

/**
 * A description's words, cut where a word names another piece (p2p-10, plan scene-point-to-point B3): `named` marks the
 * words to set bold and underlined. A name is another piece's own lead word, as the pack writes it, found as whole words
 * whatever their case ("Mooring buoy" marks "mooring buoy"), every time it is written; the longer of two names that
 * overlap wins. A lead's closing stop is not part of the name. The words themselves are never changed.
 */
export function namedParts(text: string, names: readonly string[]): { text: string; named: boolean }[] {
  const wanted = [...new Set(names.map((n) => n.trim().replace(/[.:!?]+$/, '').trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (wanted.length === 0 || !text) return text ? [{ text, named: false }] : [];
  const escaped = wanted.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'));
  // A whole word: no letter or digit just before or just after it (matched by hand, so no look-behind is needed).
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])(${escaped.join('|')})(?=$|[^\\p{L}\\p{N}])`, 'giu');
  const parts: { text: string; named: boolean }[] = [];
  let at = 0;
  for (const found of text.matchAll(pattern)) {
    const start = (found.index ?? 0) + found[1]!.length;
    if (start > at) parts.push({ text: text.slice(at, start), named: false });
    parts.push({ text: found[2]!, named: true });
    at = start + found[2]!.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), named: false });
  return parts;
}

/** What the X dropped from Edit piece (sf-16; page 44, EP1 E): the words and kind as typed. */
export interface DroppedWords {
  kind: PieceKind;
  text: string;
}

/** What a Treasure piece hands out, for its row (fxl-1; page 67, 67-2 A): see `PieceRow`'s `find`. */
export interface PieceFind {
  /** The piece's name as its find sheet heads it ("Strongbox"), for the spoken names. */
  name: string;
  /** Something is left to give: Give… stands where the arrow stood. Everything sent: the arrow is back. */
  left: boolean;
  /** Whether this piece's find sheet is open now (focus comes back to the row's control as it closes). */
  open: boolean;
  onOpen: () => void;
}

/**
 * One piece (B1): its text and kind, and the 44 × 44 eye button that shows it to the group in focus. On today's card
 * (a town) the text is the tap target for Edit piece (g2b, gp-1). On the place page (`page`; sf-16, page 44, ⚑ 7
 * "Behind the arrow"): a tap on the words never opens the form; any other piece's words open nothing and its arrow
 * opens Edit piece at once; a Treasure piece with something to send (`find`; fxl-1, page 67, 67-2 A) carries Give…
 * where its arrow stood, or with everything sent the arrow, each opening its find sheet, and its words open nothing;
 * a person who carries things opens her sheet from her words and her arrow (`onOpen`).
 */
export function PieceRow({
  piece,
  onToggle,
  onEdit,
  page = false,
  named = [],
  onOpen,
  find = null,
  note,
  carries,
  details = null,
  names = NO_NAMES,
  eyeClass = '',
}: {
  piece: Piece;
  /** The eye's tap; `event.currentTarget` is the eye, for the pop-up from the button (92-8). */
  onToggle: (event: MouseEvent<HTMLButtonElement>) => void;
  /** Added to the eye's class: the reveal glow after its tap (92-6). */
  eyeClass?: string;
  onEdit: () => void;
  page?: boolean;
  named?: readonly string[];
  /** The pack entries' names for the GM's small line (Q7): `usePieceNames`. */
  names?: PieceNames;
  /** A person who carries things (dec5-gaps F, #192): her words and the arrow before her eye open her sheet. */
  onOpen?: () => void;
  /**
   * fxl-1 (page 67, 67-2 A, 67-10, 67-11 B): a Treasure piece with something to send. Something left: Give… (the
   * Stacked button, the open palm) where its arrow stood; everything sent: the arrow; each opens its find sheet. Its
   * words open nothing. Null: no find (the arrow opens Edit piece).
   */
  find?: PieceFind | null;
  /** B15 (HM1, PK5b): the line under a hoard's piece, saying where it went. */
  note?: ReactNode;
  /**
   * dec5-gaps F (#192; page 50): a person's Carries line, under no label (fxl-2); `first` puts it above her stat line
   * (a phone, finding 5), else it follows it (a tablet).
   */
  carries?: { line: ReactNode; first: boolean } | null;
  /**
   * Spec scene-pack, piece B (#205; sf-6b, l4-2; page 44, DT1, DT2, TR1): the detail rows piece A puts on this piece,
   * each a full-width row under it, under no label (fxl-2; page 67, 67-4: a hidden piece is told by its closed eye).
   * None (or null): the piece as before.
   */
  details?: readonly HandRow<BookDetail>[] | null;
}) {
  const row = useRef<HTMLLIElement>(null);
  const left = find ? find.left : null;
  const sheetOpen = find?.open ?? false;
  const before = useRef({ left, sheetOpen });
  // fxl-1: Give… and the arrow swap as the last thing goes or comes back, so the control that opened the find sheet
  // can be gone as the sheet closes, or go while focus sits on it after the sheet has closed. Then focus comes back to
  // the row's control now (the 24 Nov pick, "focus back on the Strongbox"), after the sheet's own focus-back has run;
  // never when focus is somewhere on purpose.
  useEffect(() => {
    const was = before.current;
    before.current = { left, sheetOpen };
    const swapped = was.left !== null && left !== null && was.left !== left;
    const closed = was.sheetOpen && !sheetOpen;
    if (!swapped && !closed) return;
    queueMicrotask(() => {
      const at = document.activeElement;
      if (at && at !== document.body && at.isConnected) return;
      row.current?.querySelector<HTMLElement>('.place-page__give, .place-page__opens')?.focus({ preventScroll: true });
    });
  }, [left, sheetOpen]);
  if (page) {
    // The Location's card (p2p-10; page 23, LA1, approved 2026-11-18): in the book's format, no kind word. A piece the
    // pack leads with its own word starts with it in bold; the description has none, and its words that name another
    // piece (`named`: the other pieces' own words) are bold and underlined. Then the GM's alone fact in the small line,
    // and the bare eye at the right.
    const rows = details ?? [];
    const fact = rows.length > 0 ? factBesideRows(piece, names) : gmFactLine(piece, names);
    // Her Carries line (page 50, finding 5): on a phone under her name in her row; on a tablet a line after her row.
    // With no row of hers, in the piece's words as before.
    const herRow = carries ? rows.findIndex((r) => r.kind === 'npc' && r.form !== 'missing') : -1;
    const carriesInWords = carries && herRow < 0 ? carries : null;
    const parts = piece.kind === 'description' ? namedParts(piece.text, named) : [{ text: piece.text, named: false }];
    const words = (
      <>
        <span className="place-page__piece-text">
          {piece.lead && (
            <>
              <strong>{leadWords(piece.lead)}</strong>{' '}
            </>
          )}
          {parts.map((part, i) => (
            <Fragment key={i}>{part.named ? <strong className="place-page__named">{part.text}</strong> : part.text}</Fragment>
          ))}
        </span>
        {carriesInWords?.first && carriesInWords.line}
        {fact && <span className="place-page__fact">{fact}</span>}
        {carriesInWords && !carriesInWords.first && carriesInWords.line}
        {note}
      </>
    );
    // A person's words open her sheet; a Treasure piece's, like every other piece's, open nothing (fxl-1).
    const wordsOpen = onOpen && !find ? onOpen : null;
    const pieceRow = (
      <li ref={row} className="place-page__piece">
        {wordsOpen ? (
          <button type="button" className="place-page__piece-words" aria-haspopup="dialog" onClick={wordsOpen}>
            {words}
          </button>
        ) : (
          // sf-16: a stray tap on the words does nothing.
          <div className="place-page__piece-words place-page__piece-words--still">{words}</div>
        )}
        {/* sf-8, sf-16 (page 44, TR1, EP1): every piece's arrow, a 44 px target of its own 8 px from the eye. A person's
            opens her sheet, as her words' button (which already says it to a screen reader and the keyboard, so that
            arrow is a pointer's alone); any other piece's opens Edit piece and is its one button. fxl-1 (page 67, 67-2
            A): a Treasure piece with something left to give carries Give… there instead, the Stacked button at its own
            size; with everything sent its arrow opens the find sheet, saying where the thing went. */}
        {find?.left ? (
          <StackedButton icon="open-palm" label="Give" className="place-page__give" aria-label={`${find.name}: give its things`} aria-haspopup="dialog" onClick={find.onOpen} />
        ) : find ? (
          <button type="button" className="place-page__opens" aria-label={`${find.name}: sent. Open it`} aria-haspopup="dialog" onClick={find.onOpen}>
            <Icon name="chevron" size={20} />
          </button>
        ) : wordsOpen ? (
          <button type="button" className="place-page__opens" aria-hidden="true" tabIndex={-1} onClick={wordsOpen}>
            <Icon name="chevron" size={20} />
          </button>
        ) : (
          <button type="button" className="place-page__opens" aria-label={`Edit piece: ${piece.text}`} aria-haspopup="dialog" onClick={onEdit}>
            <Icon name="chevron" size={20} />
          </button>
        )}
        <EyeButton shown={piece.shown} show="Show players" hide="Hide from players" onToggle={onToggle} className={eyeClass} />
      </li>
    );
    if (rows.length === 0) return pieceRow;
    // Each row its own line of the list, the card's whole width under the piece (DT1, 50-1); never inside the piece's
    // words, which are a button of their own on a Treasure or a person who carries things.
    return (
      <>
        {pieceRow}
        {rows.map((row, i) => (
          <li key={i} className="place-page__detail">
            <BookHandRow row={row} under={i === herRow && carries?.first ? carries.line : undefined} />
          </li>
        ))}
        {herRow >= 0 && carries && !carries.first && <li className="place-page__detail place-page__detail--line">{carries.line}</li>}
      </>
    );
  }
  return (
    <li className="place-card__piece">
      <button type="button" className="place-card__piece-words" aria-label={`Edit piece: ${piece.text}`} onClick={onEdit}>
        <span className="place-card__piece-text">
          {/* An aspect's lead-in (pf-3) before the text, the shared book label (kw-1 (a)). */}
          {piece.lead && (
            <>
              <span className="book-label">{leadWords(piece.lead)}</span>{' '}
            </>
          )}
          {piece.text}
        </span>
        <span className="place-card__piece-kind">{kindLine(piece, names)}</span>
      </button>
      {/* The eye with its word (2c): Shown or Hidden beside the icon, never the icon alone. */}
      <button
        type="button"
        className={`button-secondary place-card__eye place-card__eye--word${piece.shown ? ' place-card__eye--shown' : ''}`}
        aria-label={piece.shown ? 'Hide from players' : 'Show players'}
        aria-pressed={piece.shown}
        onClick={onToggle}
      >
        <Icon name={piece.shown ? 'eye' : 'eye-off'} />
        <span aria-hidden="true">{piece.shown ? 'Shown' : 'Hidden'}</span>
      </button>
    </li>
  );
}

/**
 * + Piece: one line players may be shown, with its kind (hidden until the GM shows it). With `editing`, the same
 * form filled in (Edit piece, g2b): Save instead of Add, a quiet Remove this piece, and a line saying who sees it now.
 */
export function AddPiece({
  first,
  editing,
  who,
  onAdd,
  onRemove,
  onClose,
  page = false,
  beside,
  kept,
  onReopen,
  onOpenChange,
}: {
  first: boolean;
  editing?: Piece;
  who?: string;
  onAdd: (kind: PieceKind, text: string) => Promise<boolean>;
  onRemove?: () => void;
  onClose?: () => void;
  /** Edit piece on the place page (sf-16): the words "Changes dropped." left, opened again by its Undo. */
  kept?: DroppedWords;
  /** "Changes dropped."'s Undo (sf-16): the place page opens this piece's form again with the words as typed. */
  onReopen?: (words: DroppedWords) => void;
  /**
   * The place page (page 11, frame 7): "+ Piece" alone with no explainer (mc-46), `beside` it ("+ Picture"); the form
   * boxed, "Remove this piece" quiet at the left, Cancel and Save (or Add) plain at the right.
   */
  page?: boolean;
  beside?: ReactNode;
  /** The form opened or closed (the place page keeps Start encounter out of the way while it is open, FX3-7). */
  onOpenChange?: (open: boolean) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(editing !== undefined);
  useEffect(() => onOpenChange?.(open), [open, onOpenChange]);
  const [kind, setKind] = useState<PieceKind>(editing?.kind ?? (first ? 'description' : 'exit'));
  const [text, setText] = useState(editing?.text ?? '');
  const close = () => {
    setOpen(false);
    onClose?.();
  };
  if (!open && page) {
    return (
      <div className="place-page__adds">
        {/* #1133 B, I1: the piece's icon at the left of its word, no "+"; its name for a screen reader stays "+ Piece". */}
        <StackedButton icon="jigsaw-piece" label="Piece" aria-label="+ Piece" onClick={() => setOpen(true)} />
        {beside}
      </div>
    );
  }
  if (!open) {
    return (
      <p className="place-card__add">
        <button type="button" className="button-secondary button-secondary--small" onClick={() => setOpen(true)}>
          + Piece
        </button>
        {/* #1133 C-55 (Francis, 2026-12-19): the how-to line behind an ⓘ beside the button. */}
        <InfoWords title="Piece" words={PLACE_ADD_WORDS.piece} />
      </p>
    );
  }
  const submit = async () => {
    if (await onAdd(kind, text)) {
      setText('');
      setOpen(false);
    }
  };
  if (page && editing) return <EditPiece editing={editing} who={who} kept={kept} onSave={onAdd} onRemove={onRemove} onReopen={onReopen} onClose={close} />;
  if (page) {
    return (
      <div className="place-page__form" role="group" aria-label={editing ? 'Edit piece' : '+ Piece'}>
        <h5 className="place-page__form-title">{editing ? 'Edit piece' : '+ Piece'}</h5>
        <div className="place-card__kinds" role="group" aria-label="What kind of piece">
          {PIECE_KINDS.map((k) => (
            <Chip key={k} pressed={kind === k} onClick={() => setKind(k)}>
              {PIECE_KIND_WORDS[k]}
            </Chip>
          ))}
        </div>
        <label className="field" htmlFor={id}>
          <span className="label">What players will see</span>
          <input
            id={id}
            className="field__input"
            type="text"
            maxLength={PIECE_TEXT_MAX}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submit();
            }}
          />
        </label>
        {editing?.shown && <p className="place-page__hint">{`Shown to ${who ?? 'the party'} now, players see the change as you save it.`}</p>}
        <div className="place-page__form-foot">
          {editing && onRemove && (
            <button type="button" className="button-secondary button-secondary--small" onClick={onRemove}>
              Remove this piece
            </button>
          )}
          <div className="place-page__form-end">
            {/* Cancel and Add (or Save) are one button group (la-4; 79-4 G2; #1121); Remove this piece stands apart. The
                group keeps the foot's right, at its own width. */}
            <ButtonGroup>
              <button type="button" className="button-secondary button-secondary--small" onClick={close}>
                <Icon name="cancel" size={20} />
                Cancel
              </button>
              <button type="button" className="button-secondary button-secondary--small" onClick={() => void submit()}>
                <Icon name={editing ? 'check-mark' : 'plus'} size={20} />
                {editing ? 'Save' : 'Add'}
              </button>
            </ButtonGroup>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="place-card__add-form" role="group" aria-label={editing ? 'Edit piece' : '+ Piece'}>
      <h5 className="place-card__form-title">{editing ? 'Edit piece' : '+ Piece'}</h5>
      <div className="place-card__kinds" role="group" aria-label="What kind of piece">
        {PIECE_KINDS.map((k) => (
          <Chip key={k} pressed={kind === k} onClick={() => setKind(k)}>
            {PIECE_KIND_WORDS[k]}
          </Chip>
        ))}
      </div>
      <label className="field" htmlFor={id}>
        <span className="label">What players will see</span>
        <input
          id={id}
          className="field__input"
          type="text"
          maxLength={PIECE_TEXT_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void submit();
          }}
        />
      </label>
      {editing?.shown && <p className="place-card__hint">{`Shown to ${who ?? 'the party'} now, players see the change as you save it.`}</p>}
      <div className="place-card__actions">
        {/* Save (or Add) and Cancel are one button group (la-4; 79-4 G2; #1121); Remove this piece stands apart. */}
        <ButtonGroup>
          {/* #1133 C-21 (Francis, 2026-12-19): the plus (the tick for Save) at the left of the word. */}
          <button type="button" className="button-secondary button-secondary--small" onClick={() => void submit()}>
            <Icon name={editing ? 'check-mark' : 'plus'} size={20} />
            {editing ? 'Save' : 'Add'}
          </button>
          <button type="button" className="button-secondary button-secondary--small" onClick={close}>
            <Icon name="cancel" size={20} />
            Cancel
          </button>
        </ButtonGroup>
        {editing && onRemove && (
          <button type="button" className="button-secondary button-secondary--small place-card__remove" onClick={onRemove}>
            Remove this piece
          </button>
        )}
      </div>
    </div>
  );
}

/** A field that grows to its words, so a long text is never cut (EP1 C; as `WhatPlayersSee`'s). */
const grow = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
};

/**
 * Edit piece on the place page (sf-16; page 44, EP1, approved 2026-11-26): the standard pop-up. The words first, in a
 * box that grows with them; "Kind" as one row whose seven kinds unfold in place under it, the picked one ticked, a tap
 * picking and folding them again (no icon, no second view); "Remove this piece" a quiet row; "Save" alone in the foot,
 * the accent. The X (or Escape, or a tap outside) with something changed closes it and says "Changes dropped." with
 * Undo, which asks the place page to open it again with the words as typed (`onReopen`); with nothing changed it only
 * closes. On a phone a sheet from the foot, on a tablet a centred card (sf-28; EP1 D), as "What players see" is.
 */
function EditPiece({
  editing,
  who,
  kept,
  onSave,
  onRemove,
  onReopen,
  onClose,
}: {
  editing: Piece;
  who?: string;
  /** The words the X dropped, when the toast's Undo opens it again; read once, as it opens. */
  kept?: DroppedWords;
  onSave: (kind: PieceKind, text: string) => Promise<boolean>;
  onRemove?: () => void;
  onReopen?: (words: DroppedWords) => void;
  onClose: () => void;
}) {
  const id = useId();
  const show = useToast();
  const [kind, setKind] = useState<PieceKind>(kept?.kind ?? editing.kind);
  const [text, setText] = useState(kept?.text ?? editing.text);
  const [kinds, setKinds] = useState(false);
  const drop = () => {
    onClose();
    if (kind === editing.kind && text === editing.text) return;
    const words = { kind, text };
    show({ text: 'Changes dropped.', onUndo: onReopen ? () => onReopen(words) : undefined });
  };
  return (
    <SheetScope.Provider value>
      <Dialog label="Edit piece" onClose={drop}>
        <form
          className="edit-piece"
          data-toast-above
          onSubmit={(event) => {
            event.preventDefault();
            void onSave(kind, text);
          }}
        >
          <div className="field">
            <label className="label" htmlFor={id}>
              What players will see
            </label>
            <textarea
              id={id}
              ref={grow}
              className="field__input field__textarea edit-piece__words"
              rows={3}
              maxLength={PIECE_TEXT_MAX}
              value={text}
              onChange={(event) => {
                // One line, as the piece is: Enter saves, as in the field it was.
                setText(event.target.value.replace(/\n/g, ' '));
                grow(event.target);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
          </div>
          {editing.shown && <p className="place-page__hint">{`Shown to ${who ?? 'the party'} now, players see the change as you save it.`}</p>}
          <div className="field">
            <span className="label" id={`${id}-kind`}>
              Kind
            </span>
            <div className={`edit-piece__kinds${kinds ? ' edit-piece__kinds--open' : ''}`}>
              <button type="button" className="edit-piece__kind" aria-expanded={kinds} aria-labelledby={`${id}-kind ${id}-picked`} onClick={() => setKinds(!kinds)}>
                <span id={`${id}-picked`}>{PIECE_KIND_WORDS[kind]}</span>
                <span className={`edit-piece__mark${kinds ? ' edit-piece__mark--open' : ''}`} aria-hidden="true">
                  <Icon name="chevron" size={20} />
                </span>
              </button>
              {kinds && (
                <div className="edit-piece__list" role="group" aria-labelledby={`${id}-kind`}>
                  {PIECE_KINDS.map((k) => (
                    <button
                      key={k}
                      type="button"
                      className={`edit-piece__option${k === kind ? ' edit-piece__option--picked' : ''}`}
                      aria-pressed={k === kind}
                      onClick={() => {
                        setKind(k);
                        setKinds(false);
                      }}
                    >
                      <span className="edit-piece__tick" aria-hidden="true">
                        {k === kind && <Icon name="tick" size={20} />}
                      </span>
                      {PIECE_KIND_WORDS[k]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          {onRemove && (
            <button type="button" className="edit-piece__remove" onClick={onRemove}>
              <Icon name="cancel" size={24} />
              Remove this piece
            </button>
          )}
          <div className="dialog__actions">
            <button type="submit" className="button-primary">
              Save
            </button>
          </div>
        </form>
      </Dialog>
    </SheetScope.Provider>
  );
}

/**
 * "Notes" (B16), folded at the foot: on today's card (a town) the chevron and the notes' first line while folded; on the
 * place page (`page`) the fully folded row of p2p-12. A place from a pack reads its notes with their lead-ins and Edit
 * notes opens the fields (2c, frame 10); a place made by hand opens on the fields.
 */
export function NotesFold({
  place,
  onSave,
  page = false,
  source = null,
  onEditBlocked,
}: {
  place: Place;
  onSave: (notes: Partial<Record<NoteHeading, string>>) => void;
  /**
   * The place page (p2p-12; page 23, LA1, approved 2026-11-18): a fully folded row, "Notes" and the fold mark (a plus,
   * a minus while open) with no words of the notes showing; opened, the notes, then the pack's source line (`source`).
   * With nothing to say (no notes written, no source) the row is absent; a place made by hand keeps it, as the way to
   * write its notes (page 11, frame 2b).
   */
  page?: boolean;
  source?: string | null;
  /**
   * Reading ahead (plan scene-point-to-point B2): the notes stay read-only, and "Edit notes" calls this (the page's
   * pop-up) instead of opening the fields, so no words are typed that could not be saved. The place page only.
   */
  onEditBlocked?: () => void;
}) {
  const [editingNotes, setEditingNotes] = useState(false);
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  if (page) {
    const written = !!place.notes && !!firstNote(place.notes);
    if (!written && !source && (place.pack || !place.notes)) return null;
    return (
      <div className="place-page__notes">
        <button type="button" className="place-page__notes-row" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((o) => !o)}>
          <span className="place-page__notes-word">Notes</span>
          <Icon name={open ? 'minus' : 'plus'} size={20} />
        </button>
        {open && (
          <div id={bodyId} className="place-page__notes-body">
            {place.notes && place.pack && !editingNotes && (
              <>
                <NoteLines notes={NOTE_HEADINGS.map((h) => place.notes![h]).join('\n')} />
                <button type="button" className="button-secondary button-secondary--small place-page__notes-edit" onClick={() => (onEditBlocked ? onEditBlocked() : setEditingNotes(true))}>
                  Edit notes
                </button>
              </>
            )}
            {place.notes &&
              (!place.pack || editingNotes) &&
              NOTE_HEADINGS.map((heading) => (
                <TextNote key={`${place.id}:${heading}:${place.notesVersion}`} label={NOTE_WORDS[heading]} value={place.notes![heading]} rows={2} onSave={(text) => onSave({ [heading]: text })} />
              ))}
            {source && <SourceLine>{source}</SourceLine>}
          </div>
        )}
      </div>
    );
  }
  if (!place.notes) return null;
  const first = firstNote(place.notes);
  return (
    <details className="place-card__notes">
      <summary className="place-card__summary">
        <span className="place-card__chevron" aria-hidden="true">
          ›
        </span>
        <span className="place-card__summary-words">
          Notes
          {first && <span className="auth__meta place-card__first">{first}</span>}
        </span>
      </summary>
      {place.pack && !editingNotes && (
        <>
          <NoteLines notes={NOTE_HEADINGS.map((h) => place.notes![h]).join('\n')} />
          <button type="button" className="button-secondary button-secondary--small" onClick={() => setEditingNotes(true)}>
            Edit notes
          </button>
        </>
      )}
      {(!place.pack || editingNotes) &&
        NOTE_HEADINGS.map((heading) => (
          <TextNote key={`${place.id}:${heading}:${place.notesVersion}`} label={NOTE_WORDS[heading]} value={place.notes![heading]} rows={2} onSave={(text) => onSave({ [heading]: text })} />
        ))}
    </details>
  );
}

/** The notes' first line, for the folded Notes (B16): the first heading with something written. */
export function firstNote(notes: Partial<Record<NoteHeading, string>>): string {
  for (const heading of NOTE_HEADINGS) {
    const line = (notes[heading] ?? '').split('\n').find((l) => l.trim());
    if (line) return line.trim();
  }
  return '';
}

/** A text field saved when it's left (only if it changed). */
export function TextNote({ label, value, rows, onSave }: { label: string; value: string; rows: number; onSave: (text: string) => void }) {
  const id = useId();
  const [text, setText] = useState(value);
  return (
    <label className="field" htmlFor={id}>
      <span className="label">{label}</span>
      <textarea
        id={id}
        className="field__input field__textarea"
        rows={rows}
        maxLength={PLACE_TEXT_MAX}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (text !== value) onSave(text);
        }}
      />
    </label>
  );
}

/**
 * A player's "where you are" (B1): the place's name with the pieces the GM has shown their group, in the order shown;
 * nothing before the first piece, and nothing else about the place (the device never receives it).
 */
export function PlaceLine({ place, db, campaignId, phone = false, rules = [] }: { place: ScenePlace | null; db?: Db; campaignId?: string; phone?: boolean; rules?: readonly PlayersRule[] }) {
  const [sheet, setSheet] = useState(false);
  if (!place || (place.pieces.length === 0 && !place.pictureAssetId)) return null;
  const line = (
    <section className="place-line" aria-label="Where you are">
      <h3 className="place-line__name">{place.name}</h3>
      {/* The place's picture (build order 7): only once the GM shows the picture itself to this group (ruled B). */}
      {place.pictureAssetId && db && campaignId && <PlacePicture db={db} campaignId={campaignId} assetId={place.pictureAssetId} name={place.name} />}
      {place.pieces.map((piece) => (
        <p key={piece.id} className="place-line__text">
          {piece.lead && <strong className="place-card__lead">{`${leadWords(piece.lead)} `}</strong>}
          {piece.text}
        </p>
      ))}
      {/* A place's rules open to players (dec-7 piece 3, mc-51): the ones with a button of their own (02-20). */}
      <PlaceRuleButtons rules={rules} />
    </section>
  );
  if (!phone) return line;
  // A phone in a wilderness day (S7): the Open card, then the same line in a sheet. Only what the scene gives.
  const first = place.pieces[0];
  const summary = first ? `${short(first.text)}${place.pieces.length > 1 ? `, ${place.pieces.length - 1} more` : ''}` : 'A picture';
  return (
    <>
      <OpenCard title={place.name} summary={summary} label={`Where you are: ${place.name}, ${summary}`} onOpen={() => setSheet(true)} />
      {sheet && (
        <Dialog wide label="Where you are" onClose={() => setSheet(false)}>
          {line}
        </Dialog>
      )}
    </>
  );
}
