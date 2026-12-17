// The Pack tab's two picks (LR-5, #1026; page 85, approved 2026-12-10) in the component gallery: J2, the track (pt-38;
// 85-J), a choice of one and a choice of several, with icons, with long words and a big count; and K1 Rose, the
// leaving fill (pt-39; 85-K), beside the Selected wash and a plain button. No screen uses them yet (LR-7 and LR-8 do).
// Invented words only. New pictures: CI draws them and they go to Design.
import { useState, type ReactElement, type ReactNode } from 'react';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

const small = 'button-secondary button-secondary--small';

/** A choice of one on the track: a tap chooses that button. */
function OneOf({ options, start }: { options: { label: string; icon?: Parameters<typeof Icon>[0]['name'] }[]; start: string }) {
  const [chosen, setChosen] = useState(start);
  return (
    <ButtonGroup variant="track">
      {options.map((o) => (
        <button key={o.label} type="button" className={small} aria-pressed={chosen === o.label} onClick={() => setChosen(o.label)}>
          {o.icon && <Icon name={o.icon} size={20} />}
          {o.label}
        </button>
      ))}
    </ButtonGroup>
  );
}

/** A choice of several on the track: a tap turns that button on or off, each chosen one with its ✓. */
function SeveralOf({ options, start }: { options: string[]; start: string[] }) {
  const [chosen, setChosen] = useState(start);
  return (
    <ButtonGroup variant="track" several>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          className={small}
          aria-pressed={chosen.includes(o)}
          onClick={() => setChosen((all) => (all.includes(o) ? all.filter((x) => x !== o) : [...all, o]))}
        >
          {o}
        </button>
      ))}
    </ButtonGroup>
  );
}

export function PackPicksSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <Specimen name="J2: the track, a choice of one">
        <OneOf options={[{ label: 'All' }, { label: 'Gear' }, { label: 'Weapons' }, { label: 'Armour' }]} start="All" />
      </Specimen>
      <Specimen name="J2: a choice of several, a ✓ on each chosen one">
        <SeveralOf options={['Wenna', 'Tamsin', 'Orrin', 'Pell']} start={['Wenna', 'Tamsin', 'Orrin']} />
      </Specimen>
      <Specimen name="J2: icons beside their words">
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
      <Specimen name="J2: long words and a big count: the list">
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
