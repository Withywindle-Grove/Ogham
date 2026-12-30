import { memo, useId } from 'react';
import { SKYLINE_HEIGHT, SKYLINE_WIDTH, skylineShapes, type SkylineSize } from './skyline.ts';
import './Skyline.css';

/**
 * **Skyline** (town TWN6, #2253; twn-15; pictures M105 and M109, approved 2026-12-27): the picture of a town that has none,
 * drawn from the name the reader knows it by and its size (`skylineSizeOf` reads a pack's word). The same name and size
 * always give the same picture. It fills the box it is put in and is cut there, never squeezed, its middle kept. The same
 * in light and dark, as approved. Nothing in it moves, and a screen reader passes it by: the words over it say the town.
 */
export const Skyline = memo(function Skyline({ name, size }: { name: string; size: SkylineSize | null }) {
  const sky = useId();
  return (
    <svg className="skyline" viewBox={`0 0 ${SKYLINE_WIDTH} ${SKYLINE_HEIGHT}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={sky} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" className="skyline__sky-high" />
          <stop offset="0.34" className="skyline__sky-mid" />
          <stop offset="0.62" className="skyline__sky-low" />
        </linearGradient>
      </defs>
      <rect width={SKYLINE_WIDTH} height={SKYLINE_HEIGHT} fill={`url(#${sky})`} />
      {skylineShapes(name, size).map(({ paint, d }, i) => (
        <path key={i} className={`skyline__${paint}`} d={d} />
      ))}
    </svg>
  );
});
