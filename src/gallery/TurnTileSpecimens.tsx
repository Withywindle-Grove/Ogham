// The GM's turn tile (DT1, #946; frames 82-1 and 82-12 of december/82, approved 2026-12-10), on the layout page
// (`layout.html?turnTile=plain`, `familiar`, `nospeed`, `messy`; src/testing/layoutHarness.tsx). An invented party and
// rate; nothing is sent (the switch flips here only). Not in the gallery: the gallery's pictures are unchanged.
//   plain     82-1: "Dungeon, turn 14", "100 ft a turn", Familiar ground off, beside an encounter check tile
//   familiar  the switch on: "200 ft a turn"
//   nospeed   no member with a speed: what is missing, and the switch
//   messy     82-12: 999 ft; a 0 ft tile; a long mode name; a pack's rate in long words
import { useState } from 'react';
import type { PerStepMovement } from '../modules/expedition/modes.ts';
import type { Traveller } from '../modules/expedition/travel.ts';
import { Tile, TileGrid } from '../ui/TileGrid.tsx';
import { TurnTileView } from '../app/GmTurnTile.tsx';

const RATE: PerStepMovement = { formula: 'speed', familiarFormula: 'speed * 2', unit: 'ft' };
const PARTY: Traveller[] = [
  { id: 'wenna', name: 'Wenna', speed: 120 },
  { id: 'orrin', name: 'Orrin', speed: 100 },
];

/** The layout page's states this file draws. */
export const TURN_TILE_STATES_DRAWN: readonly string[] = ['plain', 'familiar', 'nospeed', 'messy'];

function Flippable({ label, perStep, members, first }: { label: string; perStep: PerStepMovement; members: Traveller[]; first: boolean }) {
  const [on, setOn] = useState(first);
  return <TurnTileView label={label} perStep={perStep} members={members} familiar={on} onFamiliar={setOn} />;
}

export function TurnTileLayoutPage({ state }: { state: string }) {
  const messy = state === 'messy';
  return (
    <main className="gallery__move-page">
      <h1>Ground floor</h1>
      <TileGrid label="The turn">
        <Tile cols={2} label="Encounter check" figure="Every 2 turns" line="Next on turn 16" />
        {messy ? (
          <Flippable label="Dungeon, turn 15" perStep={RATE} members={[{ id: 'swift', name: 'Swift', speed: 999 }]} first={false} />
        ) : (
          <Flippable label="Dungeon, turn 14" perStep={RATE} members={state === 'nospeed' ? [{ id: 'pell', name: 'Pell', speed: null }] : PARTY} first={state === 'familiar'} />
        )}
        {messy && (
          <>
            <Flippable label="Dungeon, turn 15" perStep={RATE} members={[{ id: 'still', name: 'Still', speed: 0 }]} first={false} />
            <Flippable label="Delving the Long Gallery of the Drowned Bell-Ringers, turn 999" perStep={RATE} members={PARTY} first={false} />
            <Flippable
              label="Dungeon, turn 14"
              perStep={{ formula: 'as far as the torch throws its light, and no further while the water rises', familiarFormula: null, unit: 'ft' }}
              members={PARTY}
              first={false}
            />
          </>
        )}
      </TileGrid>
    </main>
  );
}
