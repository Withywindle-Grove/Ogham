// The top row of the GM's page of a town (GmTownPage.tsx; #2246; twn-5; M58, M61, M62): Weather where the setting has it
// (twn-59: none, and nothing in its place), Encounter, and the town's map; with no map, Places (twn-16).
import type { ReactNode } from 'react';
import { Icon } from '../ui/icons.tsx';
import { RaisedTile, RaisedTiles } from '../ui/RaisedTile.tsx';
import { EncounterTile, GmWeatherTile } from './GmScenePage.tsx';
import { useGmScenePage } from './gmScenePageNow.tsx';
import { useSceneMover } from './sceneMove.tsx';
import { GreyTiles } from './TownTiles.tsx';

export function GmTownTop({ opening, checkDue, onEncounter, onPlaces, map, noMap, held }: {
  /** Nothing of the town is known yet (M115). */
  opening: boolean;
  checkDue: boolean;
  onEncounter: (tile: Element) => void;
  /** Null: there is a map, or no place to list. */
  onPlaces: ((tile: Element) => void) | null;
  map: ReactNode;
  noMap: boolean;
  /** The map only keeps its room, unseen, while the party moves. */
  held: boolean;
}) {
  const weather = useGmScenePage()?.now?.weather ?? null;
  const mover = useSceneMover();
  if (opening) return <GreyTiles />;
  return (
    <RaisedTiles columns={weather && (onPlaces || !noMap) ? 3 : 2} label="The town now">
      {weather && <GmWeatherTile weather={weather} onTap={() => mover()?.weather()} />}
      <EncounterTile checkDue={checkDue} wide={noMap && !onPlaces && !weather} onTap={onEncounter} />
      {onPlaces && <RaisedTile icon={<Icon name="treasure-map" size={56} />} word="Places" onClick={(e) => onPlaces(e.currentTarget)} />}
      <div className="town-page__map" data-held={held || undefined}>
        {map}
      </div>
    </RaisedTiles>
  );
}
