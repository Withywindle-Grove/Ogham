// The button that pays (twn-44, twn-64, #2259; M138) in the component gallery: a list's, all of one width, with the
// longest price; an item's details; one whose request is on its way. Invented coins.
import type { ReactElement, ReactNode } from 'react';
import { PriceButton } from '../ui/PriceButton.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

const none = () => undefined;

export function PriceButtonSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <Specimen name="In a list: one width, the price of the whole count">
        <div className="gallery__price-buttons">
          <PriceButton name="Tarred eel knife" count={1} price="12 crowns" wide onClick={none} />
          <PriceButton name="Tarred hand net" count={2} price="16 crowns" wide onClick={none} />
          <PriceButton name="Tarred skiff" count={99} price="98,901 crowns, 990 herons" wide onClick={none} />
        </div>
      </Specimen>
      <Specimen name="In an item's details: the main button">
        <PriceButton name="Tarred eel knife" count={1} price="12 crowns" variant="primary" onClick={none} />
      </Specimen>
      <Specimen name="Its request on its way: the same size">
        <PriceButton name="Tarred eel knife" count={1} price="12 crowns" busy onClick={none} />
      </Specimen>
    </>
  );
}
