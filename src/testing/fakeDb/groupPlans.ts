// The stand-in's copy of a group's plan on a dungeon map, and of the one call that carries a whole turn out (M10 of the
// Scene build, #1790; …_m10_1790_group_plans.sql). Held to the database by src/testing/scenarios/groupPlans.scenario.ts.
// The copies, checked by the function-lineage check:
// mirrors: private.group_marker from 20261226021552_m10_1790_group_plans.sql
// mirrors: private.standing_plan from 20261226021552_m10_1790_group_plans.sql
// mirrors: private.add_group_plan from 20261226021552_m10_1790_group_plans.sql
// mirrors: public.group_plans_now from 20261226021552_m10_1790_group_plans.sql
// mirrors: public.set_group_plan from 20261226021552_m10_1790_group_plans.sql
// mirrors: public.clear_group_plan from 20261226021552_m10_1790_group_plans.sql
// mirrors: public.take_turn from 20261226021554_m11_1791_dungeon_doors.sql
type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };
type Step = [number, number];

export interface GroupPlanTables {
  events: Row[];
  campaigns: Row[];
  campaign_clocks: Row[];
  campaign_packs: Row[];
  places: Row[];
  level_grids: Row[];
  grid_moves: Row[];
  party_groups: Row[];
  party_group_members: Row[];
  group_plans: Row[];
}

/** What the stand-in gives the functions below: who asks, where a group is, the built functions a turn calls, and the log. */
export interface GroupPlanParts<Tag> {
  me(): string | null;
  newId(): string;
  isGm(campaign: unknown): boolean;
  /** Makes the campaign's groups and members, as the database's triggers have them. */
  ready(): void;
  /** Whether an approved, active character is in the group. */
  played(campaign: unknown, group: number): boolean;
  /** private.current_group_place. */
  visit(campaign: unknown, group: number): Row | undefined;
  hasRoute(pack: unknown, route: string): boolean;
  /** private.grid_path_ok. */
  pathOk(path: unknown, level: Row): boolean;
  /** private.made_by_request, for a plan; and private.repeated_request, for the clock. */
  madeBefore(tag: Tag): unknown;
  repeated(tag: Tag, id: unknown): boolean;
  logMade(row: Row, tag: Tag): void;
  stale: Result;
  /** The built functions, each checking what it checks today: a step is a new one, though an earlier part made one too. */
  step(args: Row, tag: Tag): Result;
  setPlace(args: Row, tag: Tag): Result;
  backAtPlace(args: Row, tag: Tag): Result;
  advance(args: Row, tag: Tag): Result;
  /** Runs it whole: a refusal puts every row back as it was, as the database's transaction does. */
  allOrNothing(run: () => Result): Result;
}

const UNREAD = "That turn can't be read.";
/** What a walk brings, or an arrival: nothing of it where nobody walked. */
const SEEN_KEYS = ['explored', 'doors', 'rooms'];
const PART_KEYS = ['group', 'walked', ...SEEN_KEYS, 'place', 'way', 'arrives'];
/** private.sight_of: the doors and rooms a part, or its arrival, brings into sight; none sent, none given. */
const sightOf = (part: Row) => ('doors' in part || 'rooms' in part ? { sight: { doors: part.doors ?? [], rooms: part.rooms ?? [] } } : {});
const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const only = (value: Row, keys: readonly string[]) => Object.keys(value).every((k) => keys.includes(k));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function groupPlanRpcs<Tag>(tables: GroupPlanTables, parts: GroupPlanParts<Tag>): Record<string, (args: Row, tag: Tag) => Result> {
  const denied: Result = { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
  const plain = (message: string): Result => ({ data: null, error: { message, code: 'P0001' } });
  const copy = (row: Row | undefined): Result => ({ data: row ? { ...row } : null, error: null });

  const marker = (campaign: unknown, group: number) => tables.grid_moves.filter((m) => m.campaign_id === campaign && Number(m.group_number) === group && !m.undone).at(-1);
  /** The newest event on a row: what orders two changes here, as the database's own times do there. */
  const lastSeq = (table: string, id: unknown) => Math.max(0, ...tables.events.filter((e) => e.target_table === table && e.target_id === id).map((e) => Number(e.seq)));
  const standing = (campaign: unknown, group: number): Row | undefined => {
    parts.ready();
    const plan = tables.group_plans
      .filter((p) => p.campaign_id === campaign && p.group_number === group && !p.undone && p.from_move_id === marker(campaign, group)?.id && p.visit_id === parts.visit(campaign, group)?.id)
      .at(-1);
    if (!plan || ((plan.path as Step[]).length === 0 && plan.way === null)) return undefined;
    if (!tables.level_grids.some((g) => g.id === plan.grid_id && !g.replaced && !g.undone)) return undefined;
    const drawn = lastSeq('group_plans', plan.id);
    const stayed = tables.party_group_members.some((m) => m.campaign_id === campaign && Number(m.group_number) === group && lastSeq('party_group_members', m.id) <= drawn);
    return stayed && parts.played(campaign, group) ? plan : undefined;
  };
  const add = (campaign: unknown, group: number, grid: unknown, path: Step[], way: unknown, tag: Tag): Result => {
    const at = new Date().toISOString();
    const row: Row = {
      id: parts.newId(), campaign_id: campaign, group_number: group, grid_id: grid, from_move_id: marker(campaign, group)?.id ?? null, visit_id: parts.visit(campaign, group)?.id ?? null,
      path, way: way ?? null, undone: false, created_by: parts.me(), created_at: at, updated_at: at,
    };
    tables.group_plans.push(row);
    parts.logMade(row, tag);
    return copy(row);
  };

  /** One group's part of a turn; the first refusal, or null. */
  const carryOut = (campaign: unknown, part: unknown, done: Set<number>, tag: Tag): Result | null => {
    if (!isRow(part) || !only(part, PART_KEYS) || !/^[1-9][0-9]?$/.test(String(part.group ?? ''))) return plain(UNREAD);
    const group = Number(part.group);
    const walked = part.walked ?? [];
    const way = 'way' in part;
    const arrives = part.arrives;
    if (done.has(group) || !Array.isArray(walked) || (walked.length === 0 && (SEEN_KEYS.some((k) => k in part) || !way)) || (way && (typeof part.way !== 'string' || !part.place))) return plain(UNREAD);
    if ('arrives' in part && (!way || !isRow(arrives) || !only(arrives, ['grid', 'at', ...SEEN_KEYS]))) return plain(UNREAD);
    done.add(group);

    const plan = standing(campaign, group);
    const path = (plan?.path ?? []) as Step[];
    if (!plan || !same(walked, path.slice(0, walked.length)) || (way && (walked.length !== path.length || part.way !== plan.way))) {
      return plain('A plan has changed since, so nobody moved. Look at the map and tap Next turn again.');
    }
    if (walked.length > 0) {
      const stepped = parts.step({ campaign, party_group: group, grid: plan.grid_id, path: walked, explored: part.explored ?? [], ...sightOf(part) }, tag);
      if (stepped.error) return stepped;
    }
    if (isRow(arrives)) {
      const came = parts.step({ campaign, party_group: group, grid: arrives.grid, path: [arrives.at], explored: arrives.explored ?? [], ...sightOf(arrives) }, tag);
      if (came.error) return came;
    }
    if (part.place && part.place !== parts.visit(campaign, group)?.place_id) {
      const put = parts.setPlace({ campaign, group_no: group, place: part.place }, tag);
      if (put.error) return put;
      const back = parts.backAtPlace({ visit: (put.data as Row).id }, tag);
      if (back.error) return back;
    }
    const left = path.slice(walked.length);
    if (!way && (left.length > 0 || plan.way !== null)) add(campaign, group, plan.grid_id, left, plan.way, tag);
    return null;
  };

  return {
    group_plans_now: ({ campaign }) => {
      parts.ready();
      if (!parts.isGm(campaign)) return { data: [], error: null };
      const groups = tables.party_groups.filter((g) => g.campaign_id === campaign).map((g) => Number(g.number)).sort((a, b) => a - b);
      const plans = groups.map((group) => standing(campaign, group)).filter((p) => p !== undefined);
      return { data: plans.map((p) => ({ group_number: p.group_number, grid_id: p.grid_id, path: structuredClone(p.path), way: p.way })), error: null };
    },
    set_group_plan: ({ campaign, party_group, grid, path, way }, tag) => {
      if (!parts.isGm(campaign)) return denied;
      parts.ready();
      const made = parts.madeBefore(tag);
      if (made) return copy(tables.group_plans.find((p) => p.id === made));
      const group = Number(party_group);
      const level = tables.level_grids.find((g) => g.id === grid && g.campaign_id === campaign && !g.replaced && !g.undone);
      if (!level) return plain("That map isn't in this campaign.");
      if (!parts.played(campaign, group)) return plain("That group isn't there any more.");
      if (!parts.visit(campaign, group)) return plain('Start an expedition first.');
      const at = marker(campaign, group);
      if (!at || at.grid_id !== level.id) return plain("That group isn't on this map.");
      const wayTo = typeof way === 'string' ? way.trim() : '';
      const squares = (path ?? []) as Step[];
      if (same(squares, []) ? !wayTo : !parts.pathOk(squares, level)) return plain("That path isn't on this map.");
      const first = squares[0];
      if (first && Math.max(Math.abs(first[0] - Number(at.at_col)), Math.abs(first[1] - Number(at.at_row))) !== 1) return plain("That path doesn't start at the group.");
      const place = tables.places.find((p) => p.id === level.place_id);
      const attached = tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === place?.pack_id);
      if (wayTo && (wayTo.length > 200 || !attached || !parts.hasRoute(place?.pack_id, wayTo))) return plain("That isn't a way of this adventure.");
      return add(campaign, group, level.id, squares, wayTo || null, tag);
    },
    clear_group_plan: ({ campaign, party_group }, tag) => {
      if (!parts.isGm(campaign)) return denied;
      const made = parts.madeBefore(tag);
      if (made) return copy(tables.group_plans.find((p) => p.id === made));
      const plan = standing(campaign, Number(party_group));
      return plan ? add(campaign, Number(party_group), plan.grid_id, [], null, tag) : copy(undefined);
    },
    take_turn: ({ campaign, by_seconds, plans, seen_version, rest, days }, tag) => {
      if (!parts.isGm(campaign)) return denied;
      const clock = tables.campaign_clocks.find((c) => c.campaign_id === campaign);
      if (parts.repeated(tag, clock?.id)) return copy(clock);
      if (seen_version !== clock?.version) return parts.stale;
      const minutes = ((tables.campaigns.find((c) => c.id === campaign)?.settings as { time?: { turnMinutes?: unknown } } | undefined)?.time ?? {}).turnMinutes;
      const turn = (typeof minutes === 'number' && Number.isInteger(minutes) && minutes > 0 ? minutes : 10) * 60;
      const turns = Number(by_seconds) / turn;
      if (!Number.isInteger(turns) || turns < 1 || turns > 1000) return plain(`That time doesn't match the turns: a turn is ${turn / 60} minutes in this campaign.`);
      if (!Array.isArray(plans)) return plain(UNREAD);
      // As it is sent: a key with no value stays behind.
      const sent = JSON.parse(JSON.stringify(plans)) as unknown[];
      return parts.allOrNothing(() => {
        const done = new Set<number>();
        for (const part of sent) {
          const refused = carryOut(campaign, part, done, tag);
          if (refused) return refused;
        }
        return parts.advance({ campaign, by_seconds, seen_version, rest, days }, tag);
      });
    },
  };
}
