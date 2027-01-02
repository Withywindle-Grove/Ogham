// A player's page of a town (#2248; docs/specs/town.md, TWN3 and "What each player may read"; mockups M56, M57, M84, M88,
// M107, M110, M112, M115, M117 and M120, approved 2026-12-27), for the place where the player's own character is: the town,
// or a place in it. It stands in the frame of the GM's page (GmTownPage.tsx) and shares its parts:
//   Over the card: until when the character rests, or what their nights gave (PlayersTownRest.tsx; M126, M128, M146).
//   The card (PlayersPlaceCard.tsx): the name, and the words the GM opened, whole. A person's name is plain words.
//   The top row: Weather, where the setting has it (M57; WeatherTile.tsx), and the group's shared map. With none, Places
//   where the player knows a place here, else a grey Map (M110).
//   Behind both, #2250's: pick a place, then Move on (PlayersTownMap.tsx).
//   The action tiles (TownTrade.tsx, #2256): Shops and Services on the town's own page; at a place that sells something, a
//   tile for it.
//   The full tiles: the boxes and the rules open to this player, all of one look.
// Nothing of the marching order, the caller, light, Rules, Next turn or Move on (twn-2).
//
// Hidden means hidden: everything here is what the player was sent (`PlayersScene.town`, its open words, the group's map).
// A list with nothing in it says "You know of no shops here.", whether the town has none or the GM hides them (L5).
import { useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { PlayersScene } from '../modules/expedition/sceneForPlayers.ts';
import type { PlayersMap } from '../modules/expedition/placeMap.ts';
import { keyedName } from '../modules/expedition/placeTree.ts';
import { SUGGEST_ICONS } from '../modules/expedition/suggestionRows.ts';
import type { PlaceInTown } from '../modules/expedition/townForPlayers.ts';
import { loadTownNames, type TownName } from '../modules/expedition/townNames.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookFaces } from '../ui/BookFaces.tsx';
import { useOnline } from '../ui/creation.tsx';
import { Icon } from '../ui/icons.tsx';
import { OfflineMark, SkeletonRows } from '../ui/parts.tsx';
import { RaisedTile, RaisedTiles } from '../ui/RaisedTile.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { PlayersMapCard } from './PlaceMap.tsx';
import { PlayersNotices } from './PlayersNotices.tsx';
import { PlayersNoticesContext } from './playersNotices.ts';
import { PlayersPicturesContext } from './playersPictures.ts';
import { PlayersPlaceCard, type PlayersPlaceCardProps } from './PlayersPlaceCard.tsx';
import { PlayersSceneFactsContext } from './PlayersScenePage.tsx';
import { PlayersSuggestionsContext } from './playersSuggestions.ts';
import { PlayersTownMap } from './PlayersTownMap.tsx';
import { usePlayersTownRest } from './PlayersTownRest.tsx';
import type { TownPerson } from './TownMap.tsx';
import type { TownOffers } from './townOffers.ts';
import { TownSuggestPlace } from './TownSuggestPlace.tsx';
import { GreyTiles, TownUnread } from './TownTiles.tsx';
import { SUGGEST_A_PLACE, WayOutTile } from './TownWayOut.tsx';
import { PlayersTownTrade, type PlayersTownTradeProps } from './TownTrade.tsx';
import { useWide } from './useWide.ts';
import { WeatherTile } from './WeatherTile.tsx';
import './GmTownPage.css';
import './PlayersTownPage.css';

const TILE_ICON = 56;

/** What a player knows of the town round the place they read. */
export interface TownKnown {
  /** They stand on the town's own page, or at a place that has no name for them, which reads as the town round it (L3). */
  ownPage: boolean;
  /** They can name a place here. */
  places: boolean;
  offers: TownOffers;
}

/** What `actor`, a character of the reader who is in a town between expeditions or stayed there, knows of it; null: not read yet. Pure. */
export function townKnownBy(town: PlayersScene['town'], actor: string): TownKnown | null {
  const at = town.where?.get(actor);
  return at && town.names ? townKnownFrom(town.names.get(at.townId) ?? [], at.at === null) : null;
}

/** What the names that a reader was sent of a town say. Pure. */
export const townKnownFrom = (names: readonly TownName[], ownPage: boolean): TownKnown => ({
  ownPage,
  places: names.some((n) => !n.common),
  offers: { shops: names.some((n) => n.shop), services: names.some((n) => n.service) },
});

/**
 * The names of the towns where the reader's groups stand on an expedition, by group: the Scene's own read has them between
 * expeditions only. Read with every log line; null until the first answer, and a failed read keeps the last good one.
 * `unread`: the first got no answer; reads again.
 *
 * `inTown`: a group stands in a town itself. Else its place may be one of a town's, which nothing but the names tells: with
 * `places`, where the groups stand, they are read once for each of these, and with every log line only while there are some.
 */
export function useGroupTownNames(db: Db, campaignId: string, inTown: boolean, places: string | null, asPlayer?: string): { names: ReadonlyMap<number, readonly TownName[]> | null; unread: (() => void) | null } {
  const logVersion = useLogVersion();
  const [names, setNames] = useState<ReadonlyMap<number, readonly TownName[]> | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const on = inTown || places !== null;
  const follows = inTown || failed || !!names?.size;
  const log = follows ? logVersion : 0;
  useEffect(() => {
    if (!on) return;
    let live = true;
    void loadTownNames(db, campaignId, asPlayer).then((read) => {
      if (!live) return;
      setFailed(read === null);
      if (read) setNames(read);
    });
    return () => {
      live = false;
    };
  }, [db, campaignId, on, asPlayer, places, log, tries]);
  const again = () => {
    setFailed(false);
    setTries((n) => n + 1);
  };
  return { names: on ? names : null, unread: on && failed && !names ? again : null };
}

/**
 * Whether a reader's page is a town's: `own`, their character is in one between expeditions or stayed there; `groupInTown`,
 * their group stands in one on an expedition. Pure.
 */
export const onTownsPage = (own: boolean, groupInTown: boolean): boolean => own || groupInTown;

/** The page's areas, in the phone's order (GmTownPage.css): the notices, the top row, the action tiles, the card, the tiles. */
function Frame({ group, own, top, actions, card, tiles }: { group: number | null; /** The character's own notice, over the group's (M126). */ own?: ReactNode; top: ReactNode; actions?: ReactNode; card: ReactNode; tiles?: ReactNode }) {
  const wide = useWide();
  const [notices, pictures, suggestions] = [useContext(PlayersNoticesContext), useContext(PlayersPicturesContext), useContext(PlayersSuggestionsContext)];
  const said = group !== null && (notices !== null || pictures !== null || suggestions !== null) && <PlayersNotices group={group} />;
  return (
    <BookFaces>
      <div className="town-page town-page--player">
        {!wide && (own || said) && (
          <div className="town-page__area" data-area="notices">
            {own}
            {said}
          </div>
        )}
        <div className="town-page__area" data-area="top">
          {top}
        </div>
        <div className="town-page__area" data-area="actions">
          {actions}
        </div>
        <div className="town-page__area" data-area="card">
          {wide && own}
          {wide && said}
          {card}
        </div>
        <div className="town-page__area" data-area="tiles">
          {tiles}
        </div>
      </div>
    </BookFaces>
  );
}

/** The page while it is read (M115). */
export const PlayersTownLoading = () => (
  <Frame
    group={null}
    top={<GreyTiles wide />}
    actions={<GreyTiles />}
    card={
      <div className="players-page__card tile-surface">
        <SkeletonRows rows={5} label="Loading where you are" />
      </div>
    }
  />
);

/** The place could not be read and the device holds none of it (M117). */
export const PlayersTownUnread = ({ onRetry }: { onRetry: () => void }) => (
  <Frame
    group={null}
    top={null}
    card={
      <section className="players-page__card tile-surface" aria-label="Where you are">
        <TownUnread onRetry={onRetry} />
      </section>
    }
  />
);

export interface PlayersTownPageProps extends Pick<PlayersPlaceCardProps, 'bookRows' | 'visited' | 'knowledge' | 'rules' | 'picture'> {
  db: Db;
  userId: string;
  campaignId: string;
  group: number;
  /** The place the character is at. `placeId` '' while nothing there is open to them; `name` '': there is none to tell. */
  place: { placeId: string; name: string };
  /** The shared map of the group, for one who is with it; null: none. */
  map: PlayersMap | null;
  /** Null: not read yet since a change. */
  known: TownKnown | null;
  /** For Move on (#2250): who signs its command, whose page this is, the town, its names and the characters there. */
  moves: { user: CurrentUser; reader: string; asPlayer?: string | undefined; townId: string | null; /** On an expedition with the party at a place of the town: its name, as this player was sent it. */ stands: string | null; names: readonly TownName[]; /** The town's name for this player, where the read has it. */ townName: string | null; people: readonly TownPerson[]; /** They may suggest where to go next (#2255): their character is in the town, and no expedition is under way. */ suggests: boolean };
  /** For the action tiles (#2256): the setting's towns, the character whose page this is, and a new read of names that got no answer. */
  trade: Pick<PlayersTownTradeProps, 'rules' | 'lifestyle' | 'character' | 'unread'>;
  /** Under the card: today's parts of a day's travel. */
  foot?: ReactNode;
}

/** The place where `actor`, a character of the reader, is, with its number on the map where the reader was told it (M56). Pure. */
export function placeInTown(town: PlayersScene['town'], actor: string, here: PlaceInTown, visited: PlayersPlaceCardProps['visited']): { placeId: string; name: string } {
  // An answer kept from before the name was sent (#2248) has it among the visited places, while something is open there.
  const name = here.name ?? visited.find((p) => p.placeId === here.placeId)?.name ?? '';
  return { placeId: here.placeId ?? '', name: name && keyedName(town.where?.get(actor)?.at?.mapNumber, name) };
}

/** In the trail of a player who was sent no name of the town they are in. */
const THE_TOWN = 'The town';

/** The town round a place in it: its name in the trail, and its id among the visited places, where it has one. */
interface TownRound {
  name: string;
  placeId: string | null;
}

/**
 * The town where no read names it, as on an expedition: the nearest place above that is no region and no place of the town
 * itself. Above a place with open words the town is always among them (private.known_entry_name); with none, it has no name
 * here. Pure.
 */
export function townRound(visited: PlayersPlaceCardProps['visited'], placeId: string, names: readonly TownName[]): TownRound {
  const above = visited.find((p) => p.placeId === placeId)?.above ?? [];
  const inTown = (name: string) => names.some((n) => !n.common && n.name === name);
  const near = [...above].reverse().find((p) => p.kind !== 'region' && !inTown(p.name));
  return near ? { name: near.name, placeId: visited.find((v) => v.at === near.at)?.placeId ?? null } : { name: THE_TOWN, placeId: null };
}

export function PlayersTownPage({ db, userId, campaignId, group, place, map, known, moves, trade, foot, ...card }: PlayersTownPageProps) {
  const online = useOnline();
  const blocked = useBlockedSheet();
  const rest = usePlayersTownRest({ db, user: moves.user, campaignId, character: trade.character, asPlayer: moves.asPlayer });
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const { suggests, townName, ...ofTown } = moves;
  const { id, ownerUserId } = trade.character;
  const onSuggest = suggests && moves.townId !== null ? () => setSuggesting(true) : null;
  // The road where they stand, by what they were sent of it: a hidden one says nothing.
  const at = moves.people.find((person) => person.id === id)?.at ?? null;
  const onRoad = at !== null && moves.names.some((name) => name.key === at && name.wayOut);
  // At a place in the town its name leads to the town's own page, with its Shops and Services (TWN2; r27). Reading moves nobody:
  // once the character or the party moves on, the page is the new place's. While who is where is read again (another
  // character moved, say), nobody is known to have moved: the town's page stays.
  const spot = at ?? moves.stands;
  const [readFrom, setReadFrom] = useState<{ spot: string; town: TownRound } | null>(null);
  if (readFrom && known && readFrom.spot !== spot) setReadFrom(null);
  const readsTown = readFrom !== null && (readFrom.spot === spot || (!known && spot === null));
  const ofPlace = (): TownRound => (townName === null ? townRound(card.visited, place.placeId, moves.names) : { name: townName, placeId: moves.townId });
  const townHere = spot !== null ? ofPlace() : readsTown ? readFrom.town : null;
  const round = townHere && { ...townHere, reading: readsTown, onRead: () => spot !== null && setReadFrom({ spot, town: townHere }), onBack: () => setReadFrom(null) };
  const townMap = { db, campaignId, group, stays: map?.town ?? null, explain: blocked.explain, onSuggest, ...ofTown, names: known && moves.names };
  const explain = (words: string) => (event: { currentTarget: Element }) => blocked.explain(words, '', event.currentTarget);
  const mapIcon = <Icon name="treasure-map" size={TILE_ICON} />;
  // The Weather tile, where the setting has weather (twn-5): the map's then has twice its width (M57).
  const facts = useContext(PlayersSceneFactsContext);
  const claimTown = facts?.claimTown;
  const enters = moves.townId !== null || 'reads';
  useLayoutEffect(() => {
    if (!claimTown) return;
    claimTown(enters);
    return () => claimTown(false);
  }, [claimTown, enters]);
  const weather = facts?.townWeather && <WeatherTile weather={facts.townWeather} onTap={() => facts.onOpen('weather')} />;
  const columns = weather ? 3 : 2;
  const top = map ? (
    <RaisedTiles columns={columns} label="The town now">
      {weather}
      <div className="town-page__map">
        <PlayersMapCard db={db} campaignId={campaignId} map={map} label="The map" town={(given) => <PlayersTownMap {...townMap} given={given} onClose={given.onClose} />} />
      </div>
    </RaisedTiles>
  ) : !known ? (
    <GreyTiles wide />
  ) : (
    <RaisedTiles columns={columns} label="The town now">
      {weather}
      {known.places ? (
        <RaisedTile wide icon={mapIcon} word="Places" onClick={() => setListOpen(true)} />
      ) : (
        <RaisedTile wide unavailable icon={mapIcon} word="Map" onClick={explain('You have no map of this place.')} />
      )}
    </RaisedTiles>
  );
  return (
    <>
      <Frame
        group={group}
        own={rest}
        top={top}
        actions={
          <>
            <PlayersTownTrade db={db} campaignId={campaignId} {...ofTown} {...trade} townPage={readsTown} names={known && moves.names} explain={blocked.explain} />
            {onRoad && !readsTown && onSuggest && <WayOutTile icon={SUGGEST_ICONS.travel} word={SUGGEST_A_PLACE} onTap={onSuggest} />}
          </>
        }
        card={
          <>
            <PlayersPlaceCard {...card} here={{ placeId: place.placeId, name: place.name || 'Somewhere new' }} town={{ slot, userId, campaignId, mark: online ? null : <OfflineMark />, round }}>
              {!place.name && <p className="players-page__line">Your GM hasn’t described this place yet.</p>}
            </PlayersPlaceCard>
            {foot}
          </>
        }
        tiles={<div ref={setSlot} className="town-page__tiles" />}
      />
      {listOpen && (
        <BookFaces>
          <PlayersTownMap {...townMap} given={null} onClose={() => setListOpen(false)} />
        </BookFaces>
      )}
      {suggesting && moves.townId !== null && (
        <TownSuggestPlace
          db={db}
          user={moves.user}
          campaignId={campaignId}
          character={{ id, campaignId, ownerType: 'user', ownerUserId, approval: 'approved', archived: false }}
          group={group}
          townId={moves.townId}
          {...(moves.asPlayer ? { viewed: moves.asPlayer } : {})}
          onClose={() => setSuggesting(false)}
        />
      )}
      <BookFaces>{blocked.sheet}</BookFaces>
    </>
  );
}
