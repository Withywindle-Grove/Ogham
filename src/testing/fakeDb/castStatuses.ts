// The stand-in's copy of a cast that puts its status on people (MGT3, #1002; one file per module, arch3-1's split of
// fakeDb.ts): what a pack says of a spell in every form it gives it, whether a spell is a power and its limit, the
// checks on whom and what, and the statuses a cast writes and ends. Proved the same on both databases by
// src/testing/scenarios/castStatuses.scenario.ts. The copies, checked by the function-lineage check (#1546):
// mirrors: private.entry_of_ref from 20261228000020_mgt3_1002_cast_statuses.sql
// mirrors: private.forms_at from 20261228000020_mgt3_1002_cast_statuses.sql
// mirrors: private.entry_forms from 20270102002350_fix_2877_patch_by_old_id.sql
// mirrors: private.for_class_keys from 20261228000020_mgt3_1002_cast_statuses.sql
// mirrors: private.spell_says from 20261228000020_mgt3_1002_cast_statuses.sql
// mirrors: private.caster_keys from 20261228000020_mgt3_1002_cast_statuses.sql
// mirrors: private.power_of from 20261230000110_mgt_2182_closed_patches_and_tables.sql
// mirrors: private.cast_statuses from 20270102002340_fix_2668_cast_reads_patches_as_app.sql
import { patchHeads, patchNamesNoId } from '../../modules/library/packFile.ts';
import { powerStarted } from '../../modules/library/magicTabFields.ts';
import { entryByOldId } from './entriesInPlay.ts';
import { oldIdsIn, playerFacingIn } from './library.ts';

type Row = Record<string, unknown>;
type Tag = { type: string; level: string; requestId: string } | null;
interface Form {
  plain: boolean;
  value: unknown;
}

/** What the cast needs of the stand-in around it. */
export interface CastHost {
  tables: Record<'actors' | 'party_group_members' | 'campaign_packs' | 'campaign_pack_secrets' | 'packs' | 'library_entries' | 'library_entry_secrets' | 'character_statuses' | 'status_secrets' | 'events', Row[]>;
  log: (table: 'character_statuses', before: Row | null, after: Row | null, tag: Tag) => void;
  changeRow: (table: 'character_statuses', row: Row, patch: Row, tag: Tag) => void;
  newId: (kind: string) => string;
  /** The trigger `until_dawn` (untilDawn.ts). */
  endAtDawn: (row: Row) => void;
  clockNow: (campaign: unknown) => number;
  /** private.together: both travel, or both are in one town. */
  together: (campaign: unknown, one: unknown, other: unknown) => boolean;
}

const isObject = (value: unknown): value is Row => value !== null && typeof value === 'object' && !Array.isArray(value);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const words = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);
/** private.whole_of: a whole number above 0, or null. */
const wholeOf = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 999_999_999 ? value : null);
const highest = (values: (number | null)[]): number | null => values.reduce<number | null>((top, n) => (n !== null && (top === null || n > top) ? n : top), null);

function formsAt(data: unknown, path: string[], plain: boolean): Form[] {
  if (data === undefined || data === null) return [];
  const options = isObject(data) && isObject(data.byOption) ? data.byOption : null;
  const variants = options ? Object.values(options).flatMap((v) => formsAt(v, path, false)) : [];
  if (options && 'default' in (data as Row)) return [...variants, ...formsAt((data as Row).default, path, plain)];
  if (path.length === 0) return [...variants, { plain, value: options ? Object.fromEntries(Object.entries(data as Row).filter(([k]) => k !== 'byOption')) : data }];
  return isObject(data) ? [...variants, ...formsAt(Object.hasOwn(data, path[0]!) ? data[path[0]!] : undefined, path.slice(1), plain)] : variants;
}

/** The highest row at or under a level that passes, of a `byLevel` list. */
const rowAt = (rows: unknown, level: number, passes: (row: Row) => boolean): Row | null =>
  listOf(rows)
    .filter(isObject)
    .filter((r) => (wholeOf(r.level) ?? Infinity) <= level && passes(r))
    .sort((a, b) => Number(b.level) - Number(a.level))[0] ?? null;

export function castStatusesIn(host: CastHost) {
  const { tables } = host;
  const linksOf = (campaign: unknown) => tables.campaign_packs.filter((cp) => cp.campaign_id === campaign);

  const entryInPlay = (campaign: unknown, kind: string, ref: unknown, whole = false): Row | null => {
    const rank = (cp: Row, e: Row) => {
      const overrides = tables.campaign_pack_secrets.find((s) => s.id === cp.id)?.overrides;
      return [isObject(overrides) && Object.hasOwn(overrides, `${kind}:${String(ref)}`) ? 1 : 0, e.removed ? 0 : 1, tables.packs.find((p) => p.id === cp.pack_id)?.kind === 'homebrew' ? 1 : 0, Number(cp.priority ?? 0)];
    };
    const found = linksOf(campaign)
      .flatMap((cp) => tables.library_entries.filter((e) => e.pack_id === cp.pack_id && e.kind === kind && e.pack_entry_id === ref).map((e) => ({ e, rank: rank(cp, e), pack: String(cp.pack_id) })))
      .sort((a, b) => a.rank.map((n, i) => b.rank[i]! - n).find((n) => n !== 0) ?? (a.pack < b.pack ? -1 : 1))[0]?.e;
    if (!found) return null;
    return whole ? { ...((found.data ?? {}) as Row), ...((tables.library_entry_secrets.find((x) => x.id === found.id)?.data ?? {}) as Row) } : ((found.data ?? {}) as Row);
  };

  /** The rows of the patches on an entry, by its id or by one of `oldIds` that is its own now; those that players are not sent among them. */
  const patchesOn = (campaign: unknown, kind: string, ref: unknown, oldIds: string[] = []): { row: Row; patch: Row }[] =>
    linksOf(campaign)
      .flatMap((cp) => tables.library_entries.filter((e) => e.pack_id === cp.pack_id && e.kind === 'patch'))
      .map((row) => ({ row, patch: (row.data ?? {}) as Row }))
      .filter(({ patch: p }) => isObject(p.match) && p.match.kind === kind && (patchNamesNoId(p.match) || listOf(p.match.ids).map(words).some((id) => id !== null && (id === String(ref) || (oldIds.includes(id) && entryByOldId(tables, campaign, kind, id) === ref)))));

  const entryForms = (campaign: unknown, kind: string, ref: unknown, path: string[]): Form[] => {
    const entry = entryInPlay(campaign, kind, ref);
    if (!entry) return [];
    const forms = formsAt(entry, path, true);
    for (const { row, patch } of patchesOn(campaign, kind, ref, oldIdsIn(entry))) {
      const category = words((patch.match as Row).category);
      if ((category !== null && category !== words(entry.category)) || !playerFacingIn(tables, row, (c) => c === campaign)) continue;
      for (const [key, to] of Object.entries(isObject(patch.change) ? patch.change : {})) {
        if (isObject(to) && ['delta', 'times', 'append', 'remove'].some((k) => k in to)) continue;
        const steps = key.split('.');
        const shared = Math.min(steps.length, path.length);
        if (steps.slice(0, shared).join('.') !== path.slice(0, shared).join('.')) continue;
        const value = steps.slice(shared).reduceRight<unknown>((inner, step) => ({ [step]: inner }), to);
        forms.push(...formsAt(value, path.slice(shared), false));
      }
    }
    return forms;
  };

  const forClassKeys = (value: unknown, keys: string[]): unknown => {
    const key = isObject(value) ? keys.find((k) => Object.hasOwn(value, k)) : undefined;
    return key === undefined ? value : (value as Row)[key];
  };

  /** Every form of a spell's field for a caster's keys, the reversed way's own among them. */
  const spellForms = (campaign: unknown, spell: string, keys: string[], field: string): Form[] => [
    ...entryForms(campaign, 'spell', spell, [field]).map((f) => ({ plain: f.plain, value: forClassKeys(f.value, keys) })),
    ...entryForms(campaign, 'spell', spell, ['reversed', field]).map((f) => ({ plain: false, value: forClassKeys(f.value, keys) })),
  ];
  const spellSays = (campaign: unknown, spell: string, keys: string[], field: string, hint: boolean | null): boolean | null => {
    const forms = spellForms(campaign, spell, keys, field);
    if (hint !== null && forms.some((f) => !f.plain && f.value === hint)) return hint;
    return (forms.find((f) => f.plain && typeof f.value === 'boolean')?.value as boolean | undefined) ?? null;
  };

  const classesOf = (actor: Row) => listOf(actor.classes).filter(isObject);
  const casterKeys = (actor: Row): string[] => {
    const refs = classesOf(actor).map((c) => c.classRef).filter((r): r is string => typeof r === 'string');
    const lists = refs.flatMap((ref) => entryForms(actor.campaign_id, 'class', ref, ['spellcasting', 'listId']).map((f) => f.value)).filter((l): l is string => typeof l === 'string');
    return [...refs, ...lists];
  };

  /** Whether a spell of the book above level 0 is a power, and its uses a day (null: no limit). */
  const powerOf = (actor: Row, spell: string, level: number): { isPower: boolean; perDay: number | null } => {
    const campaign = actor.campaign_id;
    const none = { isPower: false, perDay: null };
    if (level < 1 || !listOf(actor.spell_book).includes(spell)) return none;
    for (const held of classesOf(actor)) {
      const at = wholeOf(held.level) ?? Number(actor.level ?? 1);
      const known = entryForms(campaign, 'class', held.classRef, ['spellcasting', 'known']).map((f) => f.value).filter(isObject).filter((k) => String(k.listLevel) === String(level));
      const isPower = known.some((k) => wholeOf(rowAt(k.byLevel, at, (r) => r.memorise === 'all' || wholeOf(r.memorise) !== null)?.memorise ?? k.memorise) === null);
      if (!isPower) continue;
      const keys = casterKeys(actor);
      const lists = [...new Set([...entryForms(campaign, 'class', held.classRef, ['spellcasting', 'known', 'listId']).map((f) => String(f.value)), ...keys])];
      const listed = lists.flatMap((id) => [
        ...entryForms(campaign, 'spell', spell, ['lists', id]).map((f) => String(f.value)),
        ...entryForms(campaign, 'spellList', id, ['levels']).flatMap((f) => listOf(f.value)).filter(isObject).filter((r) => listOf(r.spells).includes(spell)).map((r) => String(r.level)),
      ]);
      if (listed.length > 0 && !listed.includes(String(level))) return none;
      const usages = entryForms(campaign, 'spell', spell, ['usage']).map((f) => ({ plain: f.plain, value: forClassKeys(f.value, keys) }));
      // Before the first level of its own usage it is no power yet; a form that has begun, or no plain one, lets it through.
      if (usages.some((u) => u.plain) && !usages.some((u) => powerStarted(u.value, at))) continue;
      const usage = usages.map((u) => u.value).filter(isObject).filter((u) => 'per' in u);
      const own = highest(usage.map((u) => wholeOf(u.times) ?? wholeOf(rowAt(u.byLevel, at, (r) => wholeOf(r.times) !== null)?.times)));
      const perDay = own ?? highest(entryForms(campaign, 'class', held.classRef, ['spellcasting', 'known', 'usesPerDay']).map((f) => wholeOf(f.value)));
      return { isPower: true, perDay: perDay === null ? null : Math.min(perDay, 999) };
    }
    return none;
  };

  const live = (st: Row) => st.ended_at === null && !st.undone;

  /**
   * What a cast (`change` 1) puts on people, checked and not written yet, since the stand-in has no transaction to take
   * a write back: a refusal's words, or `write`.
   */
  const plan = (args: Row, actor: Row): { refusal: string } | { write: ((tag: Tag) => void) | null } => {
    const campaign = actor.campaign_id;
    const spell = String(args.spell);
    const keys = casterKeys(actor);
    const targets = [...new Set(listOf(args.targets).filter((t): t is string => typeof t === 'string'))];
    const hint = (value: unknown) => (typeof value === 'boolean' ? value : null);
    const holds =
      spellSays(campaign, spell, keys, 'concentration', hint(args.concentration)) === true ||
      entryForms(campaign, 'spell', spell, ['duration']).some((f) => forClassKeys(f.value, keys) === 'concentration' && (f.plain || args.concentration === true));
    if (targets.length === 0 && !holds) return { write: null };
    const condition = String(args.condition_id ?? '').trim();
    const groupOf = (id: unknown) => Number(tables.party_group_members.find((m) => m.actor_id === id)?.group_number ?? 1);
    const inParty = (id: string) => {
      const who = tables.actors.find((a) => a.id === id && a.campaign_id === campaign);
      const kind = who?.kind ?? 'pc';
      return !!who && (who.approval ?? 'approved') === 'approved' && (who.status ?? 'active') === 'active' && (kind === 'animal' || (['pc', 'hireling'].includes(String(kind)) && groupOf(id) === groupOf(actor.id) && host.together(campaign, actor.id, id)));
    };
    let whole: Row = {};
    if (targets.length > 0) {
      if (targets.some((t) => t !== actor.id && !inParty(t))) return { refusal: "Someone you chose isn't in your party now. Choose again." };
      const found = entryInPlay(campaign, 'condition', condition, true);
      const given = [['conditionId'], ['reversed', 'conditionId']].flatMap((path) => entryForms(campaign, 'spell', spell, path)).map((f) => forClassKeys(f.value, keys));
      // Its old ids too, each where no entry has that id now.
      const ids = [condition, ...listOf(found?.replaces).map((id) => words(id)).filter((id): id is string => id !== null && !entryInPlay(campaign, 'condition', id))];
      const secret = listOf(found?.gmOnly).length > 0 || ids.some((id) => patchesOn(campaign, 'condition', id).some(({ patch }) => patchHeads(patch.change).includes('gmOnly')));
      if (!found || !words(found.name) || found.appliesTo === 'item' || !given.some((g) => String(g).trim() === condition) || secret) return { refusal: "That spell doesn't put that status on anyone." };
      const said = spellForms(campaign, spell, keys, 'targets').map((f) => (isObject(f.value) ? f.value.text : f.value));
      if (targets.some((t) => t !== actor.id) && said.length > 0 && said.every((t) => String(t).trim().toLowerCase() === 'self')) return { refusal: 'That spell is on the caster alone.' };
      whole = found;
    }
    return { write: (tag) => write({ campaign, caster: actor.id, spell, keys, targets, condition, whole, holds, args }, tag) };
  };

  function write(cast: { campaign: unknown; caster: unknown; spell: string; keys: string[]; targets: string[]; condition: string; whole: Row; holds: boolean; args: Row }, tag: Tag) {
    const { campaign, caster, spell, keys, targets, condition, whole, holds, args } = cast;
    const now = host.clockNow(campaign);
    const seconds = args.timer_seconds === undefined || args.timer_seconds === null ? null : Number(args.timer_seconds);
    const unit = seconds === null ? null : words(args.timer_unit);
    const figures = isObject(args.length_figures) && Object.keys(args.length_figures).length > 0 ? args.length_figures : null;
    const rests = args.until_rest === true;
    const levels = listOf(whole.levels).slice(0, 20).filter(isObject).filter((l) => words(l.name)).map((l) => ({ id: words(l.id) ?? words(l.name), name: words(l.name) }));
    const says = spellSays(campaign, spell, keys, 'cumulative', typeof args.cumulative === 'boolean' ? args.cumulative : null);
    const adds = says ?? (whole.stacks === true || levels.length > 0);
    const hides = whole.durationHidden === true;
    const ring = holds ? host.newId('status') : null;
    const rings = holds ? tables.character_statuses.filter((st) => st.actor_id === caster && st.concentration_id === st.id && live(st)).map((st) => st.id) : [];
    const put = (row: Row) => {
      const made: Row = {
        campaign_id: campaign, condition_id: null, icon: null, stacks: 1, stacking: false, levels: null, level: null, note: null, started_at: now, ends_at: seconds === null ? null : now + seconds,
        total_seconds: seconds, unit, secret: false, until_rest: rests, ended_at: null, end_reason: null, caster_id: caster, length_figures: figures, ended_for: null, concentration_id: ring,
        undone: false, version: 1, created_at: new Date().toISOString(), ...row,
      };
      host.endAtDawn(made);
      tables.character_statuses.push(made);
      host.log('character_statuses', null, structuredClone(made), tag);
    };
    const held = tables.character_statuses.filter((st) => rings.includes(st.concentration_id) && live(st));
    const people = [...new Set([caster, ...targets, ...held.map((st) => st.actor_id)])].sort((a, b) => (String(a) < String(b) ? -1 : 1));
    for (const who of people) {
      for (const st of held.filter((h) => h.actor_id === who)) host.changeRow('character_statuses', st, { ended_at: now, end_reason: 'removed', ended_for: ring }, tag);
      if (ring && who === caster) put({ id: ring, actor_id: caster, name: ringName(cast), source: 'typed' });
      if (!targets.includes(String(who))) continue;
      const found = tables.character_statuses.find((st) => st.actor_id === who && st.condition_id === condition && live(st));
      if (found && adds) {
        if (found.stacking && Number(found.stacks) < 99) host.changeRow('character_statuses', found, { stacks: Number(found.stacks) + 1 }, tag);
        else if (Array.isArray(found.levels) && Number(found.level ?? 0) < found.levels.length - 1) host.changeRow('character_statuses', found, { level: Number(found.level ?? 0) + 1 }, tag);
        continue;
      }
      const newId = host.newId('status');
      if (found) {
        if (!found.secret && !(hides && seconds !== null)) {
          const again = { started_at: now, ends_at: seconds === null ? null : now + seconds, total_seconds: seconds, unit, length_figures: figures, until_rest: rests && !hides, caster_id: caster, concentration_id: ring };
          host.changeRow('character_statuses', found, again, tag);
          continue;
        }
        host.changeRow('character_statuses', found, { ended_at: now, end_reason: 'removed', ended_for: newId }, tag);
      }
      put({
        id: newId, actor_id: who, name: words(whole.name)!.slice(0, 80), condition_id: condition, icon: words(whole.icon)?.slice(0, 40) ?? null, stacking: whole.stacks === true,
        levels: levels.length > 0 ? levels : null, level: levels.length > 0 ? 0 : null, source: 'condition', note: (words(whole.notes) ?? words(whole.note))?.slice(0, 2000) ?? null, until_rest: rests && !hides,
        ...(hides ? { ends_at: null, total_seconds: null, unit: null, length_figures: null, secret: seconds !== null } : {}),
      });
      if (hides && seconds !== null) {
        const kept: Row = { id: newId, campaign_id: campaign, ends_at: now + seconds, total_seconds: seconds, unit, length_figures: figures, version: 1 };
        host.endAtDawn(kept);
        tables.status_secrets.push(kept);
      }
    }
  }

  /** The ring is named after the spell: the device's name only where it is the reversed way's own. */
  function ringName({ campaign, spell, keys, args }: { campaign: unknown; spell: string; keys: string[]; args: Row }): string {
    const reversed = [['reversedName'], ['reversed', 'name']].flatMap((path) => entryForms(campaign, 'spell', spell, path)).map((f) => words(forClassKeys(f.value, keys)));
    const given = words(args.spell_name);
    return ((given && reversed.includes(given) ? given : null) ?? words(entryInPlay(campaign, 'spell', spell)?.name) ?? spell).slice(0, 80);
  }

  /** Whether the newest cast of this casting that still stands put a status on someone that is still on. */
  const stillOn = (actor: Row, key: string): boolean => {
    const undone = (e: Row) => tables.events.some((r) => r.reverts_event_id === e.id);
    const count = (snap: unknown) => Number((((snap ?? {}) as Row).spells_cast as Row | undefined)?.[key] ?? 0);
    const cast = [...tables.events].reverse().find((e) => e.target_table === 'character_play' && e.target_id === actor.id && e.type === 'character.castSpell' && !!e.request_id && !undone(e) && count(e.after) > count(e.before));
    return !!cast && tables.events.some((e) => e.request_id === cast.request_id && e.actor_user_id === cast.actor_user_id && e.type === 'character.castSpell' && e.target_table === 'character_statuses' && tables.character_statuses.some((st) => st.id === e.target_id && live(st)));
  };

  return { powerOf, plan, stillOn, entryInPlay };
}
