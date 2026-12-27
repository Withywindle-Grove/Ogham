// The make form's readers (spec pack-tab-make-give-reveal, The readers: the make form's fields and Copy from; seam A;
// ticket MG-2 #1032; page 85, 85-D1, approved 2026-12-10 and redrawn 17 Dec). What each type asks, the setting's
// category for it, the form's check (a name; whole numbers, hard rule 8) and the one-off it makes, Copy from an item of
// the lists, and a made line's values back in the form (the GM's Edit, MG-3). Pure; the screens hold their own words:
// the custom item's form (CustomItem.tsx, #1884) and the GM's Edit (MakeItemSheet.tsx).
//   A made thing's value rides its item data as `madeValue`, never `value` (B2): `value` is the price the shop, the
// stock table and treasure's XP read, and a made thing's counts in no total until the money loop.
//   Its modifiers (#2229) ride as `modifiers`: the database moves them to the new line's conditions in the same write
// (private.guard_conditions), and the homebrew keeps them for the next one. Its qualities: one the setting names, or one
// the rolls read (Melee, Missile, Two-handed), in the block they read (`weapon.qualities`, `armour.qualities`, else
// `qualities`), which the face of an unidentified thing shows; any other, a person's own, in `ownQualities`, which it keeps
// back until all is told (private.face_keys).
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { plainLinks } from '../library/linkMarks.ts';
import { priceWords, readCost, type Denomination } from './coinWords.ts';
import { offeredQualities, ownQualitiesOf, qualitiesOf, TWO_HANDED } from '../library/itemFields.ts';
import type { ApproveEdits, ItemCopy } from './inventory.ts';
import { CONDITION_NAME_MAX, CONDITION_WORDS_MAX, CONDITIONS_MAX, OWN_EFFECT_KEYS, OWN_EFFECT_LIMITS, NO_OWN_EFFECTS, readOwnEffects, storedEffects, type OwnEffects } from './thingConditions.ts';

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

/** A modifier on the form (#2229): one of the setting's (`offeredThingConditions`), or a person's own. */
export type MadeModifier = { kind: 'pack'; id: string; name: string } | { kind: 'custom'; name: string; words: string; effects: OwnEffects };

/** A quality on the form: its name, and a person's own words for it ('' for one the setting names, or a bare name of one's own). */
export interface MadeQuality {
  name: string;
  words: string;
}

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
  modifiers: readonly MadeModifier[];
  qualities: readonly MadeQuality[];
}

export interface MakeRules {
  mode: EncumbranceMode;
  denominations: readonly Denomination[];
  /** The setting's armour class goes up (`aac`) or down (`ac`). */
  ascending: boolean;
  categories: ReadonlyMap<string, unknown>;
  /** The names of the qualities the setting lists (`namedQualities`): any other is a person's own. */
  named: readonly string[];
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

/** The names of the qualities the setting lists, as plain words. */
export const namedQualities = (rulesSets: readonly Record<string, unknown>[]): string[] => offeredQualities(rulesSets).map((q) => plainLinks(q.name));

const ROLLED = ['melee', 'missile', TWO_HANDED.toLowerCase()];
/** What may follow a listed name: its ranges in brackets, "(30/60/90)" or "(5’–10’)". A bonus, "+3", is a person's own words. */
const RANGES = /^ \(\d[\d\s/'’′–-]*\)$/;
/** Whether a quality is the setting's or one the rolls read, alone or with its ranges ("Missile (30/60/90)"). */
function isNamed(quality: string, named: readonly string[]): boolean {
  const names = [...ROLLED, ...named.map((n) => n.toLowerCase())];
  const said = quality.toLowerCase();
  return names.some((n) => said === n || (said.startsWith(n) && RANGES.test(said.slice(n.length))));
}

/** The most qualities one made thing has. */
export const QUALITIES_MAX = 20;

/** The most of one thing made at once (as Add item's stepper). */
export const MAKE_MOST = 999;

export const blankMake = (name = ''): MakeValues => ({ name, type: 'gear', weight: '1', small: false, qty: '1', value: '', words: '', damage: '', armourClass: '', holds: '', modifiers: [], qualities: [] });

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

const EFFECT_NAMES: Record<keyof OwnEffects, string> = { attack: 'Attack', damage: 'Damage', ac: 'Armour class', weight: 'Weight', value: 'Value' };
const longerThan = (words: string, most: number) => [...words].length > most;

/** What is wrong with a modifier or a quality a person wrote, in words; null for nothing. The pop-up for one's own asks it too. */
export function ownProblem(own: { name: string; words: string; effects?: OwnEffects }, what: 'modifier' | 'quality'): string | null {
  const name = own.name.trim();
  if (!name) return `Give the ${what} a name.`;
  if (longerThan(name, CONDITION_NAME_MAX)) return `A ${what}’s name is ${CONDITION_NAME_MAX} characters at most.`;
  if (longerThan(own.words.trim(), CONDITION_WORDS_MAX)) return `A ${what}’s words are ${CONDITION_WORDS_MAX} characters at most.`;
  for (const key of own.effects ? OWN_EFFECT_KEYS : []) {
    const { min, max } = OWN_EFFECT_LIMITS[key];
    const n = own.effects![key];
    if (!Number.isInteger(n) || n < min || n > max) return `${EFFECT_NAMES[key]} must be a whole number, ${min < 0 ? `−${-min}` : min} to ${max}.`;
  }
  return null;
}

/** The modifiers as the item's data carries them to the new line. */
const storedModifiers = (modifiers: readonly MadeModifier[]) =>
  modifiers.map((m) => {
    if (m.kind === 'pack') return { id: m.id, name: m.name };
    const effects = storedEffects(m.effects);
    return { custom: true, name: m.name.trim(), words: m.words.trim(), ...(effects ? { effects } : {}) };
  });

/** An item's `modifiers` back on the form (a homebrew item copied from the lists); a copied person's own is theirs again. */
const modifiersOf = (value: unknown): MadeModifier[] =>
  (Array.isArray(value) ? value : []).filter(isRecord).flatMap((m): MadeModifier[] => {
    const name = text(m.name);
    if (!name) return [];
    if (m.custom === true) return [{ kind: 'custom', name, words: text(m.words), effects: readOwnEffects(m.effects) ?? NO_OWN_EFFECTS }];
    return typeof m.id === 'string' ? [{ kind: 'pack', id: m.id, name }] : [];
  });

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
    // Worn as armour, or its armour class would count for nobody (#2229).
    if (ac !== null) details.slot = 'armour';
  }
  if (asks.includes('holds')) {
    const holds = values.holds.trim() ? wholeText(values.holds) : null;
    if (values.holds.trim() && holds === null) return failed('How much it holds must be a whole number.');
    details.container = holds === null ? {} : { [rules.mode === 'slot' ? 'capacitySlots' : 'capacityCoin']: holds };
  }
  if (values.type === 'treasure') details.treasure = true;
  for (const m of values.modifiers) {
    const problem = m.kind === 'custom' ? ownProblem(m, 'modifier') : null;
    if (problem) return failed(problem);
  }
  if (values.modifiers.length > CONDITIONS_MAX) return failed(`A thing has ${CONDITIONS_MAX} modifiers at most.`);
  if (values.modifiers.length > 0) details.modifiers = storedModifiers(values.modifiers);
  for (const q of values.qualities) {
    const problem = ownProblem(q, 'quality');
    if (problem) return failed(problem);
  }
  if (values.qualities.length > QUALITIES_MAX) return failed(`A thing has ${QUALITIES_MAX} qualities at most.`);
  const qualities = values.qualities.map((q) => ({ name: q.name.trim(), words: q.words.trim() }));
  const isOwn = (q: MadeQuality) => q.words !== '' || !isNamed(q.name, rules.named);
  const named = qualities.filter((q) => !isOwn(q)).map((q) => q.name);
  const own = qualities.filter(isOwn);
  // Where the rolls read them: a weapon's own are what makes it melee or missile.
  const block = values.type === 'weapon' ? details.weapon : values.type === 'armour' ? details.armour : details;
  if (named.length > 0) (block as Record<string, unknown>).qualities = named;
  if (own.length > 0) details.ownQualities = own;
  if (named.some((q) => q.toLowerCase() === TWO_HANDED.toLowerCase())) details.hands = 2;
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
    modifiers: modifiersOf(data.modifiers),
    qualities: [...qualitiesOf(data).map((name) => ({ name, words: '' })), ...ownQualitiesOf(data)],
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
const FORM_KEYS = new Set(['description', 'weapon', 'armour', 'container', 'treasure', 'madeValue', 'modifiers', 'qualities', 'ownQualities', 'weaponTags', 'hands']);

/**
 * The GM's Edit as Approve's edits (MG-3): the form's name, type, weight, how many, value and words; the line's other
 * data kept, and the modifiers on the line, which are its conditions; the weight of the mode not in play (or both, without encumbrance) left as it was.
 */
export function madeEdits(
  line: { weightCoin: number | null; slots: number | null; details: Record<string, unknown> },
  made: Extract<Made, { ok: true }>,
  rules: Pick<MakeRules, 'mode'>,
): ApproveEdits {
  const kept = Object.fromEntries(Object.entries(line.details).filter(([key, value]) => !FORM_KEYS.has(key) && !(key === 'slot' && value === 'armour')));
  return {
    name: made.item.name,
    weightCoin: rules.mode === 'coin' || rules.mode === 'armour' ? made.item.weightCoin : line.weightCoin,
    slots: rules.mode === 'slot' ? made.item.slots : line.slots,
    category: made.item.category,
    qty: made.qty,
    details: { ...kept, ...made.item.details },
  };
}
