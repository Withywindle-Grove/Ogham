// The raw link finder (#2203; docs/testing.md, The raw link finder): run by `npm run links:raw`, never by `npm test`.
// It puts a link mark into every pack text the stand-in database answers, lets the app's own tests draw their screens
// as they always do, and keeps each text on the page that shows a mark as it is stored ("[[item:rope|a rope]]").
// The mark's label is the word that was there, so a screen that draws a link as its words reads as before.
import type { FakeWorld } from './fakeDb.ts';

type Row = Record<string, unknown>;
type Answer = { data: unknown; error: unknown };

/** The id each mark names: no entry has it, so every reader draws the mark as its words. */
export const NO_SUCH_ENTRY = 'link-finder';

/** Fields that hold no text to read: names and labels (docs/07 gives them no link), ids, the book's page, and words the app compares or parses. */
const NOT_TEXT =
  /^(id|ids|name|names|kind|type|slug|key|keys|tag|tags|title|label|source|startingMoney|die|dice|roll|formula|ref|refs|match|file|url|credit|unit|units|plural|singular|columns|levelTitles)$|(Id|Ids|Ref|Refs|Key|Name|Names|Die|Formula)$/;

// A word of three letters or more with a blank (or a line's end) on each side: a mark there breaks no figure and no markup.
const WORD = /(?<=^|\s)[A-Za-z]{3,}(?=[\s.,;:]|$)/g;

/** One line with its first and its last plain word made links; a line of one or two words, or with a mark, as it is. */
function markedLine(line: string): string {
  if (line.includes('[[') || line.trim().split(/\s+/).length < 3) return line;
  const words = [...line.matchAll(WORD)];
  const ends = [...new Set([words[0], words.at(-1)])].flatMap((w) => (w ? [w] : []));
  return ends.reduceRight((text, w) => `${text.slice(0, w.index)}[[item:${NO_SUCH_ENTRY}|${w[0]}]]${text.slice(w.index + w[0].length)}`, line);
}

/** A pack entry's data with a link in each of its texts. */
export function withLinks(value: unknown, key = ''): unknown {
  if (typeof value === 'string') return NOT_TEXT.test(key) ? value : value.split('\n').map(markedLine).join('\n');
  if (Array.isArray(value)) return value.map((v) => withLinks(v, key));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withLinks(v, k)]));
}

const linkedEntries = (rows: unknown): unknown =>
  Array.isArray(rows) ? rows.map((row: Row) => ('data' in row ? { ...row, data: withLinks(row.data) } : row)) : rows;

/** Pack words copied into the campaign's own rows: a line's item, a shown piece, a status, a rolled table row. */
function linkedCopies(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(linkedCopies);
  if (value === null || typeof value !== 'object' || value instanceof Blob) return value;
  const row = value as Row;
  const copied = (key: string) => key === 'item_data' || key === 'row_text' || (key === 'body' && 'place_id' in row) || (key === 'note' && 'condition_id' in row);
  return Object.fromEntries(Object.entries(row).map(([key, v]) => [key, copied(key) ? withLinks(v) : linkedCopies(v)]));
}

/** What a read answers, with links in the packs' words; `from`: the function or the table read. */
function linkedAnswer(from: string, answer: Answer): Answer {
  if (!answer.data) return answer;
  if (from === 'campaign_library' || from === 'library_entries') return { ...answer, data: linkedEntries(answer.data) };
  if (from !== 'campaign_rules') return { ...answer, data: linkedCopies(answer.data) };
  const rules = answer.data as Row;
  return { ...answer, data: { ...rules, entries: linkedEntries(rules.entries), secrets: linkedEntries(rules.secrets), known: linkedEntries(rules.known) } };
}

interface Asked {
  then: (done?: (answer: Answer) => unknown, failed?: (reason: unknown) => unknown) => Promise<unknown>;
}

/** The stand-in world whose reads answer with links in the packs' words. */
export function linkedWorld(world: FakeWorld): FakeWorld {
  const db = world.db as unknown as { rpc: (name: string, args: Row) => Asked; from: (table: string) => Asked };
  const { rpc, from } = db;
  const linked = (name: string, asked: Asked): Asked => {
    const answered = asked.then.bind(asked);
    asked.then = (done, failed) => answered((answer) => (done ?? ((a: Answer) => a))(linkedAnswer(name, answer)), failed);
    return asked;
  };
  db.rpc = (name, args) => linked(name, rpc(name, args));
  db.from = (table) => linked(table, from(table));
  return world;
}

/** Where a raw mark was drawn: the classes from the text up, and the text. */
export interface RawLink {
  place: string;
  text: string;
}

/** Fields that show a text as it is stored on purpose, so a GM who edits a place's piece keeps its links. */
const KEEPS_LINKS = '.edit-piece textarea';

const SPOKEN = ['aria-label', 'title', 'alt', 'placeholder', 'aria-description'];

function placeOf(el: Element | null): string {
  const names: string[] = [];
  for (let at = el; at && at !== document.body && names.length < 3; at = at.parentElement) {
    const own = at.getAttribute('class')?.trim().split(/\s+/)[0];
    if (own || at === el) names.unshift(own ? `.${own}` : at.tagName.toLowerCase());
  }
  return names.join(' ');
}

/** Watches the page: each text, spoken name and field that shows a raw mark goes to `found`. */
export function watchRawLinks(found: (raw: RawLink) => void): () => void {
  const scan = () => {
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = texts.nextNode(); node; node = texts.nextNode()) if (node.nodeValue?.includes('[[') && node.parentElement?.tagName !== 'TEXTAREA') found({ place: placeOf(node.parentElement), text: node.nodeValue });
    for (const name of SPOKEN) for (const el of document.querySelectorAll(`[${name}*="[["]`)) found({ place: `${placeOf(el)} ${name}`, text: el.getAttribute(name)! });
    for (const el of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')) if (el.value.includes('[[') && !el.matches(KEEPS_LINKS)) found({ place: `${placeOf(el)} field`, text: el.value });
  };
  const watching = new MutationObserver(scan);
  watching.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  return () => watching.disconnect();
}
