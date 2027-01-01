// A group's open night, and the morning that ends it (M13 of the Scene build, #1804; docs/specs/scene-build.md, SB26;
// …_m13_1804_group_nights.sql). Data and logic only: the Rest sheet, the tiles, what a setting's night gives and the
// blocked buttons come with the night's own screen (#1805).
//   * night.start / night.break / night.putAway: the GM's. None moves the clock. The GM alone reads them, in the log too.
//   * night.end: the morning, a part of the clock's request: the clock to the night's end (or nowhere, when it is there
//     already), everyone's rest, and what each character got, all of it or none. One Undo opens the night again. It is a
//     move of the clock (`CLOCK_MOVES`, play.ts), so Roll back takes a night as one move.
//   * WHICH NIGHT STANDS is the database's one reading, at each read (private.standing_night): nothing here ends one.
//   * Its lines (hard rule 5): players read that the party slept. What a character got is a line for its
//     player and the GM, so the sentence below says only what its reader's own events hold.
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import { statusRowName, type LogEntry, type LogSentence, type LogWords } from '../../core/events.ts';
import { groupName } from '../../core/partyGroups.ts';
import type { Db } from '../../core/supabase.ts';
import type { SpellsBack } from '../characters/nightRest.ts';
import type { SpellRisk } from './modes.ts';
import { afterMove, readyDays, toClock, type Clock, type StepExtras } from './play.ts';
import { ranOutWords } from './ranOutLog.ts';
import type { NextDue, RestApply } from './restFlow.ts';

/** A group's open night. Its times are on the campaign clock, in seconds. */
export interface GroupNight {
  id: string;
  group: number;
  beganAt: number;
  /** Fixed at the start. */
  endsAt: number;
  /** An encounter broke it. */
  broken: boolean;
}

/** What one character got from the night. Left out: nothing of that kind. */
export interface NightResult {
  characterId: string;
  /** Slept well. Healing is a good night's alone; the database refuses it otherwise. */
  well: boolean;
  /** Its spells ready, with no casts (`restApply`). */
  spells?: Pick<SpellsBack, 'ready' | 'chosen'>;
  /** The abilities whose uses come back. */
  uses?: readonly string[];
  /** Hit points back: a whole number above 0. It never passes the most. */
  heal?: number;
  /** What it has now, with its words, put on after the rest: this rest does not end it. */
  conditions?: readonly NonNullable<RestApply['condition']>[];
  /** A bad sleeper's statuses "until rest" that stay on, by id (#2425). Any other ends with the night. */
  stays?: readonly string[];
  /** A bad sleeper's bonus hit points "until rest" stay. */
  bonusStays?: true;
  /** Why this caster's spells may fail until the next good night (#2426). Left out: they may not, after a good night. */
  spellRisk?: SpellRisk;
}

/**
 * The database's own sentences where another device began the group's night a moment ago: at a camp, and at a second
 * night. They say "until morning", which a night need not last to (#2424), so the Scene says its own words in their place.
 */
export const NIGHT_REFUSALS = {
  camp: 'The party rests until morning. End the night, or put it away.',
  again: 'The party rests until morning already.',
} as const;

const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);
const target = (input: { campaignId: string }) => ({ campaignId: input.campaignId });
const nightRow = (id: string) => ({ table: 'group_nights' as const, id });
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A row of group_nights, or of group_nights_now. Pure. */
export const toGroupNight = (row: Record<string, unknown>): GroupNight => ({
  id: String(row.id),
  group: Number(row.group_number),
  beganAt: Number(row.began_at),
  endsAt: Number(row.ends_at),
  broken: row.broken === true,
});

async function nightOf(call: PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>): Promise<CommandResult<GroupNight>> {
  const { data, error } = await call;
  if (error) return fromError(error);
  return isRecord(data) ? ok(toGroupNight(data)) : fromError({ code: '42501', message: '' });
}

// The three lines are the GM's alone. "the party", or the group's name where the row names another group.
const whose = (entry: LogEntry) => {
  const group = Number(entry.main.after?.group_number ?? 1);
  return group === 1 ? 'the party' : groupName(group);
};

/** An Undo of one of the three; null for every other line, the morning's own included (its clock says it went back). */
const undoneLine: LogSentence = ({ main }, { by }) => {
  if (main.targetTable !== 'group_nights') return null;
  if (main.after?.undone === true) return by("undid the start of the party's night");
  if (main.before?.broken === true) return by("undid breaking the party's night");
  if (main.before?.closed === 'putAway') return by("undid putting away the party's night");
  return main.before?.closed === 'morning' ? by("opened the party's night again") : null;
};

/** night.start: the group rests until `endsAt`. */
export const startNight = defineCommand({
  name: 'night.start',
  describe: (entry, { by }) => by(`started a night's rest for ${whose(entry)}`),
  describeUndo: undoneLine,
  undo: ['making'],
  target: (input: { campaignId: string; group: number; endsAt: number }) => target(input),
  allowed: gmOnly,
  wrote: (_input, night: GroupNight) => nightRow(night.id),
  run: (db, _user, input) => nightOf(db.rpc('start_night', { campaign: input.campaignId, party_group: input.group, ends_at: input.endsAt })),
});

type OneNight = { campaignId: string; nightId: string };

/** night.break: an encounter broke the night. It stays open until its morning. */
export const breakNight = defineCommand({
  name: 'night.break',
  describe: (_entry, { by }) => by("marked the party's night as broken"),
  target: (input: OneNight) => target(input),
  allowed: gmOnly,
  wrote: (input) => nightRow(input.nightId),
  run: (db, _user, input) => nightOf(db.rpc('break_night', { campaign: input.campaignId, night: input.nightId })),
});

/** night.putAway: no night happened. */
export const putNightAway = defineCommand({
  name: 'night.putAway',
  describe: (_entry, { by }) => by("put away the party's night: no night happened"),
  target: (input: OneNight) => target(input),
  allowed: gmOnly,
  wrote: (input) => nightRow(input.nightId),
  run: (db, _user, input) => nightOf(db.rpc('put_night_away', { campaign: input.campaignId, night: input.nightId })),
});

/** A good night took a bad night's marks off a status that the GM's own mark keeps on (#2425): no news to the table. */
const stillOn = ({ before, after }: LogEntry['events'][number]): boolean =>
  !!before && !!after && ['stacks', 'level'].some((key) => key in after && Number(after[key]) < Number(before[key]));

/** What each character got, as this reader's own events of the entry hold it: "Wren: spells ready, 1 HP back, Weary". */
const resultWords = (entry: LogEntry, { names }: LogWords): string[] => {
  const got = new Map<string, string[]>();
  const add = (who: string, what: string) => got.set(who, [...(got.get(who) ?? []), what]);
  for (const e of entry.events.filter((x) => x.type === 'night.slept')) {
    const nameOf = (id: unknown) => (typeof id === 'string' ? names.characters.get(id) : undefined) ?? 'someone';
    if (e.targetTable === 'character_play') {
      if (e.after && ['prepared', 'chosen', 'spells_cast'].some((key) => key in e.after!)) add(nameOf(e.targetId), 'spells ready');
      const [was, now] = [e.before?.uses_spent, e.after?.uses_spent].map((v) => (isRecord(v) ? v : {}));
      const back = Object.keys(was!).filter((name) => !(name in now!));
      if (back.length > 0) add(nameOf(e.targetId), `${back.join(', ')} back`);
    } else if (e.targetTable === 'actors') {
      add(nameOf(e.targetId), `${Number(e.after?.hp_current ?? 0) - Number(e.before?.hp_current ?? 0)} HP back`);
    } else if (e.targetTable === 'character_statuses' && !stillOn(e)) {
      const known = typeof e.targetId === 'string' ? names.statuses?.get(e.targetId) : undefined;
      const made = e.before === null && e.after ? e.after : null;
      const name = (made ? statusRowName(made) : '') || known?.name || 'a status';
      add(made ? nameOf(made.actor_id) : (known?.who ?? 'someone'), e.after?.ended_at != null ? `${name} ended` : name);
    }
  }
  // By name: the lines come in the order of the characters' ids, which says nothing to a reader.
  return [...got].sort(([a], [b]) => a.localeCompare(b)).map(([who, what]) => `${who}: ${what.join(', ')}`);
};

/**
 * The morning's one line. Where no clock moved (a second group's morning) a player's entry is led by the rests, or by a
 * result of their own character's, so every kind of the request says the same (index.ts registers the other two).
 */
export const morningSentence: LogSentence = (entry, words) => {
  const results = resultWords(entry, words);
  return `The party slept.${ranOutWords(entry, words)}${results.length > 0 ? ` ${results.join('. ')}.` : ''}`;
};

/** `days`, `resetTown`: as every step that reaches a new day takes them (`StepExtras`, play.ts). */
export type EndNight = OneNight & Omit<StepExtras, 'camps'> & {
  clock: Clock;
  /** One for each character the night gave something; a character is named once. */
  results: readonly NightResult[];
  /**
   * When the group's next rest falls due, counted from the night's end: the countdown to it starts again there. Left out
   * (the way of exploring goes by days, or has no rest rule), the countdown stands as it was (#2106).
   */
  nextDue?: NextDue | null;
};

/** What each character got, as public.end_group_night reads it: a key left out here is left out there. Pure. */
export const nightResultsSent = (results: readonly NightResult[]): Json =>
  results.map(({ characterId, well, spells, uses, heal, conditions, stays, bonusStays, spellRisk }) => ({
    actor: characterId,
    well,
    ...(spells ? { spells: { ready: spells.ready, ...(spells.chosen ? { chosen: spells.chosen } : {}) } } : {}),
    ...(uses?.length ? { uses } : {}),
    ...(heal ? { heal } : {}),
    ...(conditions?.length ? { conditions } : {}),
    ...(stays?.length ? { stays } : {}),
    ...(bonusStays ? { bonusStays } : {}),
    ...(spellRisk ? { spellRisk } : {}),
  })) as unknown as Json;

/** night.end: the morning (the header). Answers the clock, moved or not. */
export const endNight = defineCommand({
  name: 'night.end',
  describe: morningSentence,
  // Undo marks a bad night's status undone, and puts back a light the night burnt out.
  undo: ['making', 'deletion'],
  target: (input: EndNight) => target(input),
  allowed: gmOnly,
  ready: (input: EndNight) => readyDays(input),
  // The night's own row, which every morning closes: the clock may not have moved.
  wrote: (input) => nightRow(input.nightId),
  run: async (db, _user, input, meta): Promise<CommandResult<Clock>> => {
    const days = await input.days;
    const { data, error } = await db.rpc('end_group_night', {
      campaign: input.campaignId,
      night: input.nightId,
      seen_version: input.clock.version,
      results: nightResultsSent(input.results),
      ...(input.nextDue ? { next_due: input.nextDue as unknown as Json } : {}),
      ...(days?.length ? { days: days as unknown as Json } : {}),
    });
    if (error) return fromError(error);
    return isRecord(data) ? afterMove(db, input, ok(toClock(data)), meta) : fromError({ code: '42501', message: '' });
  },
});

export const GROUP_NIGHT_COMMANDS = [startNight, breakNight, putNightAway, endNight] as const;

/** The open nights, by group (the GM's; anyone else's answer is empty). Null when they can't be read. */
export async function loadGroupNights(db: Db, campaignId: string): Promise<Map<number, GroupNight> | null> {
  const { data, error } = await db.rpc('group_nights_now', { campaign: campaignId });
  if (error) return null;
  return new Map(((data ?? []) as Record<string, unknown>[]).map(toGroupNight).map((night) => [night.group, night]));
}

/**
 * Why a character's spells may fail now (#2426): null when they may not, and for a reader who is neither its player nor
 * the GM. 'error': not read.
 */
export async function loadSpellRisk(db: Db, characterId: string): Promise<SpellRisk | null | 'error'> {
  const { data, error } = await db.from('spell_risks').select('reason').eq('actor_id', characterId).maybeSingle();
  if (error) return 'error';
  return data?.reason === 'badRest' || data?.reason === 'watch' ? data.reason : null;
}
