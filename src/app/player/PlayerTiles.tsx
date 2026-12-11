import type { Ref } from 'react';
import { Tile, TileGrid } from '../../ui/TileGrid.tsx';
import './PlayerTiles.css';

/**
 * The Player tab's tiles under the vitals (la-5; page 79, 79-11, approved 2026-12-09): the weapon in hand across, an
 * outlined card for each weapon, holding its Attack; then the light and the level side by side (across on a phone).
 * Each is a place another part draws into: At hand the weapon block and the light (`PackScreen`'s `apart`), the hosted
 * sheet the level block (`PlayerSheetParts`). An empty place takes no room; a light or a level alone takes the width.
 */
export function PlayerTiles({ inHand, light, level }: { inHand: Ref<HTMLDivElement>; light: Ref<HTMLDivElement>; level: Ref<HTMLDivElement> }) {
  return (
    <TileGrid className="player-tiles">
      <div className="player-tiles__in-hand" ref={inHand} />
      <Tile cols={2} phone="full" className="player-tiles__light" ref={light} />
      <Tile cols={2} phone="full" className="player-tiles__level" ref={level} />
    </TileGrid>
  );
}
