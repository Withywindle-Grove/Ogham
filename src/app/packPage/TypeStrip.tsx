// The strip of type tiles (docs/specs/pack-tab.md, PKT10; #1883; page 100, 100-P21, 100-Q21): All, then each type, an icon
// over its name; the chosen one has the selected look. More types than fit scroll sideways in the strip, never the page.
import { Icon, type IconName } from '../../ui/icons.tsx';
import type { SetIconName } from '../../ui/iconSet.ts';
import './TypeStrip.css';

export interface TypeTile {
  id: string;
  name: string;
  icon: IconName | SetIconName;
}

/** `type` null: All. */
export function TypeStrip({ types, type, onType }: { types: readonly TypeTile[]; type: string | null; onType: (id: string | null) => void }) {
  const tiles: { id: string | null; name: string; icon: TypeTile['icon'] }[] = [{ id: null, name: 'All', icon: 'grid' }, ...types];
  return (
    <div className={tiles.length > 8 ? 'type-strip type-strip--many' : 'type-strip'} role="group" aria-label="Type">
      {tiles.map((t) => (
        <button key={t.id === null ? 'all' : `type:${t.id}`} type="button" className="tile-surface type-strip__tile" aria-pressed={t.id === type} onClick={() => onType(t.id)}>
          <Icon name={t.icon} size={26} />
          <span>{t.name}</span>
        </button>
      ))}
    </div>
  );
}
