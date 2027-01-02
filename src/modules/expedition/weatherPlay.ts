// Today's weather, as the campaign keeps it (M5b; ruled 2026-10-30: D1, S2-1, A8–A12; docs/03 "Weather roll", 05
// "Seasons, weather and the calendar"; supabase/migrations/…_m5b_weather_roll.sql). One weather per `rollEvery` step
// of an expedition or, with none, of a town (#2421): the first entry counts, and a day has one weather, whoever made it. Any member enters the roll while "Weather rolled by" is Players (the
// default), and the GM can always enter it instead; the database reads the row from the weather table (the table
// never reaches a player's device) and keeps its result and tags. The entrant can undo it from the toast; after
// that only the GM changes it (weather.correct, a correction with the fiat seal). Also the plain words each tag
// shows as ("Wet · lighting a campfire is hard", "Mired · −2 travel points").
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { plainLinks } from '../library/linkMarks.ts';
import type { WeatherNow } from './procedure.ts';
import { weatherIconWord, type WeatherIcon, type WeatherTag } from './modes.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const num = (value: unknown, fallback = 0) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const str = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value : null);

/** "Weather rolled by" (04 weatherRolledBy): Players by default. */
export type WeatherRolledBy = 'players' | 'gm';

export function weatherRolledByOf(settings: unknown): WeatherRolledBy {
  return isRecord(settings) && settings.weatherRolledBy === 'gm' ? 'gm' : 'players';
}

/**
 * The special season the GM has put on (#2432), by its id in the pack: it stays until the GM picks the calendar or
 * another. The app starts and ends none. Null: the calendar's season.
 */
export const specialSeasonOf = (settings: unknown): string | null => (isRecord(settings) ? str(settings.specialSeason) : null);

/** The settings with that special season on, or with none (the calendar's season again). */
export function withSpecialSeason(settings: object, id: string | null): Record<string, unknown> {
  const next: Record<string, unknown> = { ...settings };
  delete next.specialSeason;
  return id ? { ...next, specialSeason: id } : next;
}

/** One step's weather: the table and roll, the row's result, tags and own icon, who entered it and when, who changed it since. */
export interface WeatherRoll {
  id: string;
  campaignId: string;
  /** Null: entered in a town. */
  expeditionId: string | null;
  period: number;
  startsAt: number;
  tableId: string;
  roll: string;
  result: string;
  tags: string[];
  /** The rolled row's own icon; null when it names none, and on a roll from before #2459. */
  icon: WeatherIcon | null;
  enteredBy: string | null;
  enteredAt: string;
  correctedBy: string | null;
  /** When it was last rolled: entered, or changed since. */
  rolledAt: string;
  version: number;
}

export function toWeatherRoll(row: Record<string, unknown>): WeatherRoll {
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    expeditionId: str(row.expedition_id),
    period: num(row.period),
    startsAt: num(row.starts_at),
    tableId: String(row.table_id ?? ''),
    roll: String(row.roll ?? ''),
    // The database keeps the row's words as the pack wrote them, link marks too (#2072): shown as their labels.
    result: plainLinks(String(row.result ?? '')),
    tags: Array.isArray(row.tags) ? row.tags.filter((t): t is string => typeof t === 'string') : [],
    icon: weatherIconWord(row.icon),
    enteredBy: str(row.entered_by),
    enteredAt: String(row.entered_at ?? ''),
    correctedBy: str(row.corrected_by),
    rolledAt: String(row.updated_at ?? ''),
    version: num(row.version, 1),
  };
}

/** A weather step's bounds on the clock (`WeatherNow`): a weather belongs to the step in which it starts. */
export type WeatherSpan = Pick<WeatherNow, 'from' | 'endsAt'>;

/** The weather that is in for a step, of the live ones read: the newest that starts in it (null: none is in yet). */
export function weatherOfStep(weather: readonly WeatherRoll[], { from, endsAt }: WeatherSpan): WeatherRoll | null {
  const inStep = weather.filter((w) => w.startsAt >= from && w.startsAt < endsAt);
  return inStep.reduce<WeatherRoll | null>((newest, w) => (newest && Date.parse(newest.enteredAt) >= Date.parse(w.enteredAt) ? newest : w), null);
}

/** The same, read here (undefined when it can't be read). */
export async function loadWeather(db: Db, campaignId: string, { from, endsAt }: WeatherSpan): Promise<WeatherRoll | null | undefined> {
  const { data, error } = await db.from('weather_rolls').select('*').eq('campaign_id', campaignId).gte('starts_at', from).lt('starts_at', endsAt).eq('undone', false).order('entered_at', { ascending: false }).limit(1).maybeSingle();
  if (error) return undefined;
  return data ? toWeatherRoll(data as Record<string, unknown>) : null;
}

/** What to roll for a weather table ("d8"), never its rows; null when it names none or can't be read. */
export async function loadWeatherDie(db: Db, campaignId: string, tableId: string): Promise<string | null> {
  const { data, error } = await db.rpc('weather_die', { campaign: campaignId, table_id: tableId });
  return error || typeof data !== 'string' || !data.trim() ? null : data.trim();
}

/** The display names of the people who entered or changed weather, by user id. */
export async function loadWeatherPeople(db: Db, campaignId: string): Promise<Map<string, { name: string; gm: boolean }>> {
  const { data, error } = await db.from('members').select('user_id, base_role, profiles!members_user_id_fkey(display_name)').eq('campaign_id', campaignId);
  if (error || !data) return new Map();
  return weatherPeopleOf(
    (data as { user_id: string; base_role: string | null; profiles: { display_name: string | null } | null }[]).map((m) => ({ user_id: m.user_id, base_role: m.base_role, display_name: m.profiles?.display_name ?? null })),
  );
}

/** The members, with their names, by user id (`loadWeatherPeople`'s turn; the GM's Scene's slice, ST3c). Pure. */
export function weatherPeopleOf(rows: readonly { user_id: unknown; base_role: unknown; display_name: unknown }[]): Map<string, { name: string; gm: boolean }> {
  return new Map(rows.map((m) => [String(m.user_id), { name: (typeof m.display_name === 'string' ? m.display_name.trim() : '') || 'Someone', gm: m.base_role === 'gm' }]));
}

/**
 * Each of today's tags in plain words (A11): its name, then the pack's text, then any number it changes on the
 * travel budget, named as the pack names the budget ("Mired · −2 travel points"). A tag the pack doesn't describe
 * shows its id, tidied ("poor-visibility" → "Poor visibility"). Never the GM's movement warning.
 */
export function weatherTagLines(tags: readonly string[], known: Readonly<Record<string, WeatherTag>>, budgetName: string | null = null): string[] {
  return weatherTagParts(tags, known, budgetName).map((part) => [part.label, ...part.words].join(', '));
}

/**
 * The same, apart (the Weather sheet, T6: "Wet. A fire needs dry tinder."): each tag's name as the label, then its words,
 * the pack's text and any number it changes on the travel budget, each as the pack or the app says it.
 */
export function weatherTagParts(tags: readonly string[], known: Readonly<Record<string, WeatherTag>>, budgetName: string | null = null): { label: string; words: string[] }[] {
  return [...new Set(tags)].map((id) => {
    const tag = known[id];
    const words: string[] = [];
    if (tag?.note) words.push(plainLinks(tag.note));
    if (tag?.budget) words.push(`${tag.budget > 0 ? '+' : '−'}${Math.abs(tag.budget)} ${budgetName ?? 'to the travel budget'}`);
    return { label: tag?.name ?? tidy(id), words };
  });
}

/**
 * The icon for today's weather (std-29, #2459): the rolled row's own; without it, the first of today's tags, in the row's
 * order, whose pack entry names one (DT2); null when none does (the tile shows the cloud). Never guessed from the words.
 */
export function weatherIconOf(weather: Pick<WeatherRoll, 'icon' | 'tags'>, known: Readonly<Record<string, WeatherTag>>): WeatherIcon | null {
  if (weather.icon) return weather.icon;
  for (const id of weather.tags) {
    const icon = known[id]?.icon;
    if (icon) return icon;
  }
  return null;
}

function tidy(id: string): string {
  const words = id.replace(/[-_]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : id;
}

/** The travel budget's name for the tag lines, from a mode's `movement` (07: `{ kind: "budget", name, unit }`), lower case. */
export function budgetNameOf(movement: Record<string, unknown> | null): string | null {
  if (!movement || movement.kind !== 'budget') return null;
  const name = str(movement.name) ?? str(movement.unit);
  return name ? name.toLowerCase() : null;
}

// Commands ---------------------------------------------------------------------------------------------------------

async function rpcRow(call: PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>): Promise<CommandResult<WeatherRoll>> {
  const { data, error } = await call;
  if (error) return fromError(error);
  const row = Array.isArray(data) ? data[0] : data;
  return isRecord(row) ? ok(toWeatherRoll(row)) : fromError({ code: '42501', message: '' });
}

export interface WeatherEntry {
  campaignId: string;
  /** Null: in a town, with no expedition's weather due. */
  expeditionId: string | null;
  period: number;
  startsAt: number;
  tableId: string;
  roll: string;
  /** The campaign's "Weather rolled by". */
  rolledBy: WeatherRolledBy;
}

/**
 * The app's copy of the rule: the GM always; any member while players roll it. In a town the database also asks a player
 * for a character of their own in one (#2421).
 */
export function mayEnterWeather(user: CurrentUser, target: { campaignId: string; rolledBy: WeatherRolledBy }): boolean {
  return isGm(user, target.campaignId) || (isMember(user, target.campaignId) && target.rolledBy === 'players');
}

/** Enter today's weather (the first entry counts); the database reads the row. */
export const enterWeather = defineCommand({
  name: 'weather.enter',
  // Undo marks the weather entered undone (M5b); the database lists it in public.undoable_makings.
  undo: ['making'],
  target: (input: WeatherEntry) => ({ campaignId: input.campaignId, rolledBy: input.rolledBy }),
  allowed: mayEnterWeather,
  // Its row (FX3-15, #849): the weather roll it made, as enter_weather gives it back.
  wrote: (_input, roll: WeatherRoll) => ({ table: 'weather_rolls', id: roll.id }),
  run: (db, _user, input) =>
    rpcRow(
      db.rpc('enter_weather', {
        campaign: input.campaignId,
        // Null: in a town. The generated type of an argument never has it.
        expedition: input.expeditionId as string,
        period: input.period,
        starts_at: input.startsAt,
        table_id: input.tableId,
        roll: input.roll,
      }),
    ),
});

/** The GM changes today's weather, any time: another roll or another weather table. Logged as a correction (fiat). */
export const correctWeather = defineCommand({
  name: 'weather.correct',
  target: (input: { campaignId: string; weather: WeatherRoll; tableId: string; roll: string }) => ({ campaignId: input.campaignId }),
  allowed: (user, target) => isGm(user, target.campaignId),
  fiat: (user, target) => isGm(user, target.campaignId),
  wrote: (input) => ({ table: 'weather_rolls', id: input.weather.id }),
  run: (db, _user, input) =>
    rpcRow(db.rpc('correct_weather', { weather: input.weather.id, table_id: input.tableId, roll: input.roll, seen_version: input.weather.version })),
});

export const WEATHER_COMMANDS = [enterWeather, correctWeather] as const;
