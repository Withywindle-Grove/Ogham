// The skyline of a town with no picture (town TWN6, #2253; M105 and M109) in the component gallery and on the layout page
// (`layout.html?skyline=…`, src/testing/layoutHarness.tsx), on invented towns. No screen draws one yet: the arrival is #2252.
import type { ReactElement, ReactNode } from 'react';
import { Skyline } from '../ui/Skyline.tsx';
import { skylineSizeOf } from '../ui/skyline.ts';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

/** A town of each size, by a pack's word for it, then one whose pack gives none. */
const TOWNS = [
  { name: 'Thornwick', word: 'Hamlet' },
  { name: 'Eelstow', word: 'Village' },
  { name: 'Mossford', word: 'Small town' },
  { name: 'Greywater', word: 'City' },
  { name: 'Reedwick', word: '' },
];

export function SkylineSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      {TOWNS.map(({ name, word }) => (
        <Specimen key={name} name={`${name}: ${word || 'no size'}`}>
          <div className="gallery__skyline">
            <Skyline name={name} size={skylineSizeOf(word)} />
          </div>
        </Specimen>
      ))}
    </>
  );
}

/** The layout page's skyline (`?skyline=<name>&size=<a pack's word>`): alone, in a box as large as the screen. */
export function SkylineLayoutPage({ name, word }: { name: string; word: string }) {
  return (
    <main className="gallery__skyline-page" aria-label={name}>
      <Skyline name={name} size={skylineSizeOf(word)} />
    </main>
  );
}
