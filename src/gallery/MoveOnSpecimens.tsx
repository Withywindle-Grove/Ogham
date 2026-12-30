// Moving on, as parts (plan dec-7-linked-spots-screens.md piece 4a; mc-41, mc-41a, mc-42, mc-42a;
// mockup december/01 frames 11, 12, 13, F2, F2b) in the component gallery, and on the layout page
// (`layout.html?moveOn=…`, src/testing/layoutHarness.tsx). An invented harbour of linked spots; its words come from
// the pure helpers (src/modules/expedition/moveOn.ts) as a screen's would. No request is sent and nothing moves.
import type { ReactElement, ReactNode } from 'react';
import type { Barrier } from '../modules/library/routes.ts';
import { obstacleExtraWords, obstacleNameOf, takesWords, thenWords, throughCheckOf, type MoveCheck } from '../modules/expedition/moveOn.ts';
import type { ChainEntry } from '../modules/expedition/placeRules.ts';
import { keyedName } from '../modules/expedition/placeTree.ts';
import { CallerAskCard, ProposalSheet, type WayMove } from '../ui/MoveOnParts.tsx';
import { RefreshFailedRow } from '../ui/WhereToParts.tsx';
import { AdvanceTimeLayoutPage, AdvanceTimeSpecimens, isAdvanceTime } from './AdvanceTimeSpecimens.tsx';
import { TurnsOfTravel } from '../ui/TurnsOfTravel.tsx';
import { TravelLayoutPage, TravelSpecimens } from './TravelSpecimens.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

// ---- An invented harbour (words: names) ----
const PACK = 'pack-reed';
const place = (entryId: string, name: string, data: Record<string, unknown> = {}): ChainEntry => ({ packId: PACK, entryId, name, data });
const HARBOUR = place('harbour', 'The Drowned Harbour', { encounterCheck: { when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] }, tableId: 'harbour-encounters' } }); // words: names
const BREAKWATER = place('breakwater', 'The breakwater', { parentId: 'harbour', encounterCheck: { chance: { die: 'd6', on: [1, 2] }, tableId: 'harbour-encounters' } });
const PLACES = [HARBOUR, BREAKWATER];
const CHECK: MoveCheck = { name: 'Encounter check', chance: { die: 'd6', on: [1] } };
const GAP: Barrier = { name: 'the breakwater’s gap', extraTurns: 2, needsApproval: true, through: 'breakwater', note: 'The gap takes a boat only at slack water; otherwise a roll you make.' };

interface Way {
  key: string;
  word: string;
  value: number;
  unit: string;
  barrier?: Barrier;
}
interface Spot {
  id: string;
  number: string | null;
  name: string;
  ways: Way[];
}

const SPOTS: Spot[] = [
  { id: 'wreck', number: '2', name: 'The wreck', ways: [{ key: 'row', word: 'Rowing', value: 1, unit: 'turn' }] },
  { id: 'cave', number: '5', name: 'The sea cave', ways: [{ key: 'row', word: 'Rowing', value: 2, unit: 'turn', barrier: GAP }] },
];

/** What one way's move does, in the sheet's words, as a screen would build it from the pure helpers. */
function moveOf(spots: Spot[], id: string, key: string): WayMove {
  const spot = spots.find((s) => s.id === id)!;
  const way = spot.ways.find((w) => w.key === key)!;
  const barrier = way.barrier ?? null;
  const through = barrier ? throughCheckOf(PLACES, PACK, barrier.through, []) : null;
  return {
    title: `${way.word} to ${keyedName(spot.number, spot.name)}`,
    takes: takesWords(way, barrier),
    then: thenWords(CHECK, through),
    obstacle: barrier ? { name: obstacleNameOf(barrier), extra: obstacleExtraWords(barrier), note: barrier.note, needsApproval: barrier.needsApproval } : null,
  };
}

const nothing = () => undefined;

export function MoveOnSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <TravelSpecimens Specimen={Specimen} />
      <AdvanceTimeSpecimens Specimen={Specimen} />
      <Specimen name="Turns of travel (#2387): the suggested turns between − and +, over the button that moves the party; the most a move takes">
        <TurnsOfTravel suggested={1} most={1000} words="Relocate party" onGo={nothing} onClose={nothing} preview />
        <TurnsOfTravel suggested={1000} most={1000} words="Relocate party" onGo={nothing} onClose={nothing} preview />
      </Specimen>
      <Specimen name="A proposed way with an obstacle: who asked, 1 of 3 beside the ✕, Not now in the foot">
        <ProposalSheet id="p-wren" askedBy="Wren" move={moveOf(SPOTS, 'cave', 'row')} count="1 of 3" onAnswer={nothing} onNotNow={nothing} onClose={nothing} preview />
      </Specimen>
      <Specimen name="A proposed way with no obstacle: Do they go? Yes the accent; 2 of 3">
        <ProposalSheet id="p-ash" askedBy="Ash" move={moveOf(SPOTS, 'wreck', 'row')} count="2 of 3" onAnswer={nothing} onNotNow={nothing} onClose={nothing} preview />
      </Specimen>
      {/* A read that failed (page 18, PL9). */}
      <Specimen name="A read that failed (PL9): the warning sign, the words, Try again">
        <RefreshFailedRow words="The ways didn’t refresh. These are as they were at turn 13." onRetry={nothing} />
      </Specimen>
      {/* Page 81, 81-3 C (sl-1, #911): the caller's ask, an item of Notices (notices-for-the-gm, #1334: no accent inside
          the pop-up). */}
      <Specimen name="The caller’s ask (81-3 C): Not now and Move, both plain, as in Notices">
        <CallerAskCard title="Wenna, the caller: move on" line="To 4. The Miller’s Loft, climbing, 2 turns." onNotNow={nothing} onMove={nothing} />
      </Specimen>
      <Specimen name="The caller’s ask set aside (Not now): Move alone, plain; a long place and 999 turns">
        <CallerAskCard title="Wenna, the caller: move on" line="To 6. The water stair under the customs house, by the tarred door, climbing, 999 turns." aside onNotNow={nothing} onMove={nothing} />
      </Specimen>
    </>
  );
}

// ---- The layout page (`?moveOn=…`) ----

/**
 * The layout page's Moving on (`?moveOn=proposal`, `proposal-plain`, the GM's Travel, TravelSpecimens.tsx, and Advance
 * time, AdvanceTimeSpecimens.tsx): each part over a plain page, for the layout checks and the pictures of the parts.
 */
export function MoveOnLayoutPage({ state }: { state: string }) {
  if (isAdvanceTime(state)) return <AdvanceTimeLayoutPage state={state} />;
  // The GM's Travel, every other state.
  if (state !== 'proposal' && state !== 'proposal-plain') return <TravelLayoutPage state={state} />;
  return (
    <main className="gallery__move-page">
      <h1>The jetty</h1>
      {state === 'proposal' ? (
        <ProposalSheet id="p-wren" askedBy="Wren" move={moveOf(SPOTS, 'cave', 'row')} count="1 of 3" onAnswer={nothing} onNotNow={nothing} onClose={nothing} />
      ) : (
        <ProposalSheet id="p-ash" askedBy="Ash" move={moveOf(SPOTS, 'wreck', 'row')} count="2 of 3" onAnswer={nothing} onNotNow={nothing} onClose={nothing} />
      )}
    </main>
  );
}
