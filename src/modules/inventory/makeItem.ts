// The make form's readers (spec pack-tab-make-give-reveal, The readers: the make form's fields and Copy from; seam A;
// ticket MG-2 #1032; page 85, 85-D1, approved 2026-12-10 and redrawn 17 Dec). What each type asks, the setting's
// category for it, the form's check (a name; whole numbers, hard rule 8) and the one-off it makes, Copy from an item of
// the lists, and a made line's values back in the form (the GM's Edit, MG-3). Pure; the screens hold their own words:
// the custom item's form (CustomItem.tsx, #1884) and the GM's Edit (MakeItemSheet.tsx).
//   A made thing's value rides its item data as `madeValue`, never `value` (B2): `value` is the price the shop, the
// stock table and treasure's XP read, and a made thing's counts in no total until the money loop.
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { plainLinks } from '../library/linkMarks.ts';
import { priceWords, readCost, type Denomination } from './coinWords.ts';
import type { ApproveEdits, ItemCopy } from './inventory.ts';

/** The make form's types (85-D1, as a J2 group): the screen gives each its icon. */
export type MakeType = 'gear' | 'weapon' | 'armour' | 'container' | 'treasure' | 'other';
export const MAKE_TYPES: readonly { id: MakeType; name: string }[] = [
  { id: 'gear', name: 'Gear' },
  { id: 'weapon', name: 'Weapon' },
  { id: 'armour', name: 'Armour' },
  { id: 'container', name: 'Container' },
  { id: 'treasure', name: 'Treasure' },
  { id: 'other', name: 'Other' },
];

/** A type's own field: a weapon's damage, armour's armour class, a container's room. */
export type MakeAsk = 'damage' | 'armourClass' | 'holds';

/** The form as typed: every number is the text in its box, so a half-typed one can be checked and said. */
export interface MakeValues {
  name: string;
  type: MakeType;
  weight: string;
  /** Small: no weight at all (the Pack's "small"); the weight's box is kept but not read. */
  small: boolean;
  qty: string;
  /** Optional: in the setting's coin words ("2 silver"), or a whole number of `MakeRules.valueCoin` ("2"). */
  value: string;
  /** What it is, a pack's link mark as its words (#2203). */
  words: string;
  /** The text as stored, when it holds a link mark: saved again when the words are unchanged. */
  storedWords?: string;
  damage: string;
  armourClass: string;
  holds: string;
}

export interface MakeRules {
  mode: EncumbranceMode;
  denominations: readonly Denomination[];
  /** The setting's armour class goes up (`aac`) or down (`ac`). */
  ascending: boolean;
  categories: ReadonlyMap<string, unknown>;
  /** The custom item's form (#1884): its Value is a whole number of this coin. Left out: coin words, as the GM's Edit. */
  valueCoin?: ValueCoin | null;
}

/** The one coin a form's Value is counted in, and what each of the setting's coins is worth in base coins. */
export interface ValueCoin {
  coin: Denomination;
  worth: ReadonlyMap<string, number>;
}

/** The coin of the Value (pack-tab, PKT10): the one whose worth is 1, else the setting's first; null when it names none. */
export function valueCoinOf(denominations: readonly Denomination[], coins: readonly { key: string; valueInBase: number }[]): ValueCoin | null {
  const worth = new Map(coins.map((c) => [c.key, c.valueInBase]));
  const coin = denominations.find((d) => worth.get(d.key) === 1) ?? denominations[0];
  return coin ? { coin, worth } : null;
}

/** The name the Value's label gives its coin: "herons". */
export const valueCoinName = ({ coin }: ValueCoin): string => coin.pluralName ?? coin.label;

/** A price in the Value's coin, as its box holds it; '' when it has none, or is no whole number of that coin (never rounded). */
function valueIn({ coin, worth }: ValueCoin, value: unknown): string {
  if (!isRecord(value)) return '';
  let base = 0;
  for (const [key, amount] of Object.entries(value)) {
    const each = worth.get(key);
    if (each === undefined || typeof amount !== 'number' || !Number.isInteger(amount) || amount < 0) return '';
    base += amount * each;
  }
  const one = worth.get(coin.key) ?? 1;
  return base > 0 && base % one === 0 ? String(base / one) : '';
}

/** The most of one thing made at once (as Add item's stepper). */
export const MAKE_MOST = 999;

export const blankMake = (name = ''): MakeValues => ({ name, type: 'gear', weight: '1', small: false, qty: '1', value: '', words: '', damage: '', armourClass: '', holds: '' });

const ASKS: Record<MakeType, MakeAsk[]> = { gear: [], weapon: ['damage'], armour: ['armourClass'], container: ['holds'], treasure: [], other: [] };

/** What a type asks beside the fields every type has. */
export const makeAsks = (type: MakeType): readonly MakeAsk[] => ASKS[type];

const CATEGORY_WORDS: Record<MakeType, RegExp | null> = { gear: /gear/i, weapon: /weapon/i, armour: /armou?r/i, container: /gear/i, treasure: /treasure/i, other: null };
const PLAIN: Record<MakeType, string> = { gear: 'gear', weapon: 'weapon', armour: 'armour', container: 'gear', treasure: 'treasure', other: '' };

/** The setting's own category for a type where one fits (its id names the type), else the type's plain word. */
export function categoryFor(type: MakeType, categories: ReadonlyMap<string, unknown>): string {
  const words = CATEGORY_WORDS[type];
  if (!words) return '';
  const own = [...categories.keys()];
  return own.find((id) => id === PLAIN[type]) ?? own.find((id) => words.test(id)) ?? PLAIN[type];
}

const wholeText = (text: string): number | null => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null);

export type Made = { ok: true; item: ItemCopy; qty: number } | { ok: false; problem: string };

/** The form's check, and the one-off it makes: never a library entry. */
export function checkMake(values: MakeValues, rules: MakeRules): Made {
  const failed = (problem: string): Made => ({ ok: false, problem });
  const name = values.name.trim();
  if (!name) return failed('Give the item a name.');
  let amount: number | null = null;
  if (rules.mode !== 'none' && !values.small) {
    amount = wholeText(values.weight);
    if (amount === null) return failed(rules.mode === 'slot' ? 'Slots must be a whole number.' : 'Weight must be a whole number of coins.');
  }
  const qty = wholeText(values.qty);
  if (qty === null || qty < 1 || qty > MAKE_MOST) return failed(`How many must be a whole number, 1 to ${MAKE_MOST}.`);
  const details: Record<string, unknown> = {};
  const words = values.words.trim();
  const stored = values.storedWords ?? '';
  if (words) details.description = words === plainLinks(stored).trim() ? stored : words;
  const asks = makeAsks(values.type);
  if (values.type === 'weapon') {
    const damage = values.damage.trim();
    details.weapon = damage ? { damage } : {};
  }
  if (asks.includes('armourClass')) {
    const ac = values.armourClass.trim() ? wholeText(values.armourClass) : null;
    if (values.armourClass.trim() && ac === null) return failed('Armour class must be a whole number.');
    details.armour = ac === null ? {} : { [rules.ascending ? 'aac' : 'ac']: ac };
  }
  if (asks.includes('holds')) {
    const holds = values.holds.trim() ? wholeText(values.holds) : null;
    if (values.holds.trim() && holds === null) return failed('How much it holds must be a whole number.');
    details.container = holds === null ? {} : { [rules.mode === 'slot' ? 'capacitySlots' : 'capacityCoin']: holds };
  }
  if (values.type === 'treasure') details.treasure = true;
  if (values.value.trim() && rules.valueCoin) {
    const worth = wholeText(values.value);
    if (worth === null) return failed(`Value must be a whole number of ${valueCoinName(rules.valueCoin)}.`);
    if (worth > 0) details.madeValue = { [rules.valueCoin.coin.key]: worth };
  } else if (values.value.trim()) {
    const coins = readCost(rules.denominations, values.value);
    const first = rules.denominations[0];
    if (!coins) return failed(`Write the value in coins${first ? `, for example 2 ${first.pluralName ?? first.label}` : ''}.`);
    details.madeValue = coins;
  }
  return {
    ok: true,
    qty,
    item: {
      libraryEntryId: null,
      name,
      category: categoryFor(values.type, rules.categories),
      // By armour worn too: that load weighs treasure in coins.
      weightCoin: rules.mode === 'slot' ? null : amount,
      slots: rules.mode === 'slot' ? amount : null,
      stack: 1,
      details,
    },
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const figure = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? String(value) : '');

/** The type an item reads as: its blocks first, then its category's words. */
function typeOf(data: Record<string, unknown>, category: string): MakeType {
  if (data.treasure === true || /treasure/i.test(category)) return 'treasure';
  if (isRecord(data.weapon) || /weapon/i.test(category)) return 'weapon';
  if (isRecord(data.armour) || /armou?r/i.test(category)) return 'armour';
  if (isRecord(data.container)) return 'container';
  if (!category || /gear/i.test(category)) return 'gear';
  return 'other';
}

/** The form's values from an item's name and data (an item of the lists, or a made line's copy). */
function valuesOf(name: string, data: Record<string, unknown>, category: string, weight: unknown, rules: MakeRules): MakeValues {
  const type = typeOf(data, category);
  const weapon = isRecord(data.weapon) ? data.weapon : {};
  const armour = isRecord(data.armour) ? data.armour : {};
  const container = isRecord(data.container) ? data.container : {};
  const shown = figure(weight);
  const price = isRecord(data.madeValue) ? data.madeValue : data.value;
  const stored = text(data.description) || text(data.blurb) || text(data.notes);
  return {
    ...blankMake(name),
    type,
    weight: rules.mode === 'none' ? blankMake().weight : shown,
    small: rules.mode !== 'none' && shown === '',
    value: rules.valueCoin ? valueIn(rules.valueCoin, price) : priceWords(rules.denominations, price),
    words: plainLinks(stored).trim(),
    ...(stored.includes('[[') ? { storedWords: stored } : {}),
    damage: type === 'weapon' ? text(weapon.damage) : '',
    armourClass: type === 'armour' ? figure(rules.ascending ? (armour.aac ?? armour.base) : (armour.ac ?? armour.base)) : '',
    holds: type === 'container' ? figure(rules.mode === 'slot' ? container.capacitySlots : container.capacityCoin) : '',
  };
}

/** Copy from an item in the lists: the form filled from it, for the player to change (85-D1). */
export function copyFrom(entry: { name: string; data: Record<string, unknown> }, rules: MakeRules): MakeValues {
  const d = entry.data;
  return valuesOf(entry.name, d, text(d.category), rules.mode === 'slot' ? d.slots : d.weightCoin, rules);
}

/** A made line's values back in the form (the GM's Edit on the made-thing sheet, MG-3). */
export function valuesOfLine(line: Pick<ItemCopy, 'name' | 'category' | 'weightCoin' | 'slots'> & { qty: number; details: Record<string, unknown> }, rules: MakeRules): MakeValues {
  return { ...valuesOf(line.name, line.details, line.category, rules.mode === 'slot' ? line.slots : line.weightCoin, rules), qty: String(line.qty) };
}

/** A made thing's facts (85-D2's "Type Gear, Weight 1 coin, Value 2 silver"; 92-2's line): each '' when it has none. */
export interface MadeFacts {
  type: string;
  weight: string;
  value: string;
}

/** A line's facts as the GM's made-thing sheet and its card in Notices show them (MG-3). */
export function madeFacts(line: Parameters<typeof valuesOfLine>[0], rules: MakeRules): MadeFacts {
  const values = valuesOfLine(line, rules);
  const type = MAKE_TYPES.find((t) => t.id === values.type)?.name ?? '';
  let weight = '';
  if (rules.mode !== 'none') {
    const amount = Number(values.weight);
    const unit = rules.mode === 'slot' ? (amount === 1 ? 'slot' : 'slots') : amount === 1 ? 'coin' : 'coins';
    weight = values.small ? 'small' : `${amount.toLocaleString('en')} ${unit}`;
  }
  return { type, weight, value: values.value };
}

/** "Made by Wenna Rook, today.", the date on another day, or no day when none is known (85-D2). */
export function madeByWords(who: string, madeAt: string | null, now: Date = new Date()): string {
  if (!madeAt) return `Made by ${who}.`;
  const at = new Date(madeAt);
  const sameDay = at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth() && at.getDate() === now.getDate();
  return `Made by ${who}, ${sameDay ? 'today' : at.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}.`;
}

/** The keys of an item's data the make form writes: its words, its type's block and its value. */
const FORM_KEYS = new Set(['description', 'weapon', 'armour', 'container', 'treasure', 'madeValue']);

/**
 * The GM's Edit as Approve's edits (MG-3): the form's name, type, weight, how many, value and words; the line's other
 * data kept; the weight of the mode not in play (or both, without encumbrance) left as it was.
 */
export function madeEdits(
  line: { weightCoin: number | null; slots: number | null; details: Record<string, unknown> },
  made: Extract<Made, { ok: true }>,
  rules: Pick<MakeRules, 'mode'>,
): ApproveEdits {
  const kept = Object.fromEntries(Object.entries(line.details).filter(([key]) => !FORM_KEYS.has(key)));
  return {
    name: made.item.name,
    weightCoin: rules.mode === 'coin' || rules.mode === 'armour' ? made.item.weightCoin : line.weightCoin,
    slots: rules.mode === 'slot' ? made.item.slots : line.slots,
    category: made.item.category,
    qty: made.qty,
    details: { ...kept, ...made.item.details },
  };
}
