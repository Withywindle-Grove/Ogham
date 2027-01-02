// The one option reader (design/rulings/m5b-options-format-2026-11-03.md, of-3, of-9, of-10; plans/options-gates.md,
// build order 1). Any entry (item, class, race, spell, kit, table, list, field) may carry
//   `option`   "<option id>", "<option id>=<choice id>" (or the older ":<choice id>"; `onlyWithOption` is its alias):
//              the entry exists only while that choice is the campaign's (no choice id: the option's `on` choice);
//              or a list of them, the entry existing while any is chosen (of-12, m5b-options-format-2);
//   `byOption` { "<option id>=<choice id>": { ...fields } }: its fields under that choice, merged over its own in the
//              file's order; a field set to `null` is off (absent) while the choice is made (of-10). A key may list
//              several choices, comma-separated ("energy=exceptional,energy=artefacts"): any of them (of-12).
// `optionGate` answers both questions for one entry, once, when the campaign's setting is read (settingInPlay.ts),
// so every screen that lists entries (Add item, the shop, creation, the rules browser, the GM reference) keeps only
// those in play (`entriesInPlay`), and every screen that reads one (the sheet, the Player screen, the equip check)
// reads its fields as they are now. Entries switched off stay in the setting, marked, so a character who already has
// one still shows it by name. Races keep their own `byOption` reading (raceOptions.ts: limits are replaced, abilities
// added); rules sets keep theirs (options.ts `resolveRules`: byOption in any section). Pure; the app keeps no option ids.

import { partOff, type PartGate } from './supplementParts.ts';
import { pickOff, type PickGate } from './supplementGroups.ts';
import { idsOfRef } from './stack.ts';

export type Choices = Readonly<Record<string, string>>;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * An option spec as text: a list's specs joined with commas (of-12: `option` may be a list); '' for none. Anything
 * in a list that isn't words is left out.
 */
export function specText(value: unknown): string {
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join(',');
  return text(value);
}

/**
 * One choice a spec names: the option's id and the choice's ('' for the option's `on` choice), and the pack whose
 * option it is when the spec names one (the cross-pack key, cl-1, ZS-T3).
 */
export interface SpecPart {
  pack?: string;
  option: string;
  choice: string;
}

/**
 * The choices a spec names, in its order: "<option id>", "<option id>=<choice id>" or "<option id>:<choice id>", or
 * several of them as a list or comma-separated (of-12). Empty parts are left out. A part holding "=" whose text before
 * it holds ":" names another pack's option, "<pack id>:<option id>=<choice id>" (cl-1, ZS-T3: a supplement's kindred
 * follows the setting's switch); a part with no "=" keeps the older "<option id>:<choice id>" reading.
 */
export function specParts(spec: unknown): SpecPart[] {
  return specText(spec)
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part): SpecPart => {
      const eq = part.indexOf('=');
      const colon = eq < 0 ? -1 : part.slice(0, eq).indexOf(':');
      if (colon >= 0) return { pack: part.slice(0, colon).trim(), option: part.slice(colon + 1, eq).trim(), choice: part.slice(eq + 1).trim() };
      const at = part.search(/[=:]/);
      return { option: (at < 0 ? part : part.slice(0, at)).trim(), choice: at < 0 ? '' : part.slice(at + 1).trim() };
    })
    .filter((part) => part.option !== '' && part.pack !== '');
}

/**
 * The key under which the campaign's choices hold one pack's option's choice in play (cl-1): the setting reader adds
 * one for each attached pack's option (settingChoices.ts `withPackChoices`), so a cross-pack key reads that pack's
 * switch. A pack not attached, or an option it lacks, has none: the key is off.
 */
export const packChoiceKey = (packId: string, optionId: string): string => `${packId}:${optionId}`;

/** The campaign's choice for the option a part names: that pack's, for a cross-pack part; undefined when it has none. */
const choiceOf = (part: SpecPart, choices: Choices): string | undefined => choices[part.pack ? packChoiceKey(part.pack, part.option) : part.option];

/**
 * Whether an option spec is on for the campaign's choices: "<option id>" (its `on` choice), "<option id>=<choice id>"
 * or "<option id>:<choice id>"; a list of them (or several comma-separated) is on while any is (of-12). No spec is
 * on. An option the campaign doesn't have is off.
 */
export function optionSpecOn(spec: unknown, choices: Choices): boolean {
  const parts = specParts(spec);
  if (parts.length === 0) return true;
  return parts.some((part) => choiceOf(part, choices) === (part.choice || 'on'));
}

/** The option ids a spec names ("lantern-oil=off" names "lantern-oil"), once each, in order; none for no spec. */
export function specOptions(spec: unknown): string[] {
  return [...new Set(specParts(spec).map((part) => part.option))];
}

/**
 * Whether a `byOption` key is on: each of its choices written "<option id>=<choice id>" (a key with a part that names
 * no choice is never on, 07), and any of them the campaign's (of-12).
 */
export function byOptionKeyOn(key: string, choices: Choices): boolean {
  const parts = specParts(key);
  return parts.length > 0 && parts.every((part) => part.choice !== '') && parts.some((part) => choiceOf(part, choices) === part.choice);
}

/**
 * An option's `requires` (07; A1, bq3-13): `{ optionId: choiceId }` or `{ optionId: [choiceIds] }`, as one shape (each
 * option's choices as a list); empty when it needs none. Anything that isn't words is left out.
 */
export function requiresOf(data: Record<string, unknown>): Record<string, string[]> {
  if (!isRecord(data.requires)) return {};
  const out: Record<string, string[]> = {};
  for (const [option, value] of Object.entries(data.requires)) {
    const ids = (Array.isArray(value) ? value : [value]).map(text).filter(Boolean);
    if (option.trim() && ids.length > 0) out[option.trim()] = ids;
  }
  return out;
}

/** Whether an option's `requires` is met by these choices: every option it names has one of its choices. */
export function requiresOn(requires: Readonly<Record<string, readonly string[]>> | undefined, choices: Choices): boolean {
  return Object.entries(requires ?? {}).every(([option, ids]) => ids.includes(choices[option] ?? ''));
}

/**
 * The choices with every option whose `requires` isn't met at its default (07: "otherwise it's hidden and uses its
 * default"; A1). Followed until nothing changes, so an add-on to an add-on goes too. The same object when none moves.
 */
export function withRequires(options: readonly { id: string; requires?: Readonly<Record<string, readonly string[]>>; defaultChoice?: string }[], choices: Choices): Choices {
  let out = choices;
  for (let pass = 0; pass <= options.length; pass++) {
    let moved = false;
    for (const option of options) {
      if (!option.requires || option.defaultChoice === undefined || requiresOn(option.requires, out) || out[option.id] === option.defaultChoice) continue;
      out = { ...out, [option.id]: option.defaultChoice };
      moved = true;
    }
    if (!moved) break;
  }
  return out;
}

/** The option an entry needs to exist: its `option`, else the older `onlyWithOption`; '' when it needs none. */
export function entryOptionSpec(data: Record<string, unknown>): string {
  return specText(data.option) || specText(data.onlyWithOption);
}

/** Deep-merges b over a: objects merge, anything else replaces; a `null` in b removes that field (of-10). */
export function mergeOver(a: unknown, b: unknown): unknown {
  if (!isRecord(a) || !isRecord(b)) return b;
  const out: Record<string, unknown> = { ...a };
  for (const [key, value] of Object.entries(b)) {
    if (value === null) delete out[key];
    else out[key] = key in out ? mergeOver(out[key], value) : value;
  }
  return out;
}

/** A base with each `byOption` override whose choice the campaign made merged over it, in the file's order. */
export function applyByOption(base: Record<string, unknown>, byOption: unknown, choices: Choices): Record<string, unknown> {
  if (!isRecord(byOption)) return base;
  let resolved = base;
  for (const [key, override] of Object.entries(byOption)) {
    if (!byOptionKeyOn(key, choices)) continue;
    if (isRecord(override)) resolved = mergeOver(resolved, override) as Record<string, unknown>;
  }
  return resolved;
}

/** The kinds whose `byOption` is read elsewhere, with its own meaning (races: raceOptions.ts; rules sets: resolveRules). */
const OWN_BY_OPTION = new Set(['race', 'rulesSet', 'option', 'patch']);

/**
 * A class's optional weapons (`weaponsAllowed.optional: { ids, option }`, 07): kept only while their option is on, so
 * the equip check and Weapon skills read the class as it is in play (the options audit, arcane staves).
 */
function withOptionalWeapons(data: Record<string, unknown>, choices: Choices): Record<string, unknown> {
  const rule = data.weaponsAllowed;
  if (!isRecord(rule) || !isRecord(rule.optional) || !specText(rule.optional.option) || optionSpecOn(rule.optional.option, choices)) return data;
  const rest = { ...rule };
  delete rest.optional;
  return { ...data, weaponsAllowed: rest };
}

export interface Gated {
  /** Whether the entry exists for these choices (its `option`). */
  inPlay: boolean;
  /** The spec that switches it off; '' while its option is on. */
  offBy: string;
  /** The toolkit or adventure part not allowed in the campaign that keeps it out (sp-8); '' while its part lets it in. */
  offPart: string;
  /** The pick-many group that keeps this class or kindred out: not among the ids the campaign allows (sp-11, sp-3); '' while it lets it in. */
  offGroup: string;
  /** Its fields now: its `byOption` for the choices made (null fields removed), without `byOption` itself. */
  data: Record<string, unknown>;
}

/**
 * Does this entry exist, and what are its fields now, for the campaign's choices (of-3) and its allowed parts (sp-8:
 * a toolkit or adventure part not allowed keeps its entries out, as an option off does; no `parts` given, or no
 * allowed list, lets every part in) and its pick-many group (sp-11: a class or kindred naming one is in play only while
 * the campaign allows its id; groups given with no ids stored, every member is off, sp-3; no groups given, nothing is
 * gated). The same object back when nothing changes. Options, races and rules sets keep their own `byOption` (see the
 * head of this file).
 */
export function optionGate(entry: { kind: string; packEntryId?: string; data: Record<string, unknown> }, choices: Choices, parts?: PartGate & PickGate): Gated {
  const spec = entryOptionSpec(entry.data);
  const optionOn = optionSpecOn(spec, choices);
  const offPart = partOff(entry.data, parts);
  const offGroup = pickOff(entry, parts);
  const inPlay = optionOn && !offPart && !offGroup;
  let data = entry.data;
  if (!OWN_BY_OPTION.has(entry.kind) && entry.data.byOption !== undefined) {
    const { byOption, ...own } = entry.data;
    data = applyByOption(own, byOption, choices);
  }
  if (entry.kind === 'class') data = withOptionalWeapons(data, choices);
  return { inPlay, offBy: optionOn ? '' : spec, offPart, offGroup, data };
}

/** An `abilities` list without the abilities whose `option` isn't in force; the same list when none goes. */
function abilitiesOn(list: unknown, choices: Choices): unknown {
  if (!Array.isArray(list)) return list;
  const kept = list.filter((a) => !isRecord(a) || optionSpecOn(entryOptionSpec(a), choices));
  return kept.length === list.length ? list : kept;
}

/**
 * Every class's, kindred's and trait-list entry's `abilities` without those whose `option` names a choice not in
 * force (plf-11, ticket #254): the one rule every list of abilities reads (the full sheet's Abilities and Traits, the
 * Player tab's rows and pinned list, a trait-list entry's powers, creation's lists, an entry's pop-up), applied once
 * when the campaign's entries are read. The rules browser and the GM reference read the pack's entries, not these, so
 * they keep the book (X3). A kept ability keeps its `option` (tc-1 groups it under "From options"). Nothing stored
 * changes: a hidden ability's pin and uses spent stay as stored, and it is back, as it was, when the choice is in force
 * again. The same entry back when nothing goes. Pure.
 */
export function withAbilitiesInPlay<T extends { kind: string; data: Record<string, unknown> }>(entries: readonly T[], choices: Choices): T[] {
  return entries.map((entry) => {
    if (entry.kind === 'class' || entry.kind === 'race') {
      const abilities = abilitiesOn(entry.data.abilities, choices);
      return abilities === entry.data.abilities ? entry : { ...entry, data: { ...entry.data, abilities } };
    }
    const listed: unknown = entry.data.entries;
    if (entry.kind !== 'traitList' || !Array.isArray(listed)) return entry;
    const each = listed.map((e: unknown) => {
      if (!isRecord(e)) return e;
      const abilities = abilitiesOn(e.abilities, choices);
      return abilities === e.abilities ? e : { ...e, abilities };
    });
    return each.every((e, i) => e === listed[i]) ? entry : { ...entry, data: { ...entry.data, entries: each } };
  });
}

/** The entries that exist in the campaign: those not switched off by an option (`optionOff`, set when the setting is read). */
export function entriesInPlay<T extends { optionOff?: string }>(entries: readonly T[]): T[] {
  return entries.filter((e) => !e.optionOff);
}

/**
 * The key a layout field's key becomes on the campaign ("Use this sheet layout", fields.ts keyFromLabel): lower case,
 * "_" for anything else ("swordDrills" → "sworddrills"). '' for a key with no letters or digits.
 */
export function layoutKey(key: string): string {
  return key.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 36);
}

/**
 * A layout field's key as the campaign's fields may hold it (gate check 59): as the layout writes it (a field a test
 * or the GM made) and as "Use this sheet layout" made it. Every gate keyed by a layout's keys holds both.
 */
export function layoutKeys(key: string): string[] {
  const made = layoutKey(key);
  return made && made !== key ? [key, made] : [key];
}

/** A sheet field as the setting's layouts and lists describe it: the option it needs, and the list it reads from. */
interface FieldOptionSource {
  kind: string;
  packEntryId: string;
  data: Record<string, unknown>;
  optionOff?: string;
}

/**
 * The sheet fields whose option is off (of-9), by key (both forms, `layoutKeys`): a sheet layout's field with an `option` the campaign hasn't
 * chosen, or one that reads from (`from`) a list switched off. Hidden everywhere (creation, the full sheet, the Player
 * screen); their values stay saved and come back with the option.
 */
export function fieldsOff(entries: readonly FieldOptionSource[], choices: Choices): Set<string> {
  const listsOff = new Set(entries.filter((e) => e.kind === 'traitList' && e.optionOff).map((e) => e.packEntryId));
  const off = new Set<string>();
  for (const layout of entries.filter((e) => e.kind === 'fieldTemplate' && !e.optionOff)) {
    for (const field of Array.isArray(layout.data.fields) ? layout.data.fields.filter(isRecord) : []) {
      const key = text(field.key);
      if (!key) continue;
      if (!optionSpecOn(field.option, choices) || (text(field.from) && listsOff.has(text(field.from)))) for (const k of layoutKeys(key)) off.add(k);
    }
  }
  return off;
}

/** The fields of a list (the campaign's field definitions) whose option is on, in their order. */
export function fieldsInPlay<T extends { key: string }>(fields: readonly T[], off: ReadonlySet<string> | undefined): T[] {
  return off && off.size > 0 ? fields.filter((f) => !off.has(f.key)) : [...fields];
}

/**
 * The sheet fields an option's choices add (of-9: the option's row in Rules says "Adds a field: …"), by the field's
 * label in the layout (its key when it has none). An option that adds none gives an empty list.
 */
export function fieldsAddedBy(entries: readonly FieldOptionSource[], optionId: string): string[] {
  const lists = new Set(entries.filter((e) => e.kind === 'traitList' && specOptions(entryOptionSpec(e.data)).includes(optionId)).map((e) => e.packEntryId));
  const names: string[] = [];
  for (const layout of entries.filter((e) => e.kind === 'fieldTemplate')) {
    for (const field of Array.isArray(layout.data.fields) ? layout.data.fields.filter(isRecord) : []) {
      if (!specOptions(field.option).includes(optionId) && !(text(field.from) && lists.has(text(field.from)))) continue;
      const name = text(field.label) || text(field.key);
      if (name && !names.includes(name)) names.push(name);
    }
  }
  return names;
}

/** An option's words with the fields it adds (of-9): "… Adds a field: Moon mark." ("Adds fields: …" for several). */
export function withFieldsAdded(notes: string, fields: readonly string[]): string {
  if (fields.length === 0) return notes;
  const added = `${fields.length === 1 ? 'Adds a field' : 'Adds fields'}: ${fields.join(', ')}.`;
  return notes.trim() ? `${notes.trim()} ${added}` : added;
}

/**
 * Who a sheet field is for (07 `fields[].forClasses`, `fields[].forRaces`; cs-3, of-3, bq3-11): the class and kindred
 * ids a layout field names. A field naming neither isn't listed. Read once with the setting (settingInPlay.ts).
 */
export interface FieldFor {
  classes: string[];
  races: string[];
}

/** A list of ids as a pack writes it: a list of words, or one word; anything else names none. */
const idsOf = (value: unknown): string[] => (Array.isArray(value) ? value.map(text).filter(Boolean) : text(value) ? [text(value)] : []);

/** The sheet fields only some classes or kindreds are asked, by key (both forms, `layoutKeys`), from the layouts in play (the first layout naming a key wins). */
export function fieldsFor(entries: readonly FieldOptionSource[]): Map<string, FieldFor> {
  const out = new Map<string, FieldFor>();
  for (const layout of entries.filter((e) => e.kind === 'fieldTemplate' && !e.optionOff)) {
    for (const field of Array.isArray(layout.data.fields) ? layout.data.fields.filter(isRecord) : []) {
      const key = text(field.key);
      const gate = { classes: idsOf(field.forClasses), races: idsOf(field.forRaces) };
      if (key && !out.has(key) && (gate.classes.length > 0 || gate.races.length > 0)) for (const k of layoutKeys(key)) if (!out.has(k)) out.set(k, gate);
    }
  }
  return out;
}

/** An entry as `idsOfRef` reads it, to match a renamed class or kindred. */
type RefEntry = { kind: string; packEntryId: string; data?: unknown };

/** The character a field is judged for: their class and kindred ids (null while not picked, or freeform). */
export interface FieldWho {
  classRef: string | null;
  raceRef: string | null;
}

/**
 * Whether a field applies to this character (cs-3): its classes, when it lists any, include theirs, and its kindreds
 * theirs. A class or kindred not picked yet (or a freeform character without one) hides nothing: there is nothing to
 * judge by, and the field may still be wanted. One exception (cl-6): a character with a class and no kindred (a plain
 * class in the "class is the race" method) has no kindred to pick, so no kindred matches and a `forRaces` field is hidden.
 */
export function fieldForCharacter(gate: FieldFor | undefined, who: FieldWho | null | undefined, all?: readonly RefEntry[]): boolean {
  if (!gate || !who) return true;
  // With the setting's entries, a renamed class or kindred is matched by every id it goes by (`idsOfRef`, #315).
  const named = (ids: readonly string[], kind: string, ref: string) => idsOfRef(all ?? [], kind, ref).some((id) => ids.includes(id));
  if (gate.classes.length > 0 && who.classRef && !named(gate.classes, 'class', who.classRef)) return false;
  if (gate.races.length > 0 && who.classRef && !who.raceRef) return false;
  if (gate.races.length > 0 && who.raceRef && !named(gate.races, 'race', who.raceRef)) return false;
  return true;
}

/**
 * Whether nothing says yet if a field is this character's (#2658): it is for some classes or kindreds only, and theirs
 * isn't known (a freeform character). It stays on the page and may stay empty, though its layout asks for it.
 */
export function fieldUnsure(gate: FieldFor | undefined, who: FieldWho): boolean {
  return !!gate && ((gate.classes.length > 0 && !who.classRef) || (gate.races.length > 0 && !who.raceRef));
}

/**
 * The sheet fields hidden for one character, by key: those whose option is off (of-9) and those not for their class
 * or kindred (cs-3). Hidden everywhere (creation, the full sheet, the Player screen, the cards), their values kept and
 * shown again when they apply (a change of class back). Pass it to `fieldsInPlay`.
 */
export function fieldsOffFor(setting: { fieldsOff?: ReadonlySet<string>; fieldsFor?: ReadonlyMap<string, FieldFor>; all?: readonly RefEntry[] } | null | undefined, who: FieldWho | null | undefined): ReadonlySet<string> | undefined {
  const optionOff = setting?.fieldsOff;
  const gates = setting?.fieldsFor;
  if (!gates || gates.size === 0 || !who) return optionOff;
  const off = new Set(optionOff ?? []);
  for (const [key, gate] of gates) if (!fieldForCharacter(gate, who, setting.all)) off.add(key);
  return off;
}
