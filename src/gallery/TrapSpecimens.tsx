// The trap card (DT5, #951; frame 82-8 of december/82, its second pop-up, approved 2026-12-10), on the layout page
// (`layout.html?trap=card`, `words`, `messy`; src/testing/layoutHarness.tsx). An invented tower; nothing is sent.
// Not in the gallery: the gallery's pictures are unchanged.
//   card   82-8: the party entered 3. Chapel, the pit in 3, springs on 1–3 on a d8, on Wenna at the front
//   words  the same card with the trap's words unfolded
//   messy  a long trap name and place, a d20, two at the front with long names, long words unfolded
import type { TrapAsk } from '../modules/expedition/traps.ts';
import { TRAP_WORDS } from '../modules/expedition/traps.ts';
import { TrapCardSheet } from '../app/TrapCard.tsx';

const PIT: TrapAsk = {
  checkKey: 'trap:visit:hazard-0',
  hazardKey: 'hazard-0',
  name: 'The pit',
  title: TRAP_WORDS.title('The pit', '3'),
  chance: '1–3 on d8',
  die: 'd8',
  onFirst: true,
  trigger: 'Whoever walks the middle of the room first',
  effect: 'The floor tips into a shallow pit of cold mud.',
  source: 'p. 12',
};

const MESSY: TrapAsk = {
  checkKey: 'trap:visit:hazard-1',
  hazardKey: 'hazard-1',
  name: 'The counterweighted flagstone under the drowned bell-ringer’s bench', // words: names
  title: TRAP_WORDS.title('The counterweighted flagstone under the drowned bell-ringer’s bench', '113'), // words: names
  chance: '1–6 on d20',
  die: 'd20',
  onFirst: true,
  trigger: 'Anyone who sets weight on the low stone nearest the bench, or who drags something heavy across it',
  effect: 'The stone sinks a hand’s breadth; the bell above swings once and every creature on the level hears it ring through the stair.',
  source: 'p. 999',
};

const nothing = () => undefined;

/** The layout page's states this file draws. */
export const TRAP_STATES_DRAWN: readonly string[] = ['card', 'words', 'messy'];

export function TrapLayoutPage({ state }: { state: string }) {
  const messy = state === 'messy';
  return (
    <main className="gallery__move-page">
      <h1>3. Chapel</h1>
      <TrapCardSheet
        counter={messy ? TRAP_WORDS.entered('Group 2', '113. The Chapel of the Nine Grey Lanterns under the Gull Tower') : TRAP_WORDS.entered(null, '3. Chapel')} // words: names
        trap={messy ? MESSY : PIT}
        front={messy ? ['Orrin Fenwatcher-Hollowmere', 'Ysolde Marrowgate'] : ['Wenna']} // words: names
        onAnswer={nothing}
        onClose={nothing}
        wordsOpen={state !== 'card'}
      />
    </main>
  );
}
