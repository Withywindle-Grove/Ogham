// Equip warnings from the setting's hooks (docs/05 "Gentle warnings from setting hooks", 07 "Rule hooks" and
// "What allows() checks"; ruled 2026-10-21): a two-handed weapon with a shield, a second suit of armour. Warnings
// don't block: the player does it anyway (logged), takes the hook's one-tap offer (swap, or stow the other item),
// or keeps things as they are. A hook that can't run is skipped and the GM is told. Armour or a weapon the class
// can't use is blocked instead (equipBlocks; ruled 2026-10-25, A10). Pure.
import { listWords, withThe, withTheStart } from '../../core/nameWords.ts';
import { namesIn, parseExpression, testHolds, type Value } from '../library/expression.ts';
import { isAmmunition } from '../../core/useWords.ts';
import { limitsInPlay } from './classForms.ts';
import { plainLinks, plainTrimmed } from '../library/linkMarks.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

/**
 * A weapon category (pp-22, ruled 2026-12-05 at sitting B, B-2): a category whose id holds the word "weapon"
 * (`weapon`, `weapons`, `magic-weapon`), read from the id as ammunition's is (useWords.ts, #552). No field of its own.
 */
export const WEAPON_CATEGORY = /(^|-)weapons?(-|$)/;
export const isWeaponCategory = (category: unknown): boolean => typeof category === 'string' && WEAPON_CATEGORY.test(category.toLowerCase());

/**
 * An item read through its base (pp-6, eq-1): `item.base` is the setting's entry its `baseId` names, added by the caller
 * (EquipWarning.tsx, asItem); an item without one, or whose base the setting lacks, is read on its own. The item counts
 * as its own id and its base's; its weapon tags are its base's with its own added; its category is its base's.
 */
function throughBase(item: Record<string, unknown>): { ids: string[]; tags: string[]; category: unknown; hands: unknown } {
  const base = isRecord(item.base) ? item.base : null;
  const own = typeof item.id === 'string' ? [item.id] : [];
  if (!base) return { ids: own, tags: strings(item.weaponTags), category: item.category, hands: item.hands };
  return {
    ids: [...own, ...(typeof base.id === 'string' ? [base.id] : [])],
    tags: [...strings(base.weaponTags), ...strings(item.weaponTags)],
    category: typeof base.category === 'string' ? base.category : item.category,
    hands: item.hands ?? base.hands,
  };
}

/**
 * Whether an item's category, read through its base (pp-6), is a weapon category (pp-22). The one test of "is this
 * item in a weapon category" for the class's list (isListedWeapon) and the rule die (ruleDieFor, S4-F1, #561).
 */
export const inWeaponCategory = (item: unknown): boolean => isRecord(item) && isWeaponCategory(throughBase(item).category);

/**
 * Whether the class's list reads an item as a weapon (pp-5): its category, through its base (pp-6), is a weapon category
 * and it carries a `weapon` block or weapon tags. Gear (a torch, oil, holy water) is not, whatever block or tags it
 * carries; ammunition carries a `weapon` block only for its magic bonus (mw-3): it isn't a weapon the class must allow.
 */
export function isListedWeapon(item: Value): boolean {
  if (!isRecord(item)) return false;
  if (!inWeaponCategory(item) || isAmmunition(throughBase(item).category)) return false;
  return isRecord(item.weapon) || strings(item.weaponTags).length > 0;
}

/**
 * Whether a class rule permits an item (docs/07 "What allows() checks"). armourAllowed: armour passes when its
 * types are "any" or include the item's armourType or its armour.tier (G-65). Magic armour of armourType "chosen" is
 * checked against its `chosenBase` (the base item, added by the caller); before one is chosen, against the bases it
 * offers (`baseOptions`): it passes when one fits, or when none are listed (the GM picks the base), and is blocked
 * when none fits (area 3 re-check, 2026-11-03; docs/plans/m5b-review-area-3.md). A shield when shields
 * is true, or "wood"/"metal" is in its material. weaponsAllowed: by mode any (not excluded), list (named, or a tag
 * in alsoAllowTags) or tags (a tag in allowTags; with oneHandedMelee, any one-handed melee weapon). Optional ids
 * aren't read here: equipBlocks lets them pass. An item carrying its `base` (pp-6, eq-1) is read through it: it counts as
 * its own id and its base's (a list naming either passes it; an `exclude` naming either refuses it), with its base's
 * weapon tags and its own, and its own hands or else its base's.
 */
export function allows(rule: Value, item: Value): boolean {
  if (!isRecord(rule) || !isRecord(item)) return false;
  const read = throughBase(item);
  const tags = read.tags.map((t) => t.toLowerCase());
  if (typeof rule.mode === 'string') {
    const ids = strings(rule.ids);
    if (rule.mode === 'any') return !strings(rule.exclude).some((x) => read.ids.includes(x));
    if (rule.mode === 'list') return read.ids.some((x) => ids.includes(x)) || strings(rule.alsoAllowTags).some((t) => tags.includes(t.toLowerCase()));
    if (rule.mode === 'tags') {
      if (strings(rule.allowTags).some((t) => tags.includes(t.toLowerCase()))) return true;
      return rule.oneHandedMelee === true && read.hands !== 2 && tags.includes('melee');
    }
    return false;
  }
  if (item.slot === 'shield') {
    if (rule.shields === true) return true;
    return (rule.shields === 'wood' || rule.shields === 'metal') && strings(item.material).includes(rule.shields);
  }
  if (rule.types === 'any') return true;
  const types = strings(rule.types);
  const fits = (armour: Record<string, unknown>) => armourTypesOf(armour).some((t) => types.includes(t));
  if (item.armourType !== 'chosen') return fits(item);
  if (fits(item)) return true;
  if (isRecord(item.chosenBase)) return fits(item.chosenBase);
  const bases: unknown[] = Array.isArray(item.baseOptions) ? item.baseOptions.filter(isRecord) : [];
  return bases.length === 0 || bases.some((base) => isRecord(base) && fits(base));
}

/** The armour types an item counts as: its armourType (unless "chosen") and its armour.tier (G-65). */
function armourTypesOf(item: Record<string, unknown>): string[] {
  const tier = isRecord(item.armour) && typeof item.armour.tier === 'string' ? [item.armour.tier] : [];
  return [...(typeof item.armourType === 'string' && item.armourType !== 'chosen' ? [item.armourType] : []), ...tier];
}

const noteOf = (value: unknown) => plainTrimmed(value);

// A class's forms and the limits in play live in classForms.ts; read from here as before.
export { currentForm, formsOf, limitsInPlay, type ClassForm } from './classForms.ts';

/** A rules set's weapon rule (07 `weaponRules`, eq-7) as the app reads it. */
export interface WeaponRule {
  category: string;
  classCategories: string[];
  exceptClasses: string[];
  note: string;
  /** Who may never use a weapon of this category (pp-11): class categories, class ids, kindred ids. */
  bars: { classCategories: string[]; classes: string[]; races: string[] };
}

const barsOf = (value: unknown): WeaponRule['bars'] => {
  const bars = isRecord(value) ? value : {};
  return { classCategories: strings(bars.classCategories), classes: strings(bars.classes), races: strings(bars.races) };
};

/** The weapon rules the app reads: each with a category and a list of class categories; anything else is left out. */
export function weaponRulesOf(rules: Value): WeaponRule[] {
  if (!Array.isArray(rules)) return [];
  return rules.flatMap((r) => {
    if (!isRecord(r) || typeof r.category !== 'string' || !r.category.trim() || !Array.isArray(r.classCategories)) return [];
    return [{ category: r.category.trim(), classCategories: strings(r.classCategories), exceptClasses: strings(r.exceptClasses), note: noteOf(r.note), bars: barsOf(r.bars) }];
  });
}

/** The rules sets' weapon rules, the pack on top first (so its rule for a category is found first). */
export function weaponRulesIn(setting: { rulesSets: readonly Record<string, unknown>[] }): Value {
  const rules = [...setting.rulesSets].reverse().flatMap((r) => (Array.isArray(r.weaponRules) ? (r.weaponRules as Value[]) : []));
  return rules.length > 0 ? rules : null;
}

/**
 * The first weapon rule for an item's category (eq-7): a rule's `category` is a weapon tag the item carries, or the
 * item's own `category`, matched without regard to case; an item with a base, its base's category and weapon tags with
 * its own tags added (pp-6). Null when no rule names it.
 */
export function weaponRuleFor(rules: Value, item: Value): WeaponRule | null {
  if (!isRecord(item)) return null;
  const read = throughBase(item);
  const kinds = [...read.tags, ...(typeof read.category === 'string' ? [read.category] : [])].map((t) => t.toLowerCase());
  return weaponRulesOf(rules).find((r) => kinds.includes(r.category.toLowerCase())) ?? null;
}

/**
 * What a weapon rule says about this class using the item (eq-7, mb-4): allowed when the rule's class categories
 * include the class's combat category (`weaponProficiencyCategory`) and the class isn't on `exceptClasses`; a class
 * on `exceptClasses`, or with no combat category, follows its own list alone. Null when no rule names the item's category.
 */
export function weaponRuleVerdict(rules: Value, cls: Value, item: Value): { rule: WeaponRule; allowed: boolean; why: string } | null {
  const rule = weaponRuleFor(rules, item);
  if (!rule || !isRecord(cls)) return null;
  const className = noteOf(cls.name) || 'This class';
  const classId = typeof cls.id === 'string' ? cls.id : '';
  const category = noteOf(cls.weaponProficiencyCategory);
  const note = rule.note ? ` ${rule.note}` : '';
  if (classId && rule.exceptClasses.includes(classId)) {
    return { rule, allowed: false, why: `${withTheStart(rule.category)} rule doesn't apply to ${className}: its own list decides.${note}` };
  }
  const who = rule.classCategories.length > 0 ? `${listWords(rule.classCategories)} classes` : 'no class';
  if (category && rule.classCategories.includes(category)) return { rule, allowed: true, why: `Allowed by ${withThe(rule.category)} rule (${who}).${note}` };
  const own = category ? `${className} is ${category}` : `${className} has no combat category, so its own list decides`;
  return { rule, allowed: false, why: `${withTheStart(rule.category)} rule allows ${who}; ${own}.${note}` };
}

/** A weapon rule's bar on a character (pp-11): the rule, who it names, and whether it names the kindred. */
export interface WeaponBar {
  rule: WeaponRule;
  who: string;
  byKindred: boolean;
}

/**
 * The bar the first weapon rule for an item's category (through its base, pp-6) puts on this class or kindred (pp-11,
 * ⚑ 1): the class's combat category, its id, or the kindred's id named in the rule's `bars`. Read before any allow, so
 * a bar beats the class's own list, its optional ids and the rule's own allow. A class on `exceptClasses` is out of the
 * rule and its bar. Null when nothing bars it.
 */
export function weaponBar(rules: Value, cls: Value, race: Value, item: Value): WeaponBar | null {
  const rule = weaponRuleFor(rules, item);
  if (!rule || !isRecord(cls)) return null;
  const classId = typeof cls.id === 'string' ? cls.id : '';
  if (classId && rule.exceptClasses.includes(classId)) return null;
  const category = noteOf(cls.weaponProficiencyCategory);
  if (category && rule.bars.classCategories.includes(category)) return { rule, who: `${category} classes`, byKindred: false };
  if (classId && rule.bars.classes.includes(classId)) return { rule, who: noteOf(cls.name) || classId, byKindred: false };
  const raceId = isRecord(race) && typeof race.id === 'string' ? race.id : '';
  if (raceId && rule.bars.races.includes(raceId)) return { rule, who: (isRecord(race) && noteOf(race.name)) || raceId, byKindred: true };
  return null;
}

/** A bar in words, under the block's title: "The Hand-cannon rule bars lettered classes." and the rule's note. */
const barWords = (bar: WeaponBar): string => [`${withTheStart(bar.rule.category)} rule bars ${bar.who}.`, bar.rule.note].filter(Boolean).join(' ');

/**
 * The weapon rule that lets this character use a weapon its class's list (in its current form) lacks, or null: for
 * the Pack row's "By the <category> rule" note (eq-7, mb-4: the rule shows in the allowed explanation too).
 */
export function allowedByRule(character: Value, item: Value, weaponRules: Value): WeaponRule | null {
  if (!isRecord(character) || !isRecord(character.class) || !isRecord(item)) return null;
  if (!isListedWeapon(item)) return null;
  const list = limitsInPlay(character.class, character.formId ?? null).weaponsAllowed;
  if (!isRecord(list) || allows(list, item)) return null;
  if (weaponBar(weaponRules, character.class, character.race ?? null, item)) return null;
  const verdict = weaponRuleVerdict(weaponRules, character.class, item);
  return verdict?.allowed ? verdict.rule : null;
}

/**
 * Why the character's class can't use an item, or nothing (ruled 2026-10-25, A10: equipping against the class's
 * rules is blocked, not warned). Armour and shields by `armourAllowed`, weapons by `weaponsAllowed` (07, allows()),
 * both read from the character's current form when the class has forms (eq-8: `character.formId`; the reason names
 * the form). A class without the rule isn't blocked. `weaponsAllowed.optional.ids` pass: the class reaches here as it
 * is in play, and the setting drops `optional` while its option is off (optionGate.ts; the options audit's arcane
 * staves). A weapon the class's list lacks still passes when a rules set's weapon rule for its category includes the
 * class's combat category (`weaponRules`, eq-7), unless the class is on the rule's `exceptClasses` (mb-4); blocked,
 * the reason names the rule and its note. Only an item in a weapon category is a weapon here (pp-5, isListedWeapon), and
 * an item with a base is read through it (pp-6): the list, the weapon rules and the kindred's limit. A weapon rule's
 * `bars` (pp-11) is read first: a barred class, category or kindred is refused whatever any list allows.
 */
export function equipBlocks(character: Value, item: Value, weaponRules: Value = null): string[] {
  return equipBlocksApart(character, item, weaponRules).map(blockWords);
}

/** A block as one written reason: "<rule>. <note> <verdict>" (the Pack's "Not allowed" line, a toast, a kit row). */
export const blockWords = (b: EquipBlock): string => [`${b.rule}.`, b.note, b.why].filter(Boolean).join(' ');

/**
 * One block, in its parts (tfw-4, test feedback 2026-11-19, B5): `rule` is the rule itself, the pop-up's title ("Warden
 * can't use Shortbow", with " in <form>" when a form's rule decides); `note` is the pack's own note on that rule (or the
 * form's), '' without one, shown under the title; `why` is a weapon rule's verdict (eq-7, mb-4), '' without one, which
 * the written reason (equipBlocks) keeps and the pop-up leaves out (tfw-4: nothing else under the title).
 */
export interface EquipBlock {
  rule: string;
  note: string;
  why: string;
}

/** equipBlocks() in its parts: the same blocks, each its rule, its note and a weapon rule's verdict apart. */
export function equipBlocksApart(character: Value, item: Value, weaponRules: Value = null): EquipBlock[] {
  if (!isRecord(character) || !isRecord(character.class) || !isRecord(item)) return [];
  const cls = character.class;
  const className = typeof cls.name === 'string' && cls.name ? cls.name : 'This class';
  const itemName = typeof item.name === 'string' && item.name ? item.name : 'this';
  const limits = limitsInPlay(cls, character.formId ?? null);
  const inForm = limits.form ? ` in ${limits.form.name}` : '';
  // The rule's own note; a form's rule without one falls back to the form's note.
  const because = (rule: Record<string, unknown>, why = ''): EquipBlock => {
    const formRule = limits.form !== null && (rule === limits.form.weaponsAllowed || rule === limits.form.armourAllowed);
    const note = noteOf(rule.note) || (formRule ? limits.form!.note : '');
    return { rule: `${className} can't use ${itemName}${inForm}`, note: note || '', why };
  };
  if (item.slot === 'armour' || item.slot === 'shield') {
    const rule = limits.armourAllowed;
    // A kindred's armour in place of another passes where the class may wear the one replaced (#2676, asItem's `standsFor`).
    const fits = (armour: Value) => allows(rule, armour);
    // The option for disallowed gear opens it at a penalty (#2643); never a limit of the form's own.
    if (character.armourOpen === true && !limits.form?.armourAllowed) return [];
    return isRecord(rule) && !fits(item) && !(Array.isArray(item.standsFor) && item.standsFor.some(fits)) ? [because(rule)] : [];
  }
  // Gear in hand (a torch, oil) and ammunition aren't weapons the class must allow (pp-5, mw-3).
  if (!isListedWeapon(item)) return [];
  // A weapon rule's bar is read before any allow (pp-11); one naming the kindred is titled by the kindred.
  const bar = weaponBar(weaponRules, cls, character.race ?? null, item);
  if (bar && !bar.byKindred) return [{ rule: `${className} can't use ${itemName}${inForm}`, note: barWords(bar), why: '' }];
  const byKindred = kindredBlock(character, item, weaponRules);
  if (bar && byKindred) return [byKindred];
  const rule = limits.weaponsAllowed;
  const { classOk, verdict } = classWeaponCheck(cls, limits.weaponsAllowed, item, weaponRules);
  // The option for restricted weapons opens what the class and the kindred forbid, at a penalty (#2666); never a bar, nor
  // a limit of the form's own (a heron holds nothing).
  const opened = character.restrictedOpen === true && !limits.form?.weaponsAllowed;
  if (!classOk && !opened) return [because(rule as Record<string, unknown>, verdict?.why ?? '')];
  return byKindred ? [byKindred] : [];
}

/**
 * The kindred's side of the weapon check, read beside the class's (cs-6, G-88: a Small kindred can't wield Large
 * weapons): a weapon rule's bar that names the kindred (pp-11), else the kindred's own `weaponsAllowed`; null when it may
 * use the weapon, and for gear (pp-5). `character.race` is the kindred as the class plays it (a kindred-class replaces
 * its limits, cs-4). Shared by the equip check and the weapon skills step (#2638): one test of a race's limit. While the
 * option for restricted weapons is on (`character.restrictedOpen`, #2666) only a bar refuses.
 */
export function kindredBlock(character: Value, item: Value, weaponRules: Value = null): EquipBlock | null {
  if (!isRecord(character) || !isRecord(character.race) || !isRecord(item) || !isListedWeapon(item)) return null;
  const race = character.race;
  const rule = `${noteOf(race.name) || 'Your kindred'} can't use ${typeof item.name === 'string' && item.name ? item.name : 'this'}`;
  const bar = weaponBar(weaponRules, character.class ?? null, race, item);
  if (bar?.byKindred) return { rule, note: barWords(bar), why: '' };
  if (character.restrictedOpen === true) return null;
  const limit = race.weaponsAllowed;
  return isRecord(limit) && !allows(limit, item) ? { rule, note: noteOf(limit.note), why: '' } : null;
}

/**
 * The kindred whose own limit forbids a weapon that the option for restricted weapons opens (#2666), by name, for the
 * attack's penalty; null when the kindred may use it, and while the option is off.
 */
export function openedForKindred(character: Value, item: Value, weaponRules: Value = null): string | null {
  if (!isRecord(character) || character.restrictedOpen !== true || kindredBlock(character, item, weaponRules)) return null;
  return kindredBlock({ ...character, restrictedOpen: false }, item, weaponRules) ? noteOf(isRecord(character.race) ? character.race.name : null) || 'your kindred' : null;
}

/**
 * The class side of the weapon check: a weapon rule's bar on the class first (pp-11), then the list in play (its
 * optional ids pass), else a weapon rule's verdict (eq-7).
 */
function classWeaponCheck(cls: Value, rule: Value, item: Value, weaponRules: Value): { classOk: boolean; verdict: ReturnType<typeof weaponRuleVerdict> } {
  const bar = weaponBar(weaponRules, cls, null, item);
  if (bar) return { classOk: false, verdict: null };
  const optional = isRecord(rule) && isRecord(rule.optional) ? strings(rule.optional.ids) : [];
  const ids = isRecord(item) ? throughBase(item).ids : [];
  const listOk = !isRecord(rule) || ids.some((x) => optional.includes(x)) || allows(rule, item);
  const verdict = listOk ? null : weaponRuleVerdict(weaponRules, cls, item);
  return { classOk: listOk || verdict?.allowed === true, verdict };
}

/**
 * Whether the character's class may use a weapon, as the equip check decides it (equipBlocks' class side): the list of
 * the class's current form (eq-8), its optional ids, and the rules sets' weapon rules (eq-7, mb-4), a rule's bar on the
 * class or its category included (pp-11). The kindred's limit isn't the class's, so it isn't read, nor a bar naming the
 * kindred. A character without a class: true. Gear (no weapon category, pp-5) is never refused by the list, so it is
 * always allowed here and never carries the row (#621 ⚑1, ruled "Drop it"). For the Attack sheet's "Not your class’s
 * weapon" (as-4), so the penalty and the equip block never disagree.
 */
export function classAllowsWeapon(character: Value, item: Value, weaponRules: Value = null): boolean {
  if (!isRecord(character) || !isRecord(character.class) || !isRecord(item) || !isListedWeapon(item)) return true;
  return classWeaponCheck(character.class, limitsInPlay(character.class, character.formId ?? null).weaponsAllowed, item, weaponRules).classOk;
}

// The gear that stops a class casting (B25) lives in castingStops.ts; read from here as before.
export { castingStatus, castingStoppedBy, type CastingStop } from './castingStops.ts';

export interface EquipWarning {
  id: string;
  message: string;
  offer: 'swap' | 'stowOther' | null;
  /** What's in the way, by where it's worn or held (armour, shield, hand): what the offer takes off first. */
  inTheWay: string[];
}

/** A `{character.class.name}` placeholder filled from the names; an unknown one is blank (docs/07). */
function fill(message: string, names: Record<string, Value>): string {
  return message.replace(/\{([^{}]*)\}/g, (_, path: string) => {
    let value: Value = names as Value;
    for (const part of path.trim().split('.')) value = isRecord(value) ? (value[part] ?? null) : null;
    return value === null || typeof value === 'object' ? '' : String(value);
  });
}

/**
 * The equip warnings the setting's hooks give for putting an item on: `names` are the event's (character, item,
 * equipped). Hooks whose test can't run are named in `skipped`.
 */
export function equipWarnings(hooks: readonly Record<string, unknown>[], names: { character: Value; item: Value; equipped: Value }): { warnings: EquipWarning[]; skipped: string[] } {
  const warnings: EquipWarning[] = [];
  const skipped: string[] = [];
  const scope = { names: names as Record<string, Value>, functions: { allows: ([rule, item]: Value[]) => allows(rule ?? null, item ?? null) } };
  for (const hook of hooks.filter((h) => h.kind === 'warn' && h.when === 'equip')) {
    if (hook.appliesTo !== undefined && hook.appliesTo !== 'pc' && hook.appliesTo !== 'any') continue;
    const id = String(hook.id ?? 'a warning');
    if (typeof hook.test === 'string') {
      const holds = testHolds(hook.test, scope);
      if (holds === null) {
        skipped.push(id);
        continue;
      }
      if (!holds) continue;
    }
    const offer = hook.offer === 'swap' || hook.offer === 'stowOther' ? hook.offer : null;
    // What the offer moves: the equipped slots the test looks at (equipped.shield, equipped.hand…).
    const inTheWay =
      offer && typeof hook.test === 'string'
        ? [...new Set(namesIn(parseExpression(hook.test)).paths.filter((p) => p.startsWith('equipped.')).map((p) => p.split('.')[1]!))]
        : [];
    warnings.push({ id, message: plainLinks(fill(typeof hook.message === 'string' ? hook.message : '', names as Record<string, Value>)), offer, inTheWay });
  }
  return { warnings, skipped };
}
