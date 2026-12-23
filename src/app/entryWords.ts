// What the Scene's creature sheet and person sheet read of a pack's entry (scene-build SB4; #1673; page 97, 97-G29 and
// 97-G32): the pack's own box, every word of it once, in the book's order, and its picture. Pure, the GM's alone.
import type { PicturedEntry } from '../modules/expedition/pictureShows.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { pictureOf } from '../modules/library/packArt.ts';
import type { StatBlockShown } from '../modules/library/statBlockLayout.ts';
import { bookReader, type AtHandRead } from './placeLinesAtHand.ts';

export interface EntryWords {
  /** The entry in the pack that holds it, as its picture is asked for. */
  entry: PicturedEntry;
  name: string;
  /** What follows the name on its line: a creature's first words, a person's part ("a tired smuggler"). */
  lead: string;
  /** The rest of its own words, a paragraph each. */
  paragraphs: string[];
  /** A person's "Wants" and "Secret" lines, the GM's. */
  lines: { label: string; text: string }[];
  /** Its stat block, without the words above; null: none in the packs. */
  shown: StatBlockShown | null;
  /** The stat block's own name where it is another's ("Harbour thug"). */
  uses: string | null;
  source: string | null;
  picture: { path: string; alt: string } | null;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string => (typeof value === 'string' ? plainLinks(value).trim() : '');

/** A stat block's words with each link in them as its plain words. */
const plainBlock = (shown: StatBlockShown): StatBlockShown => ({
  ...shown,
  notes: shown.notes.map(plainLinks),
  abilities: shown.abilities.map((a) => ({ name: plainLinks(a.name), note: plainLinks(a.note) })),
});

/** The entry of `kind` an id names, `home` searched first; null where no attached pack has it. */
export function entryWordsOf(read: AtHandRead, home: string | null, kind: PicturedEntry['kind'], id: string): EntryWords | null {
  const { byRef, lineOf } = bookReader(read, home);
  const found = byRef(`${kind}/${id}`);
  const detail = lineOf(`${kind}/${id}`)?.detail;
  if (!found || !detail) return null;
  const art = pictureOf({ kind, data: found.data }, found.packId);
  const common = {
    entry: { packId: found.packId, kind, entryId: found.packEntryId },
    name: detail.name,
    // "p." never parts from its page (finding 12 of page 44).
    source: detail.source?.replace(/\bp\. /g, 'p.\u00a0') ?? null,
    picture: art && { path: art.path, alt: art.alt },
  };
  if (kind === 'statBlock') {
    const block = plainBlock(detail.shown);
    const [lead = '', ...paragraphs] = block.notes;
    return { ...common, lead, paragraphs, lines: [], shown: { ...block, notes: [] }, uses: null };
  }
  const view = isObject(found.data.playerView) ? found.data.playerView : {};
  const gm = isObject(found.data.gm) ? found.data.gm : {};
  // Words the pack wrote twice (a role said again as the description) are read once.
  const told = [...new Set([words(found.data.role), words(view.description), words(gm.notes)])].filter((w) => w !== '');
  const [lead = '', ...paragraphs] = told;
  const secrets = (Array.isArray(gm.secrets) ? gm.secrets : [gm.secrets]).map(words).filter((w) => w !== '');
  return {
    ...common,
    lead,
    paragraphs,
    lines: [...(words(gm.wants) ? [{ label: 'Wants', text: words(gm.wants) }] : []), ...secrets.map((text) => ({ label: 'Secret', text }))],
    shown: detail.uses ? plainBlock(detail.uses.shown) : null,
    uses: detail.uses && detail.uses.name.trim() !== detail.name ? detail.uses.name : null,
  };
}
