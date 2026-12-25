// The new Player tab's level tile (#1833): today's level block, the class's form switch under it as built. #1842 puts the
// name on it and gives it its glow.
import type { Ref } from 'react';
import { Tile, TileGrid } from '../../ui/TileGrid.tsx';

export function PlayerPageLevel({ place }: { place: Ref<HTMLDivElement> }) {
  return (
    <TileGrid className="player-tiles">
      <Tile cols={4} className="player-tiles__level" ref={place} />
    </TileGrid>
  );
}
