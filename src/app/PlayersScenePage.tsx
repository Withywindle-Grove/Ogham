// The players' Scene (scene-build SB14, "The same frame"; #1683; page 97, 97-P1, 97-P3, approved 2026-12-21, and the
// phone's 97-Q1, 97-Q2 by Claude): the GM's frame for the players. At the left the place's card; at the right the top
// row of tiles, the map, the marching order and the bottom row (PlayersSceneTiles.tsx). On a phone one column: the two
// rows of tiles, the marching order, the card, the map. `PartyGroups` fills it.
//
// Until their own tickets today's other parts stand under the card: the part of the day between expeditions, a town's
// parts, a day's travel and camp. No frame draws them.
//
// The card is PlayersPlaceCard.tsx (#1688). A group at no place the players' reads name has `SomewhereNew` in its stead.
import { createContext, useContext, type ReactNode } from 'react';
import type { Fact } from '../modules/expedition/sceneTop.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { Tile } from '../ui/TileGrid.tsx';
import '../ui/TileGrid.css';
import { SkeletonRows } from '../ui/parts.tsx';
import { PlayersNotices } from './PlayersNotices.tsx';
import { PlayersNoticesContext } from './playersNotices.ts';
import { PlayersSuggestionsContext } from './playersSuggestions.ts';
import { PlayersPicturesContext } from './playersPictures.ts';
import { FactTile } from './SceneBand.tsx';
import type { WeatherInTown } from './WeatherCard.tsx';
import { useWide } from './useWide.ts';
import './PlayersScenePage.css';

/**
 * The page's areas, in the phone's order, in the book's faces: the top row, the bottom row, the marching order, the
 * place's card with what stands under it, the map. The stylesheet places them on a wider screen. An empty area takes no
 * room. `card` and `map` are tile grids: what stands in them is a `PlayersTile`, or a row across (`players-page__across`).
 * The player's notices (#1689) come first on a phone (97-Q4), and stand over the place's card on anything wider (97-P1):
 * in two columns inside its area, so their height never stretches the right column's. `group`: whose pictures stand
 * first among them (#1673).
 */
export function PlayersScenePage({ group, top, bottom, marching, card, map }: { group?: number; top?: ReactNode; bottom?: ReactNode; marching?: ReactNode; card?: ReactNode; map?: ReactNode }) {
  const wide = useWide();
  const hasNotices = useContext(PlayersNoticesContext) !== null;
  const hasPictures = useContext(PlayersPicturesContext) !== null;
  const hasSuggestions = useContext(PlayersSuggestionsContext) !== null;
  const notices = (hasNotices || hasPictures || hasSuggestions) && <PlayersNotices group={group} />;
  return (
    <BookFaces>
      <div className="players-page">
        {!wide && notices && (
          <div className="players-page__area" data-area="notices">
            {notices}
          </div>
        )}
        <div className="players-page__area" data-area="top">
          {top}
        </div>
        <div className="players-page__area" data-area="bottom">
          {bottom}
        </div>
        <div className="players-page__area" data-area="marching">
          {marching}
        </div>
        <div className="players-page__area tile-grid" data-area="card">
          {wide && notices && <div className="players-page__across players-page__notices">{notices}</div>}
          {card}
        </div>
        <div className="players-page__area tile-grid" data-area="map">
          {map}
        </div>
      </div>
    </BookFaces>
  );
}

/**
 * A card of the page as a tile across its column (la-7; 79-12): the tile's tint and corner, the card's own words and
 * name inside. `rows` 2 for the map, the column's big tile. `className` names the tile, for a later loop to extend.
 */
export function PlayersTile({ rows = 1, className, children }: { rows?: 1 | 2; className?: string; children: ReactNode }) {
  return (
    <Tile cols={4} rows={rows} phone="full" flush className={className ? `players-page__tile ${className}` : 'players-page__tile'}>
      {children}
    </Tile>
  );
}

/**
 * A card of the page in its tile across its area. With a `label` it
 * is a named section; without one it is a plain box around a part that names itself.
 */
export function PlayersSceneCard({ label, rows, className, children }: { label?: string; rows?: 1 | 2; className?: string; children: ReactNode }) {
  return (
    <PlayersTile rows={rows} className={className}>
      {!label ? (
        <div className="players-page__card">{children}</div>
      ) : (
        <section className="players-page__card" aria-label={label}>
          {children}
        </section>
      )}
    </PlayersTile>
  );
}

/**
 * The Scene's facts for the players' page (la-7; LA6): the same facts the band's row shows elsewhere, from the same
 * reads, with the same taps. The page draws the weather and the light as tiles of its top row, the part of the day (between
 * expeditions) under its card; while it shows, the band draws no row of them. The Scene's time part (`SceneTime`) provides them round the page.
 */
export interface PlayersSceneFactsView {
  facts: readonly Fact[];
  onOpen: (id: Fact['id']) => void;
  /** Said by the page while it shows, its loading too, so the band leaves its own row of facts out. */
  claim: (on: boolean) => void;
  /**
   * A prompt in the slot over the page holds the screen's accent (a request): the players' Move on goes
   * plain (one accent a screen; review of PR 1056, finding 2).
   */
  slotAccent?: boolean;
  /** The Weather tile of a town's page (#2246); null in a campaign with no weather rules. */
  townWeather?: Fact | null;
  /** Said by a town's page while it shows, for the GM's view as a player: whether that player enters its weather. */
  claimTown?: (inTown: WeatherInTown) => void;
}

/** The facts for the players' page; null where the Scene draws no players' page, or before the time is read. */
export const PlayersSceneFactsContext = createContext<PlayersSceneFactsView | null>(null);

/**
 * The facts the top row has no tile for, under the place's card: the part of the day, between expeditions only. On an
 * expedition there is none (SB14, reading 9; 97-P1; #2178): the header says the turn and the day.
 */
export function PlayersSceneFacts({ view }: { view: PlayersSceneFactsView | null }) {
  if (!view) return null;
  const { onOpen } = view;
  const others = view.facts.filter((f) => f.id !== 'weather' && f.id !== 'light');
  if (others.length === 0) return null;
  return (
    <div role="group" aria-label="The time" className="players-facts tile-grid">
      {others.map((f) => (
        <Tile key={f.id} cols={2} phone="half" flush className="players-facts__fact">
          <FactTile fact={f} onOpen={() => onOpen(f.id)} />
        </Tile>
      ))}
    </div>
  );
}

/** The place's card of a group at no place it can read of: said in one line, then what is shared with it (`children`). */
export function SomewhereNew({ children }: { children?: ReactNode }) {
  return (
    <PlayersSceneCard label="Where you are">
      <p className="players-page__over" aria-hidden="true">
        Where you are
      </p>
      <h3 className="players-page__name">Somewhere new</h3>
      <p className="players-page__line">Your GM hasn’t described this place yet.</p>
      {children}
    </PlayersSceneCard>
  );
}

/** The page's loading (PL9): still bars where the marching order and the card will be. */
export const PLAYERS_SCENE_WAITING = {
  marching: (
    <PlayersSceneCard>
      <SkeletonRows rows={2} label="Loading the marching order" />
    </PlayersSceneCard>
  ),
  card: (
    <PlayersSceneCard>
      <SkeletonRows rows={3} label="Loading where you are" />
    </PlayersSceneCard>
  ),
};

export function PlayersSceneLoading() {
  return <PlayersScenePage {...PLAYERS_SCENE_WAITING} />;
}
