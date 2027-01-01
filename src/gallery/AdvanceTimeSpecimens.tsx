// Advance time (#1682; docs/specs/scene-build.md, SB10; page 97, 97-G3, 97-G4) in the component gallery and on the layout
// page (`?moveOn=advance`, `advance-back`, `advance-refused`, `advance-messy`, through MoveOnSpecimens.tsx). Nothing is
// sent and no clock moves; the refusals are worked out by the helper the Scene uses.
import type { ReactElement, ReactNode } from 'react';
import { timeUnits } from '../modules/expedition/clock.ts';
import { rollBackPlan } from '../modules/expedition/rollBack.ts';
import { AdvanceTimeSheet, type AdvanceUnit } from '../ui/AdvanceTimeSheet.tsx';
import type { TimeUnit } from '../ui/TimeRow.tsx';

const CLOCK = timeUnits({ roundSeconds: 10, turnMinutes: 10, dayHours: 24 });
const UNITS: readonly TimeUnit<AdvanceUnit>[] = [
  { value: 'turn', label: 'Turns', counted: true },
  { value: 'hour', label: 'Hours', counted: true },
  { value: 'day', label: 'Days', counted: true },
];
/** What the sheet says when the campaign's last moves were this many turns, newest first. */
function refusal(turns: readonly number[], value: number, unit: AdvanceUnit): string {
  const plan = rollBackPlan(turns.map((n, i) => ({ eventId: String(i), authorUserId: null, seconds: n * CLOCK.turn! })), { value, unit, units: CLOCK });
  return 'refused' in plan ? plan.refused : '';
}

const STATES: Readonly<Record<string, { unit: AdvanceUnit; amount: number; said?: string }>> = {
  advance: { unit: 'turn', amount: 3 },
  'advance-back': { unit: 'turn', amount: -2 },
  'advance-refused': { unit: 'turn', amount: -2, said: refusal([6, 1], 2, 'turn') },
  // The widest number, and the longest words a refusal has.
  'advance-messy': { unit: 'hour', amount: -999, said: refusal([1, 8, 5999], 999, 'hour') },
};

const nothing = () => undefined;
const Sheet = ({ state, preview }: { state: string; preview: boolean }) => (
  <AdvanceTimeSheet key={state} units={UNITS} opening={STATES[state]} onForward={() => true} onBack={() => Promise.resolve(null)} onClose={nothing} preview={preview} />
);

export function AdvanceTimeSpecimens({ Specimen }: { Specimen: (props: { name: string; children: ReactNode }) => ReactElement }) {
  return (
    <>
      <Specimen name="Advance time (the GM, 97-G3): one number, Turns, Hours or Days, one button; no title, the ✕ beside the row">
        <Sheet state="advance" preview />
      </Specimen>
      <Specimen name="Advance time below zero (97-G4): the button rolls back">
        <Sheet state="advance-back" preview />
      </Specimen>
      <Specimen name="Advance time: a roll back that ends inside a move says what can go back, and nothing moves">
        <Sheet state="advance-refused" preview />
      </Specimen>
      <Specimen name="Advance time in a town (M75): a row of four times of day over the number, the next one first; nothing is picked at the start">
        <AdvanceTimeSheet units={UNITS} town={{ times: ['dusk', 'midnight', 'dawn', 'midday'], onTo: () => true }} onForward={() => true} onBack={() => Promise.resolve(null)} onClose={nothing} preview />
      </Specimen>
    </>
  );
}

/** Whether the layout page's state is one of this sheet's. */
export const isAdvanceTime = (state: string): boolean => state in STATES;

/** The layout page's Advance time, over a plain page. */
export function AdvanceTimeLayoutPage({ state }: { state: string }) {
  return (
    <main className="gallery__move-page">
      <h1>The jetty</h1>
      <Sheet state={state} preview={false} />
    </main>
  );
}
