// What feeds the rule of piece A (`linesAtHand`, pieceNames.ts) for one place's card (spec scene-pack, piece B, #205;
// sf-6b, ⚑ 9 "Home Two's fix"; page 44, DT1, DT2, TR1, approved 2026-11-26 as redrawn; page 50 for a person's piece,
// approved 2026-11-28). The lines a piece names come from its GM facts (`idsInFacts`); the lines the place's pack names
// beyond its pieces are its creatures (`contents`), its treasure's things (`treasure[].itemId`) and the people whose
// place it is (`npcs[].locationId`, 07 §5, F19: "if an npc is at a location i should be able to quickly access their
// information"). Each becomes a detail row (`BookDetail`), named from the pack entry, never by its id. All the GM's:
// read on the GM's device from the campaign's entries, and never sent.
import { useEffect, useMemo, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { idsInFacts, isNamedKind, linesAtHand, type GmFacts, type HandLine, type HandRow, type LinesAtHand, type PieceRef } from '../modules/expedition/pieceNames.ts';
import type { PlaceBookText } from '../modules/expedition/placeFacts.ts';
import { hoardRows } from '../modules/expedition/hoard.ts';
import { chunksOf, creatureWordsOf } from '../modules/expedition/placeFromPack.ts';
import { PLACE_TEXT_MAX } from '../modules/expedition/placePlay.ts';
import { contentsHpOf, isAttached, refFromWords, refWords, settingEntryOf, settingKeysOf, settingRefOf, withOwnHp, type SettingKind } from '../modules/expedition/settingEntries.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import type { Piece } from '../modules/expedition/placePlay.ts';
import { describeEntry, sourceLine } from '../modules/library/describe.ts';
import { layOutStatBlock, type Figure, type StatBlockLayout } from '../modules/library/statBlockLayout.ts';
import { rangeOf, weaponModesOf, type WeaponRange } from '../modules/inventory/weaponModes.ts';
import { categoryWord, rulesSetsLowestFirst } from '../modules/library/categoryWord.ts';
import { magicBonus } from '../modules/library/itemFields.ts';
import { entryByRef, ofKindByRef } from '../modules/library/settingInPlay.ts';
import { startsUnidentified } from '../modules/characters/play.ts';
import type { SourceTitles } from '../modules/library/sourceTitles.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import type { BookDetail } from './BookDetail.tsx';
import { loadCampaignPacksAndEntries } from './campaignSetting.ts';
import { useLogUserId, useLogVersion } from './campaignLog.tsx';

/**
 * What "From the book, for the GM" holds (fx3-10; page 77, 77-H1; replacing sf-24's quiet line): the book's words, the
 * rows no piece names, and the words its folded row shows under the heading.
 */
export interface BookFold {
  words: PlaceBookText | null;
  statLines: readonly HandRow<BookDetail>[];
  items: readonly HandRow<BookDetail>[];
  /** Folded, under the heading: the rows' names ("Eel, Old Harl") on a place with pieces, else the book's first line. */
  folded: string;
}

/** The fold rows' names, comma-joined, in the order drawn ("Eel, Old Harl"); a row with no name gives none. */
export const foldNamesLine = (rows: readonly HandRow<BookDetail>[]): string => rows.flatMap((r) => (r.form === 'missing' ? [] : [r.name])).join(', ');

/**
 * The book fold of one place's card (fx3-10; page 77, 77-H1). On a place with pieces the pieces say the book's words,
 * so the fold keeps only the rows no piece names and its folded line names them; with no such row, no fold. A place with
 * no pieces keeps the book's words, folded to their first line, and the rows after them. Null: no fold is drawn. Pure.
 */
export function bookFoldOf(hasPieces: boolean, text: PlaceBookText | null, rows: { statLines: readonly HandRow<BookDetail>[]; items: readonly HandRow<BookDetail>[] } | null): BookFold | null {
  const statLines = rows?.statLines ?? [];
  const items = rows?.items ?? [];
  const all = [...statLines, ...items];
  if (hasPieces) return all.length > 0 ? { words: null, statLines, items, folded: foldNamesLine(all) } : null;
  if (!text && all.length === 0) return null;
  return { words: text, statLines, items, folded: text?.firstLine ?? '' };
}

/** A pack entry and the pack's own ways of laying it out, as the campaign's setting rules hold them. */
export interface AtHandRead {
  packs: readonly { packId: string; shortName?: string; refId?: string | null; statBlockLayout?: StatBlockLayout | null; sourceTitles?: SourceTitles }[];
  entries: readonly { packId: string; kind: string; packEntryId: string; name: string; data: Record<string, unknown> }[];
}
/** The place's own pack entry: null for a place the GM made by hand. */
export interface AtHandPlace {
  packId: string;
  entryId: string;
  data: Record<string, unknown>;
}
/** Where each line stands (piece A). */
export type CardLines = LinesAtHand<BookDetail>;

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '');
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
// A creature's count after its id in the stored line: "reed-ferryman ×3 (asleep)" → "3"; "×1d4" → "1d4".
const COUNT = /^\S+ ×(\S+)/;

/**
 * A range set out in bands (G-219) as the row's one figure (FX1 ⚑ 1, ruled by Francis 2026-12-06, "Bands as one
 * figure"): each band's far end in order, then the pack's own unit word, "10 / 30 / 50 feet". The row's reader of its
 * own: the item's sheet keeps the bands as lines. Where the first band starts (`from`) and the wilderness's unit are
 * the sheet's, not the row's. Pure.
 */
export const bandedRangeFigure = (range: WeaponRange): string => `${range.bands.map((b) => b.upTo).join(' / ')} ${range.unit}`;

/**
 * What an item's detail row reads under its name (fxl-7; page 67, frame 67-3 A): its Bonus (fx3-9; page 77, 77-G1; the
 * sheet's `magicBonus`, from the `weapon` block, else the `armour` block), then its `weapon` block's Damage and Range,
 * labelled and written by the reader the item's own sheet uses (`describeEntry`), then the first words of its
 * `description`, else of its `notes`. A weapon whose figures sit in its modes gives its first mode's (SB-6). A range set
 * out in bands (G-219), which that reader writes only as lines of its own, is one figure by the row's own reader
 * (`bandedRangeFigure`); a range the bands' reader can't trust (`rangeOf`) is no figure on the row. Pure.
 */
export function itemRowParts(
  data: Record<string, unknown>,
  nameOf: (id: string) => string | undefined = () => undefined,
  unidentified = false,
): { figures: Figure[]; rule: string | null } {
  const rule = text(data.description) || text(data.notes) || null;
  const weapon = isObject(data.weapon) ? data.weapon : null;
  // The bonus first (fx3-9; 77-G1), by the sheet's own reader: none on a cursed or unidentified item until told. A pack's
  // item at a place is told to no one, so `unidentified` (it starts so, `startsUnidentified`) hides it on the row.
  const block = weapon ?? (isObject(data.armour) ? data.armour : null);
  const bonus = block ? magicBonus(data, block, { unidentified }) : null;
  const bonusFigure: Figure[] = bonus ? [{ label: 'Bonus', value: bonus }] : [];
  if (!weapon) return { figures: bonusFigure, rule };
  // The first mode the modes reader keeps, read from the pack's own words for it.
  const first = weaponModesOf(data)?.list[0];
  const modes = isObject(weapon.modes) ? list(weapon.modes.list) : [];
  const mode = first ? (modes.find((m): m is Record<string, unknown> => isObject(m) && text(m.id) === first.id) ?? null) : null;
  const picked = Object.fromEntries((['damage', 'range'] as const).flatMap((key) => {
    const value = weapon[key] ?? mode?.[key];
    return value === undefined || value === null ? [] : [[key, value]];
  }));
  const banded = rangeOf(picked.range);
  const plain = banded ? Object.fromEntries(Object.entries(picked).filter(([key]) => key !== 'range')) : picked;
  const read = describeEntry({ kind: 'item', packEntryId: '', name: '', data: plain }, nameOf).lines.flatMap((l) => (l.value ? [{ label: l.label, value: l.value }] : []));
  // Damage, then Range, as the sheet orders them.
  const figures = [...bonusFigure, ...read, ...(banded ? [{ label: 'Range', value: bandedRangeFigure(banded) }] : [])];
  return { figures, rule };
}

/**
 * The lines a piece's GM facts name (`idsInFacts`), each with the piece's count for a creature. On a place the GM made
 * by hand (`fromPack` false) only an id some pack knows is a line: a typed "asleep" or "wolves ×3" stays the GM's words.
 */
function pieceRefsOf(gm: GmFacts, fromPack: boolean, known: (ref: string) => boolean): PieceRef[] {
  return idsInFacts(gm).flatMap((w): PieceRef[] => {
    const ref = `${w.kind}/${w.id}`;
    if (!fromPack && !known(ref)) return [];
    return [{ ref, count: w.kind === 'statBlock' ? (COUNT.exec(gm.statLine)?.[1] ?? null) : null }];
  });
}

// A contents line's own hit points ride on its line's ref (EB5), so the same creature with two numbers is two lines.
const HP_MARK = '#hp=';
const withHp = (ref: string, hp: number | null): string => (hp === null ? ref : `${ref}${HP_MARK}${hp}`);
const hpOfRef = (ref: string): { bare: string; hp: number | null } => {
  const at = ref.indexOf(HP_MARK);
  return at < 0 ? { bare: ref, hp: null } : { bare: ref.slice(0, at), hp: Number(ref.slice(at + HP_MARK.length)) };
};

/**
 * The ref of the entry a contents line, a person or a treasure line names (EB5, read through EB1's `settingRefOf`):
 * "statBlock/<id>", or "statBlock/<meta.id>:<id>" for an entry of the setting, with a contents line's own hit points.
 * Null when it names none, or names a pack not attached (no row, 69-14 D).
 */
function lineRefOf(line: unknown, kind: SettingKind, read: AtHandRead): string | null {
  const ref = settingRefOf(line, kind);
  if (!ref || !isAttached(ref, read.packs)) return null;
  return withHp(`${kind}/${refWords(ref)}`, kind === 'statBlock' ? contentsHpOf(line) : null);
}

/** The lines the place's own pack names beyond its pieces: its creatures, its things, the people who live there. */
function placeRefsOf(place: AtHandPlace, read: AtHandRead): string[] {
  const creatures = list(place.data.contents).flatMap((c) => lineRefOf(c, 'statBlock', read) ?? []);
  const people = read.entries.filter((e) => e.kind === 'npc' && e.packId === place.packId && text(e.data.locationId) === place.entryId).map((e) => `npc/${e.packEntryId}`);
  const things = list(place.data.treasure).flatMap((t) => lineRefOf(t, 'item', read) ?? []);
  return [...creatures, ...people, ...things];
}

/**
 * The creature line a piece was made from (EB5): the place's `contents` line whose appearance the piece's words are
 * (or a part of), while the piece's stat line is still as it was made. Its ref, with its own hit points and its count;
 * null for any other piece, or a line of a pack not attached. On a place made by hand: none.
 */
function contentsRefOf(piece: Piece, place: AtHandPlace | null, read: AtHandRead): PieceRef | 'none' | null {
  if (!place || piece.kind !== 'person') return null;
  const said = piece.text.trim();
  const line = list(place.data.contents).find(
    (c): c is Record<string, unknown> => isObject(c) && text(c.appearance) !== '' && chunksOf(plainLinks(text(c.appearance)), PLACE_TEXT_MAX).includes(said) && creatureWordsOf(c) === piece.gm.statLine.trim(),
  );
  if (!line) return null;
  const ref = lineRefOf(line, 'statBlock', read);
  return ref ? { ref, count: text(line.count) || (typeof line.count === 'number' ? String(line.count) : null) } : 'none';
}

/**
 * The detail rows a campaign's entries give (piece A's lines, and a Link in text's pop-up, pw-5): each built from its
 * pack entry, found in `first` (a place's own pack) before the campaign's order; a named character's block is looked
 * for the same way. `lineOf` gives null for a kind with no row or an entry with no name but its id.
 */
export function bookReader(read: AtHandRead, first: string | null) {
  const order = read.packs.map((p) => p.packId);
  const packs = first ? [first, ...order.filter((p) => p !== first)] : order;
  const rank = (p: string) => (packs.indexOf(p) < 0 ? packs.length : packs.indexOf(p));
  // The entry the id names now, a renamed one by its old id (arch2-7); then the first pack's copy of it, by `packs`.
  const entryOf = (kind: string, id: string) => {
    const now = entryByRef(read.entries, kind, id);
    return now ? (read.entries.filter((e) => e.kind === kind && e.packEntryId === now.packEntryId && packs.includes(e.packId)).sort((a, b) => rank(a.packId) - rank(b.packId))[0] ?? null) : null;
  };
  // A ref that names its pack ("statBlock/<meta.id>:<id>", EB5) is found in that pack alone, through EB1's reader.
  const byRef = (ref: string) => {
    const { bare } = hpOfRef(ref);
    const at = bare.indexOf('/');
    const kind = bare.slice(0, at);
    const id = bare.slice(at + 1);
    if (!id.includes(':')) return entryOf(kind, id);
    const named = kind === 'statBlock' || kind === 'item' ? refFromWords(kind, id) : null;
    return named ? settingEntryOf(named, read.packs, read.entries, first) : null;
  };
  // A name by id of any kind (a source's class, a stat block's item), a renamed entry by its old id (arch2-7). Its own
  // kind word ('any'), so its rename map is never the one `entryByRef` keeps for the same list by each entry's kind.
  const nameOf = (id: string) => ofKindByRef(read.entries, 'any', id)?.name;
  const packOf = (packId: string) => read.packs.find((p) => p.packId === packId);
  const sourceOf = (e: { packId: string; data: Record<string, unknown> }) => {
    const pack = packOf(e.packId);
    return sourceLine(e.data.source, pack?.shortName ?? '', nameOf, undefined, pack?.sourceTitles ?? {});
  };
  const blockOf = (e: { packId: string; data: Record<string, unknown> }) => layOutStatBlock(e.data, packOf(e.packId)?.statBlockLayout ?? null, nameOf);
  // An item's pop-up reads by the item reader (fxl-5): its Slot and Category in words, the category by the campaign's
  // own word for it (`categoryWord`, over the stack's rules sets), so a stored category never reads as an entry's name.
  const rulesSets = rulesSetsLowestFirst(read.packs, read.entries);
  const categoryOf = (category: string) => categoryWord(category, rulesSets);

  // A line's key: the entry itself (its pack and id) and a contents line's own hit points, so the same entry named two
  // ways is the one line, and the same creature with its own number is a line of its own.
  const lineKey = (e: { kind: string; packId: string; packEntryId: string }, hp: number | null = null) => withHp(`${e.kind}/${e.packId}:${e.packEntryId}`, hp);
  const lineOf = (ref: string): HandLine<BookDetail> | null => {
    const found = byRef(ref);
    const kind = found?.kind ?? '';
    if (!found || !isNamedKind(kind)) return null;
    const name = found.name.trim() && found.name.trim() !== found.packEntryId ? found.name.trim() : null;
    if (!name) return null;
    if (kind === 'statBlock') {
      // A contents line's own hit points stand in the block's (69-14 B), unmarked.
      const { hp } = hpOfRef(ref);
      return { ref, kind, name, line: lineKey(found, hp), detail: { name, shown: blockOf({ ...found, data: withOwnHp(found.data, hp) }), source: sourceOf(found) } };
    }
    if (kind === 'item') {
      const { figures, rule } = itemRowParts(found.data, nameOf, startsUnidentified(found.data, rulesSets));
      return { ref, kind, name, line: lineKey(found), detail: { name, figures, rule, shown: layOutStatBlock(found.data, null, nameOf, [], { kind: 'item', categoryWord: categoryOf }), source: sourceOf(found) } };
    }
    // A named character: who they are, then the block they use (07 §5, `statBlockId`, or the setting's by `statBlockRef`,
    // EB5); their line is that block's, so a second name with the same block is the short row, and one with a block of
    // their own keeps their own. A block of a pack not attached: none.
    const blockRef = settingRefOf(found.data, 'statBlock');
    const block = blockRef && isAttached(blockRef, read.packs) ? (blockRef.pack === null ? entryOf('statBlock', blockRef.id) : settingEntryOf(blockRef, read.packs, read.entries, found.packId)) : null;
    const gm = isObject(found.data.gm) ? found.data.gm : {};
    const view = isObject(found.data.playerView) ? found.data.playerView : {};
    const words = {
      name,
      description: text(gm.notes) || text(view.description),
      abilities: text(gm.wants) ? [{ name: 'Wants', note: text(gm.wants) }] : [],
      source: found.data.source,
    };
    return {
      ref,
      kind,
      name,
      line: block ? lineKey(block) : lineKey(found),
      detail: { name, kind: text(found.data.role) || null, shown: layOutStatBlock(words, null, nameOf), source: sourceOf(found), uses: block ? { name: block.name, shown: blockOf(block) } : null },
    };
  };
  return { byRef, lineOf };
}

/**
 * Where each stat line and item line stands on one place's card (piece A's rule), the pieces in the order drawn. Each
 * line is built from its pack entry, found in the place's own pack first, then in the campaign's order; a line no
 * attached pack has stands on its piece as "Not in your packs: a creature" (no name to give, never the id) and is left
 * out of the fold.
 */
export function cardLinesAtHand(pieces: readonly Piece[], place: AtHandPlace | null, read: AtHandRead): CardLines {
  const { byRef, lineOf } = bookReader(read, place?.packId ?? null);

  const fromPack = place !== null;
  // A Treasure piece also names its hoard's things (`hoardRows`, as its find sheet reads them; 44-5 B: the Crate
  // carries "Lamp oil ×8"), each once, with the hoard's count.
  const items = new Set([...read.entries.filter((e) => e.kind === 'item').map((e) => e.packEntryId), ...settingKeysOf(read.packs, read.entries, 'item').map(([key]) => key)]);
  const hoardRefs = (p: Piece): PieceRef[] =>
    place
      ? hoardRows(p, place.data, [], items).rows.flatMap((r) => {
          const id = r.kind === 'thing' ? (r.itemId ?? r.unknownItemId ?? null) : null;
          // A thing of a pack not attached: no row (EB5, 69-14 D).
          const named = id && id.includes(':') ? refFromWords('item', id) : null;
          if (named && !isAttached(named, read.packs)) return [];
          return id && r.kind === 'thing' ? [{ ref: `item/${id}`, count: r.qty > 1 ? String(r.qty) : null }] : [];
        })
      : [];
  const refs = pieces.map((p) => {
    // A creature piece made from a contents line reads that line (EB5): the setting's entry it names, its own hit points.
    const made = contentsRefOf(p, place, read);
    const facts = pieceRefsOf(p.gm, fromPack, (ref) => byRef(ref) !== null);
    const own = made === null ? facts : [...(made === 'none' ? [] : [made]), ...facts.filter((f) => !f.ref.startsWith('statBlock/'))];
    const hoard = hoardRefs(p);
    const more = hoard.filter((h) => !own.some((o) => o.ref === h.ref));
    return [...own.map((o) => ({ ...o, count: o.count ?? hoard.find((h) => h.ref === o.ref)?.count ?? null })), ...more];
  });
  const wanted = [...refs.flat().map((r) => r.ref), ...(place ? placeRefsOf(place, read) : [])];
  const lines = [...new Set(wanted)].flatMap((ref) => lineOf(ref) ?? []);
  // A line the pieces name but no pack has stays off `lines`: piece A then says "Not in your packs" on its piece.
  return linesAtHand(refs, lines);
}

/**
 * The book entry a link mark names (pw-5, the Link in text), as the detail pop-up shows it: a creature, a named
 * character or a thing, found in the pack the link names (`home`, the text's own pack, for a link with no pack); null
 * for a link whose entry isn't there, or a kind the pop-up can't show (a place, a table, a rule…).
 */
export function linkDetail(link: LinkMark, home: string | null, read: AtHandRead): BookDetail | null {
  const pack = link.packId || home;
  if (!pack || !link.id) return null;
  const { byRef, lineOf } = bookReader(read, pack);
  const ref = `${link.kind}/${link.id}`;
  return byRef(ref)?.packId === pack ? (lineOf(ref)?.detail ?? null) : null;
}

/**
 * `linkDetail` for one read, each link's entry built once and kept (keyed by its pack and its ref), so a re-render, a
 * link's `canOpen` and its tap look it up instead of scanning the campaign's entries again.
 */
export function linkDetailsOf(read: AtHandRead): (link: LinkMark, home: string | null) => BookDetail | null {
  const kept = new Map<string, BookDetail | null>();
  return (link, home) => {
    const key = `${link.packId || home || ''}\u0000${link.kind}/${link.id}`;
    if (!kept.has(key)) kept.set(key, linkDetail(link, home, read));
    return kept.get(key) ?? null;
  };
}

/**
 * The card's lines, read on this device from the campaign's entries (the kept copy, so offline too), again whenever
 * the log moves, with the reader of a link's book entry (`linkDetail`). Null while the first read runs or when it fails: the pieces are then drawn as before.
 */
export function useCardLines(db: Db, campaignId: string, pieces: readonly Piece[], place: AtHandPlace | null): (CardLines & { linkDetail: (link: LinkMark, home: string | null) => BookDetail | null; read: AtHandRead }) | null {
  const userId = useLogUserId();
  const version = useLogVersion();
  const [read, setRead] = useState<AtHandRead | null>(null);
  useEffect(() => {
    let live = true;
    void loadCampaignPacksAndEntries(db, userId, campaignId).then(
      (rows) => live && rows && setRead({ packs: rows.packs, entries: rows.entries }),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [db, userId, campaignId, version]);
  // The same read serves the Link in text's pop-ups (pw-5): no second load, and each entry built once per read.
  const details = useMemo(() => (read ? linkDetailsOf(read) : null), [read]);
  // `read` too: who the party can meet there is read from the same entries (EN5, placeMeet.ts).
  return useMemo(() => (read && details ? { ...cardLinesAtHand(pieces, place, read), linkDetail: details, read } : null), [read, details, pieces, place]);
}
