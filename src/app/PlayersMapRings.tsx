// The caller's rings on their map (#2390; mbm-6; Francis, 2026-12-28: "player suggest to gm should be a popup on tap, not
// a button"; frames C1 and C2 of the notes' scratch/move-by-map, approved that day; the phone by Claude): a ring on each
// place that a way of their Travel list leads to, and the small pop-up of a tapped one, with the place, the way's words
// as Travel has them, and Suggest to GM. A way with no spot on the map stays Travel's alone, and so does every way when
// the spots can't be read. The map asks for the spots when it opens, and again when the list changes or the place is read again.
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { capitalised } from '../core/chargeUnit.ts';
import type { MapWay } from '../modules/expedition/placeMap.ts';
import type { SuggestWayRow } from '../modules/expedition/suggestionRows.ts';
import { ButtonRow } from '../ui/ButtonRow.tsx';
import { StepIcon } from '../ui/icons.tsx';
import type { MapRing } from '../ui/MapParts.tsx';
import { PlayersSuggestionsContext, SUGGEST_WORDS } from './playersSuggestions.ts';

const keyOf = ({ way }: SuggestWayRow) => `${way.routeId}|${way.by}`;

/** A ring for each spot, with the rows of Travel that lead there: two ways to one place share its ring. */
export function ringsOf(ways: readonly SuggestWayRow[], spots: readonly MapWay[]): { ring: MapRing; ways: SuggestWayRow[] }[] {
  const rings = new Map<string, { at: MapWay; ways: SuggestWayRow[] }>();
  for (const row of ways) {
    const at = spots.find((s) => s.routeId === row.way.routeId);
    if (!at) continue;
    const id = `${at.x},${at.y}`;
    const there = rings.get(id);
    if (there) there.ways.push(row);
    else rings.set(id, { at, ways: [row] });
  }
  return [...rings].map(([id, { at, ways: rows }]) => {
    const name = rows[0]!.place;
    return { ring: { id, x: at.x, y: at.y, name, said: `Suggest ${name}: ${rows.map((r) => r.words).join('; ')}` }, ways: rows };
  });
}

/** The rings of the open map, the spot of the party's own place (amber, Francis, 2026-12-30), and what a tapped one's pop-up holds; none for anyone but the caller. */
export function useMapRings(): { rings: readonly MapRing[]; here: MapWay | null; ringPopUp: (ring: MapRing, shut: () => void) => ReactNode } {
  const map = useContext(PlayersSuggestionsContext)?.map ?? null;
  // With the list they were read for: a way back leads to another place after a move, so an older list's spots are nobody's.
  const [read, setRead] = useState<{ listed: string; spots: readonly MapWay[] } | null>(null);
  const listed = map?.ways ? [map.at, ...map.ways.map((row) => `${keyOf(row)}|${row.place}`)].join('\n') : null;
  const load = map?.loadSpots;
  const asOf = map?.asOf;
  useEffect(() => {
    if (!load || listed === null) return;
    let live = true;
    // A read that fails keeps what was read for this same list; after a move there is none to keep.
    void load().then((spots) => live && setRead((last) => (spots ? { listed, spots } : last?.listed === listed ? last : null)));
    return () => {
      live = false;
    };
  }, [load, listed, asOf]);
  const spots = map?.ways && read?.listed === listed ? read.spots : [];
  const rings = ringsOf(map?.ways ?? [], spots);
  return {
    rings: rings.map(({ ring }) => ring),
    here: spots.find((spot) => spot.routeId === null) ?? null,
    ringPopUp: (ring, shut) => {
      const tapped = rings.find((r) => r.ring.id === ring.id);
      return tapped && map ? <SuggestPlace ways={tapped.ways} onSuggest={(way) => map.send(way.way) && shut()} /> : null;
    },
  };
}

/** Under the place's name: the one way's words, or the ways to pick from, and the button. */
export function SuggestPlace({ ways, onSuggest }: { ways: readonly SuggestWayRow[]; onSuggest: (way: SuggestWayRow) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = ways.find((way) => keyOf(way) === picked) ?? ways[0]!;
  return (
    <>
      {ways.length === 1 ? <p className="map-ring__words">{capitalised(chosen.words)}</p> : <ButtonRow label="Which way" options={ways.map((way) => ({ value: keyOf(way), label: capitalised(way.words) }))} value={keyOf(chosen)} onChange={setPicked} />}
      <div className="dialog__actions">
        <button type="button" className="button-primary" onClick={() => onSuggest(chosen)}>
          <StepIcon name="travel" size={24} />
          {SUGGEST_WORDS.toGm}
        </button>
      </div>
    </>
  );
}
