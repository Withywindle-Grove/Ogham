// Commands: the only way state changes (docs/02-architecture.md, Foundation 3).
// Each command has a name, a typed input, a permission rule and a run step.
// Screens call runCommand; can() lets them hide controls the user can't use.
// The database's access rules stay the real gate. Event writing is added inside run() in M2.
import { forgetOwnRequest, noteOwnRequest, ownWriteDone } from './ownWrites.ts';
import type { PostgrestError } from '@supabase/supabase-js';
import { enqueueCommand, type StoreChange } from './commandQueue.ts';
import { taggedDb, type LogLevel } from './eventTags.ts';
import type { Db } from './supabase.ts';
import type { Database } from './database.types.ts';
import type { LogSentence, LogSentences } from './events.ts';
// Core's undo lists, read only in undoKinds(), never at load: undo.ts imports this file too (safe; gone at LW12).
import { UNDOABLE_DELETIONS, UNDOABLE_MAKINGS, UNDOABLE_SPLIT } from './undo.ts';

export type BaseRole = 'gm' | 'player';

/** The signed-in person: their id, their role in each campaign they belong to, and which of those are retired. */
export interface CurrentUser {
  id: string;
  roles: Readonly<Record<string, BaseRole>>; // campaignId -> role
  /** Campaigns retired by their GM: readable, but nothing in them can change. */
  retired?: readonly string[];
}

/**
 * The one row a change is on: its table and id, as the log keeps them (`events.target_table`, `target_id`). The table
 * is one the database has, by name, so a misspelt one is a type error rather than an Undo that finds nothing.
 */
export interface ChangeTarget {
  table: keyof Database['public']['Tables'];
  id: string;
}

export type CommandResult<T> =
  | {
      ok: true;
      value: T;
      /**
       * The row that holds the event the command wrote, for its Undo (FX3-15, #866): present only on a command that
       * declares it (`Command.wrote`); null when it changed no row.
       */
      target?: ChangeTarget | null;
    }
  | {
      ok: false;
      /** 'stale': saved from an old copy, refused (STALE); show the latest and let the person try again. */
      reason: 'not-allowed' | 'failed' | 'stale';
      message: string;
      /** The run's request id: try the same command again with it and the database won't apply it twice. */
      requestId?: string;
    };

/** What a command's run knows about itself: the request id every request it makes carries. */
export interface RunMeta {
  requestId: string;
  /**
   * A queued versioned tap's seen version, taken at send time (perf P7a, commandQueue.ts): sent in place of the one in
   * its input. Absent: the input's own.
   */
  seenVersion?: number;
  /** A queued tap's other rows' versions, taken at send time from the same read (a Wield's put-away, #1064). */
  seenVersions?: Record<string, number>;
  /**
   * A tap shown at once that makes more than one request (review B1 of the device copy loop): called once its first
   * request has changed the database. From then on the queue never cancels it at its limit, and a failure of a later
   * request counts as "may have changed" (its slices are read again), not as a refusal.
   */
  landed?: () => void;
}

export interface Command<Input, Target, Output> {
  name: string;
  /** What the permission rule looks at, worked out from the input. */
  target(input: Input): Target;
  /** The app's copy of the access rule. Must agree with the database's rules (tested). */
  allowed(user: CurrentUser, target: Target): boolean;
  /** `meta` comes from runCommand; a test calling run directly may leave it out (a new request id is made up). */
  run(db: Db, user: CurrentUser, input: Input, meta?: RunMeta): Promise<CommandResult<Output>>;
  /**
   * How its events show in the log: "simple" (the default view) or "verbose" (everything, e.g. every HP tick).
   * "none" for account-level commands that aren't campaign events. Defaults to "simple".
   */
  log?: LogLevel | 'none';
  /**
   * When running it is a GM ruling (fiat): the GM using a player's own power on what that player owns.
   * Logged with the fiat seal and the optional reason; the database honours fiat only for the GM.
   */
  fiat?(user: CurrentUser, target: Target): boolean;
  /** True only for bringing a retired campaign back: every other command in a retired campaign is refused. */
  whileRetired?: boolean;
  /**
   * A tap shown at once (perf P7a, #730): its change to the campaign store, naming its campaign, shown before the
   * database answers and kept or taken back on the answer (commandQueue.ts). Null: nothing to show.
   */
  change?(input: Input): StoreChange | null;
  /** The row and version its answer carries, for a queued versioned tap behind it. */
  answered?(output: Output): { key: string; version: number } | null;
  /**
   * What a tap shown at once must have before it is sent, read while it shows (review B1 of the device copy loop: the
   * travel days of Next day): its send waits for it, and its limit (TAP_LIMIT) counts from then. Null: nothing.
   */
  ready?(input: Input): Promise<unknown> | null;
  /**
   * The row that holds the event it wrote (FX3-15, #866), from its input and its answer; null when it changed none.
   * runCommand puts it on the ok result as `target`, so a toast's Undo takes back this change, not another row's.
   */
  wrote?(input: Input, output: Output): ChangeTarget | null;
  /**
   * Its log line in words, written in its own module (LW2, arch1-5): the sentence, or null for "not mine, ask core"
   * (describeEntry's own cases). Left out, core words the line as before.
   */
  describe?: LogSentence;
  /**
   * The line of an Undo of one of its changes, in words (an `event.undo` line, review of #1049, nit 7): the sentence
   * when the line's changes are its own (its table's row marked undone, say), else null. Asked before core's own
   * cases, in the order the commands were registered.
   */
  describeUndo?: LogSentence;
  /**
   * Its undo kinds (ap5-14, LW5): `making`, Undo marks the record it made undone; `deletion`, Undo puts back what it
   * removed; `split`, Undo merges back the part it split off (one command only). Left out: none. The database keeps
   * the same lists (public.undoable_makings, public.undoable_deletions; a database test checks they match).
   */
  undo?: readonly UndoKind[];
}

/** What a command's Undo does with the rows it makes or removes (`Command.undo`). */
export type UndoKind = 'making' | 'deletion' | 'split';

/** The undo lists the registry answers (`undoKinds()`), each sorted; `split`: the one kind, or null for none. */
export interface UndoKinds {
  makings: readonly string[];
  deletions: readonly string[];
  split: string | null;
}

/** Helps TypeScript infer a command's types from its definition. */
export function defineCommand<Input, Target, Output>(
  command: Command<Input, Target, Output>,
): Command<Input, Target, Output> {
  return command;
}

// Commands of any type, as stored in the registry.
type AnyCommand = Command<never, unknown, unknown>;

export interface CommandRegistry extends LogSentences {
  register(command: AnyCommand): void;
  /**
   * A kind of entry no command is named for (an older kind no command writes now, or one a command writes under
   * another name, such as light.burnOut), with its parts: its log sentence (LW2; ap5-14). Throws for a registered
   * command's name: a command's parts sit on its definition.
   */
  registerKind(kind: string, parts: { describe?: LogSentence; undo?: readonly UndoKind[] }): void;
  /**
   * The undo lists (LW5): the commands' and kinds' own `undo`, with the names core's lists (src/core/undo.ts) still
   * hold until LW12. Throws for a name given both ways, or for a second split.
   */
  undoKinds(): UndoKinds;
  has(name: string): boolean;
  names(): string[];
  /** A command's log level ("simple" unless it says otherwise); undefined if there's no such command. */
  logLevel(name: string): LogLevel | 'none' | undefined;
  /** can(user, command, target): may this user run this command on this target? */
  can(user: CurrentUser | null, commandName: string, target: unknown): boolean;
}

/**
 * What the registry keeps for one kind of entry, from the command of that name or a registerKind call: one record per
 * kind, so a later part a command declares beside its sentence (ap5-14: its undo kind) is one more field here.
 */
interface KindParts {
  sentence?: LogSentence;
  undo?: readonly UndoKind[];
}

export function createRegistry(): CommandRegistry {
  const commands = new Map<string, AnyCommand>();
  const kinds = new Map<string, KindParts>();
  // Kinds named by registerKind: a command registered later under one of these names would take its parts unseen.
  const namedKinds = new Set<string>();
  // The commands' Undo sentences (describeUndo), in the order they were registered.
  const undoSentences: LogSentence[] = [];
  const claimSentence = (kind: string, sentence: LogSentence) => {
    const parts = kinds.get(kind) ?? {};
    if (parts.sentence) throw new Error(`The kind "${kind}" already has a log sentence.`);
    kinds.set(kind, { ...parts, sentence });
  };
  // The one kind Undo merges back (a second throws: Undo's merge-back names one command).
  let split: string | null = null;
  const claimUndo = (kind: string, undo: readonly UndoKind[]) => {
    const parts = kinds.get(kind) ?? {};
    if (parts.undo) throw new Error(`The kind "${kind}" already has an undo kind.`);
    if (undo.includes('split')) {
      if (split !== null) throw new Error(`"${kind}" and "${split}" both split a stack: Undo merges back only one.`);
      split = kind;
    }
    kinds.set(kind, { ...parts, undo });
  };
  const withUndo = (kind: UndoKind) => [...kinds].flatMap(([name, parts]) => (parts.undo?.includes(kind) ? [name] : []));
  // The registry's own names together with those still in core's list; a name in both is a move left half done.
  const joined = (own: readonly string[], core: readonly string[]) => {
    const twice = own.find((name) => core.includes(name));
    if (twice) throw new Error(`"${twice}" names its undo kind on its definition and is still in core's undo lists.`);
    return [...own, ...core].sort();
  };
  return {
    register(command) {
      if (commands.has(command.name)) throw new Error(`Command "${command.name}" is already registered.`);
      if (namedKinds.has(command.name)) throw new Error(`The kind "${command.name}" was registered as one no command is named for.`);
      if (command.describe) claimSentence(command.name, command.describe);
      if (command.undo) claimUndo(command.name, command.undo);
      if (command.describeUndo) undoSentences.push(command.describeUndo);
      commands.set(command.name, command);
    },
    registerKind(kind, parts) {
      if (commands.has(kind)) throw new Error(`"${kind}" is a command: its parts go on its definition, not registerKind.`);
      namedKinds.add(kind);
      if (parts.describe) claimSentence(kind, parts.describe);
      if (parts.undo) claimUndo(kind, parts.undo);
    },
    undoKinds() {
      if (split !== null && UNDOABLE_SPLIT !== null) throw new Error(`"${split}" and "${UNDOABLE_SPLIT}" both split a stack: Undo merges back only one.`);
      return {
        makings: joined(withUndo('making'), UNDOABLE_MAKINGS),
        deletions: joined(withUndo('deletion'), UNDOABLE_DELETIONS),
        split: split ?? UNDOABLE_SPLIT,
      };
    },
    sentenceOf: (kind) => kinds.get(kind)?.sentence,
    undoSentences: () => undoSentences,
    has: (name) => commands.has(name),
    names: () => [...commands.keys()].sort(),
    logLevel: (name) => (commands.has(name) ? (commands.get(name)!.log ?? 'simple') : undefined),
    can(user, commandName, target) {
      const command = commands.get(commandName);
      if (!user || !command) return false;
      if (!command.whileRetired && inRetiredCampaign(user, target)) return false;
      return command.allowed(user, target);
    },
  };
}

export const RETIRED = 'This campaign is retired, so nothing in it can change.';

/** Is the target in a campaign its GM has retired? (Campaign targets carry their campaignId.) */
function inRetiredCampaign(user: CurrentUser, target: unknown): boolean {
  const campaignId = typeof target === 'object' && target !== null ? (target as { campaignId?: unknown }).campaignId : undefined;
  return typeof campaignId === 'string' && (user.retired ?? []).includes(campaignId);
}

/**
 * The campaign whose queue a command joins (commandQueue.ts): its target's campaignId, or that of the target's `from` or
 * `to` (a move's); null for a target that names none (an account's command), which never waits.
 */
function campaignOf(target: unknown): string | null {
  const named = (value: unknown): string | null => {
    const id = typeof value === 'object' && value !== null ? (value as { campaignId?: unknown }).campaignId : undefined;
    return typeof id === 'string' ? id : null;
  };
  if (typeof target !== 'object' || target === null) return null;
  const { from, to } = target as { from?: unknown; to?: unknown };
  return named(target) ?? named(from) ?? named(to);
}

type RunContext = { reason?: string; requestId?: string };

/** Runs a command: checks permission first, never throws (errors come back as a failed result). */
export function runCommand<Input, Target, Output>(
  registry: CommandRegistry,
  db: Db,
  user: CurrentUser | null,
  command: Command<Input, Target, Output>,
  input: Input,
  /**
   * The reason for a GM ruling, if this run is one (see Command.fiat); and the request id, when this is the same
   * command tried again (a retry keeps its first id, so the database applies it once).
   */
  context: RunContext = {},
): Promise<CommandResult<Output>> {
  let target: Target;
  try {
    if (!registry.has(command.name)) return Promise.resolve(failed(`"${command.name}" isn't a registered command.`));
    target = command.target(input);
    if (user && !command.whileRetired && inRetiredCampaign(user, target)) return Promise.resolve(notAllowed(RETIRED));
    if (!user || !registry.can(user, command.name, target)) return Promise.resolve(notAllowed());
    // A tap shown at once, or any command while one waits, goes through its campaign's queue (perf P7a).
    const change = command.change?.(input) ?? null;
    const campaignId = change?.campaignId ?? campaignOf(target);
    const queued =
      campaignId === null
        ? null
        : enqueueCommand<Output>({
            db,
            userId: user.id,
            campaignId,
            change,
            answered: command.answered?.bind(command),
            ready: command.ready?.(input) ?? null,
            send: (signal, version, landed, versions) => send(db, user, command, input, target, context, signal, version, landed, versions),
          });
    if (queued) return queued;
  } catch (error) {
    return Promise.reject(error);
  }
  return send(db, user, command, input, target, context);
}

/** Sends a command allowed to run; with `signal` (a tap shown at once), its requests are cancelled when it is. */
async function send<Input, Target, Output>(
  db: Db,
  user: CurrentUser,
  command: Command<Input, Target, Output>,
  input: Input,
  target: Target,
  context: RunContext,
  signal?: AbortSignal,
  seenVersion?: number,
  landed?: () => void,
  seenVersions?: Record<string, number>,
): Promise<CommandResult<Output>> {
  const requestId = context.requestId ?? crypto.randomUUID();
  try {
    // The database logs every change this command makes under its name (see eventTags.ts).
    const log = command.log ?? 'simple';
    const fiat = command.fiat?.(user, target) ?? false;
    const tagged =
      log === 'none' ? db : taggedDb(db, { type: command.name, level: log, fiat, reason: fiat ? context.reason : undefined, requestId }, signal);
    // Its log lines will come back over the live connection: they are this page's own (ownWrites.ts).
    if (log !== 'none') noteOwnRequest(requestId);
    let done = false;
    try {
      const meta: RunMeta = { requestId, ...(seenVersion === undefined ? {} : { seenVersion }), ...(seenVersions === undefined ? {} : { seenVersions }), ...(landed ? { landed } : {}) };
      const result = await command.run(tagged, user, input, meta);
      done = result.ok;
      // The row it wrote, for its Undo (FX3-15): only a command that declares it says it.
      if (result.ok && command.wrote) return { ...result, target: command.wrote(input, result.value) };
      return withRequest(result, requestId);
    } finally {
      // Not done (refused, failed, or no answer): its lines, should they still come, reload the screens as before.
      if (log !== 'none' && !done) forgetOwnRequest(requestId);
      // Done or failed, what it changed is in the database: the screens reload now, once, and not for its own lines.
      if (log !== 'none') ownWriteDone(requestId);
    }
  } catch (error) {
    return withRequest(failed<Output>(error instanceof Error ? error.message : 'Something went wrong.'), requestId);
  }
}

/** A failed result says its request id, so the caller can try the same command again with it. */
function withRequest<T>(result: CommandResult<T>, requestId: string): CommandResult<T> {
  return result.ok ? result : { ...result, requestId };
}

/** The request id of this run (made up when a test calls run directly, without runCommand). */
export const requestIdOf = (meta?: RunMeta): string => meta?.requestId ?? crypto.randomUUID();

// Helpers for command results.

export const ok = <T>(value: T): CommandResult<T> => ({ ok: true, value });

export const notAllowed = <T>(message = "You don't have permission to do that."): CommandResult<T> => ({
  ok: false,
  reason: 'not-allowed',
  message,
});

export const failed = <T>(message: string): CommandResult<T> => ({ ok: false, reason: 'failed', message });

/**
 * A save made from an old copy, refused by the database (supabase/migrations/…_m5_intents.sql, code GR409): the
 * words the person sees, in the voice of undo's "That's changed since. Undo the later change first."
 */
export const STALE = "That's changed since. Here's the latest.";
export const STALE_CODE = 'GR409';

export const stale = <T>(): CommandResult<T> => ({ ok: false, reason: 'stale', message: STALE });

/** A database error as a result: refused (42501), saved from an old copy (GR409), or failed with its words. */
export function fromError<T>(error: { code?: string; message: string }): CommandResult<T> {
  return error.code === '42501' ? notAllowed() : error.code === STALE_CODE ? stale() : failed(error.message);
}

/**
 * Turns a database write (insert, update or delete with .select()) into a command result.
 * The access rules refuse writes either with an error (code 42501) or by matching no rows.
 */
export function fromWrite<T>(result: { data: T[] | null; error: PostgrestError | null }): CommandResult<T> {
  if (result.error) return fromError(result.error);
  const row = result.data?.[0];
  return row === undefined ? notAllowed() : ok(row);
}

export function isGm(user: CurrentUser, campaignId: string): boolean {
  return user.roles[campaignId] === 'gm';
}

export function isMember(user: CurrentUser, campaignId: string): boolean {
  return user.roles[campaignId] !== undefined;
}
