// Equipment rules and Equipment lists, read (spec pack-tab-lists-and-rules, Implementation Decisions, The readers; B1;
// frames 85-G1 and 85-G2, approved 2026-12-10; ticket LR-3, #1024). Pure: what the two sheets set out, never how.
//
// The equipment chapter: every rule a pack marks as gear's rules (`rulesFor: "gear"`, rulesFor.ts), the setting's
// first, then each other pack's under its own name. A pack's rules come in its chapter tree's order (settingChapters):
// a marked chapter brings every rule in it, a marked part its own; a rule's words are its GM reference panels (each
// naming its part) and an optional rule's notes. Then the panels and panel entries marked on their own, in the pack's
// order. Each panel is a heading; an entry marked alone is a heading of its own. The headings are the contents. The
// words are read by readRuleText, word for word. Until a pack carries a mark anywhere (B1), its chapter, part, panel
// or entry named "Equipment" or "Encumbrance", and its optional rule on the encumbrance topic, stand in for the marks.
//
// The adventuring chapter (PF7; spec scene-build, SB8 and SB17, "Adventure"; #1742): the same reading of the other mark,
// `rulesFor: "adventuring"`, for the rule reader. It has no stand-in: with no mark there is no chapter, but for the parts of
// a pack's `pursuit`, which need no mark (#1679).
//
// The equipment lists: every item of the packs given, by type in the setting's `itemCategories` order and names (as the
// GM reference's Equipment panel reads them, `itemCategoriesOf`, `byItemCategory`), each type with the columns its
// items carry (as the item's sheet reads an item, `itemFields`).
import { allowedParts } from './campaignAllowed.ts';
import { rulesSetsLowestFirst } from './categoryWord.ts';
import { byItemCategory, itemCategoriesOf } from './gmReference.ts';
import { hiddenFields, itemFields, ownFigures, ownPowers, ownQualitiesOf, qualitiesOf } from './itemFields.ts';
import { panelOpenToPlayers, type PackEntry, type PackKind } from './packFile.ts';
import type { RuleSource } from './ruleGroups.ts';
import { readRuleText, type RuleBlock, type RuleText } from './ruleText.ts';
import { readRuleActions, type RuleAction } from './ruleActions.ts';
import { isRuleFor, readRulesMark, type CharacterPlace, type RulesFor } from './rulesFor.ts';
import { settingChapters, type SettingRow } from './settingChapters.ts';
import { entryByRef, REMOVED_OFF } from './stack.ts';
import { groupNamed, type SupplementGroup } from './supplementGroups.ts';
import type { ListEntry } from './supplementList.ts';
import { isSetting, type SupplementPart } from './supplementParts.ts';

export { readRulesFor, RULES_FOR } from './rulesFor.ts';

/** One rule's words under its heading: a panel's entry, or an optional rule's notes. */
export interface ChapterEntry {
  key: string;
  /** Its own heading under the section's; null where the section's title is its heading (an entry marked alone, a rule's notes). */
  heading: string | null;
  /** The pack's words as readRuleText reads them. */
  text: RuleText;
  /** A table the pack names beside the words (`tableId`), read under them; left out where the words draw it themselves. */
  tableId?: string;
  /** Its page reference as the pack gives it, '' for none. */
  source: string;
}

/** One heading of the contents and what is under it. */
export interface ChapterSection {
  key: string;
  title: string;
  /** The heading of the pack's chapter it stands in, else its part's name; null where the pack names neither. */
  chapter: string | null;
  /** A panel the pack keeps for the GM (`gmOnly: true`): players never read it, and the database never sends it (hard rule 5). */
  gmOnly: boolean;
  /** Not drawn in a player's reader, though their device has the words (Pursuit, below). */
  leftOut?: true;
  /** An option switches the rule off in this campaign: an optional rule's notes, or a panel or rules set it holds. */
  off?: true;
  /** On a rule on characters: where its nearest mark puts it (the entry's, else its panel's, its part's, its groups'). */
  stands?: CharacterPlace;
  entries: ChapterEntry[];
  /** The rule's actions (ruleActions.ts), the panel's own and then its entries', in the pack's order; left out with none. */
  actions?: RuleAction[];
}

/** One pack's rules of one mark; its sections' titles are its contents. */
export interface ChapterPack {
  packId: string;
  name: string;
  /** The setting itself, which comes first. */
  setting: boolean;
  sections: ChapterSection[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** A GM reference panel as the pack carries it: its key, its data, and the rules set it sits on ('' at the top level). */
export interface Panel {
  key: string;
  data: Record<string, unknown>;
  /** A top-level panel (its own entry), not one in a rules set's `gmReference`. */
  top?: boolean;
  /** An option switches it off, or the rules set it sits on. */
  off?: true;
}

/** An entry with the marks the campaign's options leave on it (stack.ts, ResolvedEntry). */
type MarkedEntry = ListEntry & { optionOff?: string; offLabel?: string };

/** Whether an entry is in the campaign: 'off' while an option switches it off, 'out' when its part, its pick list or its pack no longer has it. */
export const inCampaign = ({ optionOff, offLabel }: MarkedEntry): 'on' | 'off' | 'out' => (!optionOff ? 'on' : offLabel && optionOff !== REMOVED_OFF ? 'off' : 'out');

/**
 * Whether the GM sees "Only you" on a panel: the database keeps it from players. In a rules set that is any mark but
 * none or false (`panelOpenToPlayers`); at the top level a list hides only the fields it names (the import lists
 * `provenance` there), so the panel is open and only a mark that is no list closes it (delta review of PR 1053, 3). A list
 * that names `entries` keeps all its words from players, so that panel is closed too (second delta review, nit 4).
 */
export const panelClosed = (panel: Panel) =>
  !panelOpenToPlayers(panel.data) &&
  !(panel.top && Array.isArray(panel.data.gmOnly) && !panel.data.gmOnly.includes('entries'));

/**
 * Every panel of a pack in its order: each rules set's `gmReference`, then the top-level panels (as the GM reference reads
 * them). A rules set an option switches off gives none (#1971), but for the rules on characters: there a switched-off
 * rule is read, marked `off` (#1840). A panel is known by its id, else by its title; by its place only where
 * another before it has the same title.
 */
export function panelsOf(entries: readonly MarkedEntry[], mark: RulesFor): Panel[] {
  const character = mark === 'character';
  const off = (entry: MarkedEntry) => (character && inCampaign(entry) === 'off' ? { off: true as const } : {});
  const onRules = entries
    .filter((e) => e.kind === 'rulesSet' && (!e.optionOff || (character && inCampaign(e) === 'off')))
    .flatMap((rules) =>
      (Array.isArray(rules.data.gmReference) ? rules.data.gmReference.filter(isRecord) : []).map((data, i, all) => {
        const title = words(data.title);
        const known = words(data.id) || (all.findIndex((other) => words(other.title) === title) === i && title) || i;
        return { key: `${rules.packEntryId}:${known}`, data, ...off(rules) };
      }),
    );
  const top = entries.filter((e) => e.kind === 'gmReferencePanel' && !(character && inCampaign(e) === 'out')).map((e) => ({ key: e.packEntryId, data: e.data, top: true, ...off(e) }));
  return [...onRules, ...top];
}

export const panelEntries = (panel: Panel): Record<string, unknown>[] => (Array.isArray(panel.data.entries) ? panel.data.entries.filter(isRecord) : []);

/** The words of one entry, or null where nothing in it can be read. */
export function entryOf(key: string, heading: string | null, raw: unknown, source: unknown, table?: unknown): ChapterEntry | null {
  const { value } = readRuleText(raw);
  if (value === null || (typeof value === 'string' && value.trim() === '')) return null;
  const tableId = words(table);
  const draws = (blocks: readonly RuleBlock[]): boolean => blocks.some((b) => (b.kind === 'tableRef' ? b.tableId === tableId : b.kind === 'box' && draws(b.blocks)));
  const beside = tableId !== '' && (typeof value === 'string' || !draws(value.blocks));
  return { key, heading, text: value, ...(beside ? { tableId } : {}), source: words(source) };
}

/** A panel's words, its entries in order; one with nothing to read is left out. */
const panelWords = (panel: Panel): ChapterEntry[] =>
  panelEntries(panel).flatMap((e, i) => entryOf(`${panel.key}:${i}`, words(e.heading) || null, e.text, e.source, e.tableId) ?? []);

/**
 * One pack's panel of this id, as a section (what a link to a rule names, #2373): a rules set's `gmReference` before a
 * panel of its own, one in force before one an option switches off (`off`). Null when `entries`, the pack's own as the
 * campaign plays them, hold none with words to read, or only one the campaign does not have.
 */
export function panelNamed(entries: readonly MarkedEntry[], id: string): ChapterSection | null {
  const read = panelsOf(entries, 'character').flatMap((panel): ChapterSection[] => {
    if ((panel.top ? panel.key : words(panel.data.id)) !== id) return [];
    const said = panelWords(panel);
    const title = words(panel.data.title) || words(panel.data.name);
    return said.length > 0 && title ? [{ key: panel.key, title, chapter: null, gmOnly: panelClosed(panel), ...(panel.off ? { off: true } : {}), entries: said }] : [];
  });
  return read.find((s) => !s.off) ?? read[0] ?? null;
}

/** The actions these pieces of a pack carry, as a section holds them. */
function actionsOf(...pieces: readonly Record<string, unknown>[]): Pick<ChapterSection, 'actions'> {
  const actions = pieces.flatMap((piece) => readRuleActions(piece.actions).actions);
  return actions.length > 0 ? { actions } : {};
}

/** What B1's stand-in reads as marked in a pack with no mark: the names "Equipment" and "Encumbrance". */
const STAND_IN = new Set(['equipment', 'encumbrance']);

/**
 * Where the nearest of these pieces marked for characters stands, looking out from the first; then the last one's group
 * and the heading over it. Null when none is marked with a chapter.
 */
export function placeOfMark(pieces: readonly (object | undefined)[], groups: readonly SupplementGroup[]): CharacterPlace | null {
  const last = pieces.at(-1) as { group?: string } | undefined;
  const group = last?.group ? groupNamed(groups, last.group) : undefined;
  const heading = group?.parentId ? groupNamed(groups, group.parentId) : undefined;
  for (const piece of [...pieces, group, heading]) {
    const { mark } = readRulesMark((piece ?? {}) as Record<string, unknown>);
    if (mark.rulesFor === 'character' && mark.chapter) return { chapter: mark.chapter, ...(mark.place ? { place: mark.place } : {}) };
  }
  return null;
}

/** One pack's sections of one mark. */
function packSections(sources: readonly RuleSource[], source: RuleSource, entries: readonly ListEntry[], mark: RulesFor): ChapterSection[] {
  const marks = (data: unknown) => isRuleFor(data, mark);
  const supplement = source.supplement;
  const parts = supplement?.parts ?? [];
  const groups = supplement?.groups ?? [];
  const panels = panelsOf(entries, mark);
  const marked = [...groups, ...parts, ...panels.map((p) => p.data), ...panels.flatMap(panelEntries)].some(marks);
  const standsIn = mark === 'gear' && !marked;
  const chosen = (data: unknown, name: string) => marks(data) || (standsIn && STAND_IN.has(name.trim().toLowerCase()));
  const partNamed = (id: string) => parts.find((p) => p.id === id);
  const namedGroup = (id: string) => groups.find((g) => g.id === id);
  // The heading over the part's own group (two levels at most), else the part itself.
  const chapterOf = (partId: string): string | null => {
    const part = partNamed(partId);
    const group = part?.group ? namedGroup(part.group) : undefined;
    return (group?.parentId ? namedGroup(group.parentId) : group)?.name ?? part?.name ?? null;
  };
  const groupChosen = (id: string | undefined): boolean => {
    const group = id ? namedGroup(id) : undefined;
    return !!group && (chosen(group, group.name) || groupChosen(group.parentId));
  };
  const partChosen = (part: SupplementPart | undefined) => !!part && (chosen(part, part.name) || groupChosen(part.group));
  // A toolkit part only while the campaign allows it; an adventure's part never (its rules are its adventure's).
  const allowed = allowedParts({ kind: source.kind, optionChoices: source.choices, parts });
  const partOpen = (id: string) => {
    const part = partNamed(id);
    return !part || part.kind === 'rules' || (part.kind === 'toolkit' && allowed.includes(part.id));
  };

  // Where a rule on characters stands: its nearest mark that names a chapter, looking out from the words to the heading.
  const stands = (partId: string, ...own: readonly Record<string, unknown>[]): Pick<ChapterSection, 'stands'> => {
    if (mark !== 'character') return {};
    const place = placeOfMark([...own, partNamed(partId)], groups);
    return place ? { stands: place } : {};
  };

  const sections: ChapterSection[] = [];
  const used = new Set<string>();
  const panelSection = (panel: Panel) => {
    if (used.has(panel.key) || !partOpen(words(panel.data.part))) return;
    used.add(panel.key);
    const list = panelWords(panel);
    if (list.length > 0) sections.push({ key: panel.key, title: words(panel.data.title) || words(panel.data.name), chapter: chapterOf(words(panel.data.part)), gmOnly: panelClosed(panel), ...(panel.off ? { off: true } : {}), ...stands(words(panel.data.part), panel.data), entries: list, ...actionsOf(panel.data, ...panelEntries(panel)) });
  };

  // The chapter tree's order first: a chosen chapter or part brings its panels, and its optional rules' notes.
  const tree = supplement && parts.length > 0 ? settingChapters(sources, source.packId) : null;
  const optionPart = (ruleId: string) => words(entryByRef(entries, 'option', ruleId)?.data.part);
  const walk = (row: SettingRow, chapterOn: boolean): void => {
    if (row.kind === 'fold') {
      const foldOn = chapterOn || groupChosen(row.key) || partChosen(partNamed(row.key));
      row.rows.forEach((r) => walk(r, foldOn));
      return;
    }
    if (row.kind === 'core' || row.kind === 'toolkit') {
      if (row.kind === 'toolkit' && !row.on) return;
      if (chapterOn || partChosen(row.part)) panels.filter((p) => words(p.data.part) === row.part.id).forEach(panelSection);
      return;
    }
    if (row.kind === 'pick') return;
    const { rule } = row;
    const standIn = standsIn && rule.ruleKey.trim().toLowerCase() === 'encumbrance';
    if (!(chapterOn || standIn || partChosen(partNamed(optionPart(rule.id))) || chosen(null, rule.name))) return;
    const key = `option:${rule.id}`;
    const said = entryOf(key, null, rule.notes, rule.source);
    if (said && !used.has(key)) {
      used.add(key);
      sections.push({ key, title: rule.name, chapter: chapterOf(optionPart(rule.id)), gmOnly: false, ...(row.kind === 'rule' && !row.on ? { off: true } : {}), ...stands(optionPart(rule.id)), entries: [said] });
    }
  };
  for (const chapter of tree?.chapters ?? []) {
    const group = chapter.key.startsWith('category:') ? undefined : namedGroup(chapter.key);
    const chapterOn = group ? groupChosen(group.id) : chosen(null, chapter.name);
    chapter.rows.forEach((row) => walk(row, chapterOn));
  }
  tree?.loose.forEach((row) => walk(row, false));

  // Then, in the pack's order, what is chosen on its own: a panel, or one entry of a panel as a heading of its own.
  for (const panel of panels) {
    if (used.has(panel.key) || !partOpen(words(panel.data.part))) continue;
    if (chosen(panel.data, words(panel.data.title)) || partChosen(partNamed(words(panel.data.part)))) {
      panelSection(panel);
      continue;
    }
    panelEntries(panel).forEach((e, i) => {
      const heading = words(e.heading);
      const said = chosen(e, heading) ? entryOf(`${panel.key}:${i}`, null, e.text, e.source, e.tableId) : null;
      if (!said || !heading) return;
      // Known by its heading, as a panel by its title; a second one of the same words is told apart.
      let key = `${panel.key}:${heading}`;
      while (used.has(key)) key += '+';
      used.add(key);
      sections.push({ key, title: heading, chapter: chapterOf(words(panel.data.part)), gmOnly: panelClosed(panel), ...(panel.off ? { off: true } : {}), ...stands(words(panel.data.part), e, panel.data), entries: [said], ...actionsOf(e) });
    });
  }
  return sections;
}

/**
 * The book's ways to run from an encounter (07 `pursuit.parts`; #1943, #1679), one section: each part's words under its
 * heading, then its chance table (`tableId`; an id that names no table draws nothing). No field of the parts says that
 * players may read them, so a player's reader leaves the section out. That is no secret kept: a player's device gets the
 * rules set whole, its pursuit too.
 */
function pursuitSection(entries: readonly ListEntry[]): ChapterSection[] {
  return entries.flatMap((rules) => {
    const pursuit = rules.kind === 'rulesSet' && isRecord(rules.data.pursuit) ? rules.data.pursuit : null;
    const parts = pursuit && Array.isArray(pursuit.parts) ? pursuit.parts.filter(isRecord) : [];
    const key = `${rules.packEntryId}:pursuit`;
    const said = parts.flatMap((part, i) => entryOf(`${key}:${i}`, words(part.heading) || null, part.text, pursuit?.source, part.tableId) ?? []);
    return said.length > 0 ? [{ key, title: 'Pursuit', chapter: null, gmOnly: false, leftOut: true, entries: said }] : [];
  });
}

type EntriesOf = (packId: string) => readonly ListEntry[];

/** Every attached pack's rules of one mark, the setting's first, then the others in the order given; a pack with none is left out. */
function chapterOfMark(sources: readonly RuleSource[], mark: RulesFor, entriesOf: EntriesOf = (packId) => sources.find((s) => s.packId === packId)?.supplement?.entries ?? []): ChapterPack[] {
  const ordered = [...sources.filter((s) => isSetting(s)), ...sources.filter((s) => !isSetting(s))];
  return ordered.flatMap((source): ChapterPack[] => {
    const entries = entriesOf(source.packId);
    const sections = [...packSections(sources, source, entries, mark), ...(mark === 'adventuring' ? pursuitSection(entries) : [])];
    return sections.length > 0 ? [{ packId: source.packId, name: source.name, setting: isSetting(source), sections }] : [];
  });
}

/**
 * The equipment chapter (85-G1), each pack's under its own name. `sources` are the campaign's, as settingChapters takes
 * them; `entriesOf` gives a pack's own entries (a pack with parts carries them; one without, from the library).
 */
export const equipmentChapter = (sources: readonly RuleSource[], entriesOf?: EntriesOf): ChapterPack[] => chapterOfMark(sources, 'gear', entriesOf);

/** The adventuring chapter (97-P12, 97-G69), read as the equipment chapter is; the pack's rules on a pursuit stand last (`pursuitSection`). */
export const adventuringChapter = (sources: readonly RuleSource[], entriesOf?: EntriesOf): ChapterPack[] => chapterOfMark(sources, 'adventuring', entriesOf);

/** The rules on characters (PLT6), read as the equipment chapter is. */
export const characterRules = (sources: readonly RuleSource[], entriesOf?: EntriesOf): ChapterPack[] => chapterOfMark(sources, 'character', entriesOf);

/** One item of a list: its pack, and its value in each of its type's columns ('' where it has none). */
export interface ListRow {
  key: string;
  packId: string;
  /** The pack's short name ("Setting", "Zine"). */
  pack: string;
  name: string;
  entry: PackEntry & { packId: string };
  cells: Record<string, string>;
}

/** One type's table (85-G2). */
export interface ListType {
  /** The category's id ('' for items with none). */
  id: string;
  name: string;
  /** Its columns after the item's name: Cost (Value for treasure) and Weight, the kind's figures, Qualities, the pack's own. */
  columns: string[];
  rows: ListRow[];
}

/** The kind's own lines that are its name or its type, which the table already says. */
const SAID_ALREADY = new Set(['Weapon', 'Gear', 'Treasure']);
/** The figures' columns, in their order. */
const FIGURES = ['Cost', 'Value', 'Weight'];

/**
 * The equipment lists (85-G2): `packs` top of the stack first (the campaign's order, as the GM reference takes them),
 * `entries` every item and rules set of theirs in play. A type with no item is left out. `acStyle`: the campaign's
 * choice of armour class style.
 */
export function equipmentLists(packs: readonly { packId: string; shortName: string; kind?: PackKind }[], entries: readonly (PackEntry & { packId: string })[], acStyle: string | null = null): ListType[] {
  const rulesSets = rulesSetsLowestFirst(packs, entries);
  const packName = new Map(packs.map((p) => [p.packId, p.shortName]));
  const items = entries.filter((e) => e.kind === 'item' && packName.has(e.packId));
  return byItemCategory(items, itemCategoriesOf(packs, entries)).map((type) => {
    const read = type.items.map((entry) => {
      const fields = itemFields(entry, { rulesSets, acStyle });
      const hidden = hiddenFields(entry.data);
      const own = ownFigures(entry.data, hidden);
      const apart = new Set([...own, ...ownPowers(entry.data, hidden)].map((l) => l.label));
      const kind = fields.lines.filter((l) => !SAID_ALREADY.has(l.label) && !apart.has(l.label));
      const qualities = [...qualitiesOf(entry.data), ...ownQualitiesOf(entry.data).filter((q) => !q.words).map((q) => q.name)];
      return { entry, figures: fields.figures, kind, qualities: qualities.length > 0 ? [{ label: 'Qualities', value: qualities.join(', ') }] : [], own };
    });
    // Figures first (Cost or Value, then Weight), then the kind's own in the order they first come, Qualities, the pack's own.
    const labels = (pick: (row: (typeof read)[number]) => readonly { label: string }[]) => [...new Set(read.flatMap((row) => pick(row).map((l) => l.label)))];
    const figures = labels((r) => r.figures);
    const columns = [...new Set([...FIGURES.filter((f) => figures.includes(f)), ...labels((r) => r.kind), ...labels((r) => r.qualities), ...labels((r) => r.own)])];
    return {
      id: type.id,
      name: type.name,
      columns,
      rows: read.map(({ entry, figures: f, kind, qualities, own }) => ({
        key: `${entry.packId}:${entry.packEntryId}`,
        packId: entry.packId,
        pack: packName.get(entry.packId) ?? '',
        name: entry.name,
        entry,
        cells: Object.fromEntries(columns.map((c) => [c, [...f, ...kind, ...qualities, ...own].find((l) => l.label === c)?.value ?? ''])),
      })),
    };
  });
}
