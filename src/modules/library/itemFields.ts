// An item's fields as words (FX2-8, #749; fx2-6, fx2-7; spec fixes-loop-2, "An item's pop-up"; frames 72-B4, B5, B5b,
// B5c, P2): the one reader the Pack's pop-up (ItemSheet), Add item, the stock table and the weapon skills step (ItemEntry)
// draw from, so the four read alike. The description; the kind's own lines; every quality written out in full; the
// ammunition; Cost (Value for treasure) and Weight; the source. No raw field ("Category", "Slot", "Blurb", "Weapon
// tags"). The rules browser, the GM reference and the place card row read `describeEntry` and are not changed (fxl-5,
// fxl-7). It reads only what it is given: an unidentified line's copy holds its face alone, so nothing hidden is told.
// Pure.
import type { Line } from './describe.ts';
import { categoryWord, tidiedCategory } from './categoryWord.ts';
import { sourceWords } from './sourceTitles.ts';
import { denominationsOf, priceText, priceWords } from '../inventory/coinWords.ts';
import { arrivingMarks, valueFactor, weighed } from '../inventory/thingConditions.ts';
import { acDirection } from '../characters/play.ts';
import type { DamageRule } from '../characters/weaponDamage.ts';
import { isAmmunition } from '../../core/useWords.ts';

export type ItemKind = 'weapon' | 'armour' | 'gear' | 'treasure';

export interface ItemFields {
  kind: ItemKind;
  /** The description (`description`, else `blurb`), then `notes` (B21). */
  paragraphs: string[];
  /** The kind's own lines: Weapon and Damage; Armour and Armour class; Gear and its figures; Treasure. */
  lines: Line[];
  /** Every quality, a labelled line each, written out in full where a rules set names its words (fx2-7). */
  qualities: Line[];
  /** The ammunition and its count ("12 sling stones"), above Cost and Weight (the phone audit's finding 24). */
  ammunition: Line | null;
  /** Cost (Value for treasure) and Weight. */
  figures: Line[];
  /** The pack's page reference as written, '' for none. */
  source: string;
}

export interface ItemFieldsOptions {
  /** The setting's rules sets, lowest in the stack first: the quality words, the category words, the coins, AC's direction. */
  rulesSets?: readonly Record<string, unknown>[];
  /** The campaign's choice of armour class style (`acStyleOf`), read where no rules set states one (#2036). */
  acStyle?: string | null;
  /** The line's category where the data carries none. */
  category?: string;
  /** The category's word as the caller has it (the Pack's `categorySingular`); else the rules sets'. */
  categoryWord?: string;
  /** A rule that sets every weapon's die (of-8): it replaces the weapon's own, and says why. */
  damageRule?: DamageRule | null;
  /** The price as the caller shows it (a shop's); else the item's `value` in the setting's coins. */
  cost?: string;
  /** The weight as the caller shows it (the Pack's, in the campaign's mode); else `weightCoin` and `slots`. */
  weight?: string;
  /** How many times its value the thing is worth, by its modifiers (#2229; `valueFactor`); 1 when left out. */
  timesValue?: number;
  /** The stack the weapon draws, with its count ("12 sling stones"); only where the caller knows it. */
  ammunition?: string | null;
  /** The facts the GM has told of this line (its `revealedFields`): a told bonus shows on a cursed or unidentified one. */
  told?: readonly string[];
  /** Whether the line is still unidentified (its face): its bonus shows only once told. */
  unidentified?: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const words = (value: unknown): string[] => (Array.isArray(value) ? value.map(text).filter(Boolean) : []);
const whole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const capital = (word: string) => (word ? `${word.charAt(0).toUpperCase()}${word.slice(1)}` : '');
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

/** A quality's first word and the figures after it ("Missile (30/60/90)" → "Missile", "30/60/90"); null with no figures. */
function withFigures(quality: string): { word: string; figures: string } | null {
  const found = /^(\S+)\s+(\(?\s*[−+-]?\d.*?)\s*$/.exec(quality);
  if (!found) return null;
  const figures = found[2]!.replace(/^\(\s*(.*?)\s*\)$/, '$1');
  return { word: found[1]!, figures };
}

/** The words the highest rules set gives a quality's name in its `itemQualities`, matched without regard to case (B22). */
function wordsNamed(name: string, rulesSets: readonly Record<string, unknown>[]): string | null {
  const key = name.toLowerCase();
  for (const rules of [...rulesSets].reverse()) {
    const named = (Array.isArray(rules.itemQualities) ? rules.itemQualities : []).filter(isRecord);
    const found = named.find((q) => text(q.name).toLowerCase() === key && text(q.text));
    if (found) return text(found.text);
  }
  return null;
}

/**
 * A quality as a labelled line (fx2-7, B22): its name and its words, from the highest rules set that names it; a
 * quality followed by figures ("Missile (30/60/90)") is matched by its first word and says its figures first; with no
 * words, its name alone.
 */
export function qualityLine(quality: string, rulesSets: readonly Record<string, unknown>[] = []): Line {
  const exact = wordsNamed(quality, rulesSets);
  if (exact) return { label: quality, value: exact };
  const split = withFigures(quality);
  const said = split ? wordsNamed(split.word, rulesSets) : null;
  return split && said ? { label: split.word, value: `${split.figures}. ${said}` } : { label: quality };
}

/** The name of the quality `hands: 2` gives. */
export const TWO_HANDED = 'Two-handed';

/** The qualities a person wrote for a made thing, each with its words (#2229; `ownQualities`). */
export const ownQualitiesOf = (data: Record<string, unknown>): { name: string; words: string }[] =>
  (Array.isArray(data.ownQualities) ? data.ownQualities : []).filter(isRecord).flatMap((q) => (text(q.name) ? [{ name: text(q.name), words: text(q.words) }] : []));

/** The qualities the setting names, for a made thing's form (#2229): each name once, the highest rules set's words, by name. */
export function offeredQualities(rulesSets: readonly Record<string, unknown>[]): { name: string; text: string }[] {
  const found = new Map<string, { name: string; text: string }>();
  for (const rules of [...rulesSets].reverse()) {
    for (const q of (Array.isArray(rules.itemQualities) ? rules.itemQualities : []).filter(isRecord)) {
      const name = text(q.name);
      if (name && !found.has(name.toLowerCase())) found.set(name.toLowerCase(), { name, text: text(q.text) });
    }
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

/**
 * The item's qualities, each once: its own `qualities`, its weapon's and its armour's, its `weaponTags` and "Two-handed"
 * for `hands: 2`; one first word with figures stands for the bare word ("Missile (30/60/90)" and "Missile").
 */
export function qualitiesOf(data: Record<string, unknown>): string[] {
  const weapon = isRecord(data.weapon) ? data.weapon : {};
  const armour = isRecord(data.armour) ? data.armour : {};
  const all = [...words(data.qualities), ...words(weapon.qualities), ...words(armour.qualities), ...words(data.weaponTags), ...(data.hands === 2 ? [TWO_HANDED] : [])];
  const kept: string[] = [];
  const keyOf = (q: string) => (withFigures(q)?.word ?? q).toLowerCase();
  for (const q of all) {
    const at = kept.findIndex((k) => keyOf(k) === keyOf(q));
    const before = kept[at];
    if (before === undefined) kept.push(q);
    else if (withFigures(q) && !withFigures(before)) kept[at] = q;
  }
  return kept;
}

/** Whether an item is treasure: its category a key of a rules set's `treasureWeights`, or marked `treasure: true`. */
function isTreasure(category: string, data: Record<string, unknown>, rulesSets: readonly Record<string, unknown>[]): boolean {
  if (data.treasure === true) return true;
  return category !== '' && rulesSets.some((r) => isRecord(r.encumbrance) && isRecord(r.encumbrance.treasureWeights) && Object.hasOwn(r.encumbrance.treasureWeights, category));
}

function kindOf(category: string, data: Record<string, unknown>, rulesSets: readonly Record<string, unknown>[]): ItemKind {
  if (isTreasure(category, data, rulesSets)) return 'treasure';
  // A weapon block, or a weapon category (an id holding "weapon", as the equip check reads it, pp-5); never ammunition.
  if ((isRecord(data.weapon) || /weapon/i.test(category)) && !isAmmunition(category)) return 'weapon';
  if (isRecord(data.armour) || data.slot === 'armour' || data.slot === 'shield' || text(data.armourType) !== '') return 'armour';
  return 'gear';
}

/** The fields the pack keeps off a player's view of the item (`gmOnly`), as every reader here reads them. */
export const hiddenFields = (data: Record<string, unknown>): Set<string> => new Set(Array.isArray(data.gmOnly) ? data.gmOnly.map(String) : []);

/** The pack's own labelled figures (`fields`, "Burns": "4 turns a refill of oil"), as written: the lists' own columns. */
export function ownFigures(data: Record<string, unknown>, hidden: ReadonlySet<string> = hiddenFields(data)): Line[] {
  const fields = isRecord(data.fields) && !hidden.has('fields') ? data.fields : {};
  return Object.entries(fields).flatMap(([label, value]): Line[] =>
    hidden.has(label) ? [] : typeof value === 'string' && value.trim() ? [{ label, value: value.trim() }] : typeof value === 'number' ? [{ label, value: String(value) }] : [],
  );
}

/** The pack's powers (`properties`), as written. */
export function ownPowers(data: Record<string, unknown>, hidden: ReadonlySet<string> = hiddenFields(data)): Line[] {
  const properties = Array.isArray(data.properties) && !hidden.has('properties') ? data.properties.filter(isRecord) : [];
  return properties.flatMap((p): Line[] => (text(p.name) ? [text(p.note) ? { label: text(p.name), value: text(p.note) } : { label: text(p.name) }] : []));
}

/** The pack's own figures and powers, as written. */
const ownLines = (data: Record<string, unknown>, hidden: ReadonlySet<string>): Line[] => [...ownFigures(data, hidden), ...ownPowers(data, hidden)];

/** The weapon's damage: a rule's every-weapon die and why, else its own, else its first mode's. */
function damageOf(weapon: Record<string, unknown>, rule: DamageRule | null): string {
  if (rule) return `${rule.dice} (${rule.reason})`;
  const own = text(weapon.damage);
  if (own) return own;
  const modes = isRecord(weapon.modes) && Array.isArray(weapon.modes.list) ? weapon.modes.list.filter(isRecord) : [];
  return modes.map((m) => text(m.damage)).find(Boolean) ?? '';
}

/** The armour's class in the direction of the setting or of the campaign's choice (`aac` ascending, `ac` descending, else `base`); a shield's `acBonus` signed. */
function armourClass(armour: Record<string, unknown>, rulesSets: readonly Record<string, unknown>[], acStyle: string | null): string {
  const ascending = acDirection(rulesSets, acStyle) === 'ascending';
  const figure = [ascending ? armour.aac : armour.ac, ascending ? armour.ac : armour.aac, armour.base].find(whole);
  if (figure !== undefined) return String(figure);
  return whole(armour.acBonus) ? signed(armour.acBonus) : '';
}

// A bonus is a fact (K22a): it shows on a cursed or unidentified line only once told.
const magicBonusShown = (data: Record<string, unknown>, { told = [], unidentified = false }: Pick<ItemFieldsOptions, 'told' | 'unidentified'>): boolean =>
  told.includes('bonus') || (!unidentified && data.cursed !== true);

/**
 * A `weapon` or `armour` block's `magicBonus`, signed ("+1", "−1"), as the item's sheet and its detail row both read
 * it (fx3-9): null for none, for 0, or while the item is cursed or unidentified and its bonus not yet told. Pure.
 */
export function magicBonus(data: Record<string, unknown>, block: Record<string, unknown>, shown: Pick<ItemFieldsOptions, 'told' | 'unidentified'> = {}): string | null {
  return magicBonusShown(data, shown) && whole(block.magicBonus) && block.magicBonus !== 0 ? signed(block.magicBonus) : null;
}

/** An armour's one bonus row's label (F-038): what the bonus adds to, so it never reads as a bare "Bonus". */
const ARMOUR_BONUS = 'Armour bonus';

/** The item's fields as the pop-ups read them (the table in the spec's Solution, "An item's pop-up"). */
export function itemFields(item: { name: string; data: Record<string, unknown> }, options: ItemFieldsOptions = {}): ItemFields {
  const { rulesSets = [], acStyle = null, damageRule = null, told = [], unidentified = false } = options;
  const d = item.data;
  const category = text(d.category) || text(options.category);
  const kind = kindOf(category, d, rulesSets);
  const hidden = hiddenFields(d);
  const paragraphs = [text(d.description) || text(d.blurb), text(d.notes)].filter(Boolean);
  const categoryText = options.categoryWord?.trim() || (category ? categoryWord(category, rulesSets) : '');
  const weapon = isRecord(d.weapon) ? d.weapon : null;
  const armour = isRecord(d.armour) ? d.armour : null;
  const bonusShown = magicBonusShown(d, { told, unidentified });
  const bonusOf = (block: Record<string, unknown> | null): Line[] => {
    const value = block ? magicBonus(d, block, { told, unidentified }) : null;
    return value ? [{ label: 'Bonus', value }] : [];
  };

  const lines: Line[] = [];
  if (kind === 'weapon') {
    lines.push({ label: 'Weapon', value: item.name });
    const damage = weapon ? damageOf(weapon, damageRule) : damageRule ? `${damageRule.dice} (${damageRule.reason})` : '';
    if (damage) lines.push({ label: 'Damage', value: damage });
    lines.push(...bonusOf(weapon));
  } else if (kind === 'armour') {
    // "none" says only what the suit carries as (#2448): its word is then the type it is worn as. An unidentified suit
    // keeps its category, as a plain suit shows it: another kind of word would tell that it is magic.
    const own = text(armour?.type);
    const type = (own.toLowerCase() === 'none' ? '' : own) || (text(d.armourType) !== 'chosen' ? text(d.armourType) : '');
    const word = type ? capital(tidiedCategory(type)) : d.slot === 'shield' ? 'Shield' : '';
    if (word) lines.push({ label: 'Armour', value: word });
    const ac = armour ? armourClass(armour, rulesSets, acStyle) : '';
    if (ac) lines.push({ label: 'Armour class', value: ac });
    // One "Armour bonus" row (F-038, ruled 17 Dec: "Fold into the Attack line"; armour keeps one row, named for what it
    // adds to): the block's magic bonus, else the item's own bonus words below.
    lines.push(...bonusOf(armour).map((l) => ({ ...l, label: ARMOUR_BONUS })));
  } else {
    // "Gear: Light"; a category whose word is the kind's own ("Gear: Gear") says nothing, so no line.
    const label = kind === 'treasure' ? 'Treasure' : 'Gear';
    if (categoryText && categoryText.toLowerCase() !== label.toLowerCase()) lines.push({ label, value: categoryText });
  }
  // A bonus in words on the item itself ("+1 to saves"; K22b's bonus fact): once told, or where the copy shows it.
  const ownBonus = typeof d.bonus === 'string' ? d.bonus.trim() : whole(d.bonus) ? signed(d.bonus) : '';
  if (ownBonus && (told.includes('bonus') || (bonusShown && !hidden.has('bonus'))) && !lines.some((l) => l.label === ARMOUR_BONUS)) {
    lines.push({ label: kind === 'armour' ? ARMOUR_BONUS : 'Bonus', value: ownBonus });
  }
  lines.push(...ownLines(d, hidden));

  // A person's own quality says its own words, after the setting's (#2229).
  const qualities = [...qualitiesOf(d).map((q) => qualityLine(q, rulesSets)), ...ownQualitiesOf(d).map((q): Line => (q.words ? { label: q.name, value: q.words } : { label: q.name }))];
  const ammunition = options.ammunition?.trim() ? { label: 'Ammunition', value: options.ammunition.trim() } : null;

  // An entry of the lists brings its modifiers to the line it makes (#2229), so its weight and value count them already.
  const arriving = arrivingMarks(d);
  const timesValue = options.timesValue ?? valueFactor(arriving);
  const worth = (value: unknown) => priceWords(denominationsOf(rulesSets), value, timesValue) || priceText(value, timesValue);
  const price = options.cost ?? worth(d.value);
  const own = weighed({ weightCoin: whole(d.weightCoin) ? d.weightCoin : null, slots: whole(d.slots) ? d.slots : null, conditions: arriving });
  // In the units the item has; a small one made heavier has none, and is said in both.
  const inUnit = (unit: unknown) => whole(unit) || (!whole(d.weightCoin) && !whole(d.slots));
  const ownWeight = [own.weightCoin !== null && inUnit(d.weightCoin) ? plural(own.weightCoin, 'coin', 'coins') : '', own.slots !== null && inUnit(d.slots) ? plural(own.slots, 'slot', 'slots') : ''].filter(Boolean).join(', ');
  const weight = options.weight ?? ownWeight;
  // A made thing's value (MG-2, B2): kept apart from `value` so no total counts it; its sheet says "Value".
  const made = price ? '' : worth(d.madeValue);
  const figures: Line[] = [
    ...(price && !hidden.has('value') ? [{ label: kind === 'treasure' ? 'Value' : 'Cost', value: price }] : []),
    ...(made ? [{ label: 'Value', value: made }] : []),
    ...(weight ? [{ label: 'Weight', value: weight }] : []),
  ];

  return { kind, paragraphs, lines, qualities, ammunition, figures, source: sourceWords(d.source) };
}
