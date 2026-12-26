// The Magic tab's page in the component gallery (specs/magic-tab.md, MGT6, #2141; page 104, 104-A1 to A7 and Q1 to Q5,
// approved 2026-12-23 and 2026-12-24): the portrait and its row of tiles for each kind of caster and in trouble, and the
// list of prepared spells with messy data. In the book's type, as the tab is. Invented words only (hard rule 2).
import type { ReactElement, ReactNode } from 'react';
import '../app/MagicTab.css'; // the portrait's glow, as the tab draws it
import { MagicTiles } from '../app/MagicTiles.tsx';
import type { Db } from '../core/supabase.ts';
import type { CastingKind, MagicTabTile } from '../modules/characters/magicTabView.ts';
import { readPatron } from '../modules/characters/patrons.ts';
import { BookType } from '../ui/creation.tsx';
import type { EmberKind } from '../ui/Embers.tsx';
import { PinStar } from '../ui/parts.tsx';
import { PreparedSpells, type PreparedSpell } from '../ui/PreparedSpells.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;
type Tile = MagicTabTile;

const nothing = () => {};
const NO_DB = null as unknown as Db;
const WREN = { name: 'Wren', campaignId: 'c', portraitAssetId: null };
const SAINT = readPatron({ packId: 'fen', packEntryId: 'lantern-saint', name: 'The Lantern Saint', data: {} }); // words: names
const NO_WORDS = { rulesSets: [], all: [] };

const spell = (name: string, line: string, left: number, spent: number, blocked = left === 0): PreparedSpell => ({ key: name, name, line, embers: { left, spent }, blocked });

const FRAME = [
  spell('Marsh light', 'Level 1, 6 turns, 30 paces', 1, 1),
  spell('Hush', 'Level 1, 6 turns, touch', 2, 0),
  spell('Heron sight', 'Level 2, 1 hour, yourself', 1, 0),
  spell('Long stride', 'Level 3, 1 hour, touch', 0, 1),
];
const MESSY = [
  { ...spell('Spark of the Fen', 'Glimmer, at will, instant, touch', 0, 0, false), embers: null }, // words: names
  spell('Marsh light', 'Level 1, 6 turns, 30 paces', 999, 0),
  spell('The long lantern that shows the drowned road to whoever carries it after dark', 'Level 1, 6 turns, and 1 turn more for each level of the caster, everyone who stands within sight of the lantern', 7, 5),
  spell('Reedreedreedreedreedreedreedreedreedreed', 'Level 2, withheld by the Lantern Saint, ⇄ or Mire release, 0 turns, 999 paces', 1, 0, true),
];

const power = (name: string, line: string, icon: NonNullable<PreparedSpell['power']>, left: number, spent: number): PreparedSpell => ({ ...spell(name, line, left, spent), power: icon });
const POWERS = [
  power('Call the eels', 'Moss knack, once a day, 1 turn, 60 paces', 'eel', 1, 0),
  { ...power('Read the mud', 'Moss knack, at will, tracks up to a day old', 'footprint', 0, 0), embers: null, blocked: false },
  power('Still as a heron', 'Moss knack, twice a day, until you move', 'heron', 1, 1),
  power('Reed breath', 'Moss knack, once a day, 1 hour, yourself', 'lungs', 0, 1),
];

const Row = ({ kind, tiles }: { kind: CastingKind; tiles: Tile[] }) => (
  <MagicTiles db={NO_DB} character={WREN} kind={kind} tiles={tiles} words={NO_WORDS} onPlayer={nothing} onRest={nothing} onBooks={nothing} onPatron={nothing} onArcana={nothing} onDivinity={nothing} onSpellcasting={nothing} />
);
const List = ({ kind, spells }: { kind: EmberKind; spells: PreparedSpell[] }) => (
  <PreparedSpells spells={spells} kind={kind} star={(key) => <PinStar pinned={key === 'Hush'} name={key} onToggle={nothing} plain />} onOpen={nothing} onCast={nothing} />
);

export function PreparedSpellsSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <BookType>
      <Specimen name="A mage's row (104-A1): the portrait in its blue glow, Memorise washed, then three quiet tiles">
        <Row kind="arcane" tiles={[{ kind: 'rest', button: 'memorise', trouble: null }, { kind: 'books', trouble: null }, { kind: 'arcana' }, { kind: 'spellcasting' }]} />
      </Specimen>
      <Specimen name="A cleric's row (104-A2): gold, the patron in favour">
        <Row kind="divine" tiles={[{ kind: 'rest', button: 'pray', trouble: null }, { kind: 'patron', patron: SAINT, favoured: true }, { kind: 'divinity' }, { kind: 'spellcasting' }]} />
      </Specimen>
      <Specimen name="In disfavour (104-A4): Pray and the patron in red">
        <Row kind="divine" tiles={[{ kind: 'rest', button: 'pray', trouble: 'displeased' }, { kind: 'patron', patron: SAINT, favoured: false }, { kind: 'divinity' }, { kind: 'spellcasting' }]} />
      </Specimen>
      <Specimen name="The prepared spells (104-A1): an ember a casting, one row grey with none left">
        <List kind="arcane" spells={FRAME} />
      </Specimen>
      <Specimen name="The prepared spells, messy data: at will with no ember, 999 castings, long names, one withheld">
        <List kind="divine" spells={MESSY} />
      </Specimen>
      <Specimen name="Powers of a class with no spell slots (104-A8): Use, one with no limit, one with none left">
        <List kind="plain" spells={POWERS} />
      </Specimen>
    </BookType>
  );
}
