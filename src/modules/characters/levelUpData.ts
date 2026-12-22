// Training, mentors, the level-up record and a level the GM gave, as logged commands (the level-up loop, LU7:
// docs/specs/level-up-loop.md, "The data" and "The commands"; supabase/migrations/20261211200000_lu7_830_training_data.sql).
//   * level.give (the GM's, lu-28 to lu-30): a level now, with a reason; the character's XP raised to its start.
//   * training.ask (the character's owner, lu-17): a training for a level, alone or with a mentor the GM has shown, and
//     its request (kind `training`) in the GM's Waiting for you. training.allow takes the cost from the purse and starts
//     the weeks; training.notYet answers No.
//   * mentor.mark, mentor.unmark, mentor.show, mentor.hide (the GM's, lu-16, lu-19): the GM's mentor list. A player
//     reads a mentor only once shown (hard rule 5).
//   * level.confirm (the owner, or the GM; lu-25, lu-26): the level taken as the preview worked it out, with its record.
//     Its Undo keeps the record (marked undone) and the training done (lu-31).
// These are the commands' thin shells: each calls its database function. The readers, the screens and the log's words
// are the later tickets' (LU9 to LU12). A command with a toast's Undo declares the row it wrote (`wrote`: level.give,
// training.ask, training.allow, training.notYet), with its case in src/testing/answeredRows/; the rest add it with
// their toast.
import { defineCommand, failed, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { Db } from '../../core/supabase.ts';
import { levelNotReady, picksWithGarb, type LevelConfirm } from './levelConfirm.ts';

export type { LevelConfirm, LevelLeft } from './levelConfirm.ts';
import { allowTrainingWords, askTrainingWords, confirmLevelUndoWords, confirmLevelWords, giveLevelWords, MENTOR_WORDS, notYetTrainingWords } from './levelLogWords.ts';

/** The state of a training: asked (waiting for the GM, or answered Not yet), allowed (its weeks running), done. */
export type TrainingState = 'asked' | 'allowed' | 'done';

/** A training a character asked for. */
export interface Training {
  id: string;
  campaignId: string;
  actorId: string;
  /** The level it trains for. */
  level: number;
  /** The mentor and their name; both null: alone. */
  mentorId: string | null;
  mentorName: string | null;
  weeks: number;
  /** The cost, coin by coin ({} when free). */
  cost: Record<string, number>;
  /** The campaign clock (seconds) when the GM allowed it; null while asked. */
  startedClock: number | null;
  state: TrainingState;
  /** The request it was asked in. */
  requestId: string | null;
  undone: boolean;
  version: number;
}

/** Who a mentor is: a pack's person, or a character of the campaign. */
export type MentorPerson = { packId: string; entryId: string } | { actorId: string };

/** A mentor's words, as the GM saw them. */
export interface MentorWords {
  name: string;
  /** The classes they train (ids), or any. */
  classes: string[] | 'any';
  level: number;
  /** The highest level they train to; null when the pack says none. */
  trainsTo: number | null;
  /** Where to find them, in words; '' when none. */
  place: string;
}

/** A mentor on the GM's list. */
export interface Mentor extends MentorWords {
  id: string;
  campaignId: string;
  person: MentorPerson;
  /** The pack gives the person a mentor block (lu-16). */
  fromPack: boolean;
  /** The GM marked the person a mentor (lu-19). */
  marked: boolean;
  /** Shown to players (lu-16). */
  shown: boolean;
  undone: boolean;
  version: number;
}

/** The level-up record: one level taken. */
export interface LevelUpRecord {
  id: string;
  campaignId: string;
  actorId: string;
  /** The class levelled: its place in the character's classes. */
  classIndex: number;
  level: number;
  /** The hit point roll as entered; null for a set gain. */
  hpRoll: number | null;
  hpGain: number;
  /** The picks as the preview made them, kept for Undo (docs/04-data-model.md, "Level-up record"). */
  picks: Record<string, unknown>;
  mentorId: string | null;
  mentorName: string | null;
  trainingId: string | null;
  undone: boolean;
  createdAt: string;
}

/** A level the GM gave (lu-29): it has no needs. */
export interface GivenLevel {
  id: string;
  campaignId: string;
  actorId: string;
  classIndex: number;
  level: number;
  reason: string;
  undone: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const num = (value: unknown, otherwise = 0) => (typeof value === 'number' ? value : otherwise);
const textOrNull = (value: unknown) => (typeof value === 'string' ? value : null);

export function toTraining(row: Record<string, unknown>): Training {
  const cost = isRecord(row.cost) ? Object.fromEntries(Object.entries(row.cost).filter((e): e is [string, number] => typeof e[1] === 'number')) : {};
  const state = row.state === 'allowed' || row.state === 'done' ? row.state : 'asked';
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    actorId: String(row.actor_id),
    level: num(row.level),
    mentorId: textOrNull(row.mentor_id),
    mentorName: textOrNull(row.mentor_name),
    weeks: num(row.weeks),
    cost,
    startedClock: typeof row.started_clock === 'number' ? row.started_clock : null,
    state,
    requestId: textOrNull(row.request_id),
    undone: row.undone === true,
    version: num(row.version, 1),
  };
}

export function toMentor(row: Record<string, unknown>): Mentor {
  const person: MentorPerson =
    typeof row.actor_id === 'string' ? { actorId: row.actor_id } : { packId: String(row.pack_id), entryId: String(row.entry_id) };
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    person,
    fromPack: row.from_pack === true,
    marked: row.marked === true,
    shown: row.shown === true,
    name: String(row.name ?? ''),
    classes: Array.isArray(row.classes) ? row.classes.map(String) : 'any',
    level: num(row.level, 1),
    trainsTo: typeof row.trains_to === 'number' ? row.trains_to : null,
    place: String(row.place ?? ''),
    undone: row.undone === true,
    version: num(row.version, 1),
  };
}

export function toLevelUpRecord(row: Record<string, unknown>): LevelUpRecord {
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    actorId: String(row.actor_id),
    classIndex: num(row.class_index),
    level: num(row.level),
    hpRoll: typeof row.hp_roll === 'number' ? row.hp_roll : null,
    hpGain: num(row.hp_gain),
    picks: isRecord(row.picks) ? row.picks : {},
    mentorId: textOrNull(row.mentor_id),
    mentorName: textOrNull(row.mentor_name),
    trainingId: textOrNull(row.training_id),
    undone: row.undone === true,
    createdAt: String(row.created_at ?? ''),
  };
}

export function toGivenLevel(row: Record<string, unknown>): GivenLevel {
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    actorId: String(row.actor_id),
    classIndex: num(row.class_index),
    level: num(row.level),
    reason: String(row.reason ?? ''),
    undone: row.undone === true,
  };
}

type CampaignTarget = { campaignId: string };
type OwnerTarget = { campaignId: string; ownerUserId: string | null };
const gmOnly = (user: CurrentUser, target: CampaignTarget) => isGm(user, target.campaignId);
const ownerOnly = (user: CurrentUser, target: OwnerTarget) => isMember(user, target.campaignId) && target.ownerUserId === user.id;
const gmOrOwner = (user: CurrentUser, target: OwnerTarget) => isGm(user, target.campaignId) || ownerOnly(user, target);
type RpcAnswer = PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>;

async function firstRow<T>(call: RpcAnswer, read: (row: Record<string, unknown>) => T): Promise<CommandResult<T>> {
  const { data, error } = await call;
  if (error) return fromError(error);
  const row = Array.isArray(data) ? data[0] : data;
  return isRecord(row) ? ok(read(row)) : fromError({ code: '42501', message: '' });
}

/** A character a command names: which, in which campaign, and whose. */
export interface LevellingCharacter {
  id: string;
  campaignId: string;
  ownerUserId: string | null;
}

/**
 * level.give (lu-28 to lu-30): the GM gives a character its next level of one class now, with a reason (the log
 * line's too; its sentence says whose level and which, from the given level's row). `gains` raises the XP to the
 * level's start when below: one whole number a class (as xp.give's).
 */
export const giveLevel = defineCommand({
  name: 'level.give',
  describe: giveLevelWords,
  // LU7 (#830): Undo marks the level given undone. The database lists it in public.undoable_makings (20261211200000).
  undo: ['making'],
  target: (input: { character: LevellingCharacter; classIndex: number; level: number; reason: string; gains: number[] }) => ({ campaignId: input.character.campaignId }),
  allowed: gmOnly,
  fiat: () => true,
  // Its toast's Undo (LU9, #831): the level it gave; the Undo takes the whole request back, the XP raised with it.
  wrote: (_input, given: GivenLevel) => ({ table: 'given_levels', id: given.id }),
  run: (db, _user, input) =>
    firstRow(
      db.rpc('give_level', {
        campaign: input.character.campaignId,
        actor: input.character.id,
        class_at: input.classIndex,
        to_level: input.level,
        why: input.reason,
        gains: [...input.gains],
      }),
      toGivenLevel,
    ),
});

/** What the gate reader needs beyond the sheet (LU9): the character's given levels and trainings, the campaign's mode,
 * its switch for the time gate (04 `levelUpWhen`) and its clock. */
export interface LevelFacts {
  given: GivenLevel[];
  trainings: Training[];
  phase: 'adventure' | 'downtime';
  levelUpWhen: 'downtime' | 'anyTime' | null;
  /** The campaign clock (seconds); null with none yet. */
  now: number | null;
}

/**
 * The gate reader's facts for one character (LU9, #831): four small reads, made only while the character has the XP
 * for a level or was given one (the Player tab's caller decides). Null when any can't be read.
 */
export async function loadLevelFacts(db: Db, campaignId: string, actorId: string): Promise<LevelFacts | null> {
  const [given, trainings, campaign, clock] = await Promise.all([
    db.from('given_levels').select('*').eq('actor_id', actorId),
    db.from('trainings').select('*').eq('actor_id', actorId),
    db.from('campaigns').select('mode, settings').eq('id', campaignId).maybeSingle(),
    db.from('campaign_clocks').select('seconds').eq('campaign_id', campaignId).maybeSingle(),
  ]);
  if (given.error || trainings.error || campaign.error || clock.error) return null;
  const row: Record<string, unknown> = isRecord(campaign.data) ? campaign.data : {};
  const settings = isRecord(row.settings) ? row.settings : {};
  const when = settings.levelUpWhen;
  return {
    given: (given.data ?? []).filter(isRecord).map(toGivenLevel).filter((g) => !g.undone),
    trainings: (trainings.data ?? []).filter(isRecord).map(toTraining).filter((t) => !t.undone),
    // As the scene reads it (play.ts readScene): anything but an adventure is downtime.
    phase: row.mode === 'adventure' ? 'adventure' : 'downtime',
    levelUpWhen: when === 'downtime' || when === 'anyTime' ? when : null,
    now: isRecord(clock.data) && typeof clock.data.seconds === 'number' ? clock.data.seconds : null,
  };
}

/** What training.ask asks for. */
export interface TrainingAsk {
  character: LevellingCharacter;
  level: number;
  weeks: number;
  cost: Record<string, number>;
  /** The mentor (one the GM has shown); none: alone. */
  mentorId?: string;
  /** The request's words in Waiting for you. */
  text?: string;
}

/** training.ask (lu-17): the owner asks the GM to train their character for a level. */
export const askTraining = defineCommand({
  name: 'training.ask', describe: askTrainingWords, // #1353
  // LU7 (#830): Undo marks the training asked (and its request) undone. The database lists it in public.undoable_makings (20261211200000).
  undo: ['making'],
  target: (input: TrainingAsk) => ({ campaignId: input.character.campaignId, ownerUserId: input.character.ownerUserId }),
  allowed: ownerOnly,
  run: (db, _user, input) =>
    firstRow(
      db.rpc('ask_training', {
        campaign: input.character.campaignId,
        actor: input.character.id,
        to_level: input.level,
        weeks_count: input.weeks,
        coins: input.cost as Json,
        ...(input.mentorId ? { mentor: input.mentorId } : {}),
        body: input.text ?? '',
      }),
      toTraining,
    ),
  // The training row the ask wrote: its toast's Undo looks there (FX3-15; LU10).
  wrote: (_input, training: Training) => ({ table: 'trainings', id: training.id }),
});

/** training.allow (lu-17): the GM allows it; the cost leaves the purse and the weeks start. */
export const allowTraining = defineCommand({
  name: 'training.allow', describe: allowTrainingWords, // #1353
  target: (input: { training: Pick<Training, 'id' | 'campaignId' | 'version'> }) => ({ campaignId: input.training.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) => firstRow(db.rpc('allow_training', { training: input.training.id, seen_version: input.training.version }), toTraining),
  wrote: (input) => ({ table: 'trainings', id: input.training.id }),
});

/** training.notYet (lu-17): the GM says Not yet; the request is answered No. Returns the request's id. */
export const notYetTraining = defineCommand({
  name: 'training.notYet', describe: notYetTrainingWords, // #1353
  target: (input: { training: Pick<Training, 'id' | 'campaignId' | 'version'>; note?: string }) => ({ campaignId: input.training.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) =>
    firstRow(db.rpc('not_yet_training', { training: input.training.id, note: input.note ?? '', seen_version: input.training.version }), (row) => ({ requestId: String(row.id) })),
  wrote: (_input, answered: { requestId: string }) => ({ table: 'requests', id: answered.requestId }),
});

/** A mentor as the database takes it: who, and their words. */
const mentorJson = (person: MentorPerson, words: MentorWords): Json => ({
  ...person,
  name: words.name,
  classes: words.classes === 'any' ? 'any' : [...words.classes],
  level: words.level,
  trainsTo: words.trainsTo,
  place: words.place,
});

/** mentor.mark (lu-19): the GM marks a person a mentor, with the classes they train and their level. */
export const markMentor = defineCommand({
  name: 'mentor.mark', describe: MENTOR_WORDS.mark, // #1353
  // LU7 (#830): Undo marks the mentor marked undone. The database lists it in public.undoable_makings (20261211200000).
  undo: ['making'],
  target: (input: { campaignId: string; person: MentorPerson; words: MentorWords }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) => firstRow(db.rpc('mark_mentor', { campaign: input.campaignId, mentor: mentorJson(input.person, input.words) }), toMentor),
});

/** mentor.unmark: the GM takes the mark off (a person the GM marked is hidden from players too). */
export const unmarkMentor = defineCommand({
  name: 'mentor.unmark', describe: MENTOR_WORDS.unmark, // #1353
  target: (input: { mentor: Pick<Mentor, 'id' | 'campaignId' | 'version'> }) => ({ campaignId: input.mentor.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) => firstRow(db.rpc('unmark_mentor', { mentor: input.mentor.id, seen_version: input.mentor.version }), toMentor),
});

/** mentor.show (lu-16): the GM shows a mentor (a pack's, or one marked) to players, with where to find them. */
export const showMentor = defineCommand({
  name: 'mentor.show', describe: MENTOR_WORDS.show, // #1353
  // LU7 (#830): Undo marks a mentor shown that was not on the list undone. The database lists it in public.undoable_makings (20261211200000).
  undo: ['making'],
  target: (input: { campaignId: string; person: MentorPerson; words: MentorWords }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) => firstRow(db.rpc('show_mentor', { campaign: input.campaignId, mentor: mentorJson(input.person, input.words) }), toMentor),
});

/** mentor.hide: the GM hides a mentor from players again. */
export const hideMentor = defineCommand({
  name: 'mentor.hide', describe: MENTOR_WORDS.hide, // #1353
  target: (input: { mentor: Pick<Mentor, 'id' | 'campaignId' | 'version'> }) => ({ campaignId: input.mentor.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) => firstRow(db.rpc('hide_mentor', { mentor: input.mentor.id, seen_version: input.mentor.version }), toMentor),
});

/** level.confirm (lu-25, lu-26, lu-27): the owner (or the GM) takes the level, its garb with it, in one request with one Undo. */
export const confirmLevel = defineCommand({
  name: 'level.confirm',
  describe: confirmLevelWords, describeUndo: confirmLevelUndoWords, wrote: (_input, taken: LevelUpRecord) => ({ table: 'level_ups', id: taken.id }), // LU12b, #834; lu-26, 75-F1, 75-F2; review of #1049, nit 7
  // LU7 (#830): Undo marks the level's record undone. A level's garb lines (LU12a, #1329; deletion exception 5) are
  // removed by its Undo while untouched (private.undo_body's level.confirm branch, 20261217180000), and refuse it once
  // used. The database lists it in public.undoable_makings (20261211200000).
  undo: ['making'],
  target: (input: LevelConfirm) => ({ campaignId: input.character.campaignId, ownerUserId: input.character.ownerUserId }),
  allowed: gmOrOwner,
  run: (db, _user, input): Promise<CommandResult<LevelUpRecord>> => {
    const notReady = levelNotReady(input.left);
    if (notReady) return Promise.resolve(failed(notReady));
    return firstRow(
      db.rpc('confirm_level', {
        campaign: input.character.campaignId,
        actor: input.character.id,
        class_at: input.classIndex,
        to_level: input.level,
        hp_gain: input.hpGain,
        ...(input.hpRoll !== undefined ? { hp_roll: input.hpRoll } : {}),
        figures: (input.figures ?? {}) as Json,
        picks: picksWithGarb(input),
        ...(input.trainingId ? { training: input.trainingId } : {}),
      }),
      toLevelUpRecord,
    );
  },
});

export const LEVEL_UP_DATA_COMMANDS = [giveLevel, askTraining, allowTraining, notYetTraining, markMentor, unmarkMentor, showMentor, hideMentor, confirmLevel] as const;
