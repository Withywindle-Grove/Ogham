// The star line (#1837; page 99, 99-P4, 99-Q3, approved 2026-12-22): the heading over what is pinned at the right of the
// Player tab, drawn and not written: a line with a knot in its middle and a star at each end, cut into the page.
import './StarLine.css';

const star = (x: number) => `M${x} 2Q${x + 1.6} 10.4 ${x + 10} 12Q${x + 1.6} 13.6 ${x} 22Q${x - 1.6} 13.6 ${x - 10} 12Q${x - 1.6} 10.4 ${x} 2z`;

/** `label` is all a screen reader hears of it: a heading of the second level. */
export function StarLine({ label }: { label: string }) {
  return (
    <div className="star-line" role="heading" aria-level={2} aria-label={label}>
      <svg viewBox="0 0 460 24" aria-hidden="true">
        <path className="star-line__star" d={`${star(12)}${star(448)}`} />
        <path d="M30 12H190M270 12H430M190 12C204 12 206 3 216 3S228 12 230 12S234 21 244 21S256 12 270 12M190 12C204 12 206 21 216 21S228 12 230 12S234 3 244 3S256 12 270 12" />
      </svg>
    </div>
  );
}
