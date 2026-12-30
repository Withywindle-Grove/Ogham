// An adventure's hooks (docs/design/rulings/dec-pack-formats-2026-11-11.md, pf-7 and pf-7a): every hook its book
// offers, `adventureHooks: [{ id, name, text, pays?, giverNpcId? }]` at the top of an adventure pack, the text in the
// book's own words. Not `hooks`: that name is the format's rule hooks (07, "Rule hooks"). GM-only until sent.
//
// Pure, shared by the app's importer (packFile.ts), the GM's calls to adventure (callsToAdventure.ts) and the pack
// checker (scripts/pack-adventure-hooks.mjs). Lenient like the importer: odd entries are left out or read as empty,
// and each is said in a note. From dec-12 piece B the importer keeps each hook as a library entry of kind
// `adventureHook`, which is not player-facing: the database's read rule on library entries keeps them from players,
// and a hook's words reach a player only through a send (public.hook_sends).
//
// PF7 of spec pack-format-for-the-scene (#1563; P7, P9): a hook's `text` may be the book's blocks (pf-18; a bold ask is a
// `lead`), as well as words; `suits`, the book's "may suit" line in words or blocks, is always the GM's (a send carries
// the text alone, hard rule 5); `giver: { name, role?, placeId? }` names a giver with no person entry, and is not read
// when the hook has a `giverNpcId`.
import { ID, NAME_MAX, nameLength } from './entryId.ts';
import { plainLinks } from './linkMarks.ts';
import type { PackEntry } from './packFile.ts';
import { readWordsOrBlocks, type RuleTextBlocks } from './ruleText.ts';

/** One hook as the app reads it. Missing words read as empty; no giver reads as null. */
export interface AdventureHook {
  id: string;
  name: string;
  /** The hook in the book's own words: the GM's until it is sent. Words in blocks read as their plain words. */
  text: string;
  /** The text's blocks, when the book's words are blocks (PF7); absent when they are words. */
  textBlocks?: RuleTextBlocks;
  /** What it pays, where the book sets the reward apart; empty without one (#2418: a reward inside the sentence stays in `text`). */
  pays: string;
  /** The npc who gives it, in this pack; null when it is posted at a place rather than given by a person (pf-7a). */
  giverNpcId: string | null;
  /**
   * The id of the one place the hook is given at (`givenAt`; spec adventure-format, B2, #373), trimmed; absent when the
   * pack names none (given anywhere). The GM's alone: a send carries the GM's words only.
   */
  givenAt?: string;
  /** The id of the pack's part the hook is in (`part`, as every entry names it; #1100), trimmed; absent when it names none. */
  part?: string;
  /** The book's "may suit" line (`suits`, PF7), as its words; absent when the pack has none. Always the GM's: never sent. */
  suits?: string;
  /** The `suits` line's blocks, when it is written in blocks. */
  suitsBlocks?: RuleTextBlocks;
  /** The giver the pack names in words (`giver`, PF7), for one with no person entry; never read beside a `giverNpcId`. */
  giver?: BookGiver;
}

/** A hook's `giver` as the pack writes it (PF7): a name, and the giver's role and place when the book gives them. */
export interface BookGiver {
  name: string;
  /** The role in the book's words; empty without one. */
  role: string;
  /** The id of the place the giver is at; empty without one. */
  placeId: string;
}

export interface AdventureHooksRead {
  hooks: AdventureHook[];
  /** What was off, one line each, in the checker's words ("adventureHooks: …"). */
  notes: string[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** A pack file's adventure hooks, in the file's order. Never throws on odd input. */
export function readAdventureHooks(file: unknown): AdventureHooksRead {
  const hooks: AdventureHook[] = [];
  const notes: string[] = [];
  if (!isObject(file) || file.adventureHooks === undefined) return { hooks, notes };
  if (!Array.isArray(file.adventureHooks)) return { hooks, notes: ['adventureHooks: should be a list of hooks, each { id, name, text, pays?, giverNpcId? }; none was read.'] };
  const seen = new Set<string>();
  file.adventureHooks.forEach((raw: unknown, index: number) => {
    if (!isObject(raw)) return notes.push(`adventureHooks: entry ${index + 1} isn't a hook; skipped.`);
    const id = words(raw.id);
    if (!id) return notes.push(`adventureHooks: entry ${index + 1} has no id; skipped.`);
    if (!ID.test(id)) return notes.push(`adventureHooks: "${id}" isn't a valid id (lowercase letters, digits and dashes); skipped.`);
    if (seen.has(id)) return notes.push(`adventureHooks: entry ${index + 1} repeats "${id}"; skipped (the first is kept).`);
    seen.add(id);
    const where = `adventureHooks: "${id}"`;
    // A field that is there but isn't text is said as such, not as missing (#690's review).
    const field = (key: 'name' | 'text', missing: string, after: string): string => {
      const value = raw[key];
      const read = words(value);
      if (!read) notes.push(value !== undefined && value !== null && typeof value !== 'string' ? `${where}: ${key} isn't words; ${after}` : `${where} has no ${missing}; ${after}`);
      return read;
    };
    const name = field('name', 'name', 'the GM sees its id.');
    // The text may be the book's blocks (PF7): read as its words, its blocks kept beside them.
    const book = isObject(raw.text) ? readWordsOrBlocks(raw.text) : null;
    if (book && !book.words) notes.push(`${where}: text isn't words or { "blocks": [ … ] }; it reads as empty.`);
    const text = book ? book.words : field('text', "text (the hook in the book's own words)", 'it reads as empty.');
    // A hook may have no `pays` (the book sets no reward apart), so only one that isn't words is said (#2418).
    const pays = words(raw.pays);
    if (raw.pays !== undefined && raw.pays !== null && typeof raw.pays !== 'string') notes.push(`${where}: pays isn't words; it reads as empty.`);
    let giverNpcId: string | null = null;
    if (raw.giverNpcId !== undefined && raw.giverNpcId !== null) {
      giverNpcId = words(raw.giverNpcId) || null;
      if (!giverNpcId) notes.push(`${where}: giverNpcId should be an npc's id; it reads as no giver.`);
    }
    let givenAt = '';
    if (raw.givenAt !== undefined && raw.givenAt !== null) {
      givenAt = words(raw.givenAt);
      if (!givenAt) notes.push(`${where}: givenAt should be a place's id; it reads as given anywhere.`);
    }
    let part = '';
    if (raw.part !== undefined && raw.part !== null) {
      part = words(raw.part);
      if (!part) notes.push(`${where}: part should be a part's id; it reads as in no part.`);
    }
    // The "may suit" line (PF7): words or blocks, the GM's alone.
    const suits = raw.suits === undefined || raw.suits === null ? null : readWordsOrBlocks(raw.suits);
    if (suits && !suits.words) notes.push(`${where}: suits should be words or { "blocks": [ … ] }; it is left out.`);
    // A giver in words (PF7), read only when no person gives the hook (the checker notes a hook with both).
    let giver: BookGiver | null = null;
    if (!giverNpcId && raw.giver !== undefined && raw.giver !== null) {
      const g = raw.giver;
      const shaped = isObject(g) && words(g.name) !== '' && [g.role, g.placeId].every((v) => v === undefined || v === null || typeof v === 'string');
      if (shaped) giver = { name: words(g.name), role: words(g.role), placeId: words(g.placeId) };
      else notes.push(`${where}: giver should be { "name", "role"?, "placeId"? }, with a name; it reads as no giver.`);
    }
    hooks.push({
      id,
      name: name || id,
      text,
      pays,
      giverNpcId,
      ...(givenAt ? { givenAt } : {}),
      ...(part ? { part } : {}),
      ...(book?.blocks ? { textBlocks: book.blocks } : {}),
      ...(suits?.words ? { suits: suits.words, ...(suits.blocks ? { suitsBlocks: suits.blocks } : {}) } : {}),
      ...(giver ? { giver } : {}),
    });
  });
  return { hooks, notes };
}

/** Who gives a hook, as the importer found them in the pack: the npc's name and role, and where they are. */
export interface HookGiver {
  name: string;
  /** The npc's role in the book's words ("reed-factor"); empty without one. */
  role: string;
  /** The place the npc is at, as the pack names it (its map key first, "3 The Reed Market"); empty without one. */
  place: string;
  /** That place's id, for a giver the pack names in words (PF7); absent for a person, whose own entry says it. */
  placeId?: string;
}

/** A hook as kept in the library: as read, with its giver's words, read from the file at import (so a hook shows its giver without
 * reading the pack's `npc` entries, which came later: dec-3). Its giver is the person's, or the pack's `giver` (PF7). */
export interface StoredHook extends Omit<AdventureHook, 'giver'> {
  giver: HookGiver | null;
  /** Its place in the pack's list (0 first); hooks stored before it was kept read as last. */
  order: number;
}

/** A place of the pack named as words for a giver: its map key first ("3 The Reed Market"); empty when it names none. */
function placeWords(file: Record<string, unknown>, placeId: string): string {
  if (!placeId) return '';
  const place = (Array.isArray(file.locations) ? (file.locations as unknown[]).filter(isObject) : []).find((l) => words(l.id) === placeId);
  return place ? [words(place.key), words(place.name)].filter(Boolean).join(' ') : '';
}

/** The pack's npc of that id: the first, as the importer keeps it. */
const npcOf = (file: Record<string, unknown>, npcId: string): Record<string, unknown> | undefined =>
  (Array.isArray(file.npcs) ? (file.npcs as unknown[]).filter(isObject) : []).find((n) => words(n.id) === npcId);

/** Whether a `gmOnly` hides one of these fields. Any mark but a list or `false` hides all, `null` too (#1951): a mark that can't be read never sends a name. */
const marksAny = (mark: unknown, fields: readonly string[]): boolean =>
  Array.isArray(mark) ? mark.some((field) => fields.includes(String(field))) : mark !== undefined && mark !== false;

/**
 * Whether the giver is the GM's alone (hard rule 5; #1906): then the hook hides its `giver` field, which the GM still
 * reads and a send doesn't copy (private.keep_send_giver). So for a hook whose own `gmOnly` names its `giver` or
 * `giverNpcId`, for a person the pack marks whole as the GM's, and one whose name it hides. A hidden role alone the database leaves out itself, by the person's entry; but a person the
 * importer refuses (their id, or a name too long) has none, so there the role hides the giver too, and so does a
 * name for players (07 §5, `playerView.name`; #2058), which the database could read from no entry.
 */
export function giverIsGms(file: Record<string, unknown>, hook: Record<string, unknown>, npcId: string | null): boolean {
  if (marksAny(hook.gmOnly, ['giver', 'giverNpcId'])) return true;
  const npc = npcId ? npcOf(file, npcId) : undefined;
  if (!npc) return false;
  const refused = !ID.test(npcId!) || nameLength(words(npc.name)) > NAME_MAX;
  if (refused && isObject(npc.playerView) && String(npc.playerView.name ?? '').trim()) return true;
  return marksAny(npc.gmOnly, refused ? ['name', 'role'] : ['name']);
}

/** The pack's npc of that id, with the place it is at, as words for a hook's giver. */
function giverOf(file: Record<string, unknown>, npcId: string | null): HookGiver | null {
  if (!npcId) return null;
  const npc = npcOf(file, npcId);
  const name = npc ? words(npc.name) : '';
  if (!npc || !name) return null;
  return { name, role: words(npc.role), place: placeWords(file, words(npc.locationId)) };
}

/**
 * A pack's own giver (PF7) as a stored hook keeps it: its words as a person's are (name, role, place), and its place's
 * id, so an export writes the pack's `giver` back.
 */
function bookGiverOf(file: Record<string, unknown>, giver: BookGiver): HookGiver {
  return { name: giver.name, role: giver.role, place: placeWords(file, giver.placeId), ...(giver.placeId ? { placeId: giver.placeId } : {}) };
}

/**
 * The importer's entries for a pack's hooks (dec-12 piece B): one `adventureHook` entry each, its data the hook's
 * words and its part (#1100: the part notes read it there); and, both dropped again on export, its giver's (`giver`,
 * found from the pack's npcs and locations as it is read) and its place in the book (`order`; library entries keep no
 * order of their own). A giver who is the GM's alone is hidden by the entry's `gmOnly`, which an export keeps, so the pack
 * read again hides them still. A giver
 * the pack names in words (PF7) is kept in `giver` too, with its place's id, and is the
 * one giver an export writes back (exportPack.ts). Also the reader's notes for the import's warnings.
 */
export function hookEntries(file: unknown): { entries: PackEntry[]; notes: string[] } {
  const { hooks, notes } = readAdventureHooks(file);
  const record = isObject(file) ? file : {};
  // Blocks are kept as the pack writes them, so an export gives them back; the readers read them again (readStoredHook).
  // The first of a repeated id is the one the reader keeps, so it is the one read here.
  const written = new Map<string, Record<string, unknown>>();
  for (const h of Array.isArray(record.adventureHooks) ? record.adventureHooks : []) if (isObject(h) && !written.has(words(h.id))) written.set(words(h.id), h);
  const entries: PackEntry[] = hooks.map((hook, order) => ({
    kind: 'adventureHook',
    packEntryId: hook.id,
    name: hook.name,
    // The text and the "may suit" line as the book writes them: words, or blocks (PF7; the readers take either).
    data: {
      text: hook.textBlocks ? written.get(hook.id)!.text : hook.text,
      pays: hook.pays,
      ...(hook.giverNpcId ? { giverNpcId: hook.giverNpcId } : {}),
      ...(hook.givenAt ? { givenAt: hook.givenAt } : {}),
      ...(hook.part ? { part: hook.part } : {}),
      ...(hook.suits ? { suits: hook.suitsBlocks ? written.get(hook.id)!.suits : hook.suits } : {}),
      giver: hook.giver ? bookGiverOf(record, hook.giver) : giverOf(record, hook.giverNpcId),
      ...(giverIsGms(record, written.get(hook.id)!, hook.giverNpcId) ? { gmOnly: ['giver'] } : {}),
      order,
    },
  }));
  return { entries, notes };
}

/** A stored hook entry read back on the GM's device. Never throws on odd data. */
export function readStoredHook(entry: { packEntryId: string; name: string; data: unknown }): StoredHook {
  const data = isObject(entry.data) ? entry.data : {};
  const raw = isObject(data.giver) ? data.giver : null;
  const giverName = raw ? words(raw.name) : '';
  const giverPlace = raw ? words(raw.placeId) : '';
  const givenAt = words(data.givenAt);
  const book = readWordsOrBlocks(data.text);
  const suits = readWordsOrBlocks(data.suits);
  return {
    id: entry.packEntryId,
    name: words(entry.name) || entry.packEntryId,
    text: book.words,
    ...(book.blocks ? { textBlocks: book.blocks } : {}),
    ...(suits.words ? { suits: suits.words, ...(suits.blocks ? { suitsBlocks: suits.blocks } : {}) } : {}),
    pays: words(data.pays),
    giverNpcId: words(data.giverNpcId) || null,
    ...(givenAt ? { givenAt } : {}),
    giver: raw && giverName ? { name: giverName, role: words(raw.role), place: words(raw.place), ...(giverPlace ? { placeId: giverPlace } : {}) } : null,
    order: typeof data.order === 'number' && Number.isInteger(data.order) && data.order >= 0 ? data.order : Number.MAX_SAFE_INTEGER,
  };
}

/** A hook's words as the GM reads and sends them: each link mark as its words (rp-11; the entry keeps the marks). */
export function plainHook(hook: StoredHook): StoredHook {
  return { ...hook, name: plainLinks(hook.name), text: plainLinks(hook.text), pays: plainLinks(hook.pays) };
}
