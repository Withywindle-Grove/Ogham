// The section heading, the small name, the error line and the toggle in the component gallery (#2324; page 105, frame
// 105-5, approved 2026-12-27), as the frame sets them, then with long words. Invented words only.
import { useState, type ReactElement, type ReactNode } from 'react';
import { BookFaces } from '../ui/BookFaces.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { Switch } from '../ui/parts.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { SmallName } from '../ui/SmallName.tsx';

const LONG = 'Bartholomew Underhill of the Reed Causeway'; // words: names

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

export function TextPartsSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  const [on, setOn] = useState({ weather: true, dim: false });
  return (
    <BookFaces>
      <Specimen name="Section heading, small name, error line, toggle (105-5)">
        <div className="gallery__text-parts">
          <div>
            <SectionHeading level={3}>Saves</SectionHeading>
            <div className="tile-surface gallery__text-tile">
              <SmallName>Drowning</SmallName>
              <div className="gallery__text-figure">12</div>
            </div>
            <SectionHeading level={3}>Carried by the party</SectionHeading>
            <div className="tile-surface gallery__text-tile">Two lanterns, a coil of rope, one boat.</div>
          </div>
          <div>
            <ErrorLine>Couldn’t save the name. Check your connection and try again.</ErrorLine>
            <div className="gallery__text-switches">
              <Switch label="Players see the weather" on={on.weather} onChange={(weather) => setOn({ ...on, weather })} />
              <Switch label="Dim pictures in dark mode" on={on.dim} onChange={(dim) => setOn({ ...on, dim })} />
            </div>
          </div>
        </div>
      </Specimen>
      <Specimen name="Long words wrap whole">
        <div className="gallery__text-parts">
          <div>
            <SectionHeading level={3}>{`Carried for ${LONG}`}</SectionHeading>
            <div className="tile-surface gallery__text-tile">
              <SmallName>Drowning, freezing water and marsh gas</SmallName>
              <div className="gallery__text-figure">999</div>
            </div>
          </div>
          <ErrorLine>{`Couldn’t save the name ${LONG}. Check your connection and try again.`}</ErrorLine>
          <ErrorLine
            action={
              <button type="button" className="button-secondary">
                Try again
              </button>
            }
          >
            This page couldn’t open.
          </ErrorLine>
        </div>
      </Specimen>
    </BookFaces>
  );
}
