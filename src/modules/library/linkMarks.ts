// A pack's link marks (docs/design/rulings/dec-pack-formats-2026-11-11.md, pf-5): `[[kind:id|label]]` anywhere in a
// pack's text, `kind` one of place, npc, item, table, statBlock, spell, rule, adventureHook (pf-5a), and `id` this
// pack's or `packId:id`. The
// marks are never shown raw: the app shows the label as plain text (an unresolved link always; a resolved one too,
// except where the Link in text draws it: the GM's place facts and watch leads, pw-5, src/ui/LinkInText.tsx). Pure, shared by the app and the pack checker (scripts/pack-town.mjs).
// The book's bold, italic and underlined words (#2365) have a mark of the same shape, `[[mark:<letters>|words]]`, so a
// reader that knows links alone prints its words. It may hold whole links; `textRuns` gives each run its style, and
// every other reader here gives links and plain words only.

/** The kinds a link may name (pf-5; `adventureHook`, an adventure's hook, from pf-5a). */
export const LINK_KINDS = ['place', 'npc', 'item', 'table', 'statBlock', 'spell', 'rule', 'adventureHook'] as const;

/** One link: its kind as written, the pack it names ('' for this pack), the id in that pack, and its label. */
export interface LinkMark {
  kind: string;
  packId: string;
  id: string;
  label: string;
}

/** A run of text: plain words, or a link with its label. */
export type LinkPart = { text: string; link: LinkMark | null };

/** A run with the book's own style: '' for none, else `b` (bold), `i` (italic), `u` (underline) or two or three of them in that order. */
export type TextRun = LinkPart & { style: string };

/** The kind of a style mark, `[[mark:bu|words]]` (#2365): no kind of link. */
export const STYLE_KIND = 'mark';
/** A style mark's letters: each once, in this order. */
export const STYLES = /^(?=.)b?i?u?$/;

/** A target's pack ('' for this pack) and id. */
function idOf(target: string): { packId: string; id: string } {
  const colon = target.indexOf(':');
  return { packId: colon >= 0 ? target.slice(0, colon).trim() : '', id: target.slice(colon + 1).trim() };
}
/** A link's words: its label, else its id, dashes as spaces ("the-reed-inn" reads "the reed inn"). */
const wordsOf = (id: string, label: string | undefined) => (label ?? '').trim() || id.replace(/[-_]+/g, ' ').trim();

/** A mark as written: a link, or `mark` with its letters as its target; what it holds, null for one with no `|`. */
export interface MarkNode {
  kind: string;
  target: string;
  holds: (string | MarkNode)[] | null;
}

// What a text is cut at: a mark's start, one whole with no `|`, and what ends or breaks a mark: `]]`, a lone `]`, a `[[` that starts none.
const CUT = /\[\[([A-Za-z]+):([^[\]|]+)(\||\]\])|\]\]|\]|\[(?=\[)/g;

/**
 * The text as plain words and marks, one mark inside another as the book's words nest. What a mark holds has no `]` and
 * no `[[` but another mark's. A start that never closes takes in no later mark: it stays as written, and the marks
 * after it are marks.
 */
export function markNodes(value: string): (string | MarkNode)[] {
  const all: (string | MarkNode)[] = [];
  let open: { start: string; kind: string; target: string; holds: (string | MarkNode)[] }[] = [];
  const add = (...nodes: (string | MarkNode)[]) => {
    const into = open.at(-1)?.holds ?? all;
    for (const node of nodes) {
      const last = into.at(-1);
      if (typeof node === 'string' && typeof last === 'string') into[into.length - 1] = last + node;
      else if (node !== '') into.push(node);
    }
  };
  const breakOpen = () => {
    const never = open;
    open = [];
    for (const { start, holds } of never) add(start, ...holds);
  };
  let at = 0;
  for (const found of value.matchAll(CUT)) {
    add(value.slice(at, found.index));
    at = found.index + found[0].length;
    const [text, kind, target = '', end] = found;
    if (kind && end === '|') open.push({ start: text, kind, target, holds: [] });
    else if (kind) add({ kind, target, holds: null });
    else if (text === ']]' && open.length > 0) {
      const { kind: closed, target: of, holds } = open.pop()!;
      add({ kind: closed, target: of, holds });
    } else {
      breakOpen();
      add(text);
    }
  }
  add(value.slice(at));
  breakOpen();
  return all;
}

/** A mark's words with no mark in them; a link with no label reads as its id. */
export function nodeWords(node: string | MarkNode): string {
  if (typeof node === 'string') return node;
  const words = (node.holds ?? []).map(nodeWords).join('');
  return node.kind === STYLE_KIND ? words : wordsOf(idOf(node.target).id, words);
}

/** The runs of a text's nodes, all in one style. */
function runsOf(nodes: readonly (string | MarkNode)[], style: string): TextRun[] {
  return nodes.flatMap((node): TextRun[] => {
    const text = nodeWords(node);
    if (typeof node === 'string') return [{ text, link: null, style }];
    // A mark in a mark is no form of the format: its words keep the outer one's style.
    if (node.kind === STYLE_KIND) return runsOf(node.holds ?? [], style || (STYLES.test(node.target) ? node.target : ''));
    return [{ text, link: { kind: node.kind, ...idOf(node.target), label: text }, style }];
  });
}

/** The text cut into runs, in order, each with its style and its link or none. */
export const textRuns = (value: string): TextRun[] => joined(runsOf(markNodes(value), ''));

/** Runs of plain words side by side in one style, as one. */
function joined(runs: readonly TextRun[]): TextRun[] {
  const out: TextRun[] = [];
  for (const run of runs) {
    const last = out.at(-1);
    if (last && !last.link && !run.link && last.style === run.style) out[out.length - 1] = { ...last, text: last.text + run.text };
    else out.push(run);
  }
  return out;
}

/** The text cut into plain runs and links, in order, its styles left out; text with no links is one plain run. */
export const linkParts = (value: string): LinkPart[] => joined(textRuns(value).map((run) => ({ ...run, style: '' }))).map(({ text, link }) => ({ text, link }));

/** The text with each link as its label and the book's style marks kept: for a reader that opens no link but prints the styles (#2366). */
export const styledWords = (value: string): string =>
  value.includes('[[')
    ? joined(textRuns(value).map((run) => ({ ...run, link: null })))
        .map(({ text, style }) => (style && text ? `[[${STYLE_KIND}:${style}|${text}]]` : text))
        .join('')
    : value;

/** The text with every mark replaced by its words: what any reader sees where a link isn't a tap. */
export const plainLinks = (value: string): string => (value.includes('[[') ? markNodes(value).map(nodeWords).join('') : value);

const START = /\[\[[A-Za-z]+:/;
// A link that stays stands between the signs 1 and 2, in place of its brackets, while the rest is cut: a broken link ends there.
const BROKEN = String.raw`^([\s\S]*)\[\[[A-Za-z]+:(?:\s|\](?!\]))*`;
const PACK = String.raw`(?:[^\][|:\s\u0001\u0002]*\s*:(?:\s|\](?!\]))*)?`;
const ID = String.raw`[^\][|:\s\u0001\u0002]+(?=\|)`;
/** The starts to cut, in order (20270102001300). The first two are those whose id hides, behind a link that stays or a
 *  stray `]` after a pack's name, a bar straight after the id: the last would take the start alone. */
const CUTS = [
  new RegExp(BROKEN + PACK + String.raw`((?:\u0001[^\u0002]*\u0002\s*)+)` + PACK + ID),
  new RegExp(BROKEN + PACK + String.raw`(?:[^\][|:\s\u0001\u0002]*\s*:\s*\](?!\]))(?:\s|\](?!\]))*` + ID),
  new RegExp(BROKEN + String.raw`(?:[^\][|\n\u0001\u0002]*\||[^\][|:\s\u0001\u0002]*\s*:)?\s*[^\]\s\u0001\u0002]*(?:\]\])?`),
];
/** A text's plain words; of each start that never closes nothing stays but what stood after its target and the word there. */
function cutStarts(value: string): string {
  let done = plainLinks(value);
  // The last start first, until none is left: what stood round a piece can meet and make another.
  for (let turns = 1; START.test(done); turns += 1) {
    if (turns > 200) return done.replace(/\[\[[A-Za-z]+:[\s\S]*$/, '');
    // One always does: the last takes any start, and the loop runs only while there is one.
    const cut = CUTS.find((form) => form.test(done))!;
    done = done.replace(cut, (_, before: string, kept: unknown) => before + (typeof kept === 'string' ? kept : ''));
  }
  return done;
}
/** The first mark with no other in it. */
const innermost = (text: string): string | undefined => /\[\[[A-Za-z]+:(?:(?!\[\[|\]\])[\s\S])*\]\]/.exec(text)?.[0];

/** How the database reads a text for a player: `opens`, the links that the player may open; `name`, a name, a title or a column's head. */
export interface PlayersText {
  opens?: (link: Pick<LinkMark, 'kind' | 'id'>) => boolean;
  name?: boolean;
}

/**
 * The text in plain words, with no id left of a link that its pack wrote wrong: the words of what the database gives a
 * player (private.player_marked_text; of a name private.player_link_text), for what a GM's device hands on to players.
 */
export function playersWords(written: string, { opens = () => false, name = false }: PlayersText = {}): string {
  // eslint-disable-next-line no-control-regex
  const value = written.replace(/[\u0001-\u0007]/g, '');
  const plain = plainLinks(value);
  if (!START.test(plain)) return plain;
  // A link that the player may open keeps its words, also where the broken link round it loses the word it starts with.
  let done = value
    .replace(/(\[\[(?!mark:)[A-Za-z]+:)\s+/g, '$1')
    .replace(/(\[\[[A-Za-z]+:[^\][|:\s]*)\s*:\s*/g, '$1:');
  const whole = name ? /\[\[([A-Za-z]+):([^\][|":]+)(?:\|([^\]]*))?\]\]/g : /\[\[(?!mark:)([A-Za-z]+):([^\][|":]+)(?:\|((?:\[\[mark:[A-Za-z]*\|[^\][|]*\]\]|[^\]])*))?\]\]/g;
  for (const [mark, kind = '', id = '', label = ''] of [...done.matchAll(whole)]) {
    const words = name ? label : plainLinks(label);
    // Every copy of it, as the database's replace() does; none with a mark in its label.
    if (!words.includes(words === label ? '[[' : '[') && opens({ kind, id: id.trim() })) done = done.replaceAll(mark, () => `\u0001${kind}:${id}|${words}\u0002`);
  }
  // A bold mark that nobody closed is its words in a text. In a name it is a broken mark as any other.
  if (!name && done.includes(`[[${STYLE_KIND}:`)) {
    for (let piece = innermost(done); piece !== undefined; piece = innermost(done)) {
      const said = piece.startsWith(`[[${STYLE_KIND}:`) ? (/^[^|]*\|([\s\S]*)\]\]$/.exec(piece)?.[1] ?? '') : cutStarts(piece);
      done = done.replaceAll(piece, () => said);
    }
    done = done.replace(/\[\[mark:[A-Za-z]*\|/g, '');
  }
  return plainLinks(cutStarts(done).replaceAll('\u0001', '[[').replaceAll('\u0002', ']]'));
}

/** A stored value's words, its marks as labels; null when it is no text or blank. */
export const plainWords = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? plainLinks(value) : null);

/** The same, trimmed, '' for no text: the `text` of a reader whose words are drawn with no link to tap (#2203). */
export const plainTrimmed = (value: unknown): string => plainWords(value)?.trim() ?? '';

/** Every link in the text, in order. */
export const linksIn = (value: string): LinkMark[] => linkParts(value).flatMap((p) => (p.link ? [p.link] : []));

/** A stored value's words with the book's styles kept, trimmed; '' for no text: the `text` of a reader whose words are drawn by `StyledWords` (#2500). */
export const styledTrimmed = (value: unknown): string => (typeof value === 'string' ? styledWords(value).trim() : '');
