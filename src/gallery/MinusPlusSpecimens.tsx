// − and + (std-9; page 105, 105-4 and 105-4P, #2323) in the component gallery: the rows the frame draws, in its order,
// then the forms it does not draw: a number before the change, a wide box and an untouched one. Invented words only.
import { useState, type ReactElement, type ReactNode } from 'react';
import { HpBox } from '../ui/HpBox.tsx';
import { Stepper, TypedStepper } from '../ui/parts.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

const none = () => undefined;

const Row = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="gallery__pill-row">
    <span>{name}</span>
    {children}
  </div>
);

function Count({ label, start, fromPlus }: { label: string; start: number; fromPlus?: boolean }) {
  const [value, setValue] = useState(start);
  return <Stepper label={label} value={value} min={0} max={999} onChange={setValue} onLimit={none} fromPlus={fromPlus} />;
}

function Typed({ label, start, wide, average }: { label: string; start: string; wide?: boolean; average?: boolean }) {
  const [value, setValue] = useState(start);
  return <TypedStepper label={label} value={value} onChange={setValue} onStep={(by) => setValue(String(Math.max(0, (Number(value) || 0) + by)))} wide={wide} average={average} />;
}

export function MinusPlusSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <Specimen name="A count, a typed number, a figure, from a plus, and hit points">
        <div className="gallery__choice-rows">
          <div className="gallery__pill-rows">
            <Row name="Torches"><Count label="torches" start={3} /></Row>
            <Row name="None"><Count label="candles" start={0} /></Row>
            <Row name="The most"><Count label="arrows" start={999} /></Row>
            <Row name="Typed, in use"><Typed label="Weight" start="42" /></Row>
            <Row name="Typed, empty"><Typed label="Value" start="" /></Row>
          </div>
          <div className="gallery__pill-rows">
            <Row name="Hearing"><Stepper label="Listening at doors" value={2} min={1} max={5} figure="2-in-6" onChange={none} onLimit={none} /></Row>
            <Row name="From a plus"><Count label="rations" start={0} fromPlus /></Row>
            <Row name="After a tap"><Count label="ropes" start={1} fromPlus /></Row>
            <HpBox hp={11} max={16} fills={Array.from({ length: 16 }, (_, i) => (i < 11 ? 1 : 0))} figureLabel="Hit points 11 of 16. Type a value" onFigure={none} onStep={none} />
          </div>
        </div>
      </Specimen>
      <Specimen name="A changed number, a wide box, and an average not touched yet">
        <div className="gallery__choice-rows">
          <div className="gallery__pill-rows">
            <Row name="Skill"><Stepper label="Swimming" value={45} min={0} max={99} was="40%" figure="45%" onChange={none} onLimit={none} /></Row>
            <Row name="Wide"><Typed label="Silver" start="12500" wide /></Row>
          </div>
          <div className="gallery__pill-rows">
            <Row name="The average"><Typed label="Age" start="24" average /></Row>
          </div>
        </div>
      </Specimen>
    </>
  );
}
