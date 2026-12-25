// The Magic tab's new looks (MGT4, #2131; page 104, approved 2026-12-24) in the component gallery, before a screen uses
// them: the icons of its tiles, rows and powers, the golden calf, the red of disfavour, the open book's band, and the
// six spell books' covers. Invented names only.
import type { ReactElement, ReactNode } from 'react';
import { BOOK_COVERS } from '../ui/bookCovers.ts';
import { Icon, type IconName } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;
type Look = 'arcane' | 'gold' | 'disfavour' | 'muted';
type Shown = [icon: IconName | SetIconName, words: string, look: Look];

const TILES: Shown[] = [
  ['secret-book', 'Spell books', 'muted'],
  ['secret-book', 'Spell books, one lost', 'disfavour'],
  ['pentacle', 'Arcana', 'arcane'],
  ['fire-shrine', 'Divinity', 'gold'],
  ['calf', 'Patron, favoured', 'gold'],
  ['oni', 'Patron, disfavoured', 'disfavour'],
  ['dolmen', 'Circle, favoured', 'gold'],
  ['dolmen', 'Circle, disfavoured', 'disfavour'],
];
const ROWS: Shown[] = [
  ['erlenmeyer', 'Research a spell', 'arcane'],
  ['wizard-staff', 'Make a magic item', 'arcane'],
  ['eel', 'Call the eels', 'gold'],
  ['footprint', 'Read the mud', 'gold'],
  ['heron', 'Still as a heron', 'gold'],
  ['lungs', 'Reed breath, spent', 'muted'],
  ['rope-coil', 'Rune of the knot', 'gold'],
  ['lantern-flame', 'Rune of the lamp', 'gold'],
  ['shambling-zombie', 'Turn the undead', 'gold'],
  ['candle-flame', 'Steady flame', 'gold'],
  ['drowning', 'Know the drowned', 'gold'],
];
const TITLES = ['Mossy ledger', 'Grey folio', 'Eel-skin grimoire', 'Book of the ninth lantern', 'Tally', 'Notes from the drowned bell'];

function Icons({ icons, size }: { icons: Shown[]; size: number }) {
  return (
    <ul className="magic-looks">
      {icons.map(([name, words, look]) => (
        <li key={words} className="magic-looks__one">
          <span className={`magic-looks__icon magic-looks__icon--${look}`}>
            <Icon name={name} size={size} />
          </span>
          {words}
        </li>
      ))}
    </ul>
  );
}

export function MagicLooksSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <Specimen name="A tile's icon, 48 px, each in its state's colour">
        <Icons icons={TILES} size={48} />
      </Specimen>
      <Specimen name="A row's icon, 28 px: Arcana's activities, then powers">
        <Icons icons={ROWS} size={28} />
      </Specimen>
      <Specimen name="The open book's band, behind a heading">
        <p className="magic-looks__band">Marks of favour</p>
      </Specimen>
      <Specimen name="The six spell books, in the order they are given">
        <ul className="magic-looks">
          {BOOK_COVERS.map((cover, i) => (
            <li key={cover.id} className="magic-looks__one">
              <img className="magic-looks__book" src={cover.src} alt="" />
              {TITLES[i]}
            </li>
          ))}
        </ul>
      </Specimen>
    </>
  );
}
