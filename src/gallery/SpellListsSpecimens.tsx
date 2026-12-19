// Spell lists in the component gallery (loop 9a, RC-4 #982; page 84, frame 84-H1, approved 2026-12-10): the sheet drawn
// in place (`SpellListsSheet` with `preview`), from invented packs and spells (hard rule 2). The frame: Wenna Rook's
// arcane list with an add-on's spell, the in-memory and in-book marks, a table a level. Then messy data: a level of
// nine spells, a 46-character name, a spell ready nine times, and four lists to choose from.
import type { ReactElement, ReactNode } from 'react';
import { SpellListsSheet } from '../app/SpellLists.tsx';
import type { SpellEntry } from '../modules/characters/firstSpells.ts';
import { spellTable } from '../modules/characters/spellTable.ts';

const spell = (id: string, name: string, packId: string, data: Record<string, unknown> = {}): SpellEntry => ({ packEntryId: id, name, packId, data: { id, name, ...data } });
const list = (id: string, name: string, levels: { level: number; spells: string[] }[]): SpellEntry => ({ packEntryId: id, name, packId: 'almanac', data: { id, name, levels } });
const packs = [
  { packId: 'almanac', name: 'Fen Almanac' }, // words: names
  { packId: 'salt-zine', name: 'Salt Zine' }, // words: names
];
const nothing = () => {};

// 84-H1: the arcane list, level 1 and 2.
const FRAME = spellTable({
  lists: [
    list('fen-list', 'Arcane spells', [
      { level: 1, spells: ['glimmer', 'reed-whisper', 'ward-of-the-fen', 'murmur-of-moths'] },
      { level: 2, spells: ['phantom-lantern'] },
    ]),
    list('lamp-list', 'Divine spells', [{ level: 1, spells: ['mend-wounds'] }]),
  ],
  spells: [
    spell('glimmer', 'Glimmer', 'almanac', { range: '30 ft', duration: '5 turns' }),
    spell('reed-whisper', 'Reed whisper', 'almanac', { range: 'touch', duration: 'instant' }),
    spell('ward-of-the-fen', 'Ward of the fen', 'almanac', { range: 'the caster', duration: '1 turn' }),
    spell('salt-circle', 'Salt circle', 'salt-zine', { range: '10 ft', duration: '1 hour', lists: { 'fen-list': 1 } }),
    spell('murmur-of-moths', 'Murmur of moths', 'almanac', { range: '60 ft', duration: '2 rounds' }),
    spell('phantom-lantern', 'Phantom lantern', 'almanac', { range: '30 ft', duration: '1 night' }),
    spell('mend-wounds', 'Mend wounds', 'almanac', { range: 'touch', duration: 'instant' }),
  ],
  packs,
  book: ['glimmer', 'ward-of-the-fen', 'phantom-lantern'],
  inMemory: new Map([
    ['glimmer', 2],
    ['reed-whisper', 1],
  ]),
  atLevel: 5,
});

// Messy: nine spells at level 1, a 46-character name, ready nine times; four lists, long names among them.
const LONG = 'The long lantern of the drowned abbey of reeds'; // 46 characters
const NINE = ['long', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const MESSY = spellTable({
  lists: [
    list('fen-list', 'Arcane spells', [{ level: 1, spells: NINE }]),
    list('lamp-list', 'Divine spells', []),
    list('moth-list', 'Spells of the moth-wardens of the lower fen', [{ level: 1, spells: ['a'] }]),
    list('salt-list', 'Salt rites', [{ level: 1, spells: ['b'] }]),
  ],
  spells: [
    spell('long', LONG, 'almanac', { range: 'a mile along still water', duration: 'until the next new moon' }),
    ...['Bog step', 'Cold hands', 'Dim the reeds', 'Eel tongue', 'Fog bank', 'Grey heron', 'Hush the bell', 'Hollow call'].map((name, i) =>
      spell(NINE[i + 1]!, name, i % 3 === 0 ? 'salt-zine' : 'almanac', { range: `${(i + 1) * 10} ft`, duration: i === 0 ? '1 turn' : `${i + 1} turns` }),
    ),
  ],
  packs,
  book: ['b', 'c'],
  inMemory: new Map([
    ['long', 9],
    ['a', 1],
  ]),
  atLevel: 9,
});

export function SpellListsSpecimens({ Specimen }: { Specimen: (props: { name: string; children: ReactNode }) => ReactElement }) {
  return (
    <>
      <Specimen name="Spell lists (84-H1): the find field, the list and the level as button groups, the pack as a pick; a book table a level with what is yours and its pack">
        <SpellListsSheet table={FRAME} firstList="fen-list" onOpen={nothing} onClose={nothing} preview />
      </Specimen>
      <Specimen name="Spell lists, messy data: nine spells at a level, a 46-character name ready nine times, a long range and duration, four lists, one with a long name">
        <SpellListsSheet table={MESSY} firstList="fen-list" onOpen={nothing} onClose={nothing} preview />
      </Specimen>
    </>
  );
}
