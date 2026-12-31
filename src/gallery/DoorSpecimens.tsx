// A door's pop-up in its six states (SB21; 97-G101 and 97-H51; #1793), on the layout page (`layout.html?door=states`,
// `messy`; src/testing/layoutHarness.tsx). On the map, as the app opens it, it is `?bigMap=door-…`. Nothing is sent.
// Not in the gallery: the gallery's pictures are unchanged.
//   states  97-G101: each state with the actions that fit it
//   messy   a locked door with a long key name and three carriers
import { doorChanges } from '../modules/expedition/doors.ts';
import { WAY_WORDS } from '../modules/expedition/wayStates.ts';
import { BookFacesScope, ScenePopUpScope } from '../ui/Dialog.tsx';
import { DoorPopUp, type DoorAct, type DoorShown } from '../ui/DoorPopUp.tsx';
import { RuleBookButton } from '../ui/RuleBookButton.tsx';

const nothing = () => undefined;
const ORDER: readonly DoorShown[] = ['open', 'locked', 'stuck', 'secret', 'blocked', 'broken'];
const actsOf = (state: DoorShown): DoorAct[] => (state === 'secret' ? ['reveal'] : doorChanges(state, { hasLock: true, under: null }).map((c) => c.id));

export function DoorLayoutPage({ state }: { state: string }) {
  const messy = state === 'messy';
  const key = messy
    ? { name: 'Tarnished brass key of the drowned bell-ringer', carriers: WAY_WORDS.carriers(['Orrin Fenwatcher-Hollowmere', 'Tamsin of the Reeds', 'Ysolde Marrowgate']) } // words: names
    : { name: 'Brass key', carriers: WAY_WORDS.carriers([]) }; // words: names
  return (
    // In the book's faces, as the Scene opens the pop-up (look.md, Typeface).
    <main className="gallery__move-page gallery__move-page--doors book-faces">
      <h1>The Gull Tower</h1> {/* words: names */}
      <BookFacesScope.Provider value>
        <ScenePopUpScope.Provider value>
          {(messy ? (['locked'] as const) : ORDER).map((shown) => (
            <DoorPopUp key={shown} state={shown} lockKey={key} rules={<RuleBookButton label="Doors rule" onOpen={nothing} />} acts={actsOf(shown)} onAct={nothing} onClose={nothing} preview />
          ))}
        </ScenePopUpScope.Provider>
      </BookFacesScope.Provider>
    </main>
  );
}
