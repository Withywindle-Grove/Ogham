// Overlay patches (design/rulings/m5b-options-format-2-2026-11-03.md of-13; m5b-builder-questions-3-2026-11-04.md
// bq3-17, "of-14"; docs/07 "Patches in detail"): a pack's `patches[]`, one library entry each (kind `patch`),
//   { byOption: "<option>=<choice>[,…]", match: { kind, category?, ids? }, change: { "<path>": value | { delta } | { times } } }
//   or `option: null` in place of `change` (the matched entries don't exist under those choices).
// The shared option reader applies them where the campaign's setting is read (campaignSetting.ts), after each entry's
// own `byOption`, to every attached pack's entries (the winning copy included); and the Pack applies the same patches
// to a carried line's own copy of its item (its details), so AC and damage follow the choice in play.
//   `change` names a dotted path ("armour.ac"); `{ delta }` adds (on dice, to the modifier: "1d8" −1 → "1d8−1"),
//   `{ times }` multiplies; a path the entry lacks changes nothing (`pack:check` says so), except that a set value
//   creates the missing keys on its way, or a whole missing section, never a list as the value (pf-19, F3; patchPath.ts reads the path).
//   ZS-T1 (cl-3, ticket #607): a path may name a list member, `abilities[id=x].level` or `abilities[name=X].level` (set
//   only); `{ append }` adds at the end of a list the entry has, `{ remove }` takes members out by id, else name, else
//   value; a new section may hold lists. A member the entry lacks is never guessed: that change isn't made there, and
//   the result's `missing` names it (the import preview shows it; pack:check --stack names it too). Several patches on one
//   path: deltas add, multipliers stack, and a set value follows the pack highest in the stack. Every figure a patch
//   changes names it ("AC −1 · Bronze, Mire zine"). Pure; nothing here touches the database.
import { byOptionKeyOn, packChoiceKey, specParts, type Choices } from './optionGate.ts';
import { hiddenByKind, missingMember, namesMember, planSet, readPath, splitSteps, memberStep, type MemberStep } from './patchPath.ts';
import { resolveReplaced } from './stack.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const whole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);

export type PatchChange =
  | { kind: 'delta'; by: number }
  | { kind: 'times'; by: number }
  | { kind: 'set'; value: unknown }
  /** ZS-T1: members added at the end of a list the entry has. */
  | { kind: 'append'; values: unknown[] }
  /** ZS-T1: members taken out of a list, each named by its id, else its name, else its value. */
  | { kind: 'remove'; names: (string | number)[] };

export interface Patch {
  /** The pack the patch comes from, and its words for the breakdown ("Mire zine"). */
  packId: string;
  packName: string;
  packEntryId: string;
  /** The choices it applies under ("mire-metals=bronze", several comma-separated). */
  byOption: string;
  /** The part of `byOption` the campaign has chosen, for the breakdown's words (set by `patchesInPlay`); else all of it. */
  chosen: string;
  match: { kind: string; category: string | null; ids: string[] | null };
  /** Its changes by path; empty for a removal. */
  changes: { path: string; change: PatchChange }[];
  /** `option: null`: the matched entries don't exist under these choices. */
  removes: boolean;
  /** The pack's place in the stack (0 is the top): a set value from the pack on top wins. */
  rank: number;
}

/** One figure a patch changed, for the breakdown: "AC −1 · Bronze, Mire zine". */
export interface PatchLine {
  path: string;
  text: string;
}

export interface Patched<T> {
  data: T;
  /** Each figure's line, in the order applied; empty when nothing changed. */
  lines: PatchLine[];
  /** The byOption spec of the patch that removes the entry; '' when none does. */
  removedBy: string;
  /** A line for each change not made because it names a list member the entry lacks (ZS-T1, never guessed). */
  missing: string[];
}

const wordOrNumber = (value: unknown): value is string | number => (typeof value === 'string' && value.trim() !== '') || (typeof value === 'number' && Number.isFinite(value));

/**
 * One change as the pack writes it: a plain value sets, `{ delta }` adds, `{ times }` multiplies, `{ append }` and
 * `{ remove }` change a list (ZS-T1). Null for a malformed one (pack:check notes it): an append and a remove together,
 * an append of nothing, a remove that names no words or numbers.
 */
function readChange(value: unknown): PatchChange | null {
  if (isRecord(value) && ('append' in value || 'remove' in value)) {
    if ('append' in value && 'remove' in value) return null;
    if ('append' in value) return value.append === null || value.append === undefined ? null : { kind: 'append', values: Array.isArray(value.append) ? value.append : [value.append] };
    const names = wordOrNumber(value.remove) ? [value.remove] : value.remove;
    return Array.isArray(names) && names.length > 0 && names.every(wordOrNumber) ? { kind: 'remove', names: names.map((n) => (typeof n === 'string' ? n.trim() : n)) } : null;
  }
  if (isRecord(value) && ('delta' in value || 'times' in value)) {
    if ('delta' in value) return whole(value.delta) ? { kind: 'delta', by: value.delta } : null;
    return whole(value.times) ? { kind: 'times', by: value.times } : null;
  }
  return { kind: 'set', value };
}

/** The id an entry has now: the id itself while an entry has it, else the entry whose `replaces` names it (resolveReplaced). */
function idNow(entries: readonly { kind: string; packEntryId: string; data: Record<string, unknown> }[], kind: string, id: string): string {
  if (entries.some((e) => e.kind === kind && e.packEntryId === id)) return id;
  return resolveReplaced(entries, kind, id)?.packEntryId ?? id;
}

/**
 * A campaign's patches from its entries of kind `patch`, with each pack's name for the breakdown and its rank in the
 * stack (`packs`, top first). Malformed patches (no byOption, no match kind, neither change nor `option: null`) are
 * left out: `pack:check` reports them.
 */
export function readPatches(
  entries: readonly { kind: string; packId: string; packEntryId: string; data: Record<string, unknown> }[],
  packs: readonly { packId: string; name: string; shortName?: string }[],
): Patch[] {
  const out: Patch[] = [];
  for (const entry of entries) {
    if (entry.kind !== 'patch') continue;
    const data = entry.data;
    const byOption = text(data.byOption);
    const match = isRecord(data.match) ? data.match : null;
    const kind = match ? text(match.kind) : '';
    if (!byOption || !kind || specParts(byOption).some((p) => !p.choice)) continue;
    const removes = 'option' in data && data.option === null;
    const changes = isRecord(data.change)
      ? Object.entries(data.change).flatMap(([path, value]) => {
          const change = readChange(value);
          // A list member is reached by a set (not of null), an append or a remove only (ZS-T1): else nothing changes.
          if (change && namesMember(path) && (change.kind === 'delta' || change.kind === 'times' || (change.kind === 'set' && change.value === null))) return [];
          return change && text(path) ? [{ path: text(path), change }] : [];
        })
      : [];
    if (!removes && changes.length === 0) continue;
    // An id no entry has, which an entry's `replaces` names, is that entry's (A-D12, #365): resolved once, here.
    const ids = Array.isArray(match!.ids) ? match!.ids.map(text).filter(Boolean).map((id) => idNow(entries, kind, id)) : null;
    const rank = packs.findIndex((p) => p.packId === entry.packId);
    const pack = packs[rank];
    out.push({
      packId: entry.packId,
      packName: pack?.shortName || pack?.name || entry.packId,
      packEntryId: entry.packEntryId,
      byOption,
      chosen: byOption,
      match: { kind, category: text(match!.category) || null, ids: ids && ids.length > 0 ? ids : null },
      changes: removes ? [] : changes,
      removes,
      rank: rank < 0 ? packs.length : rank,
    });
  }
  return out;
}

/**
 * The patches whose choices the campaign has made (byOption as a `byOption` key: any of its choices), each with the
 * choices in play as `chosen` ("mire-metals=bronze" of "mire-metals=bronze,mire-metals=bone"), for its words.
 */
export function patchesInPlay(patches: readonly Patch[], choices: Choices): Patch[] {
  return patches
    .filter((p) => byOptionKeyOn(p.byOption, choices))
    .map((p) => ({
      ...p,
      // A part naming another pack's option reads that pack's choice, under its pack's key (cl-1, packChoiceKey).
      chosen:
        specParts(p.byOption)
          .filter((part) => choices[part.pack ? packChoiceKey(part.pack, part.option) : part.option] === part.choice)
          .map((part) => `${part.pack ? `${part.pack}:` : ''}${part.option}=${part.choice}`)
          .join(',') || p.byOption,
    }));
}

/** Whether a patch's `match` names this entry: its kind, its category when given, its id when ids are listed. */
export function patchMatches(patch: Patch, entry: { kind: string; packEntryId: string; data: Record<string, unknown> }): boolean {
  if (entry.kind !== patch.match.kind) return false;
  if (patch.match.category !== null && text(entry.data.category) !== patch.match.category) return false;
  return patch.match.ids === null || patch.match.ids.includes(entry.packEntryId);
}

/**
 * The value at a dotted path, and whether the path is there at all (a field the entry lacks changes nothing). Own
 * fields only, never `__proto__`, `constructor` or `prototype` (pf-19; patchPath.ts).
 */
export function atPath(data: unknown, path: string): { found: boolean; value: unknown } {
  return readPath(data, path);
}

/**
 * A copy with the value at a dotted path replaced: the path is there, or planSet said its missing keys may be made
 * (each made as an object; never a list, never over a value, never a forbidden name).
 */
function withPath(data: Record<string, unknown>, path: string, value: unknown): Record<string, unknown> {
  const [head, ...rest] = splitSteps(path);
  if (!head) return data;
  // A member step (ZS-T1): a copy of the list with that member's copy changed (missingMember found it first).
  const member = memberStep(head);
  if (member) {
    const list = Array.isArray(data[member.list]) ? (data[member.list] as unknown[]) : [];
    const at = list.findIndex((m) => isRecord(m) && typeof m[member.by] === 'string' && (m[member.by] as string).trim() === member.value);
    if (at < 0) return data;
    const changed = rest.length === 0 ? value : withPath(list[at] as Record<string, unknown>, rest.join('.'), value);
    return { ...data, [member.list]: list.map((m, i) => (i === at ? changed : m)).filter((m) => m !== undefined) };
  }
  if (rest.length === 0) {
    if (value === undefined) {
      const kept = { ...data };
      delete kept[head];
      return kept;
    }
    return { ...data, [head]: value };
  }
  const inner = data[head];
  return { ...data, [head]: withPath(isRecord(inner) ? inner : {}, rest.join('.'), value) };
}

const DICE = /^\s*(\d*)\s*d\s*(\d+)\s*(?:([+\-−])\s*(\d+))?\s*$/i;

/** A dice expression with its modifier adjusted: "1d8" −1 → "1d8−1", "1d6+1" −1 → "1d6". Null when it isn't dice. */
export function adjustDice(dice: string, delta: number): string | null {
  const match = DICE.exec(dice);
  if (!match) return null;
  const modifier = (match[4] ? (match[3] === '+' ? 1 : -1) * Number(match[4]) : 0) + delta;
  const head = `${match[1] ?? ''}d${match[2]}`;
  return modifier === 0 ? head : modifier > 0 ? `${head}+${modifier}` : `${head}−${-modifier}`;
}

/**
 * The deltas the patches add at one path of an entry, summed: for a figure another rule sets first (a rules set's
 * every-weapon die, of-8), which then takes the patches' deltas after it ("d6" with −1 → "d6−1").
 */
export function deltaAt(entry: { kind: string; packEntryId: string; data: Record<string, unknown> }, patches: readonly Patch[], path: string): number {
  return patches
    .filter((p) => patchMatches(p, entry))
    .flatMap((p) => p.changes)
    .reduce((sum, { path: at, change }) => (at === path && change.kind === 'delta' ? sum + change.by : sum), 0);
}

/** The words for a path's figure: "AC", "Damage", "Price", "Weight", else the leaf as written. */
export function figureName(path: string): string {
  const leaf = path.split('.').pop() ?? path;
  if (/^armour\.(ac|aac|base)$/.test(path)) return 'AC';
  if (path === 'armour.acBonus') return 'AC bonus';
  if (path === 'armour.magicBonus') return 'Magic bonus';
  if (path === 'weapon.damage') return 'Damage';
  if (path === 'value' || /^value\./.test(path)) return 'Price';
  if (leaf === 'weightCoin') return 'Weight';
  if (leaf === 'slots') return 'Slots';
  return leaf.charAt(0).toUpperCase() + leaf.slice(1);
}

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
const shown = (value: unknown) => (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : JSON.stringify(value));

/**
 * The changes of several patches on one path, combined as ruled (bq3-17 (3)): a set value from the pack highest in
 * the stack (its patches in order; ties: the later patch), then the deltas added and the multipliers stacked. On a
 * number: set, then ×times, then +delta. On dice: only the deltas, on the modifier. A set of `null` removes the field.
 * Null when the value can't take the change (times on words), so nothing changes.
 */
function combine(value: unknown, applied: readonly { patch: Patch; change: PatchChange }[]): unknown {
  const sets = applied.filter((a) => a.change.kind === 'set').sort((a, b) => b.patch.rank - a.patch.rank);
  const set = sets.length > 0 ? sets[sets.length - 1]!.change : null;
  const delta = applied.reduce((sum, a) => (a.change.kind === 'delta' ? sum + a.change.by : sum), 0);
  const times = applied.reduce((product, a) => (a.change.kind === 'times' ? product * a.change.by : product), 1);
  let now: unknown = set && set.kind === 'set' ? set.value : value;
  if (typeof now === 'number') return now * times + delta;
  if (typeof now === 'string' && delta !== 0) {
    const dice = adjustDice(now, delta);
    if (dice === null) return set ? now : null;
    now = dice;
  }
  if (typeof now === 'string' && times !== 1 && !set) return null;
  return now === null ? undefined : now;
}

/** Whether a list member is the one a remove names: by its id, its name, or (a word or number) its value. */
function named(member: unknown, name: string | number, by: 'id' | 'name' | 'value'): boolean {
  if (by === 'value') return member === name;
  return isRecord(member) && typeof member[by] === 'string' && (member[by] as string).trim() === name;
}

/** The members a remove takes out of `list`: each name by its id, else its name, else its value; the names found nowhere. */
function removing(list: readonly unknown[], names: readonly (string | number)[]): { kept: unknown[]; notFound: (string | number)[] } {
  const notFound: (string | number)[] = [];
  let kept = [...list];
  for (const name of names) {
    const by = (['id', 'name', 'value'] as const).find((b) => kept.some((m) => named(m, name, b)));
    if (by) kept = kept.filter((m) => !named(m, name, by));
    else notFound.push(name);
  }
  return { kept, notFound };
}

/** The line for a change not made: `The Reed Zine’s change to Lantern Warden can’t find “Read runes” in its abilities, so it isn’t made.` */
function missingLine(patch: Patch, entry: { packEntryId: string; data: Record<string, unknown> }, list: string, member: string | number): string {
  return `${patch.packName}’s change to ${text(entry.data.name) || entry.packEntryId} can’t find “${member}” in its ${list}, so it isn’t made.`;
}

/** The list a path ends at, for the words: "abilities[id=x].tags" → "tags", "weapons.allowed" → "allowed". */
const listName = (path: string) => {
  const last = splitSteps(path).at(-1) ?? path;
  return memberStep(last)?.list ?? last;
};

/**
 * An entry's fields with the patches that match it applied (of-13, bq3-17), with a line for every figure changed,
 * and the choice (`chosen`) of the patch that removes it. The same object back when no patch touches it. `choiceName`
 * gives the words for a byOption spec ("Bronze"); the line names the figure, the change and the source: "AC −1 ·
 * Bronze, Mire zine" for a delta, "Price ×10 · …" for a multiplier, "AC 5 · …" for a set value, "UsableBy adds
 * lantern-warden · …" for an append. A change into a list member the entry lacks isn't made, and `missing` names it.
 */
export function applyPatches<T extends Record<string, unknown>>(
  entry: { kind: string; packEntryId: string; data: T },
  patches: readonly Patch[],
  choiceName: (byOption: string) => string = (spec) => spec,
): Patched<T> {
  const matching = patches.filter((p) => patchMatches(p, entry));
  if (matching.length === 0) return { data: entry.data, lines: [], removedBy: '', missing: [] };
  const removedBy = matching.find((p) => p.removes)?.chosen ?? '';
  const byPath = new Map<string, { patch: Patch; change: PatchChange }[]>();
  for (const patch of matching) for (const { path, change } of patch.changes) byPath.set(path, [...(byPath.get(path) ?? []), { patch, change }]);
  let data: Record<string, unknown> = entry.data;
  const lines: PatchLine[] = [];
  const missing: string[] = [];
  for (const [path, applied] of byPath) {
    // A field the kind hides from players by name is never touched, by any operation (pf-19a, widened).
    if (hiddenByKind(entry.kind, path)) continue;
    // A member the entry lacks (ZS-T1): never guessed; each change on that path is named and not made.
    const lacking: MemberStep | null = missingMember(data, path);
    if (lacking) {
      for (const { patch } of applied) missing.push(missingLine(patch, entry, lacking.list, lacking.value));
      continue;
    }
    const at = atPath(data, path);
    const name = figureName(path);
    const plain = applied.filter((a) => a.change.kind !== 'append' && a.change.kind !== 'remove');
    // Appends and removes in stack order, lowest first (the highest rank first; a pack's own in its order).
    const listOps = applied.filter((a) => a.change.kind === 'append' || a.change.kind === 'remove').sort((a, b) => b.patch.rank - a.patch.rank);
    let next: unknown = at.value;
    const said: PatchLine[] = [];
    if (plain.length > 0) {
      // A set that would add a section a rules set doesn't have, or that its path refuses, changes nothing (pf-19, pf-19a).
      // The set that wins (the pack highest in the stack), so a value that would make a list is refused (F3).
      const winner = plain.filter((a) => a.change.kind === 'set').sort((a, b) => b.patch.rank - a.patch.rank).at(-1)?.change;
      const plan = winner?.kind === 'set' ? planSet(data, path, entry.kind, winner.value) : null;
      // A path the entry lacks: only a set value makes it (pf-19); anything else changes nothing there.
      const makes = plain.some((a) => a.change.kind === 'set' && a.change.value !== null) && plan?.kind === 'create';
      const combined = plan?.kind === 'refused' || (!at.found && !makes) ? null : combine(at.value, plain);
      if (combined !== null && combined !== at.value) {
        next = combined;
        for (const { patch, change } of plain) {
          const what = change.kind === 'delta' ? signed(change.by) : change.kind === 'times' ? `×${change.by}` : change.kind === 'set' && change.value === null ? 'off' : shown((change as { value: unknown }).value);
          said.push({ path, text: `${name} ${what}: ${choiceName(patch.chosen)}, ${patch.packName}` });
        }
      }
    }
    // An append or a remove changes a list the entry has (never makes one); a remove naming a member the list lacks is
    // not made, and named; so is a remove on a list the entry lacks, each member it names (as `pack:check --stack` does).
    for (const { patch, change } of listOps) {
      if (!Array.isArray(next)) {
        if (change.kind === 'remove') for (const member of change.names) missing.push(missingLine(patch, entry, listName(path), member));
        continue;
      }
      if (change.kind === 'append') {
        next = [...next, ...change.values];
        said.push({ path, text: `${name} adds ${change.values.map(shown).join(', ')}: ${choiceName(patch.chosen)}, ${patch.packName}` });
      } else if (change.kind === 'remove') {
        const { kept, notFound } = removing(next, change.names);
        if (notFound.length > 0) {
          for (const member of notFound) missing.push(missingLine(patch, entry, listName(path), member));
          continue;
        }
        next = kept;
        said.push({ path, text: `${name} removes ${change.names.map(shown).join(', ')}: ${choiceName(patch.chosen)}, ${patch.packName}` });
      }
    }
    if (next === at.value) continue;
    data = withPath(data, path, next);
    lines.push(...said);
  }
  return { data: data as T, lines, removedBy, missing };
}

/**
 * The import preview's lines (cl-3): each change a pack's patches can't make because it names a list member an entry
 * they match lacks, among the packs it would sit with and its own, whatever the choice; each line once.
 */
export function missingMemberLines(
  pack: { name: string; entries: readonly { kind: string; packEntryId: string; data: Record<string, unknown> }[] },
  others: readonly { name: string; entries: readonly { kind: string; packEntryId: string; data: Record<string, unknown> }[] }[],
): string[] {
  if (others.length === 0) return [];
  const own = pack.entries.map((e) => ({ ...e, packId: pack.name }));
  const theirs = others.flatMap((p) => p.entries.filter((e) => e.kind !== 'patch').map((e) => ({ ...e, packId: p.name })));
  const patches = readPatches([...theirs, ...own], [{ packId: pack.name, name: pack.name }]);
  if (patches.length === 0) return [];
  const lines = [...theirs, ...own].filter((e) => e.kind !== 'patch').flatMap((e) => applyPatches(e, patches).missing);
  return [...new Set(lines)];
}
