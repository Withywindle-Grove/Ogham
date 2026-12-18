// The tile grid (la-5; page 79, 79-7 B1 and 79-11, approved 2026-12-09) in the component gallery: a 2×2 tile beside
// two stacked ones, an outlined tile across that holds a button, two side by side, and long words that wrap inside
// their tile; Movement's two speed boxes (lsc-5), messy figures too. Invented words only. New pictures: CI draws them and they go to Design.
import type { ReactElement, ReactNode } from 'react';
import { Tile, TileGrid } from '../ui/TileGrid.tsx';
import { SpeedBoxes } from '../app/CharacterSheet.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

export function TileGridSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <Specimen name="Static tiles: a 2×2 beside two stacked, the card corner, 12 px apart">
        <TileGrid>
          <Tile cols={2} rows={2} phone="full" label="Hit points" figure="14" line="of 18" />
          <Tile cols={2} label="Armour class" figure="13" line="Nimbleness +1" />
          <Tile cols={2} label="Attack" figure="+1" line="Melee +2, missile +1" />
        </TileGrid>
      </Specimen>
      <Specimen name="An outlined tile across, holding a button; two side by side under it">
        <TileGrid>
          <Tile look="outlined" cols={4} phone="full" label="In hand" figure="Reed spear">
            <button type="button" className="button-secondary button-secondary--small">
              Attack
            </button>
          </Tile>
          {/* Movement's two boxes, in a fight and out of one (lsc-5, frame 91-P). */}
          <Tile cols={2} label="Movement">
            <SpeedBoxes
              boxes={[
                { label: 'In a fight', figure: '40', unit: 'paces' },
                { label: 'Out of a fight', figure: '120', unit: 'paces' },
              ]}
            />
          </Tile>
          <Tile cols={2} label="Load" figure="Light" />
        </TileGrid>
      </Specimen>
      <Specimen name="Long words wrap inside their tile; nothing is cut">
        <TileGrid>
          <Tile cols={2} label="Lantern Warden of the Drowned Causeway, level 999" figure="999" line="Wardenshipfromthesaltmarshes" />
          <Tile cols={2} label="Bog lurker" figure="—" line="Nothing yet" />
          {/* Messy speeds (lsc-5, frame 91-S2s): 999 and 9,999 fit their boxes; on a phone the whole row, as the app's. */}
          <Tile cols={2} phone="full" label="Movement">
            <SpeedBoxes
              boxes={[
                { label: 'In a fight', figure: '999', unit: 'paces' },
                { label: 'Out of a fight', figure: '9,999', unit: 'paces' },
              ]}
            />
          </Tile>
        </TileGrid>
      </Specimen>
    </>
  );
}
