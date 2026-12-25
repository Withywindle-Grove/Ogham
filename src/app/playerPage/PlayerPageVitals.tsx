// The new Player tab's vitals and scores (#1833; 99-P1, U1): hit points, Armour class and Attack; the light beside
// Movement; Scores; Saves, a save bonus's line under its heading as built. #1834 redraws them, moves the load to the
// page's foot and makes Movement one figure.
import type { ComponentProps, Ref } from 'react';
import { PlayerSheetTiles } from '../player/PlayerTiles.tsx';
import { PlayerVitals } from '../player/PlayerVitals.tsx';
import { Tile, TileGrid } from '../../ui/TileGrid.tsx';

export type VitalsData = ComponentProps<typeof PlayerVitals>;

export function Vitals({ data }: { data: VitalsData }) {
  return <PlayerVitals {...data} />;
}

export function LightAndMovement({ light, movement }: { light: Ref<HTMLDivElement>; movement: Ref<HTMLDivElement> }) {
  return (
    <TileGrid className="player-tiles player-sheet-tiles player-page__light-movement">
      <Tile cols={2} className="player-tiles__light" ref={light} />
      <div className="player-sheet-tiles__place" ref={movement} />
    </TileGrid>
  );
}

export function Scores({ place }: { place: Ref<HTMLDivElement> }) {
  return <PlayerSheetTiles place={place} />;
}

export function Saves({ place }: { place: Ref<HTMLDivElement> }) {
  return <PlayerSheetTiles place={place} />;
}
