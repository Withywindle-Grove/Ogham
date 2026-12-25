// The new Player tab's left (#1833; 99-P1): the weapon in hand, then today's At hand rows. #1835 makes them the pinned
// rows. The rows also hold the light, drawn into its tile (PlayerPageVitals.tsx, `LightAndMovement`).
import type { ComponentProps, Ref } from 'react';
import { PlayerAtHand } from '../player/PlayerAtHand.tsx';
import { TileGrid } from '../../ui/TileGrid.tsx';

export type LeftData = Omit<ComponentProps<typeof PlayerAtHand>, 'apart' | 'lightOneTap'>;

export function InHand({ place }: { place: Ref<HTMLDivElement> }) {
  return (
    <TileGrid className="player-tiles player-page__in-hand">
      <div className="player-tiles__in-hand" ref={place} />
    </TileGrid>
  );
}

export function LeftRows({ data, inHand, light }: { data: LeftData; inHand: HTMLElement | null; light: HTMLElement | null }) {
  return <PlayerAtHand {...data} apart={{ inHand, light }} lightOneTap />;
}
