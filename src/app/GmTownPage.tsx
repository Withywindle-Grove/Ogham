// The GM's page of a town (#2246; docs/specs/town.md, TWN3; mockups M58, M59, M61, M62, M36, M115 and M117, approved
// 2026-12-27), on an expedition and between them: chosen in `pageOf` (PartyGroups.tsx) where the group's place is a
// settlement or stands in one. It is a page beside the place page (GmPlacePage.tsx) and shares its parts:
//   The card: the trail, the name, the book's whole text with an eye on each row (PlaceBook.tsx). A place of the town read
//   from the trail's lists is read as if the party stood there: nobody moves, and each eye works (`eyesAnywhere`); its
//   first open eye makes it in the campaign. The page opens on the place last read or moved to (townRead.ts).
//   The top row (GmTownTop.tsx): Weather, Encounter, by the setting's own checks of a town (TownEncounter.tsx, #2277), and the map's own tile; with no map, Places (twn-16).
//   Behind both: the big map with its key, or the list Places; a tap on a place opens its page (#2250; twn-57), where
//   "Move all here" brings the characters who are elsewhere (twn-65).
//   The action tiles (TownTrade.tsx, #2256): Shops and Services (twn-18); at a place that sells something, a tile for it.
//   A road that the pack marks a way out has Start expedition there (TownWayOut.tsx, #2254; M63), between expeditions.
//   The full tiles at the right: people, groups, rules, then the watch (twn-7; r32).
// Not in a town (twn-2, twn-5, twn-8): Caller, marching order, light, Rules, Next turn, Move on. On an expedition the way
// on is the caller's ask, or a place outside the town read ahead and Relocate. What a tap opens is drawn as on the Scene.
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import type { TurnClock } from '../modules/expedition/placeKnowledge.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { readableEntryAtHand, type GroupPlace, type Piece } from '../modules/expedition/placePlay.ts';
import { isComing } from '../modules/expedition/placeTaps.ts';
import { ancestorsOf, keyedName, placesInside, type PackPlace } from '../modules/expedition/placeTree.ts';
import type { TownRules } from '../modules/expedition/town.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookFaces } from '../ui/BookFaces.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { SkeletonRows } from '../ui/parts.tsx';
import { useScreenToast } from '../ui/screenToast.tsx';
import { peopleNamed } from './bookItemTap.tsx';
import { CallerAsks } from './CallerAsks.tsx';
import { useSharedCalls } from './CallsToAdventure.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { EncounterSheet } from './EncounterSheet.tsx';
import { NO_WAY_YET } from './Exploration.tsx';
import { EncounterStage } from './EncounterStage.tsx';
import { PlacesSheet, PlaceTrail, ReadAheadBar } from './FindPlace.tsx';
import { GmTownTop } from './GmTownTop.tsx';
import { ExploringOffer, useGmScenePage, useGmScenePageEncounter, useGmScenePageGroup } from './gmScenePageNow.tsx';
import { GmNoticeTiles } from './gmNotices.tsx';
import { GmSuggestions } from './GmSuggestions.tsx';
import { useHeaderFoldSlots } from './headerFold.tsx';
import { useHoards } from './HoardSheet.tsx';
import { hooksLinkedBy } from './linkedHooks.ts';
import { useMeetAtPlace } from './MeetAtPlace.tsx';
import type { PartyMemberShown } from './PartyFigures.tsx';
import { usePersonThings } from './PersonSheet.tsx';
import { usePlaceActions } from './placeActions.ts';
import { PlaceBook } from './PlaceBook.tsx';
import { NOT_HERE, refusedAt, sheetHeld, STILL_SAVING, type Standing } from './bookStanding.ts';
import { useBookTaps, usePlaceReads } from './placeBookHere.tsx';
import { EditPiece } from './PlaceCard.tsx';
import { useCardLines } from './placeLinesAtHand.ts';
import { meetablesAt } from './placeMeet.ts';
import { NIGHT_WORDS } from './restWords.ts';
import { START_EXPEDITION } from './StartExpedition.tsx';
import { useSceneMover, type MoveRequest } from './sceneMove.tsx';
import { useHoldAccent, useStripIsPaused } from './sceneWaiting.tsx';
import { registry } from './services.ts';
import { commonOf } from './townOffers.ts';
import { GreyTiles, TOWN_UNREAD, TownUnread, useWatchTile } from './TownTiles.tsx';
import { GmTownTrade } from './TownTrade.tsx';
import type { TownPerson } from './TownMap.tsx';
import { useTownWho } from './TownWho.tsx';
import { useTownMapTile } from './townMapTile.tsx';
import { TownEncounterSheet, useTownEncounter } from './TownEncounter.tsx';
import { useStartFromTown, WayOutTile } from './TownWayOut.tsx';
import { useGmTownMap } from './useGmTownMap.tsx';
import { useLinesShown, usePlayersLine } from './usePlayersLine.ts';
import { samePlace, useTownReading } from './useTownReading.ts';
import { useTownRelocate } from './useTownRelocate.tsx';
import { usePhone } from './useWide.ts';
import './PlaceCard.css';
import './GmPlacePage.css';
import './GmScenePage.css';
import './GmTownPage.css';

export interface GmTownPageProps {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** The expedition under way; null between them. */
  expeditionId: string | null;
  group: number;
  /** "Group 2" when the party is split, else null. */
  groupLabel: string | null;
  /** The group's place: the town, or a place in it. */
  row: GroupPlace;
  regionalTables?: Record<string, unknown>;
  /** The expedition's step on the clock, for what is written about the place's treasure. */
  turns?: TurnClock | null;
  /** The campaign's lengths of time; null until they are read. */
  units: TimeUnits | null;
  /** What the setting says about towns (readTown): its common shops and services. */
  rules: TownRules | null;
  /** The setting has ways of living (#2275). */
  lifestyle: boolean;
  /** The setting could not be read: reads it again. */
  settingUnread: (() => void) | null;
  /** The town's place in the campaign; null: not made yet. */
  townId: string | null;
  /** The characters in the town. On an expedition: those of the group; the page says where they are. */
  people: readonly TownPerson[];
  /** The characters whose figures stand over a trap's rules. */
  party: readonly PartyMemberShown[];
  /** What stands last at the right: Change groups and Join up of a split party. */
  foot?: ReactNode;
  onChanged: () => void;
}

const NO_PIECES: Piece[] = [];

export function GmTownPage({ db, user, campaign, expeditionId, group, groupLabel, row, regionalTables, turns = null, units, rules, lifestyle, settingUnread, townId, people, party, foot = null, onChanged }: GmTownPageProps) {
  const place = row.place;
  const coming = isComing(row);
  const between = expeditionId === null;
  const blocked = useBlockedSheet();
  const phone = usePhone();
  const fold = useHeaderFoldSlots();

  const { fromPack, packPlaces, packTried, readAgain, placeAt, current, town, away, reading, shown, open, back } = useTownReading({ db, user, campaignId: campaign.id, group, row, coming });
  const [finding, setFinding] = useState<PackPlace | null>(null);
  const read = (at: PackPlace) => {
    setFinding(null);
    open(at);
  };

  const reads = usePlaceReads({ db, userId: user.id, campaignId: campaign.id, party: place?.pack ?? null, reading, again: !!useGmScenePage()?.exploringOpen });
  // The card's own place in the campaign: the party's, or a place of the town that was made before. Null: not made yet.
  const page = reads.ahead?.page ?? null;
  const madePage = reading && !away && page && !page.place.id.startsWith('ahead:') ? page : null;
  const own: GroupPlace | null = reading ? madePage && { ...row, placeId: madePage.place.id, place: madePage.place, pieces: madePage.pieces, picture: null } : coming ? null : row;
  const pieces = own?.pieces ?? NO_PIECES;
  const standing: Standing = { ahead: reading !== null && own === null, underWay: !between, coming, eyesAnywhere: !away, fightsAnywhere: between && !away };
  const explainStill = (button?: Element | null) => blocked.explain(STILL_SAVING.title, STILL_SAVING.why, button);
  const eyeRefused = refusedAt(standing, 'eye');
  const trapRefused = refusedAt(standing, 'trap');

  // Nothing of the town is known yet: its tiles are grey blocks (M115).
  const opening = fromPack && !packPlaces && !packTried;
  const pack = shown ?? place?.pack ?? null;
  const cardEntry = reading ? (reads.ahead?.entry ?? null) : reads.entry;
  const cardComing = fromPack && (reading ? reads.ahead === null : reads.entryComing || opening);
  const cardLines = useCardLines(db, campaign.id, settingUnread !== null);

  const actions = usePlaceActions({ db, user, campaign, group, groupLabel, regionalTables, standing: { expeditionId, from: place?.pack ?? null, places: packPlaces }, onChanged, explain: blocked.explain });
  const { editing, setEditing, who } = actions;
  const sayDropped = useScreenToast(editing !== null);
  const { linesRef, editPiece } = usePlayersLine(setEditing, () => blocked.explain(NO_WAY_YET.notRead.title, NO_WAY_YET.notRead.why, tappedButton()));
  const hoards = useHoards({ db, user, campaign, row: own, place: cardEntry?.data ?? null, from: cardEntry?.from ?? null, turns, onEdit: editPiece, onChanged });
  const person = usePersonThings({
    db,
    user,
    campaign,
    row: own,
    named: peopleNamed(cardEntry?.data ?? null, pieces),
    hands: sheetHeld(standing, blocked.explain),
    placePack: pack?.packId ?? null,
    turns,
    keyOf: (packId, entryId) => placeAt({ packId, entryId })?.key ?? null,
    onEdit: editPiece,
    onChanged,
  });
  const inIt = useTownWho({ db, campaignId: campaign.id, between, people, at: shown && !samePlace(shown, town) ? `place:${shown.entryId}` : null });
  const meeting = useMeetAtPlace({ db, user, campaignId: campaign.id, placeId: own?.place?.id ?? null, group: groupLabel ? group : null, askWho: inIt.ask, unmade: pack && { packId: pack.packId, entryId: pack.entryId, regionalTables } });
  // A person's sheet keeps a slot for the eye of their row, which the card draws there (M36).
  const [onSheet, setOnSheet] = useState<{ personId: string; slot: HTMLElement } | null>(null);
  const titled = useCallback((personId: string, slot: HTMLElement | null) => setOnSheet(slot && { personId, slot }), []);
  // The Encounter tile's pop-up; Fight on a creature read from its table opens the encounter in its place.
  const [encounterOpen, setEncounterOpen] = useState<'town' | 'start' | null>(null);
  useLinesShown(linesRef, db, pieces, hoards.isOpen || person.isOpen);
  // Read only where the place's words name a request (#2417): the page has no line of its own for them.
  const cardData = cardEntry?.data;
  const asksHere = useMemo(() => (cardData && pack && cardLines ? (hooksLinkedBy(cardData, pack.packId, cardLines.read?.packs ?? null)?.size ?? 0) > 0 : false), [cardData, pack, cardLines]);
  const calls = useSharedCalls(db, campaign.id, asksHere);
  const taps = useBookTaps({
    db,
    user,
    campaignId: campaign.id,
    group,
    standing,
    place: own?.place ?? null,
    pieces,
    chain: reads.chain,
    read: cardLines?.read ?? null,
    packs: { card: pack?.packId ?? null, party: pack?.packId ?? null },
    linked: { places: packPlaces, shown, onPlace: read },
    cardData: cardEntry?.data ?? null,
    hoards,
    person,
    meeting: {
      meet: (...who) => {
        setEncounterOpen(null);
        return meeting.meet(...who);
      },
    },
    units,
    calls,
    explain: blocked.explain,
    onChanged,
    titled,
  });

  // Relocate party is the page's one red button while a place out of the town is read ahead (#2387; mbm-2).
  useHoldAccent(!between && away !== null);
  const paused = useStripIsPaused();
  const relocateAccent = !between && !paused && !editing && !hoards.isOpen && !person.isOpen && !taps.holdsAccent;

  // The strip's: a check that is due, and an open night.
  const strip = useGmScenePage()?.now ?? null;
  const night = strip?.nights.includes(group) === true;
  const mapTile = useTownMapTile({ db, user, campaignId: campaign.id, place, waits: coming || opening, packPlaces });
  const inside = town && packPlaces ? placesInside(packPlaces, town) : [];
  const partyAt = town && current && !samePlace(current, town) ? `place:${current.entryId}` : null;
  const moveParty = async (to: PackPlace): Promise<boolean> => {
    if (night) blocked.explain(NIGHT_WORDS.open, '');
    else if (coming) explainStill();
    else return actions.move({ kind: 'pack', place: to });
    return false;
  };
  const common = cardLines ? commonOf(cardLines.read, town, rules, place?.settlement?.size) : [];
  const sceneMover = useSceneMover();
  const start = useStartFromTown();
  // A road out of the town: its page has Start expedition, the one filled button there (#2457), so "Move all here" is quiet.
  const startHere = !away && shown && !samePlace(shown, town) && cardEntry?.data?.wayOut === true ? start : null;
  const townMap = useGmTownMap({
    db,
    user,
    campaignId: campaign.id,
    group,
    townId,
    visitId: !between && place?.id === townId ? row.id : null,
    packPlaces,
    town,
    shown,
    people: between ? people : people.map((person) => ({ ...person, at: partyAt })),
    moveParty: between ? null : moveParty,
    quietMove: startHere !== null,
    common,
    regionalTables,
    onStart: start,
    explain: blocked.explain,
    onRead: read,
    onChanged,
  });

  useGmScenePageGroup(group);
  // The Encounter tile: the town's own checks, and from there the encounter's own sheet.
  const townChecks = useTownEncounter({ db, user, campaignId: campaign.id, group, town, now: strip?.town ?? null, askWho: inIt.ask, explain: blocked.explain, onChanged });
  const openEncounter = useCallback(() => setEncounterOpen('town'), [setEncounterOpen]);
  useGmScenePageEncounter(openEncounter);
  const meetable = useMemo(
    () => (!coming && cardLines ? { meetables: meetablesAt(pieces, pack && { packId: pack.packId, entryId: pack.entryId, data: cardData ?? {} }, cardLines.read), read: cardLines.read } : null),
    [coming, cardLines, pieces, pack, cardData],
  );

  // Out of the town, on the GM's word: Relocate at a place read ahead, which asks the turns first, or the caller's ask.
  const relocate = useTownRelocate({ db, user, campaignId: campaign.id, expeditionId, group, groupLabel, away, placeId: place?.id ?? null, night, coming, units, places: packPlaces, chain: reads.chain, regionalTables, entries: cardLines?.read ?? null, move: actions.move, explain: blocked.explain, onChanged });
  const moveTo = (at: PackPlace, ask: string | null = null) => actions.move({ kind: 'pack', place: at }, undefined, ask);
  const moveNoTime = async (to: MoveRequest['to'], openLock: () => Promise<boolean>, ask: string | null = null): Promise<boolean> => {
    const far = placeAt(to);
    if (night) blocked.explain(NIGHT_WORDS.open, '');
    else if (coming) explainStill();
    else if (!far) blocked.explain(packPlaces ? "That place isn't in an attached pack any more." : 'Still reading the pack…', '');
    else if (await openLock()) return moveTo(far, ask);
    return false;
  };

  const more = useWatchTile(db, cardEntry && shown?.settlement ? cardEntry.data : null, pack?.packId ?? '', cardLines, reads);
  const [tilesSlot, setTilesSlot] = useState<HTMLElement | null>(null);
  const makePlace = async () => {
    const entry = pack && (await readableEntryAtHand(db, { userId: user.id, campaignId: campaign.id }, pack.packId, pack.entryId));
    if (!entry) return { ok: false as const, reason: 'failed' as const, message: `Couldn't read ${shown?.name ?? 'this place'} from its pack. Check your connection and try again.` };
    return runCommand(registry, db, user, placeFromPack, { campaignId: campaign.id, entry, regionalTables });
  };
  const placeName = shown ? keyedName(shown.key, shown.name) : (place?.name ?? '');
  const bookKey = pack ? `${pack.packId}/${pack.entryId}` : '';
  const retry = () => {
    readAgain();
    if (reading) reads.retryAhead();
    else reads.retry();
  };
  const book = cardComing ? (
    <SkeletonRows rows={5} label="Reading the place" />
  ) : cardEntry && pack ? (
    <PlaceBook
      key={bookKey}
      db={db}
      user={user}
      campaignId={campaign.id}
      data={cardEntry.data}
      packId={pack.packId}
      entryId={cardEntry.packEntryId}
      read={cardLines?.read ?? null}
      eyes={coming ? { coming: explainStill, group } : away ? { ahead: () => blocked.explain(NOT_HERE.title, NOT_HERE.why), group } : eyeRefused ? { blocked: () => blocked.explain(eyeRefused.title, eyeRefused.why), group } : { placeId: own?.place?.id ?? null, group, make: { key: bookKey, place: makePlace } }}
      explain={blocked.explain}
      onTap={taps.tapBox}
      onCreature={(id, button, box) => taps.openEntry('statBlock', id, button, box)}
      onTable={(id, button) => taps.openRows(id, 'card', button)}
      giving={taps.giving}
      links={taps.links}
      traps={{ group, placeId: own?.place?.id ?? null, party, held: trapRefused, onDone: onChanged }}
      tiles={{ slot: tilesSlot, place: `${campaign.id}/${bookKey}`, more, onSheet }}
    />
  ) : (
    fromPack && <TownUnread onRetry={retry} />
  );

  // The places up from the one shown. A town that nothing holds stands there itself, or its own places had no way in.
  const above = shown && packPlaces ? ancestorsOf(packPlaces, shown).reverse() : [];
  const trail = above.length === 0 && inside.length > 0 && town ? [town] : above;
  // The town's name over a place in it leads back to the town's own page, and moves nobody (TWN2; r27). On that page itself it opens the list.
  const backToTown = (at: PackPlace) => samePlace(at, town) && !samePlace(shown, town);
  const card = (
    <section className="place-page__card" aria-label={away ? `Reading ahead: ${placeName}` : placeName}>
      {away && <ReadAheadBar partyAt={current ? keyedName(current.key, current.name) : (place?.name ?? '')} relocate={{ words: relocate.words, accent: relocateAccent, onTap: () => void relocate.tap() }} onBack={back} />}
      {townMap.moveHere}
      {opening ? (
        <span className="town-page__trail-waiting" aria-hidden="true">
          <span className="skeleton__row" />
        </span>
      ) : (
        <PlaceTrail up={trail} inPlace={backToTown} onOpen={(at) => (backToTown(at) ? read(at) : setFinding(at))} />
      )}
      <h2 className="place-page__name">{placeName}</h2>
      {book}
    </section>
  );

  const onTownsPage = !away && (shown ? samePlace(shown, town) : true);
  const onEncounter = (tile: Element) => (coming ? explainStill(tile) : openEncounter());
  const unread = fromPack && !packPlaces && packTried;
  const places = mapTile.noMap && ((inside.length > 0 && !!town) || unread);
  const onPlaces = (tile: Element) => (town ? townMap.openPlaces() : blocked.explain(TOWN_UNREAD, '', tile));

  return (
    <BookFaces>
      <div className="town-page">
        {phone && (
          <div className="town-page__area" data-area="notices">
            <GmNoticeTiles />
          </div>
        )}
        <div ref={fold?.setFirst} className="town-page__area" data-area="top">
          <GmTownTop opening={opening} checkDue={townChecks.due} onEncounter={onEncounter} onPlaces={places ? onPlaces : null} map={mapTile.tile(townMap.map)} noMap={mapTile.noMap} held={mapTile.held} />
        </div>
        <div className="town-page__area" data-area="actions">
          {opening && <GreyTiles />}
          {!opening && !away && <GmTownTrade key={onTownsPage ? '' : bookKey} db={db} user={user} campaign={campaign} read={settingUnread ? null : (cardLines?.read ?? null)} packPlaces={fromPack ? packPlaces : []} town={town} common={common} lifestyle={lifestyle} at={onTownsPage ? null : shown} placeId={own?.place?.id ?? null} makePlace={makePlace} unread={unread ? retry : settingUnread} parts={townMap.trade} explain={blocked.explain} />}
          {startHere && <WayOutTile word={START_EXPEDITION} onTap={startHere} />}
        </div>
        <div className="town-page__area" data-area="card">
          {!phone && <GmNoticeTiles />}
          <EncounterStage place={card} name={placeName || 'the place'} />
        </div>
        <div className="town-page__area" data-area="tiles">
          <div ref={setTilesSlot} className="town-page__tiles" />
          {cardComing && !opening && <GreyTiles />}
          {foot}
        </div>
      </div>
      {finding && packPlaces && <PlacesSheet of={finding} places={packPlaces} partyAt={current} onRead={read} onClose={() => setFinding(null)} />}
      {townMap.sheet}
      {relocate.sheet}
      {blocked.sheet}
      {encounterOpen === 'town' && <TownEncounterSheet checks={townChecks} onRead={(id, button, home) => taps.openEntry('statBlock', id, button, undefined, home)} onStart={(row) => (between && eyeRefused ? blocked.explain(eyeRefused.title, eyeRefused.why, row) : setEncounterOpen('start'))} onClose={() => setEncounterOpen(null)} />}
      {encounterOpen === 'start' && <EncounterSheet group={group} here={meetable} first={between ? 'location' : 'table'} onMeet={(picked, button) => meeting.meet(picked, button, true)} onClose={() => setEncounterOpen(null)} />}
      {inIt.sheet}{meeting.sheet}
      {own?.place && editing && (
        <EditPiece
          key={`edit:${editing.id}:${editing.version}`}
          editing={editing}
          who={who}
          onSave={(kind, text) => actions.edit(editing, kind, text)}
          onRemove={() => void actions.remove(editing)}
          say={sayDropped}
          onReopen={() => setEditing(editing)}
          onClose={() => setEditing(null)}
        />
      )}
      {expeditionId && <GmSuggestions db={db} user={user} campaignId={campaign.id} group={group} night={night} onTravel={() => (trail[0] ? setFinding(trail[0]) : opening ? blocked.explain('Still reading the pack…', '') : unread ? blocked.explain(TOWN_UNREAD, '') : blocked.explain('No place lies around this town.', 'End the expedition here, then start the next one from the town.'))} onRest={(length) => sceneMover()?.rest(group, length)} />}
      <CallerAsks db={db} user={user} campaignId={campaign.id} expeditionId={expeditionId} group={group} onNoTime={moveNoTime} />
      {/* A town lies under the open sky, so its sheet has no Outdoors switch (`outdoors: null`; #2432). */}
      <ExploringOffer now={coming ? null : { placeId: place?.id ?? null, way: between ? null : 'wilderness', outdoors: null, groupLabel, expeditionId, settlement: true }} />
      {hoards.sheets}
      {person.sheets}
      {taps.sheets}
    </BookFaces>
  );
}
