// The stand-in's copy of the conditions on a thing (KM1, #1869; …_km1_1869_conditions_stored.sql): put on by its owner or
// the GM, on part of a stack too, taken off again, and the Undo of a mark on part of a stack. Held to the database by
// src/testing/scenarios/thingConditions.scenario.ts.
// mirrors: private.guard_conditions from 20261230000170_pack_2193_review_fixes.sql
// mirrors: private.with_modifiers from 20261230000170_pack_2193_review_fixes.sql
// mirrors: private.own_effects from 20261230000150_pack_2229_own_modifiers.sql
// mirrors: private.may_mark_thing from 20261230000020_km1_1869_conditions_stored.sql
// mirrors: private.thing_condition from 20261230000020_km1_1869_conditions_stored.sql
// mirrors: private.marked_off_from from 20261230000020_km1_1869_conditions_stored.sql
// mirrors: public.mark_condition from 20261230000090_km1_marks_stay_in_container.sql
// mirrors: public.end_condition from 20261230000020_km1_1869_conditions_stored.sql
// mirrors: private.marked_part_of from 20261230000020_km1_1869_conditions_stored.sql
// mirrors: private.undo_marked_part from 20261230000020_km1_1869_conditions_stored.sql
import { NO_OWN_EFFECTS, OWN_EFFECT_KEYS, OWN_EFFECT_LIMITS } from '../../modules/inventory/thingConditions.ts';
import { plainLinks } from '../../modules/library/linkMarks.ts';
import { entryInPlay } from './entriesInPlay.ts';
import { sameFace } from './inventory.ts';

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

export interface ThingMarkTables {
  [table: string]: Row[];
  events: Row[];
  inventory_lines: Row[];
  actors: Row[];
  character_lights: Row[];
  campaign_packs: Row[];
  packs: Row[];
  library_entries: Row[];
  library_entry_secrets: Row[];
}

type OfferedTables = Pick<ThingMarkTables, 'campaign_packs' | 'packs' | 'library_entries' | 'library_entry_secrets'> & { [table: string]: Row[] };

export interface ThingMarkParts<Tag> {
  isGm(campaign: unknown): boolean;
  mayChangeCarrier(campaign: unknown, actor: unknown, location: unknown): boolean;
  /** The lines this request already wrote (private.request_join_done, private.made_by_request). */
  written(tag: Tag): Row[];
  /** public.split_inventory_line; `header`: the request's, as it was sent. */
  split(line: string, howMany: number, header: string | null): Promise<Result>;
  /** private.stack_joinable, and private.same_stack_name. */
  joinable(line: Row): boolean;
  sameName(a: unknown, b: unknown): boolean;
  moveCounted(from: unknown, to: unknown, howMany: number): void;
  log(before: Row | null, after: Row | null, tag: Tag, reverting?: Row): void;
  stale: Result;
}

/** The conditions on a line; a row seeded without the column has none. */
export const marksOn = (line: Row): Row[] => (Array.isArray(line.conditions) ? (line.conditions as Row[]) : []);

/** Whether a device writes the column itself, which the database refuses: only a split carries a line's conditions on. */
export const writesMarks = (change: Row, was: Row | null): boolean =>
  'conditions' in change && JSON.stringify(marksOn(change)) !== JSON.stringify(was ? marksOn(was) : []);

const refused = (message: string, code?: string): Result => ({ data: null, error: { message, ...(code ? { code } : {}) } });
const NOT_YOURS = refused("You don't have permission to do that.", '42501');
const CHANGED = refused("That's changed since. Undo the later change first.");
const qtyOf = (row: unknown) => Number((row as Row | null)?.qty ?? NaN);
const same = (a: unknown, b: unknown) => (a ?? null) === (b ?? null);

/** private.thing_condition: one of the setting's conditions for things, as it is offered here; null when it is not. */
function conditionOffered(tables: OfferedTables, campaign: unknown, id: unknown): { id: string; name: string; next: string | null } | null {
  const priority = (e: Row) => Number(tables.campaign_packs.find((cp) => cp.campaign_id === campaign && cp.pack_id === e.pack_id)?.priority ?? 0);
  const homebrew = (e: Row) => Number(tables.packs.find((p) => p.id === e.pack_id)?.kind === 'homebrew');
  const top = tables.library_entries
    .filter((e) => e.kind === 'condition' && e.pack_entry_id === id && tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === e.pack_id))
    .filter((e) => entryInPlay(tables, campaign, e, true))
    .sort((a, b) => homebrew(b) - homebrew(a) || priority(b) - priority(a))[0];
  if (!top) return null;
  const whole: Row = { ...((top.data ?? {}) as Row), ...((tables.library_entry_secrets.find((s) => s.id === top.id)?.data ?? {}) as Row) };
  const { gmOnly } = whole;
  const name = typeof whole.name === 'string' ? plainLinks(whole.name).trim().slice(0, 200) : '';
  if (whole.appliesTo !== 'item' || name === '' || (gmOnly && !(Array.isArray(gmOnly) && gmOnly.length === 0))) return null;
  return { id: String(top.pack_entry_id), name, next: (typeof whole.next === 'string' && whole.next.trim()) || null };
}

/** private.own_effects: a person's own effects as they are stored; null when one is no whole number within its limits. */
function ownEffects(effects: unknown): Row | null {
  if (effects == null) return {};
  if (typeof effects !== 'object' || Array.isArray(effects)) return null;
  const given = Object.entries(effects as Row).filter(([key]) => (OWN_EFFECT_KEYS as readonly string[]).includes(key)) as [keyof typeof NO_OWN_EFFECTS, unknown][];
  if (given.some(([key, n]) => !Number.isInteger(n) || (n as number) < OWN_EFFECT_LIMITS[key].min || (n as number) > OWN_EFFECT_LIMITS[key].max)) return null;
  return Object.fromEntries(given.filter(([key, n]) => n !== NO_OWN_EFFECTS[key]));
}

const isOwn = (mark: Row) => 'custom' in mark;
/** Whether two are the same modifier: the setting's by its id, a person's own by all it says. */
const sameMark = (a: Row, b: Row) =>
  isOwn(a) || isOwn(b)
    ? isOwn(a) && isOwn(b) && a.name === b.name && a.words === b.words && OWN_EFFECT_KEYS.every((key) => (a.effects as Row | undefined)?.[key] === (b.effects as Row | undefined)?.[key])
    : a.id === b.id;

/** private.with_modifiers: `now` with the modifiers of an item's data added; words when a person's own thing has a wrong one. */
export function withModifiers(tables: OfferedTables, campaign: unknown, now: readonly Row[], modifiers: unknown, strict: boolean): Row[] | string {
  const marks = [...now];
  for (const one of (Array.isArray(modifiers) ? modifiers : []) as Row[]) {
    let adding: Row;
    if (one.custom === true) {
      const name = plainLinks(String(one.name ?? '')).trim();
      const words = plainLinks(String(one.words ?? '')).trim();
      const effects = ownEffects(one.effects);
      const wrong = !effects
        ? 'What a modifier changes must be whole numbers.'
        : [...words].length > 500
          ? "A modifier's words are 500 characters at most."
          : name === '' || [...name].length > 60
            ? "A modifier's name is 1 to 60 characters."
            : null;
      if (wrong && strict) return wrong;
      if (wrong) continue;
      adding = { id: crypto.randomUUID(), custom: true, name, words, ...(Object.keys(effects!).length > 0 ? { effects } : {}) };
    } else {
      const offered = conditionOffered(tables, campaign, one.id);
      if (!offered && strict) return "That condition isn't one for things here.";
      if (!offered) continue;
      adding = { id: offered.id, name: offered.name };
    }
    if (marks.some((m) => sameMark(m, adding))) continue;
    if (marks.length >= 20) {
      if (strict) return 'A thing has 20 modifiers at most.';
      break;
    }
    marks.push(adding);
  }
  return marks;
}

/**
 * private.guard_conditions: the modifiers in a line's item data become its conditions, and leave the data. Words when
 * refused. `told`: a tell brings them, and each says so (`brought`).
 */
export function modifiersMoved(tables: OfferedTables, line: Row, { splitting = false, told = false }: { splitting?: boolean; told?: boolean } = {}): string | null {
  const data = line.item_data as Row | null;
  if (!data || typeof data !== 'object' || !('modifiers' in data)) return null;
  if (!splitting) {
    const had = marksOn(line);
    const strict = !line.library_entry_id && !line.source_pack_id;
    const marks = withModifiers(tables, line.campaign_id, had, data.modifiers, strict);
    if (typeof marks === 'string') return marks;
    line.conditions = told && !strict ? marks.map((m, at) => (at < had.length ? m : { ...m, brought: true })) : marks;
  }
  line.item_data = Object.fromEntries(Object.entries(data).filter(([key]) => key !== 'modifiers'));
  return null;
}

/** private.guard_conditions: a line's conditions without those a tell brought, once the GM hides something of it again. */
export const modifiersHidden = (line: Row): Row[] => marksOn(line).filter((m) => m.brought !== true);

export function thingMarks<Tag>(tables: ThingMarkTables, parts: ThingMarkParts<Tag>) {
  const lineOf = (id: unknown) => tables.inventory_lines.find((l) => l.id === id);
  const mayMark = (line: Row) => parts.isGm(line.campaign_id) || (!!line.actor_id && parts.mayChangeCarrier(line.campaign_id, line.actor_id, null));
  const withRequest = (event: Row) =>
    tables.events.filter((e) => e.request_id && e.request_id === event.request_id && e.actor_user_id === event.actor_user_id && e.target_table === 'inventory_lines');

  const change = (line: Row, patch: Row, tag: Tag, reverting?: Row) => {
    const was = structuredClone(line);
    Object.assign(line, patch, { version: Number(line.version ?? 1) + 1 });
    parts.log(was, structuredClone(line), tag, reverting);
  };
  const remove = (line: Row, tag: Tag, reverting?: Row) => {
    tables.inventory_lines.splice(tables.inventory_lines.indexOf(line), 1);
    parts.log(structuredClone(line), null, tag, reverting);
  };

  async function markCondition(args: Row, tag: Tag, header: string | null): Promise<Result> {
    const before = parts.written(tag);
    if (before.length > 0) return { data: before.find((e) => !e.before)?.target_id ?? args.line, error: null };
    const thing = lineOf(args.line);
    if (!thing || !mayMark(thing)) return NOT_YOURS;
    if (args.seen_version != null && args.seen_version !== thing.version) return parts.stale;
    const howMany = Number(args.how_many);
    if (!Number.isInteger(howMany) || howMany < 1 || howMany > Number(thing.qty)) return refused(`How many must be a whole number from 1 to ${String(thing.qty)}.`);
    let marks = structuredClone(marksOn(thing));
    if (args.condition_id != null) {
      const offered = conditionOffered(tables, thing.campaign_id, args.condition_id);
      if (!offered) return refused("That condition isn't one for things here.");
      const isPack = (m: Row, id: string) => m.id === id && !('custom' in m);
      const stored = ({ id, name }: { id: string; name: string }): Row => ({ id, name });
      if (marks.some((m) => isPack(m, offered.id))) {
        const next = offered.next !== null && offered.next !== offered.id ? conditionOffered(tables, thing.campaign_id, offered.next) : null;
        if (!next) return refused('It has that condition already.');
        marks = marks.filter((m) => !isPack(m, next.id)).map((m) => (isPack(m, offered.id) ? stored(next) : m));
      } else marks.push(stored(offered));
    } else {
      const name = plainLinks(String(args.custom_name ?? '')).trim();
      const words = plainLinks(String(args.custom_words ?? '')).trim();
      if (name === '' || [...name].length > 60) return refused("A condition's name is 1 to 60 characters.");
      if ([...words].length > 500) return refused("A condition's words are 500 characters at most.");
      marks.push({ id: crypto.randomUUID(), custom: true, name, words });
    }
    if (marks.length > 20) return refused('A thing has 20 conditions at most.');
    let marked = thing;
    if (howMany < Number(thing.qty)) {
      const made = await parts.split(String(thing.id), howMany, header);
      if (made.error) return made;
      marked = lineOf(made.data)!;
    }
    // A part split off is in no container: it goes back beside its stack.
    change(marked, { conditions: marks, container_line_id: thing.container_line_id ?? null }, tag);
    return { data: marked.id, error: null };
  }

  /** The stack a marked line was taken from; undefined when it was not made so. */
  const markedOffFrom = (line: Row): unknown => {
    const made = tables.events.find((e) => e.target_table === 'inventory_lines' && e.target_id === line.id && !e.before && e.type === 'inventory.markCondition');
    return made && withRequest(made).find((e) => e.target_id !== line.id && qtyOf(e.after) < qtyOf(e.before))?.target_id;
  };

  function endCondition(args: Row, tag: Tag): Result {
    const before = parts.written(tag);
    if (before.length > 0) return { data: before.find((e) => qtyOf(e.after) > qtyOf(e.before))?.target_id ?? args.line, error: null };
    const thing = lineOf(args.line);
    if (!thing || !mayMark(thing)) return NOT_YOURS;
    const left = marksOn(thing).filter((m) => m.id !== args.condition_id);
    if ((args.seen_version != null && args.seen_version !== thing.version) || left.length === marksOn(thing).length) return parts.stale;
    change(thing, { conditions: left }, tag);
    if (!parts.joinable(thing) || tables.inventory_lines.some((l) => l.container_line_id === thing.id)) return { data: thing.id, error: null };
    const cameFrom = markedOffFrom(thing);
    const inNumbers = (l: Row) => Number(l.stack) > 1 || Number(l.per_units ?? 1) > 1;
    const inPlay = (l: Row) => !l.actor_id || tables.actors.some((a) => a.id === l.actor_id && (a.approval ?? 'approved') === 'approved');
    const stack = tables.inventory_lines
      .filter(
        (l) =>
          l !== thing && l.campaign_id === thing.campaign_id && same(l.actor_id, thing.actor_id) && same(l.location_id, thing.location_id) && same(l.container_line_id, thing.container_line_id) &&
          parts.sameName(l.name, thing.name) && same(l.base_armour_id, thing.base_armour_id) && parts.joinable(l) && sameFace(l, thing) &&
          (l.id === cameFrom || (!!(thing.library_entry_id || thing.source_pack_id) && inNumbers(l) && inNumbers(thing) && inPlay(l))),
      )
      .sort((a, b) => Number(b.id === cameFrom) - Number(a.id === cameFrom))[0];
    if (!stack) return { data: thing.id, error: null };
    change(stack, { qty: Number(stack.qty) + Number(thing.qty) }, tag);
    parts.moveCounted(thing.id, stack.id, Number(thing.qty));
    remove(thing, tag);
    return { data: stack.id, error: null };
  }

  /** The Undo of a mark on part of a stack; null when `picked` is another change, or the whole thing was marked. */
  function undoMarkedPart(picked: Row, tag: Tag): Result | null {
    const lines = withRequest(picked);
    const made = lines.find((e) => !e.before && e.after);
    if (picked.type !== 'inventory.markCondition' || picked.reverts_event_id || !made) return null;
    if (tables.events.some((e) => e.reverts_event_id === made.id)) return refused('That was already undone.');
    const counted = lines.find((e) => e.target_id !== made.target_id && 'qty' in ((e.before ?? {}) as Row))!;
    const [part, stack] = [lineOf(made.target_id), lineOf(counted.target_id)];
    if (!part || !stack) return CHANGED;
    const left: Row = {};
    for (const e of lines) if (e.target_id === part.id) Object.assign(left, e.after);
    if (
      qtyOf(stack) !== qtyOf(counted.after) || !same(stack.actor_id, part.actor_id) || !same(stack.location_id, part.location_id) ||
      Object.entries(left).some(([key, value]) => key !== 'updated_at' && JSON.stringify(part[key]) !== JSON.stringify(value)) ||
      tables.inventory_lines.some((l) => l.container_line_id === part.id) || tables.character_lights.some((c) => c.line_id === part.id && (c.lit_at ?? null) !== null)
    ) {
      return CHANGED;
    }
    if (!mayMark(part)) return NOT_YOURS;
    // private.split_stack_changed: the stack was told of, or marked, since.
    if (!sameFace(stack, part) || marksOn(stack).length > 0) return refused("It's changed since, so it can't go back.");
    parts.moveCounted(part.id, stack.id, Number(part.qty));
    remove(part, tag, made);
    change(stack, { qty: qtyOf(counted.before) }, tag, counted);
    return { data: null, error: null };
  }

  return { markCondition, endCondition, undoMarkedPart };
}
