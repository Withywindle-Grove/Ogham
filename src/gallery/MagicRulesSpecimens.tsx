// The Magic rules sheet in the component gallery (loop 9a, RC-3 #981; page 84, frame 84-G1, approved 2026-12-10): the
// sheet drawn in the page (`preview`), from an invented chapter, two columns on a tablet and the contents alone on a
// phone; messy data in it: a 47-character heading, a pack with a long name, words before the first heading, a table.
// "Open Magic rules" opens the real sheet at its turning section, for the layout check (tests/layout/magic-rules.spec.ts).
import { useState, type ReactElement, type ReactNode } from 'react';
import { MagicRulesSheet } from '../app/MagicRulesSheet.tsx';
import { chapterSection, magicChapter } from '../modules/characters/magicChapter.ts';

// A long heading (47 characters), wrapping in the contents and over its words.
export const LONG_HEADING = 'Lanterns, wards and the turning of the restless';

const SETTING = { packId: 'saltmere', name: 'Saltmere Fen', shortName: 'Saltmere', kind: 'setting' as const, sourceTitles: { '': 'Saltmere Fen' } }; // words: names
const ZINE = { packId: 'fen-zine', name: 'The Fen zine of odd and borrowed hedge-magic, issue 999', shortName: 'Zine', kind: 'homebrew' as const };

export const GALLERY_CHAPTER = magicChapter(
  [ZINE, SETTING],
  [
    {
      packId: 'saltmere',
      kind: 'rulesSet',
      data: {
        magic: {
          source: 'p. 6',
          text: {
            blocks: [
              { p: 'Magic is rare in the fen, and every caster is watched.' },
              { h: 'Memorising spells' },
              { lead: 'Rest and time', text: 'A caster memorises after a night of sleep with no break. It takes a while to fill every place the caster has.' },
              { lead: 'The same spell twice', text: 'A caster may fill two places with one spell, and cast it twice.' },
              { h: 'Casting spells' },
              { p: 'A caster speaks and gestures, and needs a free hand.' },
              { list: ['Not while bound or gagged.', 'Not while running.'] },
              { h: LONG_HEADING },
              { p: 'A warden raises the lantern and calls. Roll a twenty-sided die and read the table.' },
              { table: { title: 'The restless turned', columns: ['Level', '1 HD', '2 HD'], rows: [['1', '7', '9'], ['2', '5', '7']] } },
              { h: 'Lost and captured books' },
              { p: 'A caster without a book cannot memorise new spells.' },
            ],
          },
        },
      },
    },
    { packId: 'fen-zine', kind: 'rulesSet', data: { magic: { text: { blocks: [{ h: 'Casting options' }, { p: 'Cast from a scroll, once.' }, { h: 'Mixing magic' }, { p: 'Two kinds at once, with care.' }] } } } },
  ],
);

const nothing = () => {};

export function MagicRulesSpecimens({ Specimen }: { Specimen: (props: { name: string; children: ReactNode }) => ReactElement }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Specimen name="Magic rules, opened at Memorising spells (84-G1)">
        <MagicRulesSheet chapter={GALLERY_CHAPTER} at={GALLERY_CHAPTER[0]!.sections[1]!.id} onClose={nothing} preview />
      </Specimen>
      <Specimen name="Magic rules, no magic rules in any pack">
        <MagicRulesSheet chapter={[]} onClose={nothing} preview />
      </Specimen>
      <Specimen name="Magic rules, the real sheet at its turning section">
        <button type="button" className="button-secondary" onClick={() => setOpen(true)}>
          Open Magic rules
        </button>
        {open && <MagicRulesSheet chapter={GALLERY_CHAPTER} at={chapterSection(GALLERY_CHAPTER, 'turning')} onClose={() => setOpen(false)} />}
      </Specimen>
    </>
  );
}
