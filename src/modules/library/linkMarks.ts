// A pack's link marks (docs/design/rulings/dec-pack-formats-2026-11-11.md, pf-5): `[[kind:id|label]]` anywhere in a
// pack's text, `kind` one of place, npc, item, table, statBlock, spell, rule, adventureHook (pf-5a), and `id` this
// pack's or `packId:id`. The
// marks are never shown raw: the app shows the label as plain text (an unresolved link always; a resolved one too,
// except where the Link in text draws it: the GM's place facts and watch leads, pw-5, src/ui/LinkInText.tsx). Pure, shared by the app and the pack checker (scripts/pack-town.mjs).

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

// `[[kind:id|label]]`, the label optional (`[[kind:id]]` shows the id's words); no brackets or bar inside the parts.
// A start that never closes takes in no later mark: it stays as written, and the marks after it are links.
const MARK = /\[\[([A-Za-z]+):([^[\]|]+?)(?:\|((?:(?!\[\[)[^\]])*))?\]\]/g;

// A mark inside another one's label, after that one's start: `[[npc:tom|the man of the [[place:weir|weir]] house]]`.
// Only where the outer one closes after it, past any other marks in its label.
const INNER = /(\[\[[A-Za-z]+:[^[\]|]+\|(?:(?!\[\[)[^\]])*)\[\[[A-Za-z]+:([^[\]|]+)(?:\|((?:(?!\[\[)[^\]])*))?\]\](?=(?:(?!\[\[)[^\]]|\[\[(?:(?!\[\[)[^\]])*\]\])*\]\])/;

/** A target's pack ('' for this pack) and id. */
function idOf(target: string): { packId: string; id: string } {
  const colon = target.indexOf(':');
  return { packId: colon >= 0 ? target.slice(0, colon).trim() : '', id: target.slice(colon + 1).trim() };
}
/** A link's words: its label, else its id, dashes as spaces ("the-reed-inn" reads "the reed inn"). */
const wordsOf = (id: string, label: string | undefined) => (label ?? '').trim() || id.replace(/[-_]+/g, ' ').trim();

/** The text with each mark that sits in another one's label as its own label: a link opens one thing. */
function unnested(value: string): string {
  for (let text = value; ; ) {
    const next = text.replace(INNER, (_, before: string, target: string, label: string | undefined) => before + wordsOf(idOf(target).id, label));
    if (next === text) return text;
    text = next;
  }
}

/** The text cut into plain runs and links, in order; text with no marks is one plain run. */
export function linkParts(value: string): LinkPart[] {
  const body = unnested(value);
  const parts: LinkPart[] = [];
  let at = 0;
  for (const found of body.matchAll(MARK)) {
    const start = found.index ?? 0;
    if (start > at) parts.push({ text: body.slice(at, start), link: null });
    const [, kind = '', target = '', label] = found;
    const { packId, id } = idOf(target);
    const words = wordsOf(id, label);
    parts.push({ text: words, link: { kind, packId, id, label: words } });
    at = start + found[0].length;
  }
  if (at < body.length) parts.push({ text: body.slice(at), link: null });
  return parts;
}

/** The text with every mark replaced by its label: what any reader sees where a link isn't a tap. */
export const plainLinks = (value: string): string => (value.includes('[[') ? linkParts(value).map((p) => p.text).join('') : value);

/** A stored value's words, its marks as labels; null when it is no text or blank. */
export const plainWords = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? plainLinks(value) : null);

/** The same, trimmed, '' for no text: the `text` of a reader whose words are drawn with no link to tap (#2203). */
export const plainTrimmed = (value: unknown): string => plainWords(value)?.trim() ?? '';

/** Every link in the text, in order. */
export const linksIn = (value: string): LinkMark[] => linkParts(value).flatMap((p) => (p.link ? [p.link] : []));
