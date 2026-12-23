// The filled pages of a setting's printed character sheet (PRS4 of spec print-sheets; prs-2, prs-5; mockup december/101,
// 101-1 and 101-2): what the sheet shows of a character in, and every placed word of every page out. Pure: it knows no
// canvas (src/app/drawFilledPages.ts draws the words) and works out no figure (src/app/printedCharacter.ts).
//
// The rules (spec, PRS4): letters shrink to 8 points and no further. A single line that is still too long ends with "…".
// A list that is still too long goes on to a plain extra page, and its last line says where. A thing carried is never
// broken; a text is, where whole texts do not fit: it runs on into the next box of its list, and then to that page.
import { joined, lead, linesOf, type Measure, type Paragraph, paragraph, type Piece, splitWords } from './brokenLines.ts';
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { layoutKey } from '../library/optionGate.ts';
import { isPrintedList, type Paper, PAPERS, type PrintedBox, type PrintedSheet, type ShownThing } from '../library/printedSheet.ts';

/** The kinds of thing a sheet can give a box of their own, the most particular first: a thing goes in one box only. */
const KINDS = ['magicItems', 'treasure', 'weapons'] as const;
export type ThingKind = (typeof KINDS)[number];

/** One thing carried, in the order the paper lists it. */
export interface CarriedThing {
  /** As the Pack tab says it: "Flask of oil × 3", "Lantern, lit". */
  name: string;
  /** The stack's weight as a figure; empty when the campaign counts none for it. */
  weight: string;
  place: 'worn' | 'stowed';
  /** It weighs nothing. */
  small: boolean;
  kinds: readonly ThingKind[];
}

/** One skill: its code, its name and what to roll ("33%", "4 in 6"). */
export interface PrintedSkill {
  code: string;
  name: string;
  roll: string;
}

/** What a paper may say of a character. Every word in it is one that the character's player reads. */
export interface PrintedCharacter {
  name: string;
  /** Words and figures by what a box shows: "name", "scores.MUS", a field's key. Nothing for one the app doesn't know. */
  figures: Readonly<Record<string, string>>;
  skills: readonly PrintedSkill[];
  /** Each trait's name and its text; `lines`: what stands under the text, each on a line of its own (a table's rows). */
  traits: readonly { name: string; text: string; lines?: readonly string[] }[];
  languages: readonly string[];
  spells: readonly string[];
  spellsReady: readonly string[];
  notes: readonly string[];
  things: readonly CarriedThing[];
  /** The way the campaign counts load now, which a pack's own choice may not be. */
  loadBy: EncumbranceMode;
}

/** Words on a page: the left end of their baseline, in points from the page's top left corner. */
export interface PlacedWords {
  text: string;
  left: number;
  baseline: number;
  size: number;
  bold: boolean;
}

export interface Place {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface FilledPage {
  paper: Paper;
  /** The sheet's own page under the words; null for an extra page, which is plain. */
  imageId: string | null;
  words: PlacedWords[];
  /** Where the portrait goes. */
  portraits: Place[];
  /** The line under an extra page's head. */
  rule: Place | null;
}

/** No letters on the paper are smaller (prs-5). */
export const SMALLEST = 8;
/** The largest letters of a box with many lines, unless the pack says another size. */
const LIST_SIZE = 11;
const LINE = 1.18;
const GAP = 2;
const LIST_EDGE = 3;
const LINE_EDGE = 2;
/** Where a line's baseline is under its top, as a part of the letters' size. */
const BASELINE = 0.92;

const EXTRA = { edge: 48, name: 20, head: 60, rule: 69, first: 94, title: 14, size: 10.5, line: 1.25, gap: 3, between: 30, things: 212 };

const placeOf = (box: PrintedBox): Place => ({ left: box.left / 10, top: box.top / 10, width: box.width / 10, height: box.height / 10 });
const startOf = (align: PrintedBox['align'], place: Place, edge: number, width: number) =>
  align === 'center' ? place.left + (place.width - width) / 2 : align === 'right' ? place.left + place.width - edge - width : place.left + edge;

/** One line in a box, half way down: smaller letters until it fits, then "…". */
function placeLine(pieces: readonly Piece[], box: PrintedBox, most: number, measure: Measure): PlacedWords[] {
  const place = placeOf(box);
  const room = place.width - 2 * LINE_EDGE;
  let size = Math.max(SMALLEST, most);
  const lay = (all: readonly Piece[]) => linesOf(all, Infinity, size, measure)[0];
  let line = lay(pieces);
  while (line && line.width > room && size > SMALLEST) {
    size = Math.max(SMALLEST, size - 0.25);
    line = lay(pieces);
  }
  if (line && line.width > room) {
    const letters = [...line.words.map((w) => w.text).join(' ')];
    const bold = pieces[0]!.bold && pieces.every((p) => p.bold);
    let cut = letters.length;
    while (cut > 0 && measure(`${letters.slice(0, cut).join('').trimEnd()}…`, size, bold) > room) cut -= 1;
    line = cut > 0 ? lay([{ text: `${letters.slice(0, cut).join('').trimEnd()}…`, bold }]) : undefined;
  }
  if (!line) return [];
  const left = startOf(box.align, place, LINE_EDGE, line.width);
  return line.words.map((w) => ({ text: w.text, bold: w.bold, size, left: left + w.left, baseline: place.top + place.height / 2 + size * 0.33 }));
}

/**
 * Paragraphs put in boxes at one size, from box to box, and what is left. The last box can keep a line free. `runOn`: a
 * text that a box has no room for starts there and goes on in the next one; a thing carried stays whole.
 */
function fillBoxes(boxes: readonly PrintedBox[], paragraphs: readonly Paragraph[], size: number, keepLine: boolean, showRight: boolean, measure: Measure, runOn = false) {
  const words: { box: PrintedBox; placed: PlacedWords[] }[] = [];
  let left = [...paragraphs];
  let end = 0;
  for (const [n, box] of boxes.entries()) {
    const place = placeOf(box);
    const placed: PlacedWords[] = [];
    let top = place.top + LIST_EDGE;
    const foot = place.top + place.height - LIST_EDGE - (keepLine && n === boxes.length - 1 ? size * LINE : 0);
    while (left[0]) {
      const next = left[0];
      const right = showRight ? next.right : '';
      const rightWidth = right ? measure(right, size, false) : 0;
      const width = place.width - 2 * LIST_EDGE;
      const lines = linesOf(next.pieces, Math.max(width / 2, width - (right ? rightWidth + 6 : 0)), size, measure);
      const fit = Math.floor((foot - top) / (size * LINE) + 1e-6);
      const breaks = next.breaks || (runOn && !next.whole);
      if (fit < lines.length && !(breaks && fit > 0)) break;
      const taken = lines.slice(0, fit);
      for (const line of taken) {
        const from = startOf(right ? 'left' : box.align, place, LIST_EDGE, line.width);
        const baseline = top + size * BASELINE;
        placed.push(...line.words.map((w) => ({ text: w.text, bold: w.bold, size, left: from + w.left, baseline })));
        if (right && line.ends) placed.push({ text: right, bold: false, size, left: place.left + place.width - LIST_EDGE - rightWidth, baseline });
        top += size * LINE;
      }
      if (taken.length < lines.length) {
        left = [{ ...next, pieces: lines.slice(taken.length).flatMap((l) => l.pieces) }, ...left.slice(1)];
        break;
      }
      top += GAP;
      left = left.slice(1);
    }
    end = top;
    words.push({ box, placed });
  }
  return { words, left, end };
}

/** What did not fit, and what its box says once the extra page is known. */
interface RanOver {
  title: string;
  paragraphs: Paragraph[];
  say: (page: number) => void;
}

/** Every page of the sheet with the character's words on it, and as many plain pages after it as the rest needs. */
export function filledPages(sheet: PrintedSheet, character: PrintedCharacter, measure: Measure, inForce: (option: unknown) => boolean = () => true): FilledPage[] {
  const pages: FilledPage[] = sheet.pages.map(({ imageId, paper }) => ({ paper, imageId, words: [], portraits: [], rule: null }));
  const boxes = sheet.boxes.filter((box) => (box.option === undefined || inForce(box.option)) && (!box.loadBy || box.loadBy.includes(character.loadBy)));
  const put = (box: PrintedBox, words: PlacedWords[]) => pages[box.page - 1]?.words.push(...words);
  const over: RanOver[] = [];
  const contents = contentsOf(boxes, character);

  const runs = new Map<string, PrintedBox[]>();
  for (const box of boxes) {
    const [first] = box.things;
    // A mark may take its whole box: a box to tick is small.
    if (box.mark) put(box, placeLine(splitWords(box.mark), { ...box, left: box.left - LINE_EDGE * 10, width: box.width + LINE_EDGE * 20 }, box.size ?? Math.min(12.5, box.height * 0.1), measure));
    else if (first?.show === 'portrait') pages[box.page - 1]?.portraits.push(placeOf(box));
    else if (box.things.length === 1 && !isPrintedList(first!.show)) {
      const words = contents.figure(first!);
      const number = /^[+\-−]?[\d,]+%?$/.test(words || box.usual);
      const pieces = [...(first!.label && words ? lead(first!.label) : []), ...splitWords(words || box.usual, number)];
      if (box.lines === 'many') put(box, fillBoxes([box], [paragraph(pieces, { breaks: true })], many(box, [paragraph(pieces, { breaks: true })], false, measure), false, false, measure).words[0]!.placed);
      else put(box, placeLine(pieces, box, box.size ?? (number ? Math.min(26, box.height * 0.055) : Math.min(12.5, box.height * 0.074)), measure));
    } else {
      const key = box.things.map((thing) => thing.show).join(' ');
      runs.set(key, [...(runs.get(key) ?? []), box]);
    }
  }

  for (const run of runs.values()) {
    const names = run.filter((box) => box.part !== 'weight');
    const weights = run.filter((box) => box.part === 'weight');
    const [first] = run;
    const ranOver = (rest: Paragraph[], say: RanOver['say']) => {
      // What starts inside a trait has the trait's name over it.
      const paragraphs = rest[0] && isInside(rest[0].of, rest[0].pieces) ? [paragraph(rest[0].of), ...rest] : rest;
      over.push({ title: run.find((box) => box.title)?.title || titleOf(first!.things[0]!.show), paragraphs, say });
    };
    const counted = first!.things.every((thing) => contents.isThings(thing.show));
    const paragraphs = contents.paragraphs(first!);
    const lineSize = (box: PrintedBox) => box.size ?? Math.min(12.5, box.height * 0.074);
    if (paragraphs.length === 0) {
      if (first!.usual) put(first!, placeLine(splitWords(first!.usual), first!, lineSize(first!), measure));
      continue;
    }
    const moreWords = (rest: readonly Paragraph[], page: number) => splitWords(counted ? `${rest.filter(({ heading }) => !heading).length} more on page ${page}` : `More on page ${page}`);

    if (names.length > 0 && names[0]!.lines === 'many') {
      const showRight = names[0]!.part === null;
      let size = many(names[0]!, paragraphs, showRight, measure, names);
      let filled = fillBoxes(names, paragraphs, size, false, showRight, measure);
      // Whole texts first. Only when they do not fit does a long one run on.
      const runOn = filled.left.length > 0;
      if (runOn) {
        size = many(names[0]!, paragraphs, showRight, measure, names, true);
        filled = fillBoxes(names, paragraphs, size, false, showRight, measure, true);
      }
      if (filled.left.length > 0) {
        filled = fillBoxes(names, paragraphs, size, true, showRight, measure, runOn);
        const last = names.at(-1)!;
        const { left, end } = filled;
        ranOver(left, (page) => {
          const place = placeOf(last);
          if (end + size * LINE > place.top + place.height) return;
          put(last, linesOf(moreWords(left, page), place.width - 2 * LIST_EDGE, size, measure)[0]!.words.map((w) => ({ text: w.text, bold: false, size, left: place.left + LIST_EDGE + w.left, baseline: end + size * BASELINE })));
        });
      }
      for (const { box, placed } of filled.words) put(box, placed);
      weights.forEach((box, i) => put(box, paragraphs[i] ? placeLine(splitWords(paragraphs[i].right), box, lineSize(box), measure) : []));
      continue;
    }

    if (names.length === 1) {
      // One line for a whole list: its things after each other, as many as fit.
      const box = names[0]!;
      const room = box.width / 10 - 2 * LINE_EDGE;
      const oneLine = (count: number, more: Piece[]) => [...joinedParagraphs(paragraphs.slice(0, count), more.length > 0), ...more];
      const fits = (pieces: Piece[]) => (linesOf(pieces, Infinity, SMALLEST, measure)[0]?.width ?? 0) <= room;
      let count = paragraphs.length;
      while (count > 0 && !fits(oneLine(count, count < paragraphs.length ? moreWords(paragraphs.slice(count), 99) : []))) count -= 1;
      if (count === paragraphs.length) put(box, placeLine(oneLine(count, []), box, lineSize(box), measure));
      else if (paragraphs.length === 1) put(box, placeLine(paragraphs[0]!.pieces, box, lineSize(box), measure));
      else ranOver(paragraphs.slice(count), (page) => put(box, placeLine(oneLine(count, moreWords(paragraphs.slice(count), page)), box, lineSize(box), measure)));
      if (weights[0] && paragraphs.length === 1) put(weights[0], placeLine(splitWords(paragraphs[0]!.right), weights[0], lineSize(weights[0]), measure));
      continue;
    }

    // A line for each thing, its weight in the same line; the last line says how many follow.
    const room = names.length || weights.length;
    const kept = paragraphs.length > room ? room - 1 : paragraphs.length;
    paragraphs.slice(0, kept).forEach(({ pieces, right }, i) => {
      const box = names[i];
      const weight = weights[i];
      const own = box && box.part === null && right ? [...pieces.slice(0, -1), { ...pieces.at(-1)!, text: `${pieces.at(-1)!.text},` }, ...splitWords(right)] : pieces;
      if (box) put(box, placeLine(own, box, lineSize(box), measure));
      if (weight) put(weight, placeLine(splitWords(right), weight, lineSize(weight), measure));
    });
    const last = names[kept];
    if (kept < paragraphs.length) ranOver(paragraphs.slice(kept), (page) => last && put(last, placeLine(moreWords(paragraphs.slice(kept), page), last, lineSize(last), measure)));
  }

  return [...pages, ...extraPages(character.name, over, pages, measure)];
}

/** The largest letters, down to the smallest, at which a list fits its boxes; the smallest when none does. */
function many(box: PrintedBox, paragraphs: readonly Paragraph[], showRight: boolean, measure: Measure, boxes: readonly PrintedBox[] = [box], runOn = false): number {
  let size = Math.max(SMALLEST, box.size ?? LIST_SIZE);
  while (size > SMALLEST && fillBoxes(boxes, paragraphs, size, false, showRight, measure, runOn).left.length > 0) size = Math.max(SMALLEST, size - 0.5);
  return size;
}

/** Whole paragraphs in one line: a comma between them, and after the last when more words follow. */
function joinedParagraphs(paragraphs: readonly Paragraph[], more: boolean): Piece[] {
  return paragraphs.flatMap(({ pieces }, i) =>
    i < paragraphs.length - 1 || more ? [...pieces.slice(0, -1), { ...pieces.at(-1)!, text: `${pieces.at(-1)!.text.replace(/,$/, '')},` }] : pieces,
  );
}

const titleOf = (show: string) => {
  const words = show.replace(/([A-Z])/g, ' $1').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** What each box writes, from the character and from which boxes the sheet has. */
function contentsOf(boxes: readonly PrintedBox[], character: PrintedCharacter) {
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
    if (show === 'traits')
      return character.traits.flatMap(({ name, text, lines = [] }) => {
        const of = lead(name);
        return [[...of, ...splitWords(text)], ...lines.map((line) => splitWords(line))].map((pieces) => paragraph(pieces, { of }));
      });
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

/** Words from inside a trait: its name is not in them. */
const isInside = (of: Paragraph['of'], pieces: readonly Piece[]): of is Piece[] => !!of?.length && !pieces.includes(of.at(-1)!);

/** The plain pages after the sheet: the name, the page's number, and a heading for each box that ran over. */
function extraPages(name: string, over: readonly RanOver[], before: readonly FilledPage[], measure: Measure): FilledPage[] {
  if (over.length === 0) return [];
  const paper = before[0]!.paper;
  const width = PAPERS[paper].width / 10 - 2 * EXTRA.edge;
  const foot = PAPERS[paper].height / 10 - EXTRA.edge;
  const pages: FilledPage[] = [];
  let top = 0;
  const number = () => before.length + pages.length;
  const newPage = () => {
    const words: PlacedWords[] = [];
    pages.push({ paper, imageId: null, words, portraits: [], rule: { left: EXTRA.edge, top: EXTRA.rule, width, height: 1.2 } });
    const says = `Page ${number()}`;
    const saysWidth = measure(says, LIST_SIZE, false);
    const head: PrintedBox = { page: 1, left: (EXTRA.edge - LINE_EDGE) * 10, top: (EXTRA.head - 17) * 10, width: (width - saysWidth - 12 + LINE_EDGE) * 10, height: 240, things: [], mark: '', part: null, lines: 'one', align: 'left', size: EXTRA.name, usual: '', title: '', option: undefined, loadBy: null };
    words.push(...placeLine(splitWords(name, true), head, EXTRA.name, measure).map((w) => ({ ...w, baseline: EXTRA.head })));
    words.push({ text: says, bold: false, size: LIST_SIZE, left: EXTRA.edge + width - saysWidth, baseline: EXTRA.head });
    top = EXTRA.first;
  };
  newPage();
  const height = EXTRA.size * EXTRA.line;
  // Boxes with one title share its heading, in the order they ran over.
  const titles = new Map<string, RanOver[]>();
  for (const one of over) titles.set(one.title, [...(titles.get(one.title) ?? []), one]);
  for (const [title, parts] of titles) {
    // A heading never stands alone at a page's foot.
    if (top + 8 + height > foot) newPage();
    pages.at(-1)!.words.push(...linesOf(splitWords(title, true), width, EXTRA.title, measure).slice(0, 1).flatMap((l) => l.words.map((w) => ({ text: w.text, bold: true, size: EXTRA.title, left: EXTRA.edge + w.left, baseline: top }))));
    top += 8;
    for (const { paragraphs, say } of parts) {
      let said = false;
      for (const { pieces, right, of } of paragraphs) {
        const rightWidth = right ? measure(right, EXTRA.size, false) : 0;
        for (const line of linesOf(pieces, right ? EXTRA.things - rightWidth - 8 : width, EXTRA.size, measure)) {
          if (top + height > foot) {
            newPage();
            if (isInside(of, line.pieces)) pages.at(-1)!.words.push(...linesOf(of, width, EXTRA.size, measure)[0]!.words.map((w) => ({ text: w.text, bold: true, size: EXTRA.size, left: EXTRA.edge + w.left, baseline: (top += height) })));
          }
          top += height;
          if (!said) say(number());
          said = true;
          const { words } = pages.at(-1)!;
          words.push(...line.words.map((w) => ({ text: w.text, bold: w.bold, size: EXTRA.size, left: EXTRA.edge + w.left, baseline: top })));
          if (right && line.ends) words.push({ text: right, bold: false, size: EXTRA.size, left: EXTRA.edge + EXTRA.things - rightWidth, baseline: top });
        }
        top += EXTRA.gap;
      }
    }
    top += EXTRA.between;
  }
  return pages;
}
