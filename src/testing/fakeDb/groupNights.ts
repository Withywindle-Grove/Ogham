// The stand-in's copy of a group's open night and the morning that ends it (M13 of the Scene build, #1804;
// …_m13_1804_group_nights.sql). Held to the database by src/testing/scenarios/groupNights.scenario.ts.
// The copies, checked by the function-lineage check:
// mirrors: private.night_rewound from 20261226021555_m13_1804_group_nights.sql
// mirrors: private.standing_night from 20261226021555_m13_1804_group_nights.sql
// mirrors: public.group_nights_now from 20261226021555_m13_1804_group_nights.sql
// mirrors: private.group_night_rules from 20261226021555_m13_1804_group_nights.sql
// mirrors: public.start_night from 20261226021555_m13_1804_group_nights.sql
// mirrors: private.change_night from 20261226021555_m13_1804_group_nights.sql
// mirrors: public.break_night from 20261226021555_m13_1804_group_nights.sql
// mirrors: public.put_night_away from 20261226021555_m13_1804_group_nights.sql
// mirrors: private.night_spells_ok from 20261226021555_m13_1804_group_nights.sql
// mirrors: private.night_members from 20270102001990_town_middle_repairs.sql
// mirrors: public.end_group_night from 20270102001990_town_middle_repairs.sql
// mirrors: private.night_result_ok from 20270102000970_scene_2426_spell_risk.sql
// mirrors: public.end_night from 20270102002160_camp_gives_spells_back.sql
// mirrors: private.give_night_results from 20270102002160_camp_gives_spells_back.sql
// mirrors: public.apply_camps from 20270102002160_camp_gives_spells_back.sql
// mirrors: private.set_spell_risk from 20270102000970_scene_2426_spell_risk.sql
// mirrors: private.night_marks from 20270102000940_scene_2425_until_good_rest.sql
// mirrors: private.is_night_result from 20261226021555_m13_1804_group_nights.sql
// mirrors: private.undo_check_night from 20261226021555_m13_1804_group_nights.sql
import { splitHpChange } from '../../modules/characters/hp.ts';

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

export interface GroupNightTables {
  events: Row[];
  actors: Row[];
  campaign_clocks: Row[];
  camps: Row[];
  character_play: Row[];
  character_statuses: Row[];
  status_hidden_parts: Row[];
  expeditions: Row[];
  party_groups: Row[];
  party_group_members: Row[];
  group_nights: Row[];
  spell_risks: Row[];
}

type Changed = 'camps' | 'group_nights' | 'character_play' | 'actors' | 'character_statuses' | 'spell_risks';

/** What the stand-in gives the functions below: who asks, the built functions a morning calls, and the log. */
export interface GroupNightParts<Tag> {
  me(): string | null;
  newId(): string;
  isGm(campaign: unknown): boolean;
  /** Makes the campaign's groups and members, as the database's triggers have them. */
  ready(): void;
  /** Everyone in play in the group: approved, active characters and hirelings. */
  members(campaign: unknown, group: number): Row[];
  /** private.stays_behind: in a town while the party is away. */
  stays(actor: unknown): boolean;
  /** private.made_by_request, for a night; and private.repeated_request. */
  madeBefore(tag: Tag): unknown;
  repeated(tag: Tag, id: unknown): boolean;
  logMade(row: Row, tag: Tag): void;
  change(table: Changed, row: Row, patch: Row, tag: Tag): void;
  /** The request's tag, for a line the database writes under a name of its own. */
  named(tag: Tag, type: string): Tag;
  stale: Result;
  /** The built functions, each checking what it checks today. `rest`: everyone in it has rested, whatever they answered. */
  advance(args: Row, tag: Tag): Result;
  startDays(campaign: unknown, days: unknown, tag: Tag): Result | null;
  rest(campaign: unknown, at: number, rest: Row, tag: Tag): void;
  addStatus(args: Row, tag: Tag): Result;
  /** private.condition_whole_in. */
  condition(campaign: unknown, id: string): Row | null;
  /** Runs it whole: a refusal puts every row back as it was, as the database's transaction does. */
  allOrNothing(run: () => Result): Result;
}

const UNREAD = "That night can't be read.";
const LATER = "That's changed since. Undo the later change first.";
const WEEK = 604800;
const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const only = (value: Row, keys: readonly string[]) => Object.keys(value).every((k) => keys.includes(k));
const whole = (value: unknown, least: number, most: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= least && value <= most;
const text = (value: unknown, least: number, most: number): value is string => typeof value === 'string' && value.length >= least && value.length <= most;
const maybe = (value: unknown, is: (v: unknown) => boolean) => value === undefined || value === null || is(value);

export const nightSpellsOk = (spells: unknown): boolean =>
  Array.isArray(spells) && spells.length <= 200 &&
  spells.every((s) => isRow(s) && only(s, ['spell', 'level', 'reversed']) && text(s.spell, 1, 200) && whole(s.level, 0, 99) && (!('reversed' in s) || s.reversed === true));

const conditionOk = (c: unknown): boolean =>
  isRow(c) && only(c, ['name', 'conditionId', 'icon', 'stacks', 'levels', 'note']) && typeof c.name === 'string' &&
  maybe(c.conditionId, (v) => text(v, 0, 200)) && maybe(c.icon, (v) => text(v, 0, 40)) && (c.stacks === undefined || typeof c.stacks === 'boolean') &&
  maybe(c.levels, Array.isArray) && maybe(c.note, (v) => text(v, 0, 2000));

const resultOk = (part: unknown): part is Row => {
  if (!isRow(part) || !only(part, ['actor', 'well', 'spells', 'uses', 'heal', 'conditions', 'stays', 'bonusStays', 'spellRisk'])) return false;
  // The stand-in's ids are no uuids, so only that there is one.
  if (!text(part.actor, 1, 200) || typeof part.well !== 'boolean') return false;
  if ('spells' in part) {
    const { spells } = part;
    if (!isRow(spells) || !only(spells, ['ready', 'chosen']) || !nightSpellsOk(spells.ready) || ('chosen' in spells && !nightSpellsOk(spells.chosen))) return false;
  }
  const list = (key: string, most: number, is: (v: unknown) => boolean) => !(key in part) || (Array.isArray(part[key]) && part[key].length >= 1 && part[key].length <= most && part[key].every(is));
  return list('uses', 200, (u) => text(u, 1, 200)) && (!('heal' in part) || (part.well && whole(part.heal, 1, 9999))) && list('conditions', 5, conditionOk) &&
    (!('stays' in part) || (!part.well && list('stays', 200, (id) => text(id, 1, 200)))) && (!('bonusStays' in part) || (!part.well && part.bonusStays === true)) &&
    (!('spellRisk' in part) || part.spellRisk === 'watch' || (!part.well && part.spellRisk === 'badRest'));
};

/** Whether the clock is before a night's start, or was put back before it since (that change not undone). */
const rewound = (tables: Pick<GroupNightTables, 'events' | 'campaign_clocks'>, night: Row): boolean => {
  const clock = tables.campaign_clocks.find((c) => c.campaign_id === night.campaign_id);
  if (!clock || Number(clock.seconds) < Number(night.began_at)) return true;
  // The order of two changes is their `seq` here, as the database's own times are there.
  const made = Number(tables.events.find((e) => e.target_table === 'group_nights' && e.target_id === night.id && !e.before)?.seq ?? 0);
  return tables.events.some((e) => {
    const to = (e.after as Row | null)?.seconds;
    return e.target_table === 'campaign_clocks' && e.target_id === clock.id && Number(e.seq) > made && to !== undefined && Number(to) < Number(night.began_at) && !tables.events.some((r) => r.reverts_event_id === e.id);
  });
};

/** Whether an event is what a character got in a night, or an Undo of it, however many Undos deep: its player's and the GM's. */
export const isNightResult = (events: readonly Row[], event: Row | null | undefined): boolean =>
  !!event && (event.type === 'night.slept' || (!!event.reverts_event_id && isNightResult(events, events.find((e) => e.id === event.reverts_event_id))));

/** Why an Undo of these changes is refused, or null: a spell of the new day is cast, or a night that would stand beside a later one. */
export function nightUndoRefusal(tables: GroupNightTables, changes: readonly Row[]): string | null {
  for (const e of changes.filter((c) => c.type === 'night.slept' && c.target_table === 'character_play')) {
    const after = e.after as Row | null;
    if (!after || !['prepared', 'chosen', 'spells_cast', 'rested_once'].some((k) => k in after) || tables.events.some((r) => r.reverts_event_id === e.id)) continue;
    const play = tables.character_play.find((p) => p.actor_id === e.target_id);
    const ready = ((play?.prepared ?? []) as Row[]).map((r) => `${r.reversed === true ? '~' : ''}${String(r.level)}:${String(r.spell)}`);
    if (Object.keys((play?.spells_cast ?? {}) as Row).some((key) => 'spells_cast' in after || ready.includes(key))) {
      return "A spell of the new day is cast already, so the night can't be undone.";
    }
  }
  for (const e of changes.filter((c) => c.target_table === 'group_nights' && c.before && c.after)) {
    const night = tables.group_nights.find((n) => n.id === e.target_id);
    const back = { ...night, ...(e.before as Row) } as Row;
    if (!night || JSON.stringify(Object.keys(e.after as Row).map((k) => night[k])) !== JSON.stringify(Object.values(e.after as Row))) continue; // The built check says why.
    if (back.broken !== night.broken && night.closed !== null) return LATER;
    const opens = back.closed === null && !back.undone && (night.closed !== null || night.undone);
    if (!opens) continue;
    const others = tables.group_nights.filter((n) => n.id !== night.id && n.expedition_id === night.expedition_id && n.group_number === night.group_number && !n.undone && n.closed !== 'putAway' && !rewound(tables, n));
    const at = tables.group_nights.indexOf(night);
    if (others.some((n) => n.closed === null || tables.group_nights.indexOf(n) > at)) return LATER;
  }
  return null;
}

export function groupNightRpcs<Tag>(tables: GroupNightTables, parts: GroupNightParts<Tag>): Record<string, (args: Row, tag: Tag) => Result> {
  const denied: Result = { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
  const plain = (message: string): Result => ({ data: null, error: { message, code: 'P0001' } });
  const copy = (row: Row | undefined): Result => ({ data: row ? { ...row } : null, error: null });
  const over = plain('That night is over.');

  const tripOf = (campaign: unknown) => tables.expeditions.find((x) => x.campaign_id === campaign && x.ended_at === null && !x.undone);
  const clockOf = (campaign: unknown) => tables.campaign_clocks.find((c) => c.campaign_id === campaign);
  const lastSeq = (table: string, id: unknown) => Math.max(0, ...tables.events.filter((e) => e.target_table === table && e.target_id === id).map((e) => Number(e.seq)));
  const standing = (campaign: unknown, group: number): Row | undefined => {
    parts.ready();
    const trip = tripOf(campaign);
    const night = tables.group_nights
      .filter((n) => n.campaign_id === campaign && Number(n.group_number) === group && !n.undone && n.closed !== 'putAway' && !!trip && n.expedition_id === trip.id && !rewound(tables, n))
      .at(-1);
    if (!night || night.closed !== null) return undefined;
    const made = Number(tables.events.find((e) => e.target_table === 'group_nights' && e.target_id === night.id && !e.before)?.seq ?? Infinity);
    const inPlay = new Set(parts.members(campaign, group).map((a) => a.id));
    return tables.party_group_members.some((m) => Number(m.group_number) === group && inPlay.has(m.actor_id) && lastSeq('party_group_members', m.id) <= made) ? night : undefined;
  };
  /** private.night_members. */
  const sleepers = (campaign: unknown, group: number) => parts.members(campaign, group).filter((a) => !parts.stays(a.id));
  const change = (campaign: unknown, id: unknown, breaks: boolean, closes: string | null, tag: Tag): Result => {
    if (!parts.isGm(campaign)) return denied;
    const night = tables.group_nights.find((n) => n.id === id && n.campaign_id === campaign);
    if (night && parts.repeated(tag, night.id)) return copy(night);
    if (!night || standing(campaign, Number(night.group_number)) !== night) return over;
    parts.change('group_nights', night, { broken: night.broken === true || breaks, closed: closes }, tag);
    return copy(night);
  };

  /** private.night_marks: how many marks of a status the nights put on and have not taken off, an Undo counted back. */
  const nightMarks = (status: unknown): number =>
    Math.max(0, tables.events.filter((e) => e.target_table === 'character_statuses' && e.target_id === status && isNightResult(tables.events, e)).reduce((sum, e) => {
      if (!e.before) return sum + 1;
      const [was, now] = [e.before as Row, (e.after ?? {}) as Row];
      return sum + ['stacks', 'level'].reduce((more, key) => more + (key in now && was[key] !== null && key in was ? Number(now[key]) - Number(was[key]) : 0), 0);
    }, 0));

  /** private.give_night_results, one character's part: the first refusal, or null. */
  const give = (campaign: unknown, part: Row, tag: Tag): Result | null => {
    const actor = tables.actors.find((a) => a.id === part.actor)!;
    let play = tables.character_play.find((p) => p.actor_id === actor.id);
    if (isRow(part.spells)) {
      // No play row yet: made empty beside the request, so the night's lines are changes only.
      if (!play) {
        play = { actor_id: actor.id, campaign_id: campaign, pins: [], prepared: [], chosen: null, uses_spent: {}, spells_cast: {}, ac_override: null, form_id: null, rested_once: false, updated_at: new Date().toISOString() };
        tables.character_play.push(play);
      }
      parts.change('character_play', play, { prepared: structuredClone(part.spells.ready), chosen: structuredClone(part.spells.chosen ?? null), spells_cast: {}, rested_once: true }, tag);
    }
    if (play && Array.isArray(part.uses)) {
      const back = part.uses as string[];
      const spent = (play.uses_spent ?? {}) as Row;
      if (back.some((name) => name in spent)) parts.change('character_play', play, { uses_spent: Object.fromEntries(Object.entries(spent).filter(([name]) => !back.includes(name))) }, tag);
    }
    if (typeof part.heal === 'number' && typeof actor.hp_current === 'number') {
      const { hp } = splitHpChange({ bonus: 0, hp: actor.hp_current, max: (actor.hp_max as number | null | undefined) ?? null, change: part.heal });
      if (hp !== actor.hp_current) parts.change('actors', actor, { hp_current: hp }, tag);
    }
    const putOn = new Set<unknown>();
    if (part.well === true) {
      for (const st of tables.character_statuses.filter((s) => s.actor_id === actor.id && s.campaign_id === campaign && s.ended_at === null && !s.undone)) {
        const condition = st.condition_id ?? tables.status_hidden_parts.find((h) => h.id === st.id)?.condition_id;
        const marks = nightMarks(st.id);
        if (marks === 0 || typeof condition !== 'string' || parts.condition(campaign, condition)?.untilGoodRest !== true) continue;
        const held = st.stacking ? Number(st.stacks) : st.levels ? Number(st.level ?? 0) + 1 : 1;
        const left = held - marks;
        parts.change('character_statuses', st, left <= 0 ? { ended_at: Number(clockOf(campaign)?.seconds ?? 0), end_reason: 'rested' } : st.stacking ? { stacks: left } : { level: left - 1 }, tag);
        putOn.add(st.id);
      }
    }
    for (const c of (part.conditions ?? []) as Row[]) {
      const named = typeof c.conditionId === 'string' && c.conditionId.trim() !== '';
      const done = parts.addStatus(
        { campaign, actors: [actor.id], status_name: c.name, condition_id: c.conditionId ?? null, icon: c.icon ?? null, stacking: c.stacks === true, levels: c.levels ?? null, note: c.note ?? null, source: named ? 'condition' : 'typed' },
        tag,
      );
      if (done.error) return done;
      const id = (done.data as Row[])[0]?.id;
      if (putOn.has(id)) return plain(UNREAD);
      putOn.add(id);
    }
    // private.set_spell_risk: the empty row has no line; a good night with no watch takes the risk away.
    if ('spellRisk' in part || part.well === true) {
      const reason = part.spellRisk ?? null;
      let risk = tables.spell_risks.find((r) => r.actor_id === actor.id);
      if (!risk && reason) tables.spell_risks.push((risk = { id: parts.newId(), campaign_id: campaign, actor_id: actor.id, reason: null, expedition_id: null }));
      if (risk && (risk.reason || reason)) parts.change('spell_risks', risk, { reason, expedition_id: reason ? tripOf(campaign)?.id : null }, tag);
    }
    return null;
  };

  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    group_nights_now: ({ campaign }) => {
      if (!parts.isGm(campaign)) return { data: [], error: null };
      parts.ready();
      const groups = tables.party_groups.filter((g) => g.campaign_id === campaign).map((g) => Number(g.number)).sort((a, b) => a - b);
      const nights = groups.map((group) => standing(campaign, group)).filter((n) => n !== undefined);
      return { data: nights.map(({ id, group_number, began_at, ends_at, broken }) => ({ id, group_number, began_at, ends_at, broken })), error: null };
    },
    start_night: ({ campaign, party_group, ends_at }, tag) => {
      if (!parts.isGm(campaign)) return denied;
      parts.ready();
      const made = parts.madeBefore(tag);
      if (made) return copy(tables.group_nights.find((n) => n.id === made));
      const group = Number(party_group);
      const trip = tripOf(campaign);
      if (!trip) return plain('Start an expedition first.');
      if (sleepers(campaign, group).length === 0) return plain("That group isn't there any more.");
      if (tables.camps.some((c) => c.expedition_id === trip.id && Number(c.group_number) === group && (c.applied_at ?? null) === null && !c.undone)) {
        return plain("The party has made camp. The camp's own night gives the morning.");
      }
      if (standing(campaign, group)) return plain('The party rests until morning already.');
      const now = Number(clockOf(campaign)?.seconds ?? 0);
      if (!whole(ends_at, now + 1, now + WEEK)) return plain('A night ends after it begins, within seven days.');
      const at = new Date().toISOString();
      const row: Row = {
        id: parts.newId(), campaign_id: campaign, expedition_id: trip.id, group_number: group, began_at: now, ends_at, broken: false, closed: null,
        undone: false, created_by: parts.me(), created_at: at, updated_at: at,
      };
      tables.group_nights.push(row);
      parts.logMade(row, tag);
      return copy(row);
    },
    // Next day closes tonight's camps at the clock's time, in the move's own request, and gives what their night gave.
    apply_camps: ({ campaign, camps, results = [] }, tag) => {
      if (!parts.isGm(campaign)) return denied;
      const sent = JSON.parse(JSON.stringify(results)) as unknown;
      const notHere = ['heal', 'conditions', 'stays', 'bonusStays'];
      if (!Array.isArray(sent) || !sent.every((part) => resultOk(part) && !notHere.some((key) => key in part)) || new Set((sent as Row[]).map((part) => part.actor)).size < sent.length) return plain(UNREAD);
      const trip = tripOf(campaign);
      const named = Array.isArray(camps) ? (camps as unknown[]) : [];
      const closed = tables.camps.filter((c) => named.includes(c.id) && c.campaign_id === campaign && c.expedition_id === trip?.id && !c.undone && (c.applied_at ?? null) === null);
      return parts.allOrNothing(() => {
        for (const camp of closed) parts.change('camps', camp, { applied_at: Number(clockOf(campaign)?.seconds ?? 0) }, tag);
        for (const part of sent as Row[]) {
          if (!closed.some((c) => sleepers(campaign, Number(c.group_number)).some((a) => a.id === part.actor))) continue;
          const refused = give(campaign, part, parts.named(tag, 'night.slept'));
          if (refused) return refused;
        }
        return { data: closed.map((c) => ({ ...c })), error: null };
      });
    },
    break_night: ({ campaign, night }, tag) => change(campaign, night, true, null, tag),
    put_night_away: ({ campaign, night }, tag) => change(campaign, night, false, 'putAway', tag),
    end_night: ({ campaign, night: id, seen_version, results, next_due, days }, tag) => {
      if (!parts.isGm(campaign)) return denied;
      const clock = clockOf(campaign);
      if (parts.repeated(tag, id)) return copy(clock);
      if (seen_version !== clock?.version) return parts.stale;
      const night = tables.group_nights.find((n) => n.id === id && n.campaign_id === campaign);
      if (!night || standing(campaign, Number(night.group_number)) !== night) return over;
      const due = next_due ?? null;
      const dueOk = due === null || (isRow(due) && only(due, ['at', 'unit', 'number']) && whole(due.at, 0, 999999999999999) && whole(due.number, 0, 999999999) && typeof due.unit === 'string' && text(due.unit.trim(), 1, 40));
      if (!Array.isArray(results) || !(days === undefined || days === null || Array.isArray(days)) || !dueOk) return plain(UNREAD);
      const members = sleepers(campaign, Number(night.group_number)).map((a) => a.id);
      // As it is sent: a key with no value stays behind.
      const sent = JSON.parse(JSON.stringify(results)) as unknown[];
      const seen = new Set<unknown>();
      for (const part of sent) {
        if (!resultOk(part)) return plain(UNREAD);
        if (seen.has(part.actor) || !members.includes(part.actor)) return plain("Somebody in that night isn't in the group. Look at the Scene and try again.");
        seen.add(part.actor);
      }
      return parts.allOrNothing(() => {
        const left = Number(night.ends_at) - Number(clock!.seconds);
        const moved = left > 0 ? parts.advance({ campaign, by_seconds: left, seen_version, days }, tag) : parts.startDays(campaign, days, tag);
        if (moved?.error) return moved;
        const stays = (sent as Row[]).flatMap((part) => (part.stays ?? []) as unknown[]);
        const bonusStays = (sent as Row[]).filter((part) => 'bonusStays' in part).map((part) => part.actor);
        parts.rest(campaign, Number(clock!.seconds), { actors: members, nextDue: due, stays, bonusStays }, tag);
        for (const part of sent as Row[]) {
          const refused = give(campaign, part, parts.named(tag, 'night.slept'));
          if (refused) return refused;
        }
        const closed = change(campaign, id, false, 'morning', tag);
        return closed.error ? closed : copy(clock);
      });
    },
    // The morning as the app sends it: what it names for those who stay is left out.
    end_group_night: ({ results, ...args }, tag) =>
      rpcs.end_night!({ ...args, results: Array.isArray(results) ? results.filter((part) => !(isRow(part) && parts.stays(part.actor))) : results }, tag),
  };
  return rpcs;
}

/** Like the access rule of spell_risks (#2426): while its expedition is under way. Whose row it is, `bookRowReadable` says. */
export const riskStands = (tables: Pick<GroupNightTables, 'expeditions'>, row: Row): boolean => tables.expeditions.some((x) => x.id === row.expedition_id && x.ended_at === null && !x.undone);
