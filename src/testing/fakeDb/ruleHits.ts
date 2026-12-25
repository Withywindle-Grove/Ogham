// The stand-in's copy of a rule's hit and the harm it does (M14 of the Scene build, #1911; …_m14_1911_rule_hits.sql,
// and #1954's …_m14_1954_until_rest.sql). Held to the database by src/testing/scenarios/ruleHits.scenario.ts.
// The copies, checked by the function-lineage check:
// mirrors: private.harm_part_ok from 20261226021610_m14_1954_until_rest.sql
// mirrors: private.harm_people from 20261226021610_m14_1954_until_rest.sql
// mirrors: private.condition_to_put_on from 20261226021610_m14_1954_until_rest.sql
// mirrors: private.keep_rule_hit from 20261226021603_fix_1957_suggestions_and_hidden_parent.sql
// mirrors: public.hit_by_rule from 20261226021610_m14_1954_until_rest.sql
import { bonusHpNow, shownHp, splitHpChange, type BonusHpColumns } from '../../modules/characters/hp.ts';

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

export interface RuleHitTables {
  actors: Row[];
  campaign_packs: Row[];
  party_groups: Row[];
  places: Row[];
  character_statuses: Row[];
  rule_hits: Row[];
}

/** What the stand-in gives the functions below: who asks, the built functions a hit calls, and the log. */
export interface RuleHitParts<Tag> {
  me(): string | null;
  newId(): string;
  isGm(campaign: unknown): boolean;
  /** Makes the campaign's groups, as the database's triggers have them. */
  ready(): void;
  /** private.made_by_request, for a record. */
  madeBefore(tag: Tag): unknown;
  logMade(row: Row, tag: Tag): void;
  change(table: 'actors', row: Row, patch: Row, tag: Tag): void;
  /** The request's tag, for a line the database writes under a name of its own. */
  named(tag: Tag, type: string): Tag;
  addStatus(args: Row, tag: Tag): Result;
  clock(campaign: unknown): number;
  /** private.condition_whole_in; private.place_chain_whole; an entry with its GM-only part laid over; private.plain_link_text. */
  condition(campaign: unknown, id: string): Row | null;
  chain(pack: unknown, entryId: unknown, whole: true): Row[];
  whole(entry: Row): Row;
  plain(text: string): string;
  /** Runs it whole: a refusal puts every row back as it was, as the database's transaction does. */
  allOrNothing(run: () => Result): Result;
}

const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const only = (value: Row, keys: readonly string[]) => Object.keys(value).every((k) => keys.includes(k));
const whole = (value: unknown, least: number, most: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= least && value <= most;
const words = (value: unknown, most: number) => typeof value === 'string' && value.length <= most;
const maybe = (value: unknown, is: (v: unknown) => boolean) => value === undefined || value === null || is(value);
const flag = (value: unknown) => value === undefined || typeof value === 'boolean';
/** Until a rest, or not; never beside a timer (#1954). */
const untilRestOk = ({ untilRest, seconds }: Row) => flag(untilRest) && !(untilRest === true && typeof seconds === 'number');
const trimmed = (value: unknown) => (typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '');

const statusOk = (s: unknown): boolean =>
  isRow(s) && only(s, ['name', 'conditionId', 'icon', 'stacks', 'levels', 'seconds', 'unit', 'secret', 'note', 'untilRest']) && typeof s.name === 'string' &&
  maybe(s.conditionId, (v) => words(v, 200)) && maybe(s.icon, (v) => words(v, 40)) && flag(s.stacks) && maybe(s.levels, Array.isArray) &&
  maybe(s.seconds, (v) => whole(v, 1, 9999999999)) && maybe(s.unit, (v) => words(v, 40)) && flag(s.secret) && maybe(s.note, (v) => words(v, 2000)) && untilRestOk(s);

// The stand-in's ids are no uuids, so only that there is one.
const partOk = (part: unknown): part is Row =>
  isRow(part) && only(part, ['actor', 'damage', 'statuses']) && typeof part.actor === 'string' && part.actor !== '' && whole(part.damage, 0, 9999) &&
  (!('statuses' in part) || (Array.isArray(part.statuses) && part.statuses.length <= 20 && part.statuses.every(statusOk)));

const denied: Result = { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
const plain = (message: string): Result => ({ data: null, error: { message, code: 'P0001' } });
const unread = plain("That harm can't be read.");

/** The two built steps a rule's hit and a sprung trap (./traps.ts, #1796) both call. */
export function harmSteps<Tag>(tables: Pick<RuleHitTables, 'actors' | 'character_statuses'>, parts: Pick<RuleHitParts<Tag>, 'named' | 'clock' | 'change' | 'addStatus' | 'condition'>) {
  /** private.harm_people: hit points off, then statuses on. Its caller runs it inside `allOrNothing`. */
  const harmPeople = (campaign: unknown, people: unknown, tag: Tag): Result => {
    if (!Array.isArray(people)) return unread;
    if (people.length < 1 || people.length > 50) return plain('Pick who it happened to: up to 50 people.');
    const ids = new Set<unknown>();
    for (const part of people) {
      if (!partOk(part)) return unread;
      if (ids.has(part.actor)) return plain('Somebody is named twice there. Name each person once.');
      ids.add(part.actor);
    }
    const bodies = new Map(tables.actors.filter((a) => ids.has(a.id) && a.campaign_id === campaign && ['pc', 'hireling', 'animal'].includes(String(a.kind)) && a.approval === 'approved' && a.status === 'active').map((a) => [a.id, a]));
    if (bodies.size !== ids.size) return plain("Somebody there isn't in play in this campaign. Look at the Scene and try again.");
    const harmed = parts.named(tag, 'character.harmed');
    const done: Row[] = [];
    for (const part of [...(people as Row[])].sort((a, b) => String(a.actor).localeCompare(String(b.actor)))) {
      const body = bodies.get(part.actor)!;
      const damage = Number(part.damage);
      if (damage > 0) {
        const hp = shownHp((body.hp_current as number | null | undefined) ?? null, (body.hp_max as number | null | undefined) ?? null);
        if (hp === null) return plain(`${String(body.name)} has no hit points written down. Write them down first, or take 0.`);
        const held = bonusHpNow({ bonus_hp: body.bonus_hp ?? null, bonus_hp_source: body.bonus_hp_source ?? null, bonus_hp_until_rest: body.bonus_hp_until_rest === true, bonus_hp_ends_at: body.bonus_hp_ends_at ?? null } as BonusHpColumns, parts.clock(campaign));
        const split = splitHpChange({ bonus: held?.amount ?? 0, hp, change: -damage });
        const bonus = !held ? {} : split.bonus > 0 ? { bonus_hp: split.bonus } : { bonus_hp: null, bonus_hp_source: null, bonus_hp_until_rest: false, bonus_hp_ends_at: null };
        parts.change('actors', body, { hp_current: split.hp, ...bonus }, harmed);
      }
      const had = new Map(tables.character_statuses.filter((s) => s.actor_id === body.id && s.ended_at === null && !s.undone).map((s) => [s.id, `${String(s.stacks)}/${String(s.level)}`]));
      const touched = new Set<unknown>();
      const putOn: unknown[] = [];
      for (const status of (part.statuses ?? []) as Row[]) {
        const named = typeof status.conditionId === 'string' && status.conditionId.trim() !== '';
        const put = parts.addStatus(
          {
            campaign, actors: [body.id], status_name: status.name, condition_id: status.conditionId ?? null, icon: status.icon ?? null, stacking: status.stacks === true, levels: status.levels ?? null,
            timer_seconds: status.seconds ?? null, timer_unit: status.unit ?? null, secret: status.secret === true, note: status.note ?? null, source: named ? 'condition' : 'typed', until_rest: status.untilRest === true,
          },
          harmed,
        );
        if (put.error) return put;
        const row = (put.data as Row[])[0]!;
        if (touched.has(row.id)) return plain('One condition is there twice for the same person. Put it on once.');
        touched.add(row.id);
        if (had.get(row.id) !== `${String(row.stacks)}/${String(row.level)}`) putOn.push(row.id);
      }
      done.push({ actor: body.id, put_on: putOn });
    }
    return { data: done, error: null };
  };

  /** private.condition_to_put_on: a status part from one of the campaign's conditions, every word the setting's own. */
  const toPutOn = (campaign: unknown, condition: unknown): Row | Result => {
    if (!isRow(condition) || !only(condition, ['id', 'seconds', 'unit', 'hidden', 'untilRest']) || !words(condition.id, 200) || !maybe(condition.seconds, (v) => whole(v, 1, 9999999999)) || !maybe(condition.unit, (v) => words(v, 40)) || !flag(condition.hidden) || !untilRestOk(condition)) {
      return plain("That condition can't be read.");
    }
    const asked = String(condition.id).trim();
    const found = parts.condition(campaign, asked);
    if (!found) return plain("That condition isn't in this campaign's setting rules. Read the setting again and pick it there.");
    const kept = Array.isArray(found.gmOnly) ? (found.gmOnly as unknown[]).map(String) : [];
    const secret = kept.some((k) => ['name', 'notes', 'duration', 'levels'].includes(k));
    const open = secret ? found : Object.fromEntries(Object.entries(found).filter(([k]) => !kept.includes(k)));
    const levels = Array.isArray(open.levels) && open.levels.length >= 1 && open.levels.length <= 20 && open.levels.every((l) => isRow(l) && trimmed(l.name).length >= 1 && trimmed(l.name).length <= 80) ? (open.levels as Row[]).map((l) => ({ id: trimmed(l.id) || trimmed(l.name), name: trimmed(l.name) })) : undefined;
    const icon = typeof open.icon === 'string' ? open.icon.trim().slice(0, 40) : '';
    const note = [open.notes, open.note].map((n) => (typeof n === 'string' ? n.trim() : '')).find((n) => n !== '');
    return {
      name: trimmed(open.name).slice(0, 80), conditionId: trimmed(open.id) || asked, stacks: open.stacks === true, secret: condition.hidden === true,
      ...(icon ? { icon } : {}), ...(levels ? { levels } : {}), ...(note ? { note: note.slice(0, 2000) } : {}),
      ...(typeof condition.seconds === 'number' ? { seconds: condition.seconds } : {}), ...(typeof condition.unit === 'string' ? { unit: condition.unit } : {}),
      // No secret place for it (#1274), so a secret one is left out.
      ...(condition.untilRest === true && condition.hidden !== true && !kept.includes('duration') && open.durationHidden !== true ? { untilRest: true } : {}),
    };
  };

  return { harmPeople, toPutOn };
}

export function ruleHitRpcs<Tag>(tables: RuleHitTables, parts: RuleHitParts<Tag>): Record<string, (args: Row, tag: Tag) => Result> {
  const { harmPeople, toPutOn } = harmSteps(tables, parts);

  /** private.keep_rule_hit: the record, its names read from the pack's entry. */
  const keep = ({ campaign, party_group, place, entry_id, rule_id, people }: Row, condition: Row | null, tag: Tag): Result => {
    parts.ready();
    if (!tables.party_groups.some((g) => g.campaign_id === campaign && Number(g.number) === Number(party_group))) return plain("That group isn't there any more.");
    const here = tables.places.find((p) => p.id === place && p.campaign_id === campaign && !p.undone);
    if (!here) return plain("That place isn't there any more.");
    const attached = tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === here.pack_id);
    const asked = trimmed(rule_id);
    const owner = attached ? parts.chain(here.pack_id, here.pack_entry_id, true).find((e) => e.pack_entry_id === entry_id) : undefined;
    const rules = owner ? parts.whole(owner).rules : undefined;
    const rule = (Array.isArray(rules) ? (rules as unknown[]) : []).find((r): r is Row => isRow(r) && typeof r.id === 'string' && asked !== '' && r.id.trim() === asked && parts.plain(trimmed(r.name)).trim() !== '');
    if (!owner || !rule) return plain("That rule isn't in that place.");
    const at = new Date().toISOString();
    const row: Row = {
      id: parts.newId(), campaign_id: campaign, group_number: Number(party_group), place_id: here.id, pack_id: here.pack_id, entry_id: owner.pack_entry_id, rule_id: asked,
      rule_name: parts.plain(trimmed(rule.name)).trim().slice(0, 200), place_name: parts.plain(trimmed(owner.name)).trim().slice(0, 200),
      hits: (people as Row[]).map((p) => ({ actor: p.actor, name: tables.actors.find((a) => a.id === p.actor)!.name, damage: p.damage })),
      condition, undone: false, created_by: parts.me(), created_at: at, updated_at: at,
    };
    tables.rule_hits.push(row);
    parts.logMade(row, tag);
    return { data: structuredClone(row), error: null };
  };

  return {
    hit_by_rule: (args, tag) => {
      const { campaign, people, condition } = args;
      if (!parts.isGm(campaign)) return denied;
      const made = parts.madeBefore(tag);
      if (made) return { data: structuredClone(tables.rule_hits.find((h) => h.id === made)), error: null };
      // As it is sent: a key with no value stays behind.
      const sent = JSON.parse(JSON.stringify(people ?? null)) as unknown;
      if (!Array.isArray(sent) || sent.some((p) => !isRow(p) || 'statuses' in p)) return unread;
      const status = condition === undefined || condition === null ? null : toPutOn(campaign, condition);
      if (status && 'error' in status) return status as Result;
      const put = status as Row | null;
      const kept = put && {
        id: put.conditionId, name: put.name, ...('seconds' in put ? { seconds: put.seconds } : {}), ...('unit' in put ? { unit: put.unit } : {}), ...('untilRest' in put ? { untilRest: true } : {}),
        ...(put.secret === true && 'seconds' in put ? { hidden: true } : {}),
      };
      return parts.allOrNothing(() => {
        const harm = harmPeople(campaign, (sent as Row[]).map((p) => (put ? { ...p, statuses: [put] } : p)), tag);
        return harm.error ? harm : keep({ ...args, people: sent }, kept, tag);
      });
    },
  };
}
