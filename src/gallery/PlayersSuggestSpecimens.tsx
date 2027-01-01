// A player's suggestions in the component gallery (scene-build SB16; #1690; page 97, 97-P13 to 97-P17, approved
// 2026-12-21; the rests: SB26, #1805, 97-P45, 97-P46, 97-G98, approved 2026-12-22): Rest, Wait and Travel to suggest from, and the caller's tile. Invented names.
import type { ReactElement, ReactNode } from 'react';
import type { RestSheetChoice } from '../app/nightView.ts';
import { SuggestionTile } from '../app/PlayersSuggestionTile.tsx';
import { RestLengthSheet } from '../app/RestLengthSheet.tsx';
import { SuggestSheet, type AskedHere } from '../app/SuggestSheets.tsx';
import '../app/Portrait.css'; // who asks, as the app draws the circle
import { plainHours } from '../modules/expedition/dawns.ts';
import { wakingHour } from '../modules/expedition/nightRules.ts';
import type { SceneSuggestion } from '../modules/expedition/sceneSuggestions.ts';
import { suggestionQuote, waitRows, type SuggestKind, type SuggestWayRow } from '../modules/expedition/suggestionRows.ts';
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
const WAYS = [way('market', 'The fish market', '1 turn'), way('gate', 'Unexplored', '1 turn'), way('road', 'The fen road', '6 turns, in the Salt Fen')];
const RESTS: RestSheetChoice[] = [
  { length: 'due', name: 'One turn', words: '10 minutes', rule: { text: 'A party that walks for five turns stops for one, or each of them is weary until they rest a full turn.', home: null, links: null, source: 'p. 12' } },
  { length: 'morning', name: 'Sleep', words: '9 hours', rule: { name: 'A night’s rest', text: 'Whoever sleeps the night through wakes with 1 HP more and new spells. Whoever is woken is weary.', home: null, links: null, source: 'p. 14' } },
];
const DAY_UNITS = { turn: 600, hour: 3600, day: 86400 };
// Four in the afternoon: dusk is 12 turns away, dawn 84.
const WAITS = waitRows(DAY_UNITS, 16 * 3600, plainHours(DAY_UNITS));
const ASKED: AskedHere = { by: 'Briar', circle, rest: null, wait: null, way: WAYS[0]!.way };
const SAID: SceneSuggestion = { id: 'gallery-way', campaignId: 'gallery', group: 1, actorId: 'briar', mine: false, to: 'caller', passed: false, saidAt: '', rest: null, wait: null, way: WAYS[0]!.way, path: null };

/** The player's words for a way to this place. */
const goTo = (name: string) => suggestionQuote(SAID, [{ groupNumber: 1, routeId: 'market', to: { placeId: 'market', name }, number: null, elsewhere: false, areaName: null, ways: [] } satisfies WayOn]);

function Sheet({ kind, to = 'Wren', rests = RESTS, ways = WAYS, asked = null }: { kind: SuggestKind; to?: string; rests?: readonly RestSheetChoice[]; ways?: readonly SuggestWayRow[]; asked?: AskedHere | null }) {
  return <SuggestSheet kind={kind} to={to} rests={rests} waits={WAITS} ways={ways} asked={asked} onSend={nothing} onClose={nothing} preview />;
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
      <Specimen name="Rest (97-P45): how long, the setting’s rule, and the button says who gets it">
        <Sheet kind="rest" to="the GM" />
      </Specimen>
      <Specimen name="Rest (97-P46): a sleep, asked by a player">
        <Sheet kind="rest" to="the GM" asked={{ ...ASKED, rest: 'morning', way: null }} />
      </Specimen>
      <Specimen name="Rest with no rule in the setting: the night alone">
        <Sheet kind="rest" rests={[{ length: 'morning', name: 'Sleep', words: '8 hours', rule: null }]} />
      </Specimen>
      <Specimen name="Rest, the GM’s: when a sleep ends (#2424)">
        <RestLengthSheet choices={RESTS} start="morning" button="Rest" waking={(more) => wakingHour({ now: 12 * 3600, units: DAY_UNITS, studyMinutes: 60, more })} onGo={nothing} onClose={nothing} preview />
      </Specimen>
      <Specimen name="Rest, the GM’s (97-G98): when the next one falls due">
        <RestLengthSheet choices={RESTS} button="Rest" countdown="Next. In 3 turns." onGo={nothing} onClose={nothing} preview />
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
