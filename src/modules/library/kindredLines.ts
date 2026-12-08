// Which kindred abilities a rule gives (spec kindred-abilities-line, seam 1; ka-1 to ka-5, ka-8, ka-9). Pure: the
// rule rows (ruleRows.tsx RuleRow) draw its lines, and the "Change <rule>?" pop-up its gains and losses.
//   "Gives" is read by `raceInPlay` itself (raceOptions.ts), never by a second parser of option keys: choice C of rule R
// gives kindred K ability A when A is among K's abilities read with R at C, and not among them with R at some other
// choice of R, the other rules at the campaign's choices. So both ways a pack writes it count (`optionalAbilities`
// behind `whenOption`, a `byOption`'s abilities; ka-2), a key naming several choices counts for each (of-12), a key
// with no choice reads the `on` choice, and a cross-pack key counts on the rule of the pack it names (cl-1), as long
// as the rule's `keys` hold its pack's key (campaignSetting.ts `ruleChoiceKeys`). Lifted limits and score changes are
// never on a line: only abilities are compared. An ability the kindred has by its own `abilities` is never given.
//   The kindreds passed are the allowed ones only (ka-4), each as the pack wrote it (not the setting's `all`, which
// already carries the current choice's abilities): `kindredsOf` on Rules for this campaign, `kindredsAllowedAt` on set-up step 3.
import { gateOf, withRequiredGroups } from './campaignAllowed.ts';
import { optionGate, packChoiceKey } from './optionGate.ts';
import { raceInPlay } from './raceOptions.ts';
import { switchChoices } from './ruleChoices.ts';
import { choiceOf } from './ruleGroups.ts';
import { readOptions, type Choices } from './options.ts';
import type { PackEntry } from './packFile.ts';
import { traitNoteWords } from './ruleText.ts';
import type { PackAllowing } from './settingChapters.ts';

/** A kindred as the pack wrote it: its id, its name, its fields (byOption and optionalAbilities unread). */
export interface KindredInput {
  id: string;
  name: string;
  data: Record<string, unknown>;
}

/** The rule a line is read for: its choices in its order, the keys its choice is held under, and its current choice. */
export interface RuleInput {
  choices: readonly { id: string; name: string }[];
  /**
   * The keys of the campaign's choices that hold this rule's choice: its bare id (when it is the copy the bare id
   * reads) and its pack's keys (`packChoiceKey`), so every key form reads the choice being tried.
   */
  keys: readonly string[];
  /** The rule's current choice; null when a clash callout decides it ("Decided above"): every giving choice then reads "Choosing …". */
  current: string | null;
}

/** An ability a choice gives: its name and its fields as the pack wrote them (the pop-up shows its words). */
export interface GivenAbility {
  name: string;
  data: Record<string, unknown>;
}

/** One kindred on a line: its name and the abilities given, in the pack's order. */
export interface KindredGift {
  id: string;
  name: string;
  abilities: GivenAbility[];
}

/** One line of a rule's row: the choices that give the same, and what they give, kindreds in the pack's order. */
export interface KindredLine {
  /** The choices' ids, in the rule's order. */
  choices: string[];
  /** How the line opens (ka-5): the current choice; an off switch turned on; any other choice. */
  opening: 'current' | 'turnOn' | 'choosing';
  gifts: KindredGift[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The kindred's abilities, by name, read for these choices, each with its fields; in the order `raceInPlay` keeps. */
function abilitiesAt(kindred: KindredInput, choices: Readonly<Choices>): Map<string, Record<string, unknown>> {
  const list = raceInPlay(kindred.data, choices).abilities;
  const out = new Map<string, Record<string, unknown>>();
  for (const ability of Array.isArray(list) ? list : []) {
    if (isRecord(ability) && typeof ability.name === 'string' && ability.name.trim() && !out.has(ability.name)) out.set(ability.name, ability);
  }
  return out;
}

/** The names of the kindred's own abilities: never "given". */
const ownNames = (kindred: KindredInput): Set<string> =>
  new Set((Array.isArray(kindred.data.abilities) ? kindred.data.abilities : []).flatMap((a) => (isRecord(a) && typeof a.name === 'string' ? [a.name] : [])));

/** The campaign's choices with the rule at this choice, under every key it is held by. */
const withRule = (choices: Readonly<Choices>, rule: RuleInput, choiceId: string): Choices => ({ ...choices, ...Object.fromEntries(rule.keys.map((k) => [k, choiceId])) });

/**
 * The rule's lines (ka-1 to ka-5): for each choice that gives, the allowed kindreds and the abilities it gives;
 * choices that give the same make one line. The current choice's line first, then the others in the rule's order.
 * None when no choice gives (a rule that gives nothing has no line).
 */
export function kindredAbilityLines(kindreds: readonly KindredInput[], choices: Readonly<Choices>, rule: RuleInput): KindredLine[] {
  if (rule.choices.length < 2 || rule.keys.length === 0) return [];
  const read = kindreds.map((kindred) => ({ kindred, own: ownNames(kindred), at: rule.choices.map((c) => abilitiesAt(kindred, withRule(choices, rule, c.id))) }));
  const giftsOf = (index: number): KindredGift[] =>
    read.flatMap(({ kindred, own, at }) => {
      const abilities = [...at[index]!].filter(([name]) => !own.has(name) && at.some((other, i) => i !== index && !other.has(name))).map(([name, data]) => ({ name, data }));
      return abilities.length > 0 ? [{ id: kindred.id, name: kindred.name, abilities }] : [];
    });
  const sameAs = (gifts: KindredGift[]) => JSON.stringify(gifts.map((g) => [g.id, g.abilities.map((a) => a.name)]));
  const groups: { choices: string[]; gifts: KindredGift[]; same: string }[] = [];
  rule.choices.forEach((choice, index) => {
    const gifts = giftsOf(index);
    if (gifts.length === 0) return;
    const same = sameAs(gifts);
    const group = groups.find((g) => g.same === same);
    if (group) group.choices.push(choice.id);
    else groups.push({ choices: [choice.id], gifts, same });
  });
  const pair = switchChoices(rule.choices);
  const lines = groups.map(({ choices: ids, gifts }): KindredLine => {
    const opening = rule.current !== null && ids.includes(rule.current) ? 'current' : rule.current !== null && pair && rule.current === pair.off && ids.length === 1 && ids[0] === pair.on ? 'turnOn' : 'choosing';
    return { choices: ids, opening, gifts };
  });
  return [...lines.filter((l) => l.opening === 'current'), ...lines.filter((l) => l.opening !== 'current')];
}

/** Names joined as the line says them: "A"; "A and B"; "A, B and C" (`or` for choices). */
export function joinNames(names: readonly string[], last = 'and'): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} ${last} ${names[names.length - 1]}`;
}

/**
 * The longest a line's words are before it is cut (spec choice, 09-new): the opening, names and separators, and the
 * full stop or the comma before the link. Page 73's row 4: 130 with its fifth name, 144 with the sixth.
 */
export const LINE_CUT = 140;

/** A line as the row says it: its opening, each kindred and its abilities in words, and how many are not named. */
export interface KindredLineWords {
  /** "Also gives", "Turning it on also gives", "Choosing Open also gives", "Choosing Some or Open also gives". */
  opening: string;
  /** Each kindred named, its abilities in words ("Bog sight and Reed step"; on a cut line "Mire walk, Eel grip"). */
  kindreds: { name: string; abilities: string }[];
  /** The abilities not named (the link's "and N more ›"); 0 when the line is whole. */
  more: number;
  /** The whole line as read: ending with a full stop, or on a cut line ", and N more ›". */
  text: string;
}

/** The line's opening words (ka-5). */
export function lineOpening(line: KindredLine, rule: Pick<RuleInput, 'choices'>): string {
  if (line.opening === 'current') return 'Also gives';
  if (line.opening === 'turnOn') return 'Turning it on also gives';
  const names = line.choices.map((id) => rule.choices.find((c) => c.id === id)?.name ?? id);
  return `Choosing ${joinNames(names, 'or')} also gives`;
}

/**
 * The line's words (ka-5, ka-9, ka-3): the opening; each kindred, a colon, its abilities ("A, B and C"); kindreds
 * separated by "; "; a full stop. Words past `LINE_CUT` characters are cut: whole names in order while the words stay
 * within it (at least one), all joined by ", ", ending ", and N more ›" (N the abilities not named). The same at every width.
 */
export function kindredLineWords(line: KindredLine, rule: Pick<RuleInput, 'choices'>): KindredLineWords {
  const opening = lineOpening(line, rule);
  const body = (kindreds: { name: string; abilities: string }[]) => `${opening} ${kindreds.map((k) => `${k.name}: ${k.abilities}`).join('; ')}`;
  const whole = line.gifts.map((g) => ({ name: g.name, abilities: joinNames(g.abilities.map((a) => a.name)) }));
  const flatCount = line.gifts.reduce((n, g) => n + g.abilities.length, 0);
  // One name alone is never cut: there is nothing for the link to count.
  if (body(whole).length + 1 <= LINE_CUT || flatCount <= 1) return { opening, kindreds: whole, more: 0, text: `${body(whole)}.` };
  // The first n names, in order, each kindred with the names of its own among them; every name joined by ", ".
  const flat = line.gifts.flatMap((g, k) => g.abilities.map((a) => ({ k, name: a.name })));
  const firstOf = (n: number) =>
    line.gifts.flatMap((g, k) => {
      const names = flat.slice(0, n).filter((f) => f.k === k).map((f) => f.name);
      return names.length > 0 ? [{ name: g.name, abilities: names.join(', ') }] : [];
    });
  let count = 1;
  // At least one name left for the link: "and 0 more" is never said.
  while (count < flat.length - 1 && body(firstOf(count + 1)).length + 1 <= LINE_CUT) count += 1;
  const kindreds = firstOf(count);
  const more = flat.length - count;
  return { opening, kindreds, more, text: `${body(kindreds)}, and ${more} more ›` };
}

/**
 * The "and N more ›" pop-up's title (ka-7; B1, ruled at sitting B): "<rule> also gives" for the current choice's
 * line; otherwise the line's opening after the rule's name, "Old pacts: choosing Open also gives".
 */
export function kindredPopUpTitle(ruleName: string, opening: string): string {
  if (opening === 'Also gives') return `${ruleName} also gives`;
  return `${ruleName}: ${opening.charAt(0).toLowerCase()}${opening.slice(1)}`;
}

/** What a change does to one kindred's abilities: those gained and those lost, by name, in the pack's order. */
export interface KindredChange {
  id: string;
  name: string;
  gained: string[];
  lost: string[];
}

/**
 * Per allowed kindred, the abilities gained and lost when the campaign's choices go from `before` to `after` (ka-8:
 * the whole plan, the rule chosen and every add-on it moves). Kindreds with neither are left out.
 */
export function kindredChanges(kindreds: readonly KindredInput[], before: Readonly<Choices>, after: Readonly<Choices>): KindredChange[] {
  return kindreds.flatMap((kindred) => {
    const was = abilitiesAt(kindred, before);
    const now = abilitiesAt(kindred, after);
    const gained = [...now.keys()].filter((name) => !was.has(name));
    const lost = [...was.keys()].filter((name) => !now.has(name));
    return gained.length > 0 || lost.length > 0 ? [{ id: kindred.id, name: kindred.name, gained, lost }] : [];
  });
}

/** The "Change <rule>?" pop-up's sentences (ka-8): per kindred, "<Kindred> characters gain A and B." then "… lose C."; never cut. */
export function kindredChangeWords(changes: readonly KindredChange[]): string[] {
  return changes.flatMap((c) => [
    ...(c.gained.length > 0 ? [`${c.name} characters gain ${joinNames(c.gained)}.`] : []),
    ...(c.lost.length > 0 ? [`${c.name} characters lose ${joinNames(c.lost)}.`] : []),
  ]);
}

/**
 * The allowed kindreds as the pack wrote them, on Rules for this campaign: the races among the campaign's entries in
 * play (`entriesInPlay` of the setting's `all`, as `kindsIn` reads it), each the copy the stack keeps, its fields read
 * from the raw entries (the same pack and id). In the setting's order.
 */
export function kindredsOf(
  inPlay: readonly { kind: string; packId: string; packEntryId: string; name: string }[],
  raw: readonly { kind: string; packId: string; packEntryId: string; data: Record<string, unknown> }[],
): KindredInput[] {
  return inPlay.flatMap((entry) => {
    if (entry.kind !== 'race') return [];
    const own = raw.find((r) => r.kind === 'race' && r.packId === entry.packId && r.packEntryId === entry.packEntryId);
    return own ? [{ id: entry.packEntryId, name: entry.name, data: own.data }] : [];
  });
}

/**
 * The kindreds set-up step 3 allows, as the pack wrote them (kindred abilities line, ka-4): a race some attached pack
 * allows through the gate `kindsAllowed` reads (`optionGate(entry, choices, gate).inPlay`). One per id: the first copy
 * in the packs' order, so the caller passes them top of the stack first. Its name is its entry's `name`, else its
 * data's, else its id.
 */
export function kindredsAllowedAt(packs: readonly (PackAllowing & { entries: readonly { name?: string }[] })[]): { id: string; name: string; data: Record<string, unknown> }[] {
  const out = new Map<string, { id: string; name: string; data: Record<string, unknown> }>();
  for (const pack of withRequiredGroups(packs)) {
    const gate = gateOf(pack);
    for (const entry of pack.entries) {
      if (entry.kind !== 'race' || out.has(entry.packEntryId) || !optionGate(entry, pack.optionChoices, gate).inPlay) continue;
      const named = (entry as { name?: unknown }).name ?? entry.data.name;
      out.set(entry.packEntryId, { id: entry.packEntryId, name: typeof named === 'string' && named.trim() ? named : entry.packEntryId, data: entry.data });
    }
  }
  return [...out.values()];
}

/** An ability's words in the "and N more ›" pop-up (ka-7): its `note` (plain words or blocks), else its `blurb`; '' for none (C5: the name alone). */
export function abilityWords(data: Record<string, unknown>): string {
  const note = traitNoteWords(data.note);
  if (note) return note;
  return typeof data.blurb === 'string' ? data.blurb.trim() : '';
}

/** A rule row's line, ready to draw (ka-1, ka-3, ka-7): its words, its pop-up's title, and what it gives (each ability with its fields). */
export interface RowKindredLine {
  words: KindredLineWords;
  title: string;
  gifts: KindredGift[];
}

/**
 * What a screen reads its rule rows' lines from (spec kindred-abilities-line, "The three places that draw the row"):
 * the allowed kindreds as the packs wrote them, the campaign's choices with the pack keys, and the keys one pack's rule
 * is held under. `lines` gives a row's lines, each rule read once for its choice (the row draws on every render).
 */
export interface KindredReading {
  lines: (packId: string, rule: { id: string; name: string; choices: RuleInput['choices'] }, current: string | null) => RowKindredLine[];
}

/** The reading from its three parts (Rules for this campaign and set-up step 3 each build their own). */
export function kindredReading(kindreds: readonly KindredInput[], choices: Readonly<Choices>, keysOf: (packId: string, optionId: string) => readonly string[]): KindredReading {
  const kept = new Map<string, RowKindredLine[]>();
  return {
    lines(packId, rule, current) {
      if (kindreds.length === 0) return [];
      const key = JSON.stringify([packId, rule.id, rule.name, current, rule.choices.map((c) => [c.id, c.name])]);
      const known = kept.get(key);
      if (known) return known;
      const input: RuleInput = { choices: rule.choices, keys: keysOf(packId, rule.id), current };
      const lines = kindredAbilityLines(kindreds, choices, input).map((line) => {
        const words = kindredLineWords(line, input);
        return { words, title: kindredPopUpTitle(rule.name, words.opening), gifts: line.gifts };
      });
      kept.set(key, lines);
      return lines;
    },
  };
}

/**
 * Set-up step 3's reading (ka-6): the kindreds the picked packs allow (`kindredsAllowedAt`), and their draft choices
 * as an attached campaign would hold them: each rule's choice (its default when none is made) under its bare id, the
 * top pack's copy first, and under its pack's keys (`packChoiceKey`, its `metaId` and `refId`; cl-1). The packs come
 * top of the stack first (`setupOrder`).
 */
export function setupKindredReading(packs: readonly (PackAllowing & { packId: string; entries: readonly { name?: string }[] })[]): KindredReading {
  const choices: Choices = {};
  const keys = new Map<string, string[]>();
  for (const pack of packs) {
    for (const rule of readOptions(pack.entries.filter((e) => e.kind === 'option') as PackEntry[])) {
      const chosen = choiceOf(rule, pack.optionChoices);
      const own: string[] = [];
      if (!(rule.id in choices)) {
        choices[rule.id] = chosen;
        own.push(rule.id);
      }
      for (const ref of new Set([pack.metaId, pack.refId])) {
        if (!ref) continue;
        choices[packChoiceKey(ref, rule.id)] = chosen;
        own.push(packChoiceKey(ref, rule.id));
      }
      keys.set(JSON.stringify([pack.packId, rule.id]), own);
    }
  }
  return kindredReading(kindredsAllowedAt(packs), choices, (packId, optionId) => keys.get(JSON.stringify([packId, optionId])) ?? []);
}
