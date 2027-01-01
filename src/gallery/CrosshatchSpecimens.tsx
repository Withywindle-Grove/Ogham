// The maps the app draws (crosshatch-maps CM2, #1861; page 98) in the component gallery and on the layout page
// (`layout.html?crosshatch=…`, src/testing/layoutHarness.tsx), on invented levels (crosshatchLevels.ts): the drawing
// alone. The GM's dungeon map opens it in its own frame, with its doors, numbers and marker (#1864); the players' is #1865.
import { useState, type ReactElement, type ReactNode } from 'react';
import type { LevelDrawing } from '../modules/expedition/levelDrawing.ts';
import type { CrosshatchViewer } from '../modules/expedition/drawnViews.ts';
import { CrosshatchMap } from '../ui/CrosshatchMap.tsx';
import { CELLAR, CELLAR_ROOM_2, CELLAR_START, CELLAR_WHOLE, HUNDRED, ONE_ROOM, THREE_WAYS } from './crosshatchLevels.ts';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;
type Box = readonly [number, number, number, number];

interface Scene {
  drawing: LevelDrawing;
  viewer: CrosshatchViewer;
  box: Box;
  /** Pixels a square, on a tablet and on a phone. */
  square: readonly [tablet: number, phone: number];
}

const PLAYERS: CrosshatchViewer = { kind: 'players' };
const gm = (explored: Extract<CrosshatchViewer, { kind: 'gm' }>['explored']): CrosshatchViewer => ({ kind: 'gm', explored });
/** A level whole, with a little rock round it. */
const whole = ({ columns, rows }: { columns: number; rows: number }): Box => [-1.2, -1.2, columns + 1.2, rows + 1.2];

/** By page 98's frames, then the hard cases. */
const SCENES: Record<string, () => Scene> = {
  '98-1': () => ({ drawing: CELLAR.gm(), viewer: gm(CELLAR_START), box: whole(CELLAR), square: [28, 13] }),
  '98-2': () => ({ drawing: CELLAR.players(CELLAR_START), viewer: PLAYERS, box: whole(CELLAR), square: [30, 13] }),
  '98-3': () => ({ drawing: CELLAR.players(CELLAR_WHOLE), viewer: PLAYERS, box: whole(CELLAR), square: [30, 13] }),
  '98-4': () => ({ drawing: CELLAR.gm(), viewer: gm(CELLAR_ROOM_2), box: [2.4, 0.75, 21.6, 5.7], square: [24, 17] }),
  '98-5': () => ({ drawing: CELLAR.players(CELLAR_ROOM_2), viewer: PLAYERS, box: [3.4, -0.6, 22.6, 10.2], square: [24, 17] }),
  oneRoom: () => ({ drawing: ONE_ROOM.gm(), viewer: gm([[1, 1, 4], [1, 2, 4], [1, 3, 4]]), box: whole(ONE_ROOM), square: [60, 40] }),
  threeWays: () => ({ drawing: THREE_WAYS.gm(), viewer: gm([[1, 5, 5], [1, 6, 5], [16, 8, 1], [15, 6, 4], [15, 7, 3]]), box: whole(THREE_WAYS), square: [40, 15] }),
  threeWaysPlayers: () => ({ drawing: THREE_WAYS.players([[4, 5, 7], [4, 6, 7], [4, 7, 7], [5, 4, 5], [5, 3, 5], ...Array.from({ length: 5 }, (_, i) => [14, 3 + i, 5] as const)]), viewer: PLAYERS, box: whole(THREE_WAYS), square: [40, 15] }),
  nothing: () => ({ drawing: CELLAR.players([]), viewer: PLAYERS, box: whole(CELLAR), square: [30, 13] }),
  hundred: () => ({ drawing: HUNDRED().gm(), viewer: gm([[1, 1, 6]]), box: [0, 0, 100, 100], square: [7, 3.4] }),
  hundredNear: () => ({ drawing: HUNDRED().gm(), viewer: gm([[31, 31, 6]]), box: [28, 28, 42, 42], square: [40, 24] }),
};

function SceneMap({ scene, phone = false }: { scene: string; phone?: boolean }) {
  const [{ drawing, viewer, box, square }] = useState(() => (SCENES[scene] ?? SCENES['98-1']!)());
  const shown = square[phone ? 1 : 0];
  return (
    <div className="gallery__crosshatch" style={{ inlineSize: `${(box[2] - box[0]) * shown}px`, blockSize: `${(box[3] - box[1]) * shown}px` }}>
      <CrosshatchMap drawing={drawing} viewer={viewer} box={box} square={shown} label="The Gull Tower, its cellar" />
    </div>
  );
}

export function CrosshatchSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <Specimen name="The GM’s map: the floor explored and not; a secret way, a cave, a round room, a pit, a well, water, a stair">
        <SceneMap scene="98-1" phone />
      </Specimen>
      <Specimen name="The players’ map on its dark ground: dots where a corridor goes on">
        <SceneMap scene="98-2" phone />
      </Specimen>
      <Specimen name="The players’ map with the whole level shown: no trace of the secret way and its room">
        <SceneMap scene="98-3" phone />
      </Specimen>
      <Specimen name="The part round the party, for a tile: the GM’s and the players’">
        <SceneMap scene="98-4" phone />
        <SceneMap scene="98-5" phone />
      </Specimen>
      <Specimen name="A level of one room; a cave with three ways in beside a round room">
        <SceneMap scene="oneRoom" phone />
        <SceneMap scene="threeWays" phone />
      </Specimen>
    </>
  );
}

/** The layout page's map (`?crosshatch=<scene>`; `&phone=1` for a phone's size): one drawing by itself. */
export function CrosshatchLayoutPage({ scene, phone }: { scene: string; phone: boolean }) {
  return (
    <main className="gallery__map-page">
      <SceneMap scene={scene} phone={phone} />
    </main>
  );
}
