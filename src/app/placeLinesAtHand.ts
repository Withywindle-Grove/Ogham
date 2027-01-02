// The campaign's entries as the GM's place page reads them (`useCardLines`), and one entry of them by its ref as a detail
// row (`bookReader`, `BookDetail`): what a box of the book's words, a fact's link and the encounter panel open. Each is
// named from the pack entry, never by its id. All the GM's: read on the GM's device, and never sent.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { isNamedKind, type HandLine } from '../modules/expedition/pieceNames.ts';
import { isAttached, refFromWords, settingEntryOf, settingRefOf, withOwnHp } from '../modules/expedition/settingEntries.ts';
import { describeEntry, sourceLine } from '../modules/library/describe.ts';
import { hitPointWords, layOutStatBlock, type Figure, type StatBlockLayout } from '../modules/library/statBlockLayout.ts';
import { rangeOf, weaponModesOf, type WeaponRange } from '../modules/inventory/weaponModes.ts';
import { categoryWord, rulesSetsLowestFirst } from '../modules/library/categoryWord.ts';
import { isItemFace } from '../modules/library/itemFace.ts';
import { magicBonus } from '../modules/library/itemFields.ts';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { panelNamed } from '../modules/library/gearRules.ts';
import { entryByRef, ofKindByRef, rulePanelsInPlay, withRulesSetsInForce } from '../modules/library/settingInPlay.ts';
import { startsUnidentified } from '../modules/characters/play.ts';
import { tablesOf } from '../modules/expedition/placeRules.ts';
import { packAndPage, type SourceTitles } from '../modules/library/sourceTitles.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import type { BookDetail } from './BookDetail.tsx';
import { loadCampaignPacksAndEntries, useRulesEpoch } from './campaignSetting.ts';
import { useLogUserId, useLogVersion, useReaderIsGm } from './campaignLog.tsx';
import { sectionWords } from './sectionWords.ts';

/** A pack entry and the pack's own ways of laying it out, as the campaign's setting rules hold them. */
export interface AtHandRead {
  packs: readonly { packId: string; formatVersion?: number; shortName?: string; refId?: string | null; statBlockLayout?: StatBlockLayout | null; sourceTitles?: SourceTitles }[];
  /** From the setting in play (a rules set switched off is marked `optionOff`), else as `withRulesSetsInForce` leaves them. */
  entries: readonly { packId: string; kind: string; packEntryId: string; name: string; data: Record<string, unknown>; /** Its library entry, which a send names. */ entryId?: string; optionOff?: string; offLabel?: string; face?: true }[];
  /** Every pack's own copy, where `entries` holds only the stack's winners: a ref that names its pack is found here. */
  ownEntries?: AtHandRead['entries'];
  /** What a link to a rule is found in and drawn from (`rulePanelsInPlay`), one an option switches off marked: asked for at the first such link. Without it, `ownEntries` or `entries`. */
  rulePanels?: () => AtHandRead['entries'];
  /** The reader is the campaign's GM; left out, a rule the pack keeps for the GM is not there (`ruleDetail`, hard rule 5), nor the bonus of an item that starts unidentified. */
  gm?: boolean;
}

/** A campaign's packs and entries as read from the device's kept copy, for the readers here; `gm`: the reader is its GM. */
export function atHandOf({ packs, entries }: { packs: CampaignPack[]; entries: CampaignEntry[] }, gm: boolean): AtHandRead {
  let panels: AtHandRead['entries'] | null = null;
  return { packs, gm, entries: withRulesSetsInForce(packs, entries), rulePanels: () => (panels ??= rulePanelsInPlay(packs, entries)) };
}
/** The place's own pack entry: null for a place the GM made by hand. */
export interface AtHandPlace {
  packId: string;
  entryId: string;
  data: Record<string, unknown>;
}
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '');
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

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
 * The detail rows a campaign's entries give (a box's pop-up, the encounter panel, a Link in text's pop-up, pw-5): each built from its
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
    const at = ref.indexOf('/');
    const kind = ref.slice(0, at);
    const id = ref.slice(at + 1);
    if (!id.includes(':')) return entryOf(kind, id);
    const named = kind === 'statBlock' || kind === 'item' ? refFromWords(kind, id) : null;
    return named ? settingEntryOf(named, read.packs, read.ownEntries ?? read.entries, first) : null;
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
  // own word for it (`categoryWord`, over the stack's rules sets in force, #2048), so a stored category never reads as an entry's name.
  const rulesSets = rulesSetsLowestFirst(read.packs, read.entries.filter((e) => e.kind === 'rulesSet' && !e.optionOff));
  const categoryOf = (category: string) => categoryWord(category, rulesSets);

  // `own`: the hit points of the creatures an encounter meets (`MeetPiece.hp`, #2010), in place of the block's (69-14 B).
  const lineOf = (ref: string, own: readonly (number | null)[] = []): HandLine<BookDetail> | null => {
    const found = byRef(ref);
    const kind = found?.kind ?? '';
    if (!found || !isNamedKind(kind)) return null;
    const name = found.name.trim() && found.name.trim() !== found.packEntryId ? found.name.trim() : null;
    if (!name) return null;
    if (kind === 'statBlock') {
      const said = own.flatMap((n) => (n === null ? hitPointWords(found.data) : String(n)) ?? []).join(', ') || null;
      return { ref, kind, name, detail: { name, shown: blockOf({ ...found, data: withOwnHp(found.data, said) }), source: sourceOf(found) } };
    }
    if (kind === 'item') {
      const untold = startsUnidentified(found.data, rulesSets);
      const { figures, rule } = itemRowParts(found.data, nameOf, untold);
      // The pop-up tells the GM every bonus, as it did; a player's read holds such an item as its face, which opens nothing.
      const shown = layOutStatBlock(found.data, null, nameOf, [], { name, rulesSets, categoryWord: categoryOf, bonusHidden: untold && !read.gm });
      return { ref, kind, name, detail: { name, figures, rule, shown, source: sourceOf(found) } };
    }
    // A named character: who they are, then the block they use (07 §5, `statBlockId`, or the setting's by `statBlockRef`,
    // EB5). A block of a pack not attached: none.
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
      detail: { name, kind: text(found.data.role) || null, shown: layOutStatBlock(words, null, nameOf), source: sourceOf(found), uses: block ? { name: block.name, shown: blockOf(block) } : null },
    };
  };
  return { byRef, lineOf };
}

/**
 * The book entry a link mark names (pw-5, the Link in text), as the detail pop-up shows it: a creature, a named
 * character, a thing or a rule (#2373), found in the pack the link names (`home`, the text's own pack, for a link with
 * no pack); null for a link whose entry isn't there, or a kind the pop-up can't show (a place, a table, a spell…). A
 * rule is the reference panel of that id, on a rules set or of its own; a panel the pack keeps for the GM is
 * null unless the reader is the GM (`read.gm`), so a player's link to it is words, and says nothing of what it names. Null too for an item
 * this person's read sends as its face (unidentified or cursed; hard rule 5): the link's words name what the face hides,
 * so opening it would tell them which thing they hold.
 */
export function linkDetail(link: LinkMark, home: string | null, read: AtHandRead, links: LinkDetails = (inner, from) => linkDetail(inner, from, read)): BookDetail | null {
  // A link names a pack by the id its file gives it; a read's packs have their row's.
  const named = link.packId && (read.packs.find((p) => p.packId === link.packId) ?? read.packs.find((p) => p.refId === link.packId))?.packId;
  const pack = named || link.packId || home;
  if (!pack || !link.id) return null;
  if (link.kind === 'rule') return ruleDetail(link.id, pack, read, links);
  const { byRef, lineOf } = bookReader(read, pack);
  const ref = `${link.kind}/${link.id}`;
  const found = byRef(ref);
  if (found?.packId !== pack || isItemFace(found)) return null;
  return lineOf(ref)?.detail ?? null;
}

/** A rule's page for the pop-up: its panel's words whole, as Reference reads them, and its book and page (#2373). */
function ruleDetail(id: string, packId: string, read: AtHandRead, links: LinkDetails): BookDetail | null {
  const entries = read.rulePanels?.() ?? read.ownEntries ?? read.entries;
  const section = panelNamed(entries.filter((e) => e.packId === packId), id);
  if (!section || (section.gmOnly && !read.gm)) return null;
  const { blocks, source } = sectionWords(section);
  const pack = read.packs.find((p) => p.packId === packId);
  return {
    name: section.title,
    shown: layOutStatBlock({ name: section.title }, null, () => undefined),
    source: source ? packAndPage(pack?.shortName ?? '', source, pack?.sourceTitles) : null,
    page: { blocks, packId, off: section.off === true, tableOf: tablesOf(entries, packId), links },
  };
}

/** The book entry a link names, found in the link's pack, else `home` (the text's own pack); null when there is none. */
export type LinkDetails = (link: LinkMark, home: string | null) => BookDetail | null;

/**
 * `linkDetail` for one read, each link's entry built once and kept (keyed by its pack and its ref), so a re-render, a
 * link's `canOpen` and its tap look it up instead of scanning the campaign's entries again.
 */
export function linkDetailsOf(read: AtHandRead): LinkDetails {
  const kept = new Map<string, BookDetail | null>();
  const details: LinkDetails = (link, home) => {
    const key = `${link.packId || home || ''}\u0000${link.kind}/${link.id}`;
    if (!kept.has(key)) kept.set(key, linkDetail(link, home, read, details));
    return kept.get(key) ?? null;
  };
  return details;
}

/**
 * What a box of the book's words opens, read on this device from the campaign's entries (the kept copy, so offline too), with
 * the reader of a link's book entry (`linkDetail`). Read again only when the campaign's rules or packs change (the rules
 * epoch): a line of the log about anything else leaves the same object, so the book is not worked out again (#2299).
 * Null while the first read runs or when it fails: a tap then says so, and the next line of the log reads again, or
 * a change of `again`.
 */
export function useCardLines(db: Db, campaignId: string, again = false): { linkDetail: LinkDetails; read: AtHandRead } | null {
  const userId = useLogUserId();
  const version = useLogVersion();
  const epoch = useRulesEpoch(campaignId);
  const gm = useReaderIsGm(campaignId);
  const [read, setRead] = useState<AtHandRead | null>(null);
  // What the list in hand was read for: only a read that worked is written here, so a failed one is tried again.
  const inHand = useRef<string | null>(null);
  useEffect(() => {
    const readFor = JSON.stringify([userId, campaignId, epoch, gm]);
    if (inHand.current === readFor) return;
    let live = true;
    void loadCampaignPacksAndEntries(db, userId, campaignId).then(
      (rows) => {
        if (!live || !rows) return;
        inHand.current = readFor;
        setRead(atHandOf(rows, gm));
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [db, userId, campaignId, version, epoch, gm, again]);
  // The same read serves the Link in text's pop-ups (pw-5): no second load, and each entry built once per read.
  const details = useMemo(() => (read ? linkDetailsOf(read) : null), [read]);
  // `read` too: who the party can meet there is read from the same entries (EN5, placeMeet.ts).
  return useMemo(() => (read && details ? { linkDetail: details, read } : null), [read, details]);
}
