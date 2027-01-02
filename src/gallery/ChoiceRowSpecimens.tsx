// The row of choices (std-7, std-12; page 105, 105-3 and 105-3P, #2322) in the component gallery: the rows the frame
// draws, in its order, then three parts in two rows, a choice with no answer, answers that act at once, a reaction, and
// one line that slides. Invented words only.
import { useState, type ReactElement, type ReactNode } from 'react';
import { ButtonRow } from '../ui/parts.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

function Row({ label, words, start = null, slide }: { label: string; words: readonly string[]; start?: string | null; slide?: boolean }) {
  const [picked, setPicked] = useState(start);
  return <ButtonRow label={label} options={words.map((word) => ({ value: word, label: word }))} value={picked} onChange={setPicked} slide={slide} />;
}

const none = () => undefined;

export function ChoiceRowSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <Specimen name="Two to four parts in one row, four in two rows, long words as a list">
        <div className="gallery__choice-rows">
          <div>
            <Row label="Tongue" words={['Common', 'Arcane']} start="Common" />
            <Row label="Time" words={['Turns', 'Hours', 'Days']} start="Hours" />
            <Row label="Way" words={['North', 'East', 'South', 'West']} start="West" />
          </div>
          <div>
            <Row label="Way of exploring" words={['Dungeon', 'Point to point', 'Wilderness', 'Waterborne']} start="Point to point" />
            <Row label="The bell" words={['Leave it with the ferryman', 'Bury it under the third dolmen', 'Take it along, and hope']} start="Leave it with the ferryman" />
          </div>
        </div>
      </Specimen>
      <Specimen name="Three parts in two rows: the last one as wide as the row">
        <div className="gallery__choice-rows gallery__choice-rows--narrow">
          <Row label="Text size" words={['Standard', 'Large', 'Larger']} start="Large" />
        </div>
      </Specimen>
      <Specimen name="Five parts: by their words on one line, or three and then two">
        <div className="gallery__choice-rows gallery__choice-rows--units">
          <Row label="How long" words={['Turns', 'Hours', 'Days', 'Until rest', 'Until removed']} start="Until removed" />
        </div>
      </Specimen>
      <Specimen name="No answer yet: no part looks picked">
        <Row label="Load" words={['In coins', 'In slots']} />
      </Specimen>
      <Specimen name="A state's own colour, and a choice that players do not see">
        <ButtonRow
          label="The snare"
          options={[
            { value: 'set', label: 'Set', tone: 'danger' },
            { value: 'safe', label: 'Safe', tone: 'safe' },
            { value: 'sprung', label: 'Sprung', tone: 'spent' },
          ]}
          value="safe"
          onChange={none}
        />
        <ButtonRow
          label="Make"
          options={[
            { value: 'plain', label: 'Plain' },
            { value: 'fine', label: 'Fine', quiet: true, said: 'Fine, not shown to players' },
            { value: 'silvered', label: 'Silvered', quiet: true, said: 'Silvered, not shown to players' },
          ]}
          value="fine"
          onChange={none}
        />
      </Specimen>
      <Specimen name="Answers that act at once, and a reaction's">
        <ButtonRow
          answers
          label="Who won?"
          options={[
            { value: 'party', label: 'Party' },
            { value: 'others', label: 'Others' },
            { value: 'tie', label: 'Tie' },
          ]}
          value={null}
          onChange={none}
        />
        <ButtonRow
          answers
          reaction
          label="The reaction"
          options={[
            { value: '0', range: '2–5', label: 'Hostile', meaning: 'The Bog lurkers attack at once.' },
            { value: '1', range: '6–8', label: 'Wary', meaning: 'They wait, and watch the lantern.' },
            { value: '2', range: '9–12', label: 'Friendly', meaning: null },
          ]}
          value={null}
          onChange={none}
        />
      </Specimen>
      <Specimen name="One line that slides: the bands of a long table">
        <Row label="Go to rows" words={['1–9', '10s', '20s', '30s', '40s', '50s', '60s', '70s', '80s', '90s', '100']} start="30s" slide />
      </Specimen>
    </>
  );
}
