// The Pack tab's two picks (LR-5, #1026) in the component gallery: the type of a thing, the row of choices since #2322,
// with icons, with long words and a big count; and K1 Rose, the leaving fill (page 85, 85-K; pt-39), beside the
// Selected wash and a plain button. Invented words only.
import { useState, type ReactElement, type ReactNode } from 'react';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import type { RowOption } from '../ui/ButtonRow.tsx';
import { Icon } from '../ui/icons.tsx';
import { ButtonRow } from '../ui/parts.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

const small = 'button-secondary button-secondary--small';

/** A choice of one: a tap chooses that part. */
function OneOf({ options, start }: { options: { label: string; icon?: RowOption<string>['icon'] }[]; start: string }) {
  const [chosen, setChosen] = useState(start);
  return <ButtonRow label="Type" options={options.map((o) => ({ ...o, value: o.label }))} value={chosen} onChange={setChosen} />;
}

export function PackPicksSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <Specimen name="The types: a row of choices">
        <OneOf options={[{ label: 'All' }, { label: 'Gear' }, { label: 'Weapons' }, { label: 'Armour' }]} start="All" />
      </Specimen>
      <Specimen name="Icons beside their words">
        <OneOf
          options={[
            { label: 'Gear', icon: 'swap-bag' },
            { label: 'Weapon', icon: 'sword-hilt' },
            { label: 'Armour', icon: 'shield-bounces' },
            { label: 'Treasure', icon: 'two-coins' },
          ]}
          start="Gear"
        />
      </Specimen>
      <Specimen name="Long words and a big count: two rows, or the list">
        <OneOf options={[{ label: 'Saltmere Fen eel traps and willow baskets, 999' }, { label: 'Gear, 999' }, { label: 'Empty, 0' }]} start="Gear, 999" />
      </Specimen>
      <Specimen name="K1 Rose: the leaving fill, beside the Selected wash and a plain button">
        <ButtonGroup>
          <button type="button" className={small} aria-pressed="true">
            <Icon name="swap-bag" size={20} />
            Backpack
          </button>
          <button type="button" className={small}>
            <Icon name="open-chest" size={20} />
            Party stash
          </button>
        </ButtonGroup>
        <ButtonGroup>
          <button type="button" className={`${small} button-secondary--leaving`}>
            <Icon name="open-palm" size={20} />
            Give to
          </button>
          <button type="button" className={`${small} button-secondary--leaving`}>
            <Icon name="round-bottom-flask" size={20} />
            Use one
          </button>
          <button type="button" className={`${small} button-secondary--leaving`}>
            <Icon name="drop-weapon" size={20} />
            Drop
          </button>
        </ButtonGroup>
      </Specimen>
    </>
  );
}
