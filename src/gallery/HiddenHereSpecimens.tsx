// Hidden here (DT3, #949; frame 82-3 of december/82, approved 2026-12-10), on the layout page (`layout.html?hiddenHere=
// list`, `shown`, `messy`, `none`, `button`; src/testing/layoutHarness.tsx). An invented tower; nothing is sent (an eye
// flips here only). Not in the gallery: the gallery's pictures are unchanged.
//   list    82-3: a secret door with the Search chance and its die, a trap with its chance, one with no row; Pell
//           searched here on turn 12
//   shown   the same, the door's eye open (shown to the players)
//   messy   a 45-letter place, long notes and names, turn 999, three searches; the eye with nothing to show tapped
//   none    a place where the pack hides nothing
//   button  the small button that opens it, on a tile (82-1's parts; #952 places it)
import { useState } from 'react';
import { HiddenHereButton, HiddenHereSheet, type HiddenHereState } from '../app/HiddenHere.tsx';
import type { HiddenHazard, HiddenRoute } from '../modules/expedition/hiddenHere.ts';
import { Tile, TileGrid } from '../ui/TileGrid.tsx';

/** The layout page's states this file draws. */
export const HIDDEN_HERE_STATES_DRAWN: readonly string[] = ['list', 'shown', 'messy', 'none', 'button'];

const DOOR: HiddenRoute = {
  routeId: 'gate-store',
  title: 'A secret door',
  detail: 'north wall of 1, to 5. Hidden store',
  label: '5. Hidden store',
  shown: false,
};
const PIT: HiddenHazard = {
  key: 'hazard-0',
  name: 'The pit',
  trigger: 'Stepped on',
  chance: '1–3 on d8',
  row: 'gate-pit',
  table: false,
  shown: false,
  lookShown: null,
};
const AIR: HiddenHazard = {
  key: 'hazard-1',
  name: 'A draught of bad air',
  trigger: 'Lingering',
  chance: null,
  row: null,
  table: false,
  shown: false,
  lookShown: null,
};

const STATES: Record<string, { counter: string; state: HiddenHereState; blocked?: string }> = {
  list: {
    counter: '1. Gate hall',
    state: {
      kind: 'read',
      routes: [DOOR],
      routeChance: '1–2 on d8',
      hazards: [PIT, AIR],
      searched: ['Pell searched here on turn 12.'],
    },
  },
  shown: {
    counter: '1. Gate hall',
    state: {
      kind: 'read',
      routes: [{ ...DOOR, shown: true }],
      routeChance: '1–2 on d8',
      hazards: [PIT, AIR],
      searched: ['Pell searched here on turn 12.'],
    },
  },
  messy: {
    counter: '12. The Hall of the Drowned Bell-Ringers Below', // words: names
    blocked: 'hazard-1',
    state: {
      kind: 'read',
      routes: [
        {
          ...DOOR,
          detail: 'behind the third tapestry on the north wall, under the bell-ringers’ gallery, to 999. The Long Forgotten Store of the Drowned Wardens',
        },
      ],
      routeChance: '1–2 on d8',
      hazards: [
        {
          ...PIT,
          name: 'The sinking flagstone of the drowned wardens’ last stand',
        },
        AIR,
      ],
      searched: ['Bartholomew of the long drowned marsh road searched here on turn 997.', 'Pell searched here on turn 998.', 'Wenna searched here on turn 999.'],
    },
  },
  none: {
    counter: '4. Stair hall',
    state: {
      kind: 'read',
      routes: [],
      routeChance: null,
      hazards: [],
      searched: [],
    },
  },
};

function Sheet({ counter, state: first, blocked = null }: { counter: string; state: HiddenHereState; blocked?: string | null }) {
  const [state, setState] = useState(first);
  const [why, setWhy] = useState<string | null>(blocked);
  const [open, setOpen] = useState(true);
  if (!open) return null;
  const flip = <T extends { shown: boolean }>(x: T): T => ({
    ...x,
    shown: !x.shown,
  });
  return (
    <HiddenHereSheet
      counter={counter}
      state={state}
      blockedHazard={why}
      onRoute={(route) =>
        state.kind === 'read' &&
        setState({
          ...state,
          routes: state.routes.map((r) => (r.routeId === route.routeId ? flip(r) : r)),
        })
      }
      onHazard={(hazard) => {
        if (hazard.row === null) return setWhy(hazard.key);
        if (state.kind === 'read')
          setState({
            ...state,
            hazards: state.hazards.map((h) => (h.key === hazard.key ? flip(h) : h)),
          });
      }}
      onClose={() => setOpen(false)}
    />
  );
}

export function HiddenHereLayoutPage({ state }: { state: string }) {
  const [open, setOpen] = useState(false);
  if (state === 'button')
    return (
      <main className="gallery__move-page">
        <h1>Ground floor</h1>
        <TileGrid>
          <Tile cols={4} phone="full" label="The place">
            <HiddenHereButton onOpen={() => setOpen(true)} />
          </Tile>
        </TileGrid>
        {open && <Sheet {...STATES.list!} />}
      </main>
    );
  const drawn = STATES[state] ?? STATES.list!;
  return (
    <main className="gallery__move-page">
      <h1>Ground floor</h1>
      <Sheet counter={drawn.counter} state={drawn.state} blocked={drawn.blocked ?? null} />
    </main>
  );
}
