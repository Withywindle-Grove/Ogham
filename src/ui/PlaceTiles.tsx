// Where a thing can go, on its pop-up on the Pack tab (docs/specs/pack-tab.md, PKT5; #1875; pkb-3, pkb-5; page 100, 100-P5,
// P6, P8, P27, Q5, approved 2026-12-22): one strip of small raised tiles, an icon and a name each. The one the thing is in
// has the selected look. A full one looks grey and sunken; it stays a button, and its tap must say why.
import { Icon } from './icons.tsx';
import type { SetIconName } from './iconSet.ts';
import './PlaceTiles.css';

export interface PlaceTile {
  key: string;
  icon: SetIconName;
  name: string;
  /** The thing is here now. */
  current: boolean;
  /** No room for the thing: `onPick` says why. */
  full: boolean;
  /** Given the tapped tile, for the pop-up that says why. */
  onPick: (tile: Element) => void;
}

export function PlaceTiles({ label, places }: { label: string; places: readonly PlaceTile[] }) {
  return (
    <div className="place-tiles" role="group" aria-label={label}>
      {places.map((place) => (
        <button
          key={place.key}
          type="button"
          className={['tile-surface place-tile', place.current && 'place-tile--current', place.full && 'place-tile--full'].filter(Boolean).join(' ')}
          aria-current={place.current || undefined}
          aria-disabled={place.full || undefined}
          onClick={(event) => place.onPick(event.currentTarget)}
        >
          <span className="place-tile__icon">
            <Icon name={place.icon} size={28} />
          </span>
          <span>{place.name}</span>
        </button>
      ))}
    </div>
  );
}
