// Locks and ways that open on the GM's Move on (EB8, ticket #805; page 69 of december, frames 69-10, 69-11 B to D and
// F, 69-12 B and F, 69-15 A and B, approved 2026-12-07), on the layout page (`layout.html?moveOn=locks`, `locked`,
// `locked-none`, `locked-messy`; src/testing/layoutHarness.tsx through MoveOnSpecimens.tsx). An invented customs house;
// the words come from the pure helpers as Move on's own (moveOnRows.ts) would give them. Nothing is sent and nothing
// moves. Not in the gallery: the gallery's pictures are unchanged.
import { takesWords, wayTimeWords } from '../modules/expedition/moveOn.ts';
import { WAY_WORDS } from '../modules/expedition/wayStates.ts';
import { MoveOnSheet, type GmDestination, type WayMove } from '../ui/MoveOnParts.tsx';

const WALK = { value: 1, unit: 'turn' };
const walking = [{ key: 'walk', word: 'Walk', time: wayTimeWords(WALK), by: 'walk' }];
const NOTE = 'Iron-bound oak. Forced, it is heard in the yard.';
const closed = (route: string, to: string, note: string) => ({ route, line: WAY_WORDS.notOpen(note), to });

// From 6. The Counting Room (words: names): a plain way, a locked way, two ways not open (one with long words), one with none.
const ROWS: GmDestination[] = [
  { id: 'shed', number: '4', name: 'The Customs Shed', shown: 'shown', ways: walking }, // words: names
  { id: 'gate', number: '5', name: 'The Reed Gate', shown: 'unshown', closed: closed('to-gate', '5. The Reed Gate', 'when three lamps are lit'), ways: [] }, // words: names
  { id: 'strongroom', number: '7', name: 'The Strongroom', shown: 'shown', lock: WAY_WORDS.lockedRow('The strongroom door'), ways: walking },
  { id: 'loft', number: '9', name: 'The Bell Loft', shown: 'unshown', closed: closed('to-loft', '9. The Bell Loft', ''), ways: [] }, // words: names
  {
    id: 'stair',
    number: '12',
    name: 'The Water Stair under the Outer Mole and the Chain Tower',
    shown: 'hidden',
    closed: closed('to-stair', '12. The Water Stair under the Outer Mole and the Chain Tower', 'when the two ferrymen of the Outer Bar are brought together at the lamp and the tide is out'),
    ways: [],
  },
];

const strongroomStep = (carriers: readonly string[]): WayMove => ({
  title: 'Walk to 7. The Strongroom', // words: names
  takes: takesWords(WALK, null),
  then: 'a roll on Encounters in the harbour.',
  obstacle: { name: 'The strongroom door', extra: '', note: '', needsApproval: true, lock: { key: 'Iron key', carriers: WAY_WORDS.carriers(carriers), note: NOTE } },
});
// 69-11 F: a lock that names no key, long names, 999 turns.
const MESSY: WayMove = {
  title: 'Row to 10. The Sea Gate of the Outer Mole and the Chain Tower', // words: names
  takes: takesWords({ value: 999, unit: 'turn' }, null),
  then: 'a roll on Encounters in the harbour.',
  obstacle: { name: 'The water gate of the Outer Mole and the Chain Tower', extra: '', note: '', needsApproval: true, lock: { key: null, carriers: null, note: 'Opens from the far side only.' } },
};

const nothing = () => undefined;
const HERE = 'The Counting Room'; // words: names

/** `locks`: the list (69-11 D, 69-12 B and F, 69-15 B); `locked`, `locked-none`, `locked-messy`: the step (69-10, 69-11 C and F, 69-15 A). */
export function MoveOnLockPage({ state }: { state: string }) {
  const step = state === 'locked' ? strongroomStep(['Wren']) : state === 'locked-none' ? strongroomStep([]) : state === 'locked-messy' ? MESSY : null;
  return (
    <main className="gallery__move-page">
      <h1>{HERE}</h1>
      <MoveOnSheet
        here="the counting room"
        destinations={ROWS}
        moveOf={() => step ?? strongroomStep(['Wren'])}
        onMove={nothing}
        onAnswer={nothing}
        onElsewhere={nothing}
        onOpenWay={nothing}
        onClose={nothing}
        opening={step ? { id: 'strongroom', key: 'walk' } : null}
      />
    </main>
  );
}

/** The layout page's states this file draws. */
export const LOCK_STATES: readonly string[] = ['locks', 'locked', 'locked-none', 'locked-messy'];
