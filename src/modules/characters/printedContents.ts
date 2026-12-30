// What each box of a printed character sheet writes, as paragraphs (PRS4 of docs/specs/print-sheets.md). Where they stand
// on the page is filledPages.ts'. Pure.
import { layoutKey } from '../library/optionGate.ts';
import type { PrintedBox, ShownThing } from '../library/printedSheet.ts';
import { joined, lead, type Paragraph, paragraph, type Piece, splitWords } from './brokenLines.ts';
import type { CarriedThing, PrintedCharacter, PrintedSkill, TraitLine } from './filledPages.ts';

/** The kinds of thing a sheet can give a box of their own, the most particular first: a thing goes in one box only. */
const KINDS = ['magicItems', 'treasure', 'weapons'] as const;
export type ThingKind = (typeof KINDS)[number];

/** A trait: its text with a new line where one starts, and each row of a table a paragraph of its own. */
function traitParagraphs({ name, text, lines = [] }: PrintedCharacter['traits'][number]): Paragraph[] {
  const of = lead(name);
  const all: Paragraph[] = [paragraph([...of, ...splitWords(text)], { of })];
  const piecesOf = (line: TraitLine): Piece[] => [...lead(line.lead), ...splitWords(line.text)].map((piece, i) => (i === 0 ? { ...piece, starts: true } : piece));
  lines.forEach((line, i) => {
    if (line.row || lines[i - 1]?.row) all.push(paragraph(piecesOf(line), { of }));
    else all.at(-1)!.pieces.push(...piecesOf(line));
  });
  return all;
}

/** What each box writes, from the character and from which boxes the sheet has. */
export function contentsOf(boxes: readonly PrintedBox[], character: PrintedCharacter) {
  const shown = new Set(boxes.flatMap((box) => box.things.map((thing) => thing.show)));
  // Each thing's one place: a box of its kind, the small things', where it is carried, or the other of the two.
  const homes = new Map<string, CarriedThing[]>();
  for (const thing of character.things) {
    const wanted = [...KINDS.filter((kind) => thing.kinds.includes(kind)), ...(thing.small ? ['small'] : []), thing.place, 'stowed', 'worn'];
    const home = wanted.find((place) => shown.has(place));
    if (home) homes.set(home, [...(homes.get(home) ?? []), thing]);
  }
  const isThings = (show: string) => (KINDS as readonly string[]).includes(show) || ['small', 'worn', 'stowed'].includes(show);
  // A field's figure is under the campaign's key for it, which "Use this sheet layout" may have made (layoutKey).
  const figure = (thing: ShownThing): string => {
    const words = [thing.show, ...(thing.with ? [thing.with] : [])].flatMap((show) => character.figures[show] || character.figures[layoutKey(show)] || []).join(', ');
    const said = thing.only === 'number' ? (/(?:(?:^|\s)[+\-−])?\d+(?:[.,]\d+)*/.exec(words)?.[0].trim() ?? '') : words;
    return thing.sign && /^\d[\d,]*%?$/.test(said) ? `+${said}` : said;
  };

  /** One thing of a box, as paragraphs. */
  const listed = (thing: ShownThing): Paragraph[] => {
    const { show, join } = thing;
    if (isThings(show)) return (homes.get(show) ?? []).map(({ name, weight }) => paragraph(splitWords(name), { right: weight, whole: true }));
    if (show === 'traits') return character.traits.flatMap(traitParagraphs);
    if (show === 'notes') return character.notes.flatMap((note) => note.split('\n')).filter((line) => line.trim()).map((line) => paragraph(splitWords(line), { breaks: true }));
    if (show === 'skills') {
      const skills = character.skills.filter(({ code }) => !thing.except.includes(code));
      const words = ({ name, roll }: PrintedSkill) => `${name} ${roll}`;
      if (join === 'lines') return skills.map((skill) => paragraph(splitWords(words(skill))));
      // A line for each kind of roll ("33%", "4 in 6"), its skills after each other.
      const kinds = new Map<string, string[]>();
      for (const skill of skills) kinds.set(skill.roll.replace(/\d+/g, '0'), [...(kinds.get(skill.roll.replace(/\d+/g, '0')) ?? []), words(skill)]);
      return [...kinds.values()].map((names) => paragraph(joined(names), { breaks: true }));
    }
    if (show === 'languages' || show === 'spells' || show === 'spellsReady') {
      const names = character[show];
      if (names.length === 0) return [];
      return join === 'commas' ? [paragraph(joined(names), { breaks: true })] : names.map((name) => paragraph(splitWords(name)));
    }
    const words = figure(thing);
    return words ? [paragraph(splitWords(words), { breaks: true })] : [];
  };
  const paragraphs = (box: PrintedBox): Paragraph[] =>
    box.things.flatMap((thing) => {
      const [first, ...rest] = listed(thing);
      if (!first || !thing.label) return first ? [first, ...rest] : [];
      // The label and one paragraph stand on one line; over a list it has a line of its own.
      return rest.length === 0 ? [{ ...first, pieces: [...lead(thing.label), ...first.pieces] }] : [paragraph(lead(thing.label), { heading: true }), first, ...rest];
    });
  return { figure, paragraphs, isThings };
}
