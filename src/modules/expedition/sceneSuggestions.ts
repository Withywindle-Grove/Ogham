// A player's suggestion of a Rest, a Wait or a way on (M8 part 2 of the Scene build, #1661; docs/specs/scene-build.md,
// SB16). Data and logic only: the tiles and the GM's line come with their own ticket. It goes to the caller, or straight
// to the GM when the caller sends it or the group has none (in a town there is none, #2255); the caller may pass one on. It never changes the game, and
// nobody accepts one. The database decides who it goes to, who reads it (its writer, the caller and the GM) and when it
// ends, and works out a path's feet; it never says why in words that would tell of a wall, a door or a way kept hidden.
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import type { CharacterRef } from '../characters/commands.ts';
import { pathAskOf, readPathAsk, type PathAsk } from '../requests/moveOnAsk.ts';
import { isPlayerOf, playersOwnLine } from './playerMarks.ts';

/** The rest that is due (one turn), or until morning. */
export type RestLength = 'due' | 'morning';
export type WaitFor = 'turn' | 'hour' | 'dusk' | 'dawn';

/** A way as the player's own ways on send it (waysOn.ts): the route's row id, and the way of moving ('' for none named). */
export interface SuggestedWay {
  routeId: string;
  by: string;
}

/** What a player suggests. To travel: a way, a path walked on a level's map, a path to a way (a stair is a way), or a place (#2255). */
export type Suggested =
  | { kind: 'rest'; rest: RestLength }
  | { kind: 'wait'; wait: WaitFor }
  | { kind: 'travel'; way: SuggestedWay; path?: PathAsk }
  | { kind: 'travel'; way?: undefined; path: PathAsk }
  /** A place their group knows, by its row's id (`loadPlacesToSuggest`, exploration.ts). It never holds a way of exploring. */
  | { kind: 'travel'; place: string; way?: undefined; path?: undefined };

/** One suggestion that stands, as its reader has it. */
export interface SceneSuggestion {
  id: string;
  campaignId: string;
  /** The group its writer's character is in now. */
  group: number;
  /** The character it was suggested as. */
  actorId: string;
  /** The reader's own. */
  mine: boolean;
  /** Who it is with now. */
  to: 'caller' | 'gm';
  /** The caller passed it on to the GM. */
  passed: boolean;
  /** When it was sent, or passed on. */
  saidAt: string;
  rest: RestLength | null;
  wait: WaitFor | null;
  way: SuggestedWay | null;
  /** With the feet the database worked out. */
  path: (PathAsk & { feet: number }) | null;
  /** The place to go to, by the name its reader knows it by (#2255); left out for every other suggestion. */
  place?: { id: string; name: string };
}

export type SceneSuggestionRef = Pick<SceneSuggestion, 'id' | 'campaignId' | 'mine'>;

const REST_WORDS: Record<RestLength, string> = { due: 'a rest', morning: 'resting until morning' };
const WAIT_WORDS: Record<WaitFor, string> = { turn: 'waiting a turn', hour: 'waiting an hour', dusk: 'waiting until dusk', dawn: 'waiting until dawn' };

/** The send's line. A new suggestion ends the player's last in the same request, so the one made is looked for. */
const sentLine: LogSentence = (entry, words) => {
  const made = entry.events.find((e) => e.targetTable === 'scene_suggestions' && e.before === null)?.after;
  const what = REST_WORDS[made?.rest_length as RestLength] ?? WAIT_WORDS[made?.wait_for as WaitFor] ?? (made?.place_id ? 'where to go next' : 'a way on');
  return playersOwnLine(() => `suggested ${what}`)(entry, words);
};
/** An Undo's line, of any of the three; null for every other, as each command's is asked about them all. */
const undoneLine: LogSentence = (entry, words) => {
  const { targetTable, before, after } = entry.main;
  const said = (did: string) => playersOwnLine(() => did)(entry, words);
  if (targetTable === 'scene_suggestions_put_away') return said('undid putting away a suggestion');
  if (targetTable !== 'scene_suggestions') return null;
  if (after?.undone === true) return said('undid a suggestion');
  if (before?.ended_by === 'takenBack') return said('undid taking back a suggestion');
  return before?.to_gm === true ? said('undid passing a suggestion on to the GM') : null;
};

/** The player's own character in play in the campaign: who may suggest, and who is the caller. */
export const playsAs = (user: CurrentUser, campaignId: string, as: CharacterRef | null): boolean =>
  isPlayerOf(user, { campaignId }) && as !== null && as.campaignId === campaignId && as.ownerType === 'user' && as.ownerUserId === user.id && as.approval === 'approved' && !as.archived;

/** What the database reads of a suggestion: its fields and nothing else. */
const sentOf = (what: Suggested): Json => {
  if (what.kind !== 'travel') return what.kind === 'rest' ? { kind: 'rest', rest: what.rest } : { kind: 'wait', wait: what.wait };
  if ('place' in what) return { kind: 'travel', place: what.place };
  return { kind: 'travel', ...(what.way ? { way: what.way.routeId, by: what.way.by } : {}), ...(what.path ? pathAskOf(what.path) : {}) };
};

type SuggestionInput = { suggestion: SceneSuggestionRef; caller: CharacterRef | null };
const suggestionRow = { table: 'scene_suggestions' } as const;

/** Suggest a rest, a wait or a way on. It takes the place of the player's last one; Undo gives that one back. */
export const sendSceneSuggestion = defineCommand({
  name: 'sceneSuggestion.send',
  describe: sentLine,
  describeUndo: undoneLine,
  undo: ['making'],
  log: 'verbose',
  target: (input: { character: CharacterRef; what: Suggested }) => input.character,
  allowed: (user, character) => playsAs(user, character.campaignId, character),
  wrote: (_input, id: string) => ({ ...suggestionRow, id }),
  run: async (db, _user, input): Promise<CommandResult<string>> => {
    const { data, error } = await db.rpc('send_scene_suggestion', { actor: input.character.id, what: sentOf(input.what) });
    return error ? fromError(error) : ok(data.id);
  },
});

/** Pass a player's suggestion on to the GM: the caller's alone. */
export const passOnSceneSuggestion = defineCommand({
  name: 'sceneSuggestion.passOn',
  describe: playersOwnLine(() => 'passed a suggestion on to the GM'),
  log: 'verbose',
  target: (input: SuggestionInput) => input,
  allowed: (user, { suggestion, caller }) => playsAs(user, suggestion.campaignId, caller),
  wrote: (_input, id: string) => ({ ...suggestionRow, id }),
  run: async (db, _user, input): Promise<CommandResult<string>> => {
    const { data, error } = await db.rpc('pass_on_scene_suggestion', { suggestion: input.suggestion.id });
    return error ? fromError(error) : ok(data.id);
  },
});

/**
 * Put a suggestion away. Its writer's ends it for everyone. The caller's ("Not now", or taking back one passed on) and
 * the GM's take it out of their own view, and nobody is told.
 */
export const putAwaySceneSuggestion = defineCommand({
  name: 'sceneSuggestion.putAway',
  describe: (entry, words) => playersOwnLine((whose) => (entry.main.targetTable === 'scene_suggestions' ? `took back ${whose} suggestion` : 'put away a suggestion'))(entry, words),
  undo: ['making'],
  log: 'verbose',
  target: (input: SuggestionInput) => input,
  allowed: (user, { suggestion, caller }) =>
    isGm(user, suggestion.campaignId) || (isPlayerOf(user, suggestion) && suggestion.mine) || playsAs(user, suggestion.campaignId, caller),
  run: async (db, _user, input): Promise<CommandResult<null>> => {
    const { error } = await db.rpc('put_away_scene_suggestion', { suggestion: input.suggestion.id });
    return error ? fromError(error) : ok(null);
  },
});

export const SCENE_SUGGESTION_COMMANDS = [sendSceneSuggestion, passOnSceneSuggestion, putAwaySceneSuggestion] as const;

/**
 * The suggestions that stand and the reader may read, the newest first: a player their own, and the caller their group's
 * too; the GM every one, those still with a caller included (`to`). Null if they couldn't be read.
 */
export async function loadSceneSuggestions(db: Db, campaignId: string): Promise<SceneSuggestion[] | null> {
  const { data, error } = await db.rpc('scene_suggestions_now', { campaign: campaignId });
  if (error) return null;
  // The generated types can't say so, but a column its kind has no use for is null.
  return data.map((row) => ({
    id: row.suggestion_id,
    campaignId,
    group: row.group_number,
    actorId: row.actor_id,
    mine: row.mine,
    to: row.to_gm ? 'gm' : 'caller',
    passed: row.passed,
    saidAt: row.said_at,
    rest: row.rest_length as RestLength | null,
    wait: row.wait_for as WaitFor | null,
    way: (row.route_id as string | null) ? { routeId: row.route_id, by: row.way_by } : null,
    path: readPathAsk({ grid: row.grid_id, path: row.path, doors: row.doors, feet: row.feet }),
    ...((row.place_id as string | null) ? { place: { id: row.place_id, name: row.place_name } } : {}),
  }));
}
