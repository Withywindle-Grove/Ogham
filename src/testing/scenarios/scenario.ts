// The shared scenarios (spec docs/specs/shared-scenarios.md, SC-A; ap6-1): one rule, said in one sentence, written once
// and run on both databases. src/testing/scenarios/standIn.test.ts runs every scenario on the stand-in (`npm test`);
// supabase/tests/scenarios.test.ts runs the same ones on the real database (`npm run test:db`). A scenario that passes on
// one side and fails on the other is the alarm: the stand-in no longer copies the real rule.
//
// A scenario meets a database only through its `ScenarioContext`: it makes its given rows with the builder
// (sceneBuilder.ts), runs the app's commands and reads the app's read functions as a named person, and reads the stored
// rows past the access rules. It never branches on `side`, and never compares ids (the stand-in's differ from the real ones).
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../core/commands.ts';
import { loadCurrentUser } from '../../core/currentUser.ts';
import { loadLog, loadLogNames, type LogEvent } from '../../core/events.ts';
import { forgetFileLinks } from '../../core/files.ts';
import type { Db } from '../../core/supabase.ts';
import { undoEvent } from '../../core/undo.ts';
import type { Who } from '../permissionCases.ts';
import type { Row, SceneBuilder, TableName } from './sceneBuilder.ts';

export type { Who };
export type Side = 'stand-in' | 'database';

/** The one seam between a scenario and a database. */
export interface ScenarioContext {
  /** Makes the scenario's given rows (a campaign, a character, an item, a place, a status, a file). */
  build: SceneBuilder;
  /** A named person's user id. */
  who(who: Who): { userId: string };
  /** Runs an app command as that person (`runCommand`); a refusal or failure fails the scenario. */
  as<I, T, O>(who: Who, command: Command<I, T, O>, input: I): Promise<O>;
  /** Runs an app command as that person and expects it refused as not allowed. */
  refused<I, T, O>(who: Who, command: Command<I, T, O>, input: I): Promise<void>;
  /** An app read function, run as that person on their own device. */
  read<T>(who: Who, load: (db: Db, user: CurrentUser) => Promise<T>): Promise<T>;
  /** The stored rows that match, past the access rules (what the database keeps). */
  stored(table: TableName, match: Row): Promise<Row[]>;
  /** Undoes a logged change as that person, as the log's Undo does (`event.undo` needs the change's campaign). */
  undo(who: Who, change: { campaignId: string; eventId: string }): Promise<void>;
  /** Which database this run is on: for the failure message only. A scenario never branches on it. */
  side: Side;
}

export interface Scenario {
  /** The rule, in one plain sentence: the test's name on both sides. */
  says: string;
  /** The database rule the stand-in copies (a `private.*` function, a policy or a migration file), and the database test that proves it. */
  mirrors: { rule: string; test: string };
  run(ctx: ScenarioContext): Promise<void>;
}

/** A scenario file's exports: one group's list. */
export interface ScenarioFile {
  scenarios: Scenario[];
}

/** Every scenario of the files a runner's `import.meta.glob` found, in file order, each named by its file and sentence. */
export function collectScenarios(files: Record<string, ScenarioFile>): Array<[string, Scenario]> {
  return Object.keys(files)
    .sort()
    .flatMap((path) => files[path]!.scenarios.map((scenario) => [`${path.split('/').pop()!.replace('.scenario.ts', '')}: ${scenario.says}`, scenario] as [string, Scenario]));
}

/** What a runner gives the context: its people, each person's own signed-in database, the stored rows, and its builder. */
export interface ScenarioDatabase {
  side: Side;
  userId(who: Who): string;
  /** The person's own client, signed in as them. */
  signIn(who: Who): Db;
  stored(table: TableName, match: Row): Promise<Row[]>;
  build: SceneBuilder;
}

const registry = createAppRegistry();

/** The context both runners hand a scenario: only how a person signs in and how rows are kept differ by side. */
export function scenarioContext(database: ScenarioDatabase): ScenarioContext {
  // Each person reads on their own device: no signed link one person's read cached reaches another's (src/core/files.ts).
  const person = async (who: Who) => {
    forgetFileLinks();
    const db = database.signIn(who);
    const user = await loadCurrentUser(db);
    if (!user) throw new Error(`${who} isn't signed in (${database.side})`);
    return { db, user };
  };
  return {
    build: database.build,
    who: (who) => ({ userId: database.userId(who) }),
    async as(who, command, input) {
      const { db, user } = await person(who);
      const done = await runCommand(registry, db, user, command, input);
      if (!done.ok) throw new Error(`${who} could not run ${command.name} (${database.side}): ${done.reason}, ${done.message}`);
      return done.value;
    },
    async refused(who, command, input) {
      const { db, user } = await person(who);
      const done = await runCommand(registry, db, user, command, input);
      expect(done.ok ? 'allowed' : done.reason, `${who} running ${command.name} (${database.side})`).toBe('not-allowed');
    },
    async read(who, load) {
      const { db, user } = await person(who);
      return load(db, user);
    },
    stored: (table, match) => database.stored(table, match),
    async undo(who, change) {
      const { db, user } = await person(who);
      const done = await undoEvent(registry, db, user, change.campaignId, change.eventId, null);
      if (!done.ok) throw new Error(`${who} could not undo (${database.side}): ${done.message}`);
    },
    side: database.side,
  };
}

const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi;

/** Where a read (as text) holds the secret; -1: nowhere. */
function leakAt(read: string, word: string): number {
  if (/^\d+$/.test(word)) return read.search(new RegExp(`(?<![0-9a-f]|[0-9a-f]-|\\d\\.)${word}(?![0-9a-f]|-[0-9a-f])`, 'i'));
  if (/^\d+\.\d+$/.test(word)) return read.search(new RegExp(`(?<!\\d|\\d[.:])${word.replace('.', '\\.')}(?!\\d)`));
  // Each id gives way to as many spaces, so the place found is the place in the read.
  if (/^\d*d\d+$/.test(word)) return read.replace(UUID, (id) => ' '.repeat(id.length)).indexOf(word);
  return read.indexOf(word);
}

/**
 * The words of `secrets` that a read (as text) holds: `[]` when nothing leaks. A secret of digits alone counts only as a
 * whole number: the same digits inside a random id, or in a time's fraction of a second, are no leak. Nor is a secret with a
 * decimal in the seconds of a time (`19:24:52.518`), nor are dice (`d873`) in a random id; every other word, an id too, is
 * looked for in the whole text.
 */
export const leaksIn = (read: string, secrets: readonly string[]) => secrets.filter((word) => leakAt(read, word) >= 0);

/** `leaksIn` for a check that expects none: each word with the text round its first place, so a red test shows what leaked. */
export const leaksShown = (read: string, secrets: readonly string[]) =>
  leaksIn(read, secrets).map((word) => {
    const at = leakAt(read, word);
    return `${word}: …${read.slice(Math.max(0, at - 60), at + word.length + 60)}…`;
  });

/** Orders two keys by code unit: the same on every machine. */
const byKey = (a: unknown, b: unknown) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);

/**
 * A read as one text, its Maps and Sets spelled out (JSON.stringify would write them as `{}`) and sorted by key: the
 * database fills them in no fixed order (`public.log_names`, #2624). The keys and Set values must be plain text or
 * numbers (here they are ids): objects would all sort as equal. Arrays keep their order.
 */
export const readText = (read: unknown): string =>
  JSON.stringify(read, (_key, value: unknown) =>
    value instanceof Map ? [...value.entries()].sort(([a], [b]) => byKey(a, b)) : value instanceof Set ? [...value].sort(byKey) : value,
  );

/** The rows of a table, in one order: a table read without an order may answer in another one each time. The app's own reads keep theirs. */
export const tableRows = (value: unknown): unknown =>
  Array.isArray(value) && value.length > 0 && value.every((row: unknown) => typeof row === 'object' && row !== null && 'campaign_id' in row)
    ? value.map((row) => JSON.stringify(row)).sort().map((row) => JSON.parse(row) as unknown)
    : value;

/**
 * A read (as text) cut at every bracket, each part without the brackets and commas around it: a list that a table answers
 * with no order may come in another one, and then the same rows end with other marks.
 */
export const partsOf = (read: string): string[] =>
  read
    .split(/(?=[{[])|(?<=[\]}])/)
    .map((part) => part.replace(/^[\]},\s]+|[\]},\s]+$/g, ''))
    .filter(Boolean);
/** The parts of `after` that `before` did not have: `[]` when a person learns nothing new. */
export const newParts = (before: string, after: string): string[] => {
  const had = new Set(partsOf(before));
  return partsOf(after).filter((part) => !had.has(part));
};

/** The person's log (every level) and the log's names, as their device reads them. */
export async function logRead(ctx: ScenarioContext, who: Who, campaignId: string): Promise<{ events: LogEvent[]; all: string }> {
  const read = await ctx.read(who, async (db, user) => ({ log: await loadLog(db, campaignId, { verbose: true }), names: await loadLogNames(db, campaignId, user.id) }));
  return { events: read.log?.events ?? [], all: readText(read) };
}

/** The newest log line of one type on one row, as the GM's table keeps it (the line Undo from the log takes back). */
export async function newestLine(ctx: ScenarioContext, on: { campaignId: string; table: string; id: string }, type: string): Promise<string> {
  const lines = await ctx.stored('events', { campaign_id: on.campaignId, target_table: on.table, target_id: on.id, type });
  const newest = [...lines].sort((a, b) => Number(b.seq) - Number(a.seq))[0];
  if (!newest) throw new Error(`No ${type} line (${ctx.side})`);
  return String(newest.id);
}
