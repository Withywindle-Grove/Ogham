// A player's suggestions in the component gallery (scene-build SB16; #1690; page 97, 97-P13 to 97-P17, approved
// 2026-12-21): Rest, Wait and Travel to suggest from, and the caller's tile. Invented names.
import type { ReactElement, ReactNode } from 'react';
import { SuggestionTile } from '../app/PlayersSuggestionTile.tsx';
import { SuggestSheet, type AskedHere } from '../app/SuggestSheets.tsx';
import '../app/Portrait.css'; // who asks, as the app draws the circle
import type { SceneSuggestion } from '../modules/expedition/sceneSuggestions.ts';
import { suggestionQuote, waitRows, type RestRule, type SuggestKind, type SuggestWayRow } from '../modules/expedition/suggestionRows.ts';
import type { WayOn } from '../modules/library/waysOn.ts';
import { BookFaces } from '../ui/BookFaces.tsx';

const nothing = () => {};
// As `Portrait` draws a character with no picture: their letter in a circle.
const circle = (
  <span className="portrait portrait--small" aria-hidden="true">
    B
  </span>
);
const way = (routeId: string, place: string, words: string): SuggestWayRow => ({ way: { routeId, by: 'walk' }, place, words });
const WAYS = [way('market', '2. The fish market', '1 turn'), way('gate', 'Location 3', '1 turn'), way('road', '7. The fen road', '6 turns, in the Salt Fen')];
const RULE: RestRule = { words: 'A party that walks for five turns stops for one, or each of them is weary until they rest a full turn.', source: 'p. 12' };
// Four in the afternoon: dusk is 12 turns away, dawn 84.
const WAITS = waitRows({ turn: 600, hour: 3600, day: 86400 }, 16 * 3600, { sunrise: 360, sunset: 1080 });
const ASKED: AskedHere = { by: 'Briar', circle, rest: null, wait: null, way: WAYS[0]!.way };
const SAID: SceneSuggestion = { id: 'gallery-way', campaignId: 'gallery', group: 1, actorId: 'briar', mine: false, to: 'caller', passed: false, saidAt: '', rest: null, wait: null, way: WAYS[0]!.way, path: null };

/** The player's words for a way to this place. */
const goTo = (name: string) => suggestionQuote(SAID, [{ groupNumber: 1, routeId: 'market', to: { placeId: 'market', name }, number: null, elsewhere: false, areaName: null, ways: [] } satisfies WayOn]);

function Sheet({ kind, to = 'Wren', rest = RULE, ways = WAYS, asked = null }: { kind: SuggestKind; to?: string; rest?: RestRule | null; ways?: readonly SuggestWayRow[]; asked?: AskedHere | null }) {
  return <SuggestSheet kind={kind} to={to} rest={rest} waits={WAITS} ways={ways} asked={asked} onSend={nothing} onClose={nothing} preview />;
}

export function PlayersSuggestSpecimens({ Specimen }: { Specimen: (props: { name: string; children: ReactNode }) => ReactElement }) {
  const tile = (name: string, words: string) => (
    <Specimen name={name}>
      <BookFaces>
        <div className="players-notices">
          <SuggestionTile asked={{ suggestion: SAID, by: 'Briar', circle, words }} onLook={nothing} onPutAway={nothing} />
        </div>
      </BookFaces>
    </Specimen>
  );
  return (
    <>
      <Specimen name="Rest (97-P14): the setting’s rule, and the button says who gets it">
        <Sheet kind="rest" to="the GM" />
      </Specimen>
      <Specimen name="Rest with no rule in the setting">
        <Sheet kind="rest" rest={null} />
      </Specimen>
      <Specimen name="Wait (97-P15): one tap sends">
        <Sheet kind="wait" />
      </Specimen>
      <Specimen name="Travel (97-P16): a place not explored is its number alone">
        <Sheet kind="travel" />
      </Specimen>
      <Specimen name="Travel: the way asked for glows, with who asks">
        <Sheet kind="travel" to="the GM" asked={ASKED} />
      </Specimen>
      <Specimen name="Travel: no way on">
        <Sheet kind="travel" ways={[]} />
      </Specimen>
      {tile('The caller’s tile (97-P17)', goTo('The fish market'))}
      {tile('The caller’s tile: a long place', goTo('The water stair under the customs house, by the tarred door'))}
    </>
  );
}
