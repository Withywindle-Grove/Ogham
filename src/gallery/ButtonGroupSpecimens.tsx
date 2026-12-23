// The button group (la-4; page 79, 79-4 G2, approved 2026-12-09) in the component gallery: three small buttons in equal
// widths; two buttons with their icons beside their words; a small button beside a full-size one, both at the taller
// height; a count outside the group; four buttons with long words that turn into the list. Invented words only. New pictures: CI draws them and
// they go to Design.
import type { ReactElement, ReactNode } from 'react';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';
import { StackedButton } from '../ui/parts.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

const small = 'button-secondary button-secondary--small';

export function ButtonGroupSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <Specimen name="G2: three small buttons, one height, equal widths">
        <ButtonGroup>
          <button type="button" className={small}>+ Piece</button>
          <button type="button" className={small}>+ Picture</button>
          <button type="button" className={small}>Hide all</button>
        </ButtonGroup>
      </Specimen>
      <Specimen name="Icons beside their words">
        <ButtonGroup>
          <button type="button" className="button-secondary">
            <Icon name="open-book" size={20} />
            Knowledge
          </button>
          <button type="button" className="button-secondary">
            <Icon name="scales" size={20} />
            Rules
          </button>
        </ButtonGroup>
      </Specimen>
      <Specimen name="A small button beside a full-size one: both take the taller height">
        <ButtonGroup>
          <button type="button" className={small}>Not now</button>
          <button type="button" className="button-secondary">Light a torch</button>
        </ButtonGroup>
      </Specimen>
      <Specimen name="A count outside the group">
        <ButtonGroup note="4 of 4 shown">
          <button type="button" className={small}>+ Piece</button>
          <button type="button" className={small}>+ Picture</button>
          <button type="button" className={small}>Hide all</button>
        </ButtonGroup>
      </Specimen>
      <Specimen name="Stacked buttons take the group's shape: the icon beside the word">
        <ButtonGroup>
          <StackedButton icon="open-book" label="What everyone knows" />
          <StackedButton icon="scales" label="Rules" />
        </ButtonGroup>
      </Specimen>
      <Specimen name="Tabs of one sheet: a round track, the open one filled in the accent">
        <ButtonGroup variant="tabs">
          <button type="button" className="button-secondary" aria-pressed>Knowledge</button>
          <button type="button" className="button-secondary" aria-pressed={false}>Rules</button>
        </ButtonGroup>
      </Specimen>
      <Specimen name="One button left standing keeps its own width">
        <ButtonGroup>
          <button type="button" className={small}>All done</button>
        </ButtonGroup>
      </Specimen>
      <Specimen name="Words that don't fit one row: the list, in reading order">
        <ButtonGroup>
          <button type="button" className={small}>Ask the wardens at the gate</button>
          <button type="button" className={small}>Search the drowned mill</button>
          <button type="button" className={small}>Wait for the Bog lurker</button>
          <button type="button" className={small}>Leave</button>
        </ButtonGroup>
      </Specimen>
    </>
  );
}
