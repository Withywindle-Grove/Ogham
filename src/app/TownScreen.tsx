// A player's town line (06 Components "Town screen"; its players' version): the places in town the GM shows their group,
// open or closed, and nothing else (the device never receives the rest: public.scene_town). The GM's old town screen
// that lived here (M5b step 6c) was on no screen since loop 5b piece F (#273): the GM's place page draws `GmTownParts`;
// it was removed in the review fixes of fixes loop 3 (nit 1).
import { playerWords, shownInPlay, townPlacesOf, type TownRules } from '../modules/expedition/town.ts';
import type { SceneTown } from '../modules/expedition/townPlaces.ts';
import './PlaceCard.css';
import './TownScreen.css';

/**
 * A player's town (Town on Scene, 06): the places in town the GM shows their group, each with what it does and
 * whether it's open; nothing before the first one. `named` puts the town's name on top (in town, where no place line
 * is above it).
 */
export function TownLine({ town, rules, named }: { town: SceneTown | null; rules: TownRules | null; named: boolean }) {
  const shown = town ? shownInPlay(town.places, rules) : [];
  if (!town || shown.length === 0) return null;
  const places = townPlacesOf(rules);
  return (
    <section className="place-line town-line" aria-label={`In ${town.name}`}>
      {named && <h3 className="place-line__name">{town.name}</h3>}
      <h4 className="label">Places in town</h4>
      <ul className="town__list">
        {shown.map((p) => (
          <li key={p.key} className="town-line__place">
            <span className="place-card__piece-text">{p.name}</span>
            <span className="place-card__piece-kind">{playerWords(p, places)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
