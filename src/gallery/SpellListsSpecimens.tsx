// A spell list in the open book, in the component gallery (specs/magic-tab.md, MGT13; page 104, frame 104-G3, approved
// 2026-12-23): the Open book drawn in place, with a band for each level and names that open, from invented lists (hard
// rule 2). Then messy data: a long list name, a name and facts that wrap, a name with no facts, forty names.
import type { ReactElement, ReactNode } from 'react';
import { useCreationSplit } from '../app/useWide.ts';
import { BookBand, BookNames, OpenBook } from '../ui/OpenBook.tsx';

const nothing = () => {};
const name = (n: string, line: string) => ({ id: n, name: n, line });

const FRAME = [
  { level: 'Level 1', names: [name('Glimmer', '5 turns, 30 ft'), name('Reed whisper', 'instant, touch'), name('Ward of the fen', '1 turn, the caster'), name('Salt circle', '1 hour, 10 ft')] },
  { level: 'Level 2', names: [name('Phantom lantern', '1 night, 30 ft')] },
];
const MESSY = [
  { level: 'Reed wardings of the deep water', names: [name('The long lantern of the drowned abbey of reeds', 'until the next new moon, a mile along still water'), name('Hush', '')] },
  { level: 'Level 9', names: Array.from({ length: 40 }, (_, i) => name(`Rite ${i + 1}`, `${i} turns, 999 ft`)) },
];

function ListBook({ title, other, levels }: { title: string; other: string; levels: typeof FRAME }) {
  const twoPages = useCreationSplit();
  const lists = [
    { id: 'list', title },
    { id: 'other', title: other },
  ];
  return (
    <OpenBook label="Spell lists" groups={[{ id: 'lists', name: 'Spell lists', sections: lists }]} at="list" twoPages={twoPages} backTo="Spells" onClose={nothing} preview>
      {(id) =>
        id === 'list' &&
        levels.map(({ level, names }) => (
          <div key={level}>
            <BookBand>{level}</BookBand>
            <BookNames names={names} onOpen={nothing} />
          </div>
        ))
      }
    </OpenBook>
  );
}

export function SpellListsSpecimens({ Specimen }: { Specimen: (props: { name: string; children: ReactNode }) => ReactElement }) {
  return (
    <>
      <Specimen name="A spell list in the open book (104-G3): a band for each level, each name with its duration and range">
        <ListBook title="Arcane spells" other="Glamours" levels={FRAME} />
      </Specimen>
      <Specimen name="A spell list, messy data: a long list name, a name and facts that wrap, a name with no facts, forty names">
        <ListBook title="Spells of the moth-wardens of the lower fen" other="Salt rites" levels={MESSY} />
      </Specimen>
    </>
  );
}
