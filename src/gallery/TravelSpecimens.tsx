// The GM's Travel (#1681; docs/specs/scene-build.md, SB10, SB16; page 97, 97-G26) in the component gallery and on the
// layout page (`?moveOn=gm`, `obstacle`, `way-out`, `none`, `none-way-out`, `asked` and the locks' states, through MoveOnSpecimens.tsx).
// An invented harbour; the times come from the helper a screen uses. Nothing is sent and nothing moves.
import type { ReactElement, ReactNode } from 'react';
import { timeUnits } from '../modules/expedition/clock.ts';
import { takesWords } from '../modules/expedition/moveOn.ts';
import { lengthWords, NO_TIME_GIVEN, type TravelRow } from '../modules/expedition/travelRows.ts';
import { WAY_WORDS } from '../modules/expedition/wayStates.ts';
import type { WayMove } from '../ui/MoveOnParts.tsx';
import { BookFaces } from '../ui/BookFaces.tsx';
import { TravelSheet, type AskedRow } from '../ui/TravelSheet.tsx';
import '../app/Portrait.css'; // the caller's circle, as the app draws it

const UNITS = timeUnits({ roundSeconds: 10, turnMinutes: 10, dayHours: 24 });
const TURN = 600;
const row = (id: string, place: string, words: string, more: Partial<TravelRow> = {}): TravelRow => ({ id, key: 'walk', place, words, locked: false, opens: null, ...more });
const lasts = (turns: number) => lengthWords(turns * TURN, UNITS);

// The frame's own three rows (words: names).
const FRAME: TravelRow[] = [
  row('market', '2. The fish market', lasts(1)),
  row('ferry', '3. Ferry steps', `${lasts(1)}, through the harbour gate, locked`, { locked: true }),
  row('fen', 'The fen road', `${lasts(6)}, to the Salt Moor`),
];
// Every kind of row, and messy ones: two ways to one place, no time given, a decided obstacle, hidden, not open, a long name.
const MANY: TravelRow[] = [
  FRAME[0]!,
  row('wreck', '4. The wreck', `rowing, ${lasts(1)}`, { key: 'row' }),
  row('wreck', '4. The wreck', `swimming, ${lasts(3)}`, { key: 'swim' }),
  row('cave', '5. The sea cave', `rowing, ${lasts(4)}, past the breakwater’s gap, hidden from players`),
  row('gate', '6. The reed gate', 'not open: when three lamps are lit', { locked: true, opens: 'to-gate' }),
  row('strongroom', '7. The strongroom', `${NO_TIME_GIVEN}, through the strongroom door, locked`, { locked: true }),
  row('stair', '12. The Water Stair under the Outer Mole of the Drowned Customs House', `climbing, ${lasts(999)}, to the Customs Quarter`),
  FRAME[2]!,
];

const PLAIN: WayMove = { title: 'Move to 2. The fish market', takes: takesWords({ value: 1, unit: 'turn' }, null), obstacle: null };
const GAP: WayMove = {
  title: 'Rowing to 5. The sea cave', // words: names
  takes: takesWords({ value: 2, unit: 'turn' }, { extraTurns: 2 }),
  then: 'Lurkers, with the breakwater’s chance: 2 in 6.',
  obstacle: { name: 'the breakwater’s gap', extra: '2 turns more.', note: 'The gap takes a boat only at slack water; otherwise a roll you make.', needsApproval: true },
};
const lockStep = (carriers: readonly string[]): WayMove => ({
  title: 'Move to 7. The strongroom', // words: names
  takes: takesWords({ value: 0, unit: '' }, null),
  obstacle: { name: 'The strongroom door', extra: '', note: '', needsApproval: true, lock: { key: 'Iron key', carriers: WAY_WORDS.carriers(carriers), note: 'Iron-bound oak. Forced, it is heard in the yard.' } },
});
// 69-11 F: a lock that names no key, long names, 999 turns.
const LONG_LOCK: WayMove = {
  title: 'Row to 10. The Sea Gate of the Outer Mole and the Chain Tower', // words: names
  takes: takesWords({ value: 999, unit: 'turn' }, null),
  then: 'a roll on Encounters in the harbour.',
  obstacle: { name: 'The water gate of the Outer Mole and the Chain Tower', extra: '', note: '', needsApproval: true, lock: { key: null, carriers: null, note: 'Opens from the far side only.' } },
};
// As `Portrait` draws the caller with no picture: initials in a circle.
const ASKED: AskedRow = { id: 'market', key: 'walk', by: 'Wenna', circle: <span className="portrait portrait--small">We</span> };

const nothing = () => undefined;
const stepOf = (id: string) => (id === 'cave' ? GAP : id === 'strongroom' ? lockStep(['Wren']) : PLAIN);

// In the book's faces, as the GM's place page opens it.
function Travel({ rows, groupLabel, asked, step, wayOut = false, preview = true }: { rows: readonly TravelRow[]; groupLabel?: string; asked?: AskedRow; step?: { id: string; move: WayMove }; wayOut?: boolean; preview?: boolean }) {
  return (
    <BookFaces>
      <TravelSheet
        rows={rows}
        groupLabel={groupLabel}
        asked={asked}
        moveOf={(id) => step?.move ?? stepOf(id)}
        onMove={nothing}
        onAnswer={nothing}
        onOpenWay={nothing}
        onElsewhere={nothing}
        onEnd={wayOut ? nothing : undefined}
        onClose={nothing}
        opening={step ? { id: step.id, key: 'walk' } : null}
        preview={preview}
      />
    </BookFaces>
  );
}

export function TravelSpecimens({ Specimen }: { Specimen: (props: { name: string; children: ReactNode }) => ReactElement }) {
  return (
    <>
      <Specimen name="Travel (the GM, 97-G26): a row a way, its time and what is in the way, under the title Move on">
        <Travel rows={FRAME} />
      </Specimen>
      <Specimen name="Travel: the way the caller asked for glows, with the caller’s circle (SB16)">
        <Travel rows={FRAME} asked={ASKED} />
      </Specimen>
      <Specimen name="Travel: every kind of row, a long name, and End expedition last at a way out">
        <Travel rows={MANY} wayOut />
      </Specimen>
      <Specimen name="Travel with no ways on from here: Somewhere else (#2177)">
        <Travel rows={[]} />
      </Specimen>
      <Specimen name="A way with an obstacle the GM decides, the one way that opens a step (elb-6): the obstacle first, then Do they get through?">
        <Travel rows={MANY} step={{ id: 'cave', move: GAP }} />
      </Specimen>
    </>
  );
}

const STEPS: Readonly<Record<string, { id: string; move: WayMove }>> = {
  obstacle: { id: 'cave', move: GAP },
  locked: { id: 'strongroom', move: lockStep(['Wren']) },
  'locked-none': { id: 'strongroom', move: lockStep([]) },
  'locked-messy': { id: 'strongroom', move: LONG_LOCK },
};

/** The layout page's Travel, over a plain page. */
export function TravelLayoutPage({ state }: { state: string }) {
  return (
    <main className="gallery__move-page">
      <h1>The jetty</h1>
      <Travel rows={state === 'none' || state === 'none-way-out' ? [] : ['frame', 'split', 'asked'].includes(state) ? FRAME : MANY} groupLabel={state === 'split' ? 'Group 2' : undefined} asked={state === 'asked' ? ASKED : undefined} step={STEPS[state]} wayOut={state === 'way-out' || state === 'none-way-out'} preview={false} />
    </main>
  );
}
