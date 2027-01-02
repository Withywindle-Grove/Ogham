// An entry of the setting rules in plain words, for the read-only browser (docs/05-features.md, Setting rules).
// Packs vary a lot between systems, so this reads whatever an entry holds: known keys get plain labels, ids
// become the names of the entries they point to, and anything else shows as "Label: value". Formulas stay as
// text; working them out is the formula evaluator's job.
import { amountText } from '../inventory/coinWords.ts';
import { tidiedCategory } from './categoryWord.ts';
import { percent } from './percent.ts';
import { packAndPage, sourceWords, titledSource, type SourceTitles } from './sourceTitles.ts';
import { workOut } from './formula.ts';
import type { PackEntry } from './packFile.ts';
import { isRuleTextBlocks, readRuleText, ruleTextWords, type RuleTextBlocks } from './ruleText.ts';
import { isSituational, pursuitWithoutParts, situationalWords } from './situational.ts';
import { availabilityEntryLines } from '../requests/shopStock.ts';

export interface Line {
  label: string;
  value?: string;
  /** Nested parts (abilities, rows of a table, levels…). */
  lines?: Line[];
  /**
   * Rule text in blocks on this line, to set out block by block where the line is drawn (pp-9): an entry's `notes` (a
   * spell's) and a row's `note` (a class ability's, tfb-5), after `rest` (the row's other words, '' for none). Any
   * other text in blocks is its plain words alone (pf-18a). `value` still holds every word, for a reader of words.
   */
  text?: { rest: string; blocks: RuleTextBlocks };
}

export interface Described {
  /** The entry's own description and notes, as paragraphs. */
  notes: string[];
  lines: Line[];
}

const LABELS: Record<string, string> = {
  appearsAs: 'Appearance',
  hitDie: 'Hit die',
  xpTableId: 'XP table',
  xp: 'XP',
  primeXp: 'Prime XP',
  maxLevel: 'Highest level',
  weightCoin: 'Weight (coins)',
  fixedWeightCoin: 'Fixed weight (coins)',
  weightEmpty: 'Weight empty',
  weightFull: 'Weight full',
  carryBonus: 'Raises the carry limit by',
  capacityCoin: 'Holds (coins)',
  capacitySlots: 'Holds (slots)',
  stack: 'Per slot',
  hp: 'Hit points',
  hpAverage: 'Average hit points',
  hpVaries: 'Hit dice vary',
  abilityMods: 'Ability changes',
  armourAllowed: 'Armour allowed',
  weaponsAllowed: 'Weapons allowed',
  defaultRounds: 'Rounds by default',
  reversedName: 'Reversed',
  hitDice: 'Hit dice',
  spellSlots: 'Spell slots',
  qty: 'Quantity',
  costGp: 'Cost (gp)',
  gmOnly: 'Hidden from players',
  ac: 'AC',
  aac: 'Ascending AC',
  armourType: 'Armour type',
};

/**
 * The app's own bookkeeping on an entry (sn-1b: `pinnedFrom` names the pack an entry was copied from; links, an image,
 * how a block is turned; an entry's `tags` and a variant's `baseId`, of-7): read by code, never a row a reader sees
 * (test feedback 2026-11-19, A4; ruled 2026-11-20, of-7). One list, shared with the stat block (statBlockLayout.ts),
 * which hides these and the block-only keys it draws elsewhere. `truthPiece` is an item line's pointer to the piece
 * that tells its truth (B15, p2p-29): the item shows the truth, never the pointer. An entry's `part` (the article it came
 * from) and `replaces` (the ids it had before) are ids too, never a row (fxl-5, 2026-12-05; lb-10: no screen shows an id).
 * `imageAlt` and `imageTitle` are a named picture's words, which the import keeps for `pictureOf` (PF6, packArt.ts), and
 * `bookPictures` those of a place's text (#2046). `innList` says which of an inn's lists an item is on (#2242).
 * `startsUnidentified` decides how a thing arrives, and is no row (#2359).
 */
export const BOOKKEEPING_KEYS: readonly string[] = ['pinnedFrom', 'convertedFrom', 'sameAs', 'imageId', 'imageAlt', 'imageTitle', 'bookPictures', 'turnAs', 'tags', 'baseId', 'truthPiece', 'part', 'replaces', 'innList', 'startsUnidentified'];

/** The app's own words for an item's slot (fxl-5): a stored word outside these four reads with a capital first letter. */
const SLOT_WORDS: Record<string, string> = { armour: 'Armour', shield: 'Shield', hand: 'Hand', worn: 'Worn' };
const slotWord = (slot: string) => SLOT_WORDS[slot] ?? `${slot.charAt(0).toUpperCase()}${slot.slice(1)}`;

/**
 * A stat block's behaviour fields (07, Encounters and fights): read by the fight's foe card, never a row of the block's
 * details (of-7, 2026-11-20). Only on a stat block: another kind's `tables` (a kindred's creation tables) still shows.
 */
export const STAT_BLOCK_BEHAVIOUR_KEYS: readonly string[] = ['profile', 'nudges', 'triggers', 'actionMenu', 'tables'];

/** The spread fields of a class, a kindred (fx2-19, fx2-23; FX2-10, B12), a patron and a trait-list entry (#1830): the entry's pages, never a row. */
export const SPREAD_KEYS: readonly string[] = ['spread', 'afterLevel'];

/** An entry's or a row's data without its `bonuses` and `attacks` and those of its abilities (07 Bonuses, #2597; attacks of the body, #2601): the ability's own words say them. */
function withoutBonuses(row: Record<string, unknown>): Record<string, unknown> {
  const own = (part: Record<string, unknown>) => Object.fromEntries(Object.entries(part).filter(([key]) => key !== 'bonuses' && key !== 'attacks'));
  return { ...own(row), ...(Array.isArray(row.abilities) ? { abilities: row.abilities.map((a: unknown) => (isRecord(a) ? own(a) : a)) } : {}) };
}

/** An entry's data without its spread, and a trait list's without its entries' (FX2-10, B12; #1830). */
function withoutSpread(kind: string, data: Record<string, unknown>): Record<string, unknown> {
  const rest = (row: Record<string, unknown>) => Object.fromEntries(Object.entries(row).filter(([key]) => !SPREAD_KEYS.includes(key)));
  if (kind === 'class' || kind === 'race') return withoutBonuses(rest(data));
  if (kind === 'patron') return rest(data);
  // A layout's printed sheet (PRS2 of spec print-sheets) is places on a page, not words to read.
  if (kind === 'fieldTemplate') return Object.fromEntries(Object.entries(data).filter(([key]) => key !== 'printed'));
  if (kind === 'traitList' && Array.isArray(data.entries)) return { ...data, entries: data.entries.map((e: unknown) => (isRecord(e) ? withoutBonuses(rest(e)) : e)) };
  return data;
}

// `source` shows at the foot of the popup instead (sourceLine).
const SKIP = new Set(['id', 'name', 'notes', 'description', 'source', ...BOOKKEEPING_KEYS]);
/** Keys whose value is the line itself, not "label value", inside a row. */
const PLAIN = new Set(['notes', 'note', 'result', 'effect', 'amount']);
const MAX_DEPTH = 3;

/** "weightCoin" → "Weight coin"; ids ("…Id", "…Ids") lose the suffix. Labels the pack wrote ("AC") stay as they are. */
export function labelOf(key: string): string {
  if (LABELS[key]) return LABELS[key];
  if (!/^[a-z][A-Za-z0-9]*$/.test(key)) return key;
  const bare = key.replace(/Ids?$/, '') || key;
  const words = bare.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const isEmpty = (value: unknown) =>
  value === null ||
  value === undefined ||
  value === '' ||
  (Array.isArray(value) && value.length === 0) ||
  (isRecord(value) && Object.keys(value).length === 0) ||
  // Rule text in blocks with nothing to read (no blocks): no line, not a blank one.
  (isRuleTextBlocks(value) && readRuleText(value).value === null);
/** A value that is rule text in blocks with something to read (pf-18), as read; null for anything else. */
const blocksOf = (value: unknown): RuleTextBlocks | null => {
  if (!isRuleTextBlocks(value)) return null;
  const read = readRuleText(value).value;
  return read !== null && typeof read !== 'string' ? read : null;
};
const plural = (unit: string, amount: unknown) => (amount === 1 ? unit : unit.endsWith('s') ? unit : `${unit}s`);

/** What the describing needs: other entries' names, and the level formulas are worked out at (if any). */
interface Ctx {
  nameOf: (id: string) => string | undefined;
  level?: number;
  /** The skills' names by id, for an entry that may have `skillTargets` (#2101, #2662); null on any other kind. */
  skillName: ((id: string) => string | undefined) | null;
  /** An item's own Slot and Category words (fxl-5); null on any other kind of entry, whose words stay as stored. */
  item: { categoryWord: (category: string) => string } | null;
}

/** One value as a short piece of text, or null when it needs lines of its own. */
function inline(value: unknown, ctx: Ctx): string | null {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return ctx.nameOf(value) ?? value;
  if (Array.isArray(value)) {
    if (value.every((v) => !isRecord(v) && !Array.isArray(v))) return value.map((v) => inline(v, ctx)).join(', ');
    return null;
  }
  // Rule text set out in blocks (pf-18a): its plain words, a paragraph to a line, never its raw parts.
  if (isRuleTextBlocks(value)) return ruleTextWords(readRuleText(value).value);
  if (isRecord(value)) {
    const unit = typeof value.unit === 'string' ? value.unit : '';
    if ('formula' in value) {
      const formula = `${String(value.formula)}${unit ? ` ${plural(unit, 2)}` : ''}`;
      const worked = ctx.level === undefined ? null : workOut(String(value.formula), ctx.level);
      if (!worked) return formula;
      const amount = /^-?\d+$/.test(worked.text) ? Number(worked.text) : 2;
      return `${formula} → ${worked.text}${unit ? ` ${plural(unit, amount)}` : ''}${worked.roundedDown ? ' (rounded down)' : ''}`;
    }
    if ('roll' in value) return `${String(value.roll)}${unit ? ` ${plural(unit, 2)}` : ''} (rolled by the GM)`;
    if ('value' in value && unit) return `${String(value.value)} ${plural(unit, value.value)}`;
  }
  return null;
}

/** A row in a list of rows: its label (name, level, range or chance) and the rest. */
function rowLabel(row: Record<string, unknown>, index: number): [string, string[]] {
  if (typeof row.name === 'string') return [row.name, ['name']];
  if (typeof row.level === 'number') return [`Level ${row.level}`, ['level']];
  if (typeof row.min === 'number' && typeof row.max === 'number') return [row.min === row.max ? String(row.min) : `${row.min}–${row.max}`, ['min', 'max']];
  if (typeof row.chance === 'number') return [percent(row.chance), ['chance']];
  for (const key of ['label', 'key', 'letter']) if (typeof row[key] === 'string') return [row[key] as string, [key]];
  return [String(index + 1), []];
}

function linesOf(record: Record<string, unknown>, ctx: Ctx, depth: number, hidden: Set<string>, gm: boolean): Line[] {
  const lines: Line[] = [];
  for (const [key, value] of Object.entries(record)) {
    if (isEmpty(value) || hidden.has(key)) continue;
    if (depth === 0 && SKIP.has(key)) continue;
    // An item's slot and category in words (fxl-5; page 67, frames 67-7 B and C): the app's slot word, the setting's
    // word for the category. Read before any id is looked up, so a stored "weapon" never reads as an entry's name.
    if (depth === 0 && ctx.item && typeof value === 'string' && (key === 'slot' || key === 'category')) {
      lines.push({ label: labelOf(key), value: key === 'slot' ? slotWord(value) : ctx.item.categoryWord(value) });
      continue;
    }
    // A kindred's, a class's or a trait's better chances are keyed by skill id, and a skill is a rules set's row, not an entry (#2101): its name
    // is written here, and no entry's name is looked up, so a spell with the same id never gives it.
    if (ctx.skillName && key === 'skillTargets' && isRecord(value)) {
      const named = Object.fromEntries(Object.entries(value).map(([id, target]) => [ctx.skillName?.(id) ?? id, target]));
      lines.push(lineOf(labelOf(key), named, { ...ctx, nameOf: () => undefined }, depth, hidden, gm));
      continue;
    }
    // A thing's one property reads beside "Properties", without its own name; two or more keep theirs, to tell them apart (#2359).
    if (depth === 0 && ctx.item && key === 'properties' && Array.isArray(value) && value.length === 1) {
      const all = lineOf(labelOf(key), value, ctx, depth, hidden, gm);
      const only = all.lines?.[0];
      // One with a name and no words of its own is its name.
      lines.push(!only ? all : only.value || only.lines ? { ...only, label: all.label } : { label: all.label, value: only.label });
      continue;
    }
    if (key === 'gmOnly') {
      if (gm && Array.isArray(value)) lines.push({ label: labelOf(key), value: value.map((k) => labelOf(String(k))).join(', ') });
      continue;
    }
    // An item's availability (TC11; tn-5, tn-6; page 19 TW8b, ap-13): its "Rarity" and "Sold in" lines, never the chance
    // (the chance is the GM's stock table's, never the entry's).
    if (depth === 0 && key === 'availability' && isRecord(value)) {
      lines.push(...availabilityEntryLines(value));
      continue;
    }
    // Free-form fields ("AC", "Move"…) keep the labels the pack gave them, at the same level as the rest.
    if (key === 'fields' && isRecord(value)) {
      for (const [label, field] of Object.entries(value)) {
        if (isEmpty(field) || hidden.has(label)) continue;
        // A figure that depends on the situation (a stat block's, a variant's) reads "7, 10 in its lair" (A-D6).
        const situational = isSituational(field) ? situationalWords(field) : null;
        lines.push(situational !== null ? { label, value: situational } : lineOf(label, field, ctx, depth, hidden, gm));
      }
      continue;
    }
    lines.push(lineOf(labelOf(key), value, ctx, depth, hidden, gm));
  }
  return lines;
}

function lineOf(label: string, value: unknown, ctx: Ctx, depth: number, hidden: Set<string>, gm: boolean): Line {
  if (label === LABELS.costGp && typeof value === 'number') return { label, value: amountText(value) };
  const text = inline(value, ctx);
  if (text !== null) return { label, value: text };
  if (depth >= MAX_DEPTH) return { label, value: JSON.stringify(value) };
  if (Array.isArray(value)) {
    return {
      label,
      lines: value.map((item, index) => {
        if (!isRecord(item)) return { label: String(index + 1), value: inline(item, ctx) ?? JSON.stringify(item) };
        const [rowName, used] = rowLabel(item, index);
        return rowOf(rowName, item, used, ctx, depth + 1, hidden, gm);
      }),
    };
  }
  if (isRecord(value)) {
    // Money: { gp: 1 } reads "1 gp", { gp: 12500 } "12,500 gp" (#571).
    if (label === 'Value' && Object.values(value).every((v) => typeof v === 'number')) {
      return { label, value: Object.entries(value).map(([k, v]) => `${amountText(v as number)} ${k}`).join(', ') };
    }
    // Keys that are ids of other entries ({ "lantern-warden": 1 }) show as those entries' names.
    const renamed = Object.fromEntries(Object.entries(value).map(([k, v]) => [ctx.nameOf(k) ?? k, v]));
    // A few short parts read as one line, not a heading with nothing beside it (ruled 2026-10-24):
    // "Armour: AC 7, AAC 12, Class light".
    const parts = Object.entries(renamed).filter(([key, part]) => !isEmpty(part) && !hidden.has(key));
    const texts = parts.map(([key, part]) => [key, inline(part, ctx)] as const);
    if (parts.length > 0 && parts.length <= 4 && texts.every(([, text]) => text !== null)) {
      return { label, value: texts.map(([key, text]) => `${labelOf(key)} ${text}`).join(', ') };
    }
    return { label, lines: linesOf(renamed, ctx, depth + 1, hidden, gm) };
  }
  return { label, value: String(value) };
}

/** A row reads as one line when its other parts are short: "From level 3. Short note." */
function rowOf(label: string, row: Record<string, unknown>, used: string[], ctx: Ctx, depth: number, hidden: Set<string>, gm: boolean): Line {
  const rest = Object.entries(row).filter(([key, value]) => !used.includes(key) && !isEmpty(value));
  const texts = rest.map(([key, value]) => [key, inline(value, ctx)] as const);
  if (texts.every(([, text]) => text !== null)) {
    const words = (parts: typeof texts) => {
      const labelled = parts.filter(([key]) => !PLAIN.has(key)).map(([key, text]) => `${labelOf(key)} ${text}`).join(', ');
      const plain = parts.filter(([key]) => PLAIN.has(key)).map(([, text]) => text).join(' ');
      return [labelled, plain].filter(Boolean).join('. ');
    };
    // An ability's note in blocks (tfb-5) is set out where the row is drawn (pp-9), after the row's other words; any
    // other text in blocks stays its plain words (pf-18a).
    const inBlocks = rest.flatMap(([key, value]) => {
      const blocks = key === 'note' ? blocksOf(value) : null;
      return blocks ? [[key, blocks] as const] : [];
    });
    const value = words(texts) || undefined;
    if (inBlocks.length === 0) return { label, value };
    const others = texts.filter(([key]) => !inBlocks.some(([k]) => k === key));
    return { label, value, text: { rest: words(others), blocks: { blocks: inBlocks.flatMap(([, b]) => b.blocks) } } };
  }
  return { label, lines: linesOf(Object.fromEntries(rest), ctx, depth, hidden, gm) };
}

/**
 * What an entry holds, in plain words. `nameOf` turns another entry's id into its name. Fields the pack marks
 * `gmOnly` are left out unless `gm` (the database sends the whole entry, so this is about not showing them).
 * With a `level`, formulas show their worked value beside them ("2 + level turns → 5 turns"). An item's "Category" reads
 * `categoryWord`'s word for it (the caller's, from the setting's rules sets: `categoryWord.ts`); without one, or where it
 * has none, the stored word tidied ("Magic misc"). A kindred's, a class's or a trait's `skillTargets` read with `skillName`'s name for each skill
 * (the caller's, from the rules sets' `skills`: `skillName.ts`); the id as written where it has none.
 */
export function describeEntry(
  entry: PackEntry,
  nameOf: (id: string) => string | undefined,
  {
    gm = false,
    level,
    categoryWord,
    skillName,
  }: { gm?: boolean; level?: number; categoryWord?: (category: string) => string | undefined; skillName?: (id: string) => string | undefined } = {},
): Described {
  const item = entry.kind === 'item' ? { categoryWord: (category: string) => categoryWord?.(category)?.trim() || tidiedCategory(category) || category } : null;
  const ctx: Ctx = { nameOf, level, item, skillName: ['race', 'class', 'traitList'].includes(entry.kind) ? (skillName ?? null) : null };
  const data = entry.data;
  const hidden = new Set(!gm && Array.isArray(data.gmOnly) ? data.gmOnly.map(String) : []);
  // A rules set's GM reference panels reach a player's device since LR-10 (#1054, G-247), for the equipment chapter;
  // no approved mockup lays them out among a rules set's lines, so a player's list shows none (⚑ to Design).
  if (!gm && entry.kind === 'rulesSet') hidden.add('gmReference');
  const notes = ['description', 'notes'].map((key) => data[key]).filter((value): value is string => typeof value === 'string' && value.trim() !== '');
  const shown =
    entry.kind === 'statBlock'
      ? Object.fromEntries(Object.entries(data).filter(([key]) => !STAT_BLOCK_BEHAVIOUR_KEYS.includes(key)))
      : // A rules set's pursuit parts are read but shown on no screen yet (A-D5, ⚑ A-2).
        entry.kind === 'rulesSet' && isRecord(data.pursuit)
        ? { ...data, pursuit: pursuitWithoutParts(data.pursuit) }
        : withoutSpread(entry.kind, data);
  const lines = linesOf(shown, ctx, 0, hidden, gm);
  // Notes in blocks (pf-18; a spell's, pp-9) are a line set out block by block, its ids never read as names.
  const noteBlocks = blocksOf(data.notes);
  if (noteBlocks) lines.push({ label: 'Notes', value: ruleTextWords(noteBlocks), text: { rest: '', blocks: noteBlocks } });
  // Notes that differ by class ({ "lantern-warden": "…" }) can't be one paragraph; they show as lines.
  else if (isRecord(data.notes) && !isEmpty(data.notes)) lines.push(lineOf('Notes', Object.fromEntries(Object.entries(data.notes).map(([k, v]) => [nameOf(k) ?? k, v])), ctx, 0, hidden, gm));
  return { notes, lines };
}

/** Whether an entry has any formula anywhere in it (the browser offers a level only then). */
export function hasFormula(entry: PackEntry): boolean {
  const search = (value: unknown, depth: number): boolean =>
    depth < 8 &&
    (Array.isArray(value)
      ? value.some((item) => search(item, depth + 1))
      : isRecord(value) && ('formula' in value || Object.values(value).some((item) => search(item, depth + 1))));
  return search(entry.data, 0);
}

/**
 * The page reference at the foot of a rules popup (ruled 2026-10-23): "From your setting: <short name> · <page>",
 * or null when the entry has no source. A source keyed by class shows the character's class, or else all of them.
 * With the pack's sources map (07 meta.sourceTitles, G-212; retest 4 T6) a code reads as its book's title, and the
 * short name isn't repeated before a title.
 */
export function sourceLine(source: unknown, shortName: string, nameOf: (id: string) => string | undefined, classId?: string, titles: SourceTitles = {}): string | null {
  const place = sourcePlace(source, shortName, nameOf, classId, titles);
  return place ? `From your setting: ${place}` : null;
}

/** The source line's book and page alone ("Fen rules, p. 12"), for a page that names its own pack (104-G1). */
export function sourcePlace(source: unknown, shortName: string, nameOf: (id: string) => string | undefined, classId?: string, titles: SourceTitles = {}): string | null {
  let page: string | null = null;
  if (typeof source === 'string' || Array.isArray(source)) page = sourceWords(source) || null;
  else if (isRecord(source)) {
    const own = classId !== undefined ? source[classId] : undefined;
    page =
      typeof own === 'string'
        ? own
        : Object.entries(source)
            .filter(([, value]) => typeof value === 'string' && value.trim())
            .map(([id, value]) => `${nameOf(id) ?? id} ${String(value)}`)
            .join('; ') || null;
  }
  return page ? packAndPage(shortName, titledSource(page, titles), titles) : null;
}
