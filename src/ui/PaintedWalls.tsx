// The wall painted over secret doors not found yet, on the GM's Players' view (#1593; dungeon-maps story 32): the same
// patches as the players' copy (wallPatches.ts), drawn from the map's own picture, so the view shows what players see.
import { useId } from 'react';
import { copyScale } from '../modules/expedition/playersMap.ts';
import { wallPatches, type PatchGrid } from '../modules/expedition/wallPatches.ts';

export function PaintedWalls({ src, picture, doors, grid }: {
  src: string;
  picture: { width: number; height: number };
  doors: PatchGrid['doors'];
  grid: PatchGrid & { pixels: number };
}) {
  const id = useId();
  return wallPatches(doors, copyScale(picture, grid), grid).map((patch, i) => (
    <g key={i} className="big-map__painted" clipPath={`url(#${id}-${i})`}>
      <clipPath id={`${id}-${i}`}>
        <polygon points={patch.corners.map((c) => `${c.x},${c.y}`).join(' ')} />
      </clipPath>
      <image href={src} width={picture.width} height={picture.height} transform={`matrix(${patch.transform.join(' ')})`} />
    </g>
  ));
}
