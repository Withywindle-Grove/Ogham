// The stand-in's copy of a player's suggestions (M8 part 2 of the Scene build, #1661; …_m8s_1661_suggestions.sql). Held to
// the database by src/testing/scenarios/sceneSuggestions.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.scene_player_group from 20270102001740_town_2245_who_is_where.sql
// mirrors: private.scene_caller from 20270102001920_town_2255_known_road.sql
// mirrors: private.suggested_travel from 20261226021550_m8s_1661_suggestions.sql
// mirrors: private.scene_suggestion_rules from 20261226021550_m8s_1661_suggestions.sql
// mirrors: public.send_scene_suggestion from 20270102001920_town_2255_known_road.sql
// mirrors: public.pass_on_scene_suggestion from 20261226021603_fix_1957_suggestions_and_hidden_parent.sql
// mirrors: public.put_away_scene_suggestion from 20261226021603_fix_1957_suggestions_and_hidden_parent.sql
// mirrors: public.scene_suggestions_now from 20270102001920_town_2255_known_road.sql
// mirrors: private.end_scene_suggestions from 20261226021550_m8s_1661_suggestions.sql
import { staysBehind, type WhereTables } from './townWhere.ts';

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

export interface SceneSuggestionTables extends WhereTables {
  scene_suggestions: Row[];
  scene_suggestions_put_away: Row[];
  actors: Row[];
  members: Row[];
  campaigns: Row[];
  party_group_members: Row[];
  level_grids: Row[];
  places: Row[];
}

/** The two tables, which only the database's own functions (and Undo) write. */
export const SCENE_SUGGESTION_TABLES: readonly string[] = ['scene_suggestions', 'scene_suggestions_put_away'];

export type Ending = 'moved' | 'rested' | 'waited' | 'turn' | 'tripEnded';
const ENDINGS: readonly unknown[] = ['moved', 'rested', 'waited', 'turn', 'tripEnded'] satisfies Ending[];
/** A line of a move, a rest, a wait or the clock ending one: the GM's alone, and undone with it. */
const isEnding = (...rows: (Row | null | undefined)[]) => rows.some((r) => ENDINGS.includes(r?.ended_by));

const denied = { message: "You don't have permission to do that.", code: '42501' };
const memberOf = (tables: SceneSuggestionTables, campaign: unknown, person: unknown) => tables.members.find((m) => m.campaign_id === campaign && m.user_id === person);
const live = (row: Row) => row.ended_at === null && row.undone !== true;

/** private.scene_player_group: the group a player's character in play is in now; null for any other. */
const playerGroup = (tables: SceneSuggestionTables, actor: unknown): number | null => {
  const a = tables.actors.find((x) => x.id === actor);
  const plays = !!a && (a.kind ?? 'pc') === 'pc' && (a.owner_type ?? 'user') === 'user' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active';
  if (!plays || staysBehind(tables, actor) || memberOf(tables, a.campaign_id, a.owner_user_id)?.base_role !== 'player') return null;
  return Number(tables.party_group_members.find((m) => m.actor_id === actor)?.group_number ?? 1);
};

/** Who is in a town between expeditions, by the tables asked: townWhere.ts's, given once by the stand-in (#2255). */
const inATown = new WeakMap<object, (campaign: unknown, actor: unknown) => boolean>();
export const suggestionsKnowTowns = (tables: SceneSuggestionTables, isInTown: (campaign: unknown, actor: unknown) => boolean): void => void inATown.set(tables, isInTown);

/** private.scene_caller: the player who is the caller of a group now; null while it has none, as in a town between expeditions. */
export const callerOf =(tables: SceneSuggestionTables, campaign: unknown, group: number | null): unknown => {
  const settings = tables.campaigns.find((c) => c.id === campaign)?.settings as { caller?: unknown } | undefined;
  const caller = tables.actors.find((a) => a.campaign_id === campaign && a.id === settings?.caller);
  if (!caller || group === null || playerGroup(tables, caller.id) !== group) return null;
  const away = tables.expeditions.some((x) => x.campaign_id === campaign && (x.ended_at ?? null) === null && x.undone !== true);
  return away || !inATown.get(tables)?.(campaign, caller.id) ? caller.owner_user_id : null;
};
const isCallerFor = (tables: SceneSuggestionTables, row: Row, me: unknown) => me !== null && callerOf(tables, row.campaign_id, playerGroup(tables, row.actor_id)) === me;

/** The access rules: one's writer, the caller while it stands, and the GM; one put away, who did and the GM. */
export const sceneSuggestionReadable = (tables: SceneSuggestionTables, table: string, row: Row, me: unknown, gm: boolean): boolean => {
  if (gm) return true;
  if (!memberOf(tables, row.campaign_id, me)) return false;
  return table === 'scene_suggestions' ? row.player_user_id === me || (live(row) && isCallerFor(tables, row, me)) : row.by_user_id === me;
};

/** private.log_audience_scene_suggestions: the group (null with no character in play: no caller either) and the players who read a line; null when it is the GM's alone. */
export const sceneSuggestionLine = (tables: SceneSuggestionTables, before: Row | null, after: Row | null): { group: number | null; readers: string[] } | null => {
  const row = after ?? before;
  if (!row || isEnding(before, after)) return null;
  const group = playerGroup(tables, row.actor_id);
  // The caller only of one that stood before or after the change, as the access rule has it (#2053).
  const stood = [before, after].some((r) => r !== null && live(r));
  const readers = [row.player_user_id, stood ? callerOf(tables, row.campaign_id, group) : null].filter((id): id is string => typeof id === 'string');
  return readers.length > 0 ? { group, readers: [...new Set(readers)] } : null;
};

/** Undo (private.undoes_own_suggestion and the update rules): what a person did is theirs alone; an ending, its move's. */
export function sceneSuggestionUndoRefusal(tables: SceneSuggestionTables, change: Row, row: Row | undefined, me: unknown, gm: boolean): { message: string; code?: string } | null {
  if (isEnding(change.after as Row | null)) return null;
  return change.actor_user_id === me && row && sceneSuggestionReadable(tables, String(change.target_table), row, me, gm) ? null : denied;
}

/** private.scene_suggestion_rules: an Undo leaves ended one its writer has sent another after. What the row then holds. */
export const givenBack = (tables: SceneSuggestionTables, was: Row, row: Row): Row => {
  const another = tables.scene_suggestions.some((s) => s.id !== row.id && s.campaign_id === row.campaign_id && s.player_user_id === row.player_user_id && live(s));
  return was.ended_at !== null && row.ended_at === null && another ? { ended_at: was.ended_at, ended_by: 'replaced' } : {};
};

/** What the stand-in gives the functions below: who asks, what they may read, and how a line is written. */
export interface SceneSuggestionParts<Tag> {
  me(): string | null;
  newId(): string;
  /** private.made_by_request: the row of this table the same request made already. */
  madeBefore(table: 'scene_suggestions' | 'scene_suggestions_put_away', tag: Tag): unknown;
  logMade(table: 'scene_suggestions' | 'scene_suggestions_put_away', row: Row, tag: Tag): void;
  change(row: Row, patch: Row, tag: Tag): void;
  /** public.campaign_ways_on, as the person asking. */
  waysOn(campaign: unknown): Row[];
  /** private.grid_known, as the person asking. */
  gridKnown(level: Row, group: number): boolean;
  onExpedition(campaign: unknown): boolean;
  /** public.places_to_suggest, as the person asking. */
  placesToSuggest(campaign: unknown): Row[];
}

/** private.end_scene_suggestions: a group's (every group's for null), or only those with a path. */
export function endSceneSuggestions<Tag>(tables: SceneSuggestionTables, change: SceneSuggestionParts<Tag>['change'], tag: Tag, campaign: unknown, group: number | null, why: Ending, onlyPaths = false): void {
  for (const s of tables.scene_suggestions) {
    const groupNow = Number(tables.party_group_members.find((m) => m.actor_id === s.actor_id)?.group_number ?? 1);
    if (s.campaign_id !== campaign || s.undone === true || !(s.ended_at === null || s.ended_by === 'takenBack')) continue;
    if ((onlyPaths && s.path === null) || (group !== null && groupNow !== group)) continue;
    change(s, { ended_at: s.ended_at ?? new Date().toISOString(), ended_by: why }, tag);
  }
}

const UNSURE = 'Suggest a rest, a wait or a way on.';
const isSquare = (level: Row) => (s: unknown): s is [number, number] =>
  Array.isArray(s) && s.length === 2 && s.every((n) => Number.isInteger(n) && n >= 0) && s[0] < Number(level.width) && s[1] < Number(level.height);

/** private.move_on_path: the path part, or the words it is refused with. */
function pathOn(level: Row, what: Row): Row | string {
  const path = what.path;
  const inside = isSquare(level);
  const next = (a: [number, number], b: [number, number]) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) === 1;
  if (!Array.isArray(path) || path.length < 1 || path.length > 500 || !path.every(inside) || path.some((s, i) => i > 0 && !next(path[i - 1]!, s))) return "That path isn't on this map.";
  const doors = what.doors ?? [];
  if (!Array.isArray(doors) || doors.length > 50 || !doors.every(inside) || !doors.every((d) => path.some((s) => s[0] === d[0] && s[1] === d[1]))) return "Those doors aren't on the path.";
  return { grid_id: level.id, path, doors, feet: path.length * Number(level.feet) };
}

export function sceneSuggestionRpcs<Tag>(tables: SceneSuggestionTables, parts: SceneSuggestionParts<Tag>): Record<string, (args: Row, tag: Tag) => Result> {
  const refused = (error: { message: string; code?: string }): Result => ({ data: null, error });
  const raised = (message: string): Result => refused({ message, code: 'P0001' });
  const answer = (row: Row): Result => ({ data: { ...row }, error: null });
  // Later than any moment given before: two taps in one millisecond still have an order, as two requests have.
  let last = 0;
  const moment = () => new Date((last = Math.max(Date.now(), last + 1))).toISOString();
  const isGm = (campaign: unknown) => memberOf(tables, campaign, parts.me())?.base_role === 'gm';
  const forMe = (id: unknown) => tables.scene_suggestions.find((s) => s.id === id && sceneSuggestionReadable(tables, 'scene_suggestions', s, parts.me(), isGm(s.campaign_id)));
  const saidAt = (s: Row) => String(s.passed_at ?? s.created_at);
  const saidBy = (s: Row) => s.passed_by ?? s.player_user_id;

  /** private.suggested_travel: one answer for a way or a map not shown, and for one that isn't there. */
  const travelOf = (campaign: unknown, group: number, what: Row): Row | string => {
    if ('place' in what) {
      if (['way', 'by', 'grid', 'path', 'doors'].some((key) => key in what)) return UNSURE;
      const place = parts.placesToSuggest(campaign).find((p) => p.group_number === group && p.place_id === what.place);
      return place ? { place_id: place.place_id } : "You don't know that place.";
    }
    let sent: Row = {};
    if ('way' in what) {
      const by = typeof what.by === 'string' ? what.by : '';
      const way = parts.waysOn(campaign).find((w) => w.group_number === group && w.route_id === what.way && (by === '' || (w.ways as Row[]).some((x) => x.by === by)));
      if (!way) return "That way isn't open to your group.";
      sent = { route_id: way.route_id, way_by: by };
    }
    if ('grid' in what || 'path' in what) {
      const level = tables.level_grids.find((g) => g.campaign_id === campaign && g.id === what.grid);
      if (!level || !parts.gridKnown(level, group)) return "That path isn't on a map.";
      const walked = pathOn(level, what);
      if (typeof walked === 'string') return walked;
      sent = { ...sent, ...walked };
    }
    return Object.keys(sent).length > 0 ? sent : UNSURE;
  };

  return {
    send_scene_suggestion: ({ actor, what: raw }, tag) => {
      const what = (raw ?? {}) as Row;
      const character = tables.actors.find((a) => a.id === actor && a.owner_user_id === parts.me());
      const group = playerGroup(tables, actor);
      if (!character || group === null) return refused(denied);
      const campaign = character.campaign_id;
      const made = tables.scene_suggestions.find((s) => s.id === parts.madeBefore('scene_suggestions', tag));
      if (made) return made.campaign_id === campaign ? answer(made) : refused(denied);
      const known =
        (what.kind === 'rest' && ['due', 'morning'].includes(String(what.rest))) || (what.kind === 'wait' && ['turn', 'hour', 'dusk', 'dawn'].includes(String(what.wait))) || what.kind === 'travel';
      if (!known) return raised(UNSURE);
      if (what.kind === 'rest' && !parts.onExpedition(campaign)) return raised('You can suggest a rest only on an expedition.');
      const travel = what.kind === 'travel' ? travelOf(campaign, group, what) : {};
      if (typeof travel === 'string') return raised(travel);
      const at = moment();
      for (const s of tables.scene_suggestions.filter((x) => x.campaign_id === campaign && x.player_user_id === parts.me() && live(x))) parts.change(s, { ended_at: at, ended_by: 'replaced' }, tag);
      const caller = callerOf(tables, campaign, group);
      const row: Row = {
        id: parts.newId(), campaign_id: campaign, player_user_id: parts.me(), actor_id: actor, kind: what.kind, rest_length: what.kind === 'rest' ? what.rest : null, wait_for: what.kind === 'wait' ? what.wait : null,
        route_id: null, way_by: null, grid_id: null, path: null, doors: null, feet: null, place_id: null, ...travel, to_gm: caller === null || caller === parts.me(), passed_by: null, passed_at: null, ended_at: null, ended_by: null,
        undone: false, created_at: at, updated_at: at,
      };
      tables.scene_suggestions.push(row);
      parts.logMade('scene_suggestions', row, tag);
      return answer(row);
    },
    pass_on_scene_suggestion: ({ suggestion }, tag) => {
      const row = forMe(suggestion);
      if (!row) return refused(denied);
      if (!isCallerFor(tables, row, parts.me())) return refused({ message: 'Only the caller can pass a suggestion on.', code: '42501' });
      const away = tables.scene_suggestions_put_away.some((p) => p.suggestion_id === row.id && p.by_user_id === parts.me() && !p.undone);
      if (!live(row) || away) return raised('That suggestion is over.');
      if (row.to_gm !== true) parts.change(row, { to_gm: true, passed_by: parts.me(), passed_at: moment() }, tag);
      return answer(row);
    },
    put_away_scene_suggestion: ({ suggestion }, tag) => {
      const row = forMe(suggestion);
      if (!row) return refused(denied);
      const mine = row.player_user_id === parts.me();
      if (mine && row.ended_by === 'takenBack') return answer(row);
      if (!live(row)) return raised('That suggestion is over.');
      const already = () =>
        parts.madeBefore('scene_suggestions_put_away', tag) !== undefined ||
        tables.scene_suggestions_put_away.some((p) => p.suggestion_id === row.id && p.by_user_id === parts.me() && !p.undone && String(p.created_at) >= saidAt(row));
      if (mine) parts.change(row, { ended_at: moment(), ended_by: 'takenBack' }, tag);
      else if (!already()) {
        const mark: Row = { id: parts.newId(), campaign_id: row.campaign_id, suggestion_id: row.id, by_user_id: parts.me(), by_gm: isGm(row.campaign_id), undone: false, created_at: moment() };
        tables.scene_suggestions_put_away.push(mark);
        parts.logMade('scene_suggestions_put_away', mark, tag);
      }
      return answer(row);
    },
    scene_suggestions_now: ({ campaign }) => {
      const me = parts.me();
      const gm = isGm(campaign);
      const putAway = (s: Row) =>
        tables.scene_suggestions_put_away.some(
          (p) => p.suggestion_id === s.id && !p.undone && (p.by_user_id === me || (gm && (p.by_gm === true || p.by_user_id === s.passed_by))) && (!gm || String(p.created_at) >= saidAt(s)),
        );
      // The last word of whoever sent it: their own, or one passed on.
      const saidSince = (s: Row) =>
        tables.scene_suggestions.some((o) => o.campaign_id === campaign && o.id !== s.id && o.to_gm === true && !o.undone && saidBy(o) === saidBy(s) && saidAt(o) > saidAt(s));
      const data = tables.scene_suggestions
        .filter((s) => s.campaign_id === campaign && live(s) && playerGroup(tables, s.actor_id) !== null && sceneSuggestionReadable(tables, 'scene_suggestions', s, me, gm))
        .filter((s) => (s.player_user_id === me || !putAway(s)) && !(gm && s.to_gm === true && saidSince(s)))
        .sort((a, b) => saidAt(b).localeCompare(saidAt(a)))
        .map((s) => {
          const group = playerGroup(tables, s.actor_id);
          const name = !s.place_id ? null : gm ? tables.places.find((p) => p.id === s.place_id && !p.undone)?.name : parts.placesToSuggest(campaign).find((p) => p.group_number === group && p.place_id === s.place_id)?.place_name;
          return {
            suggestion_id: s.id, group_number: group, actor_id: s.actor_id, mine: s.player_user_id === me, to_gm: s.to_gm === true || callerOf(tables, campaign, group) === null,
            passed: s.to_gm === true && s.passed_at !== null, kind: s.kind, rest_length: s.rest_length, wait_for: s.wait_for, route_id: s.route_id, way_by: s.way_by, grid_id: s.grid_id, path: s.path,
            doors: s.doors, feet: s.feet, said_at: saidAt(s), place_id: name ? s.place_id : null, place_name: name ?? null,
          };
        });
      return { data, error: null };
    },
  };
}
