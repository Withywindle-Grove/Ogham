// What a player's place card draws (#1688; scene-build SB14, "The card" and "Browsing"; page 97, 97-P2, 97-P22): the
// shown rows of a place's book text as the card sets them out, the Knowledge shared of the place, of those it sits in and
// of others, and the places visited as the Areas and Locations sheets list them. Everything here comes from the players'
// reads, so there is nothing hidden to leave out; nothing says that more exists (hard rule 5). Pure.
import { STYLE_KIND } from '../library/linkMarks.ts';
import type { RuleBlock } from '../library/ruleText.ts';
import { bookCardOf, bookRowName, type BookCard } from './bookCard.ts';
import type { BookRow } from './bookRows.ts';
import type { ShownBookRow } from './bookRowShows.ts';
import type { VisitedPlace } from './exploration.ts';
import { namedParts } from './namedParts.ts';
import type { SharedKnowledge } from './placeKnowledge.ts';
import type { PackPlace } from './placeTree.ts';

export interface PlayersBook {
  card: BookCard<never>;
  /** The shows a row of the card stands for, by its place in the card (`BookCardPart.at`): a table is one row of many. */
  showIds: string[][];
  /** The boxes, by the same place, that name an item the group knows is magic: the spark stands before a title (SB4). */
  sparks: ReadonlySet<number>;
}

type TableBlock = Extract<RuleBlock, { kind: 'table' }>;
const sameTable = (a: TableBlock, b: TableBlock) => a.title === b.title && a.columns.join('\n') === b.columns.join('\n');

/** The rows shown of one place, as its card sets them out. A table is shown row by row: its rows stand in one table. */
export function playersBookOf(rows: readonly ShownBookRow[]): PlayersBook {
  const kept: BookRow<never>[] = [];
  const showIds: string[][] = [];
  const sparks = new Set<number>();
  for (const { showId, block: sent, aloud, spark, named } of rows) {
    // A box of which only the name may be read comes as a heading with the mark: a box still, not a part of the text.
    const block: RuleBlock = named && sent.kind === 'h' ? { kind: 'box', title: sent.text, blocks: [] } : sent;
    const last = kept[kept.length - 1];
    if (block.kind === 'table' && last?.block.kind === 'table' && sameTable(last.block, block)) {
      last.block = { ...last.block, rows: [...last.block.rows, ...block.rows] };
      showIds[showIds.length - 1]!.push(showId);
      continue;
    }
    if (spark && (block.kind === 'box' || block.kind === 'h')) sparks.add(kept.length);
    kept.push({ block, id: null, aloud, tap: null, ...(named ? { named } : {}) });
    showIds.push([showId]);
  }
  return { card: bookCardOf(withNames(kept)), showIds, sparks };
}

/**
 * The rows' words with the names of the other rows marked, as the book marks them (97-P2): only of a row shown, since the
 * words come with no marks and a mark on any other would say that there is more (p2p-24).
 */
function withNames(rows: readonly BookRow<never>[]): BookRow<never>[] {
  // The book's own marks say what stands out; the app adds none beside them (#2366).
  if (rows.some((row) => hasStyle(row.block))) return [...rows];
  const names = rows.map((row) => (NAMED.has(row.block.kind) ? bookRowName(row) : ''));
  return rows.map((row, at) => {
    const others = names.filter((name) => name !== names[at]);
    return { ...row, block: markedBlock(row.block, others) };
  });
}

/** The rows with a name of their own that other words may say. */
const NAMED: ReadonlySet<RuleBlock['kind']> = new Set(['lead', 'box', 'table']);

/** Whether any words of a row carry the book's own bold, italic or underline. */
const hasStyle = (block: RuleBlock): boolean => JSON.stringify(block).includes(`[[${STYLE_KIND}:`);

function markedBlock(block: RuleBlock, names: readonly string[]): RuleBlock {
  switch (block.kind) {
    case 'p':
    case 'lead':
      return { ...block, text: marked(block.text, names) };
    case 'list':
      return { ...block, items: block.items.map((item) => marked(item, names)) };
    case 'box':
      return { ...block, blocks: block.blocks.map((inner) => markedBlock(inner, names)) };
    default:
      return block;
  }
}

/** The words with each name in the text's own mark, which `BookRows` draws bold. */
const marked = (words: string, names: readonly string[]): string =>
  namedParts(words, names)
    .map((part) => (part.named && !/[[\]|]/.test(part.text) ? `[[rule:shown|${part.text}]]` : part.text))
    .join('');

/** Sections of one place no part of the card's own: `placeName` is '' where the group doesn't know the place. */
export interface KnowledgeElsewhere {
  placeName: string;
  sections: SharedKnowledge[];
}

/**
 * The sections shared with a group, by where they belong: those of its place and of the places it sits in (`around`: their
 * names, nearest first), nearest first; then those of other places, each under its name, the unnamed last (#1924).
 */
export function knowledgeAt(sections: readonly SharedKnowledge[], around: readonly string[]): { here: SharedKnowledge[]; elsewhere: KnowledgeElsewhere[] } {
  const here = around.filter((name, i) => name !== '' && around.indexOf(name) === i).flatMap((name) => sections.filter((s) => s.placeName === name));
  const rest = sections.filter((s) => !here.includes(s));
  const names = [...new Set(rest.map((s) => s.placeName))].sort((a, b) => Number(a === '') - Number(b === ''));
  return { here, elsewhere: names.map((placeName) => ({ placeName, sections: rest.filter((s) => s.placeName === placeName) })) };
}

/** A group's visited places as the Areas and Locations sheets read places. */
export interface VisitedTree {
  /** The places visited, and those that hold them. */
  places: readonly PackPlace[];
  /** A place by its id in the tree (`PackPlace.entryId`), the same in every answer: a visited place's is its campaign id. */
  at: (id: string) => PackPlace | null;
  /** A place visited by its campaign id. */
  placeOf: (placeId: string) => PackPlace | null;
  /** The campaign id of a place visited; null for one that only holds others, which has no words of its own to read. */
  placeIdOf: (place: PackPlace) => string | null;
}

/**
 * `visited`: one group's. A place stands in the nearest place above it that the group may know. The answer's own numbers
 * change with each place visited, so a place that only holds others goes by the names down to it.
 */
export function visitedTreeOf(visited: readonly VisitedPlace[]): VisitedTree {
  const places = new Map<number, PackPlace>();
  const taken = new Set<string>();
  const add = (at: number, id: string, name: string, type: string | null) => {
    if (places.has(at)) return;
    // Two places above of one name, in one place, stay two.
    let entryId = id;
    while (taken.has(entryId)) entryId += ' again';
    taken.add(entryId);
    places.set(at, { packId: '', packName: '', packKind: '', entryId, name, type: type ?? '', parentId: null, key: null, hex: null, settlement: false, terrain: null });
  };
  for (const v of visited) add(v.at, v.placeId, v.name, v.kind);
  for (const v of visited) {
    v.above.forEach((a, i) => add(a.at, `above:${v.above.slice(0, i + 1).map((b) => b.name).join(' > ')}`, a.name, a.kind));
    const chain = [...v.above.map((a) => a.at), v.at];
    chain.slice(1).forEach((at, i) => {
      places.get(at)!.parentId ??= places.get(chain[i]!)!.entryId;
    });
  }
  const byId = new Map([...places.values()].map((place) => [place.entryId, place]));
  const ids = new Set(visited.map((v) => v.placeId));
  return {
    places: [...places.values()],
    at: (id) => byId.get(id) ?? null,
    placeOf: (placeId) => (ids.has(placeId) ? (byId.get(placeId) ?? null) : null),
    placeIdOf: (place) => (ids.has(place.entryId) ? place.entryId : null),
  };
}
