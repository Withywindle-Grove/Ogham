// A door's pop-up (DT4, #950; frame 82-8 of december/82, approved 2026-12-10), on the layout page
// (`layout.html?door=force`, `closed`, `messy`; src/testing/layoutHarness.tsx). An invented tower; nothing is sent.
// Not in the gallery: the gallery's pictures are unchanged.
//   force   82-8: a stuck door between the landing and 3. Chapel, Force it chosen, four characters, its chance on a d8
//   closed  the same door as it opens: the four actions alone
//   messy   a long counter, a locked door with a long key name and two carriers, long action names, six characters with
//           long names, Pick the lock with no roll
import { doorActionsOf, DOOR_WORDS } from '../modules/expedition/doors.ts';
import { readPlayerActions } from '../modules/expedition/playerActions.ts';
import { DoorPopUp } from '../app/DoorPopUp.tsx';

const ACTIONS = doorActionsOf(
  readPlayerActions([
    {
      exploration: {
        playerActions: [
          { id: 'listen', name: 'Listen', group: 'Doors', chance: { die: 'd6', on: [1] } },
          { id: 'force', name: 'Force it', group: 'Doors', chance: { die: 'd8', on: [1, 2] } },
          { id: 'pick-lock', name: 'Pick the lock', group: 'Doors', chance: { die: 'd8', on: [1, 2, 3] } },
          { id: 'spike', name: 'Spike it open', group: 'Doors' },
        ],
      },
    },
  ]),
);
const LONG = doorActionsOf(
  readPlayerActions([
    {
      exploration: {
        playerActions: [
          { id: 'listen', name: 'Press an ear to the cold wood and hold your breath', group: 'Doors', chance: { die: 'd6', on: [1, 2] } },
          { id: 'force', name: 'Put a shoulder to the iron-bound oak', group: 'Doors', chance: { die: 'd20', on: [1, 2, 3, 4, 5, 6] } },
          { id: 'spike', name: 'Drive iron spikes under the door to wedge it', group: 'Doors' },
        ],
      },
    },
  ]),
);
const nothing = () => undefined;

/** The layout page's states this file draws. */
export const DOOR_STATES_DRAWN: readonly string[] = ['force', 'closed', 'messy'];

export function DoorLayoutPage({ state }: { state: string }) {
  const messy = state === 'messy';
  return (
    <main className="gallery__move-page">
      <h1>The landing</h1>
      <DoorPopUp
        counter={messy ? DOOR_WORDS.between('the long landing under the drowned bell of the Gull Tower', '13. The Chapel of the Nine Grey Lanterns') : DOOR_WORDS.between('the landing', '3. Chapel')} // words: names
        state={messy ? 'locked' : 'stuck'}
        actions={messy ? LONG : ACTIONS}
        characters={messy ? ['Orrin Fenwatcher-Hollowmere', 'Wenna', 'Tamsin of the Reeds', 'Pell', 'Brannoch Fenward', 'Ysolde Marrowgate'] : ['Orrin', 'Wenna', 'Tamsin', 'Pell']} // words: names
        onSet={nothing}
        onClose={nothing}
        first={state === 'closed' ? null : messy ? 'pick-lock' : 'force'}
        lock={messy ? { key: 'Tarnished brass key of the drowned bell-ringer', carriers: 'Orrin Fenwatcher-Hollowmere and Ysolde Marrowgate carry it.' } : null} // words: names
      />
    </main>
  );
}
