// The encounter's steps and a dismissed check, as logged commands (the encounter loop, EN2: docs/specs/encounter-loop.md,
// "EN2"; supabase/migrations/20261205100000_en2_encounter_answers.sql).
//   * Each answer is a record of its own (hard rule 5), never a field on the waiting encounter: the encounter, the run
//     (Again starts the next, SB-1), the step, the answer, the other side's short name, and for distance the whole
//     number and the unit as shown. The GM's alone to read; players read the three open steps' lines (enc-21), never
//     the reaction's (enc-6).
//   * Undo marks an answer undone (a reversing event); Back on a sheet uses that same Undo.
//   * check.dismiss (G-225, enc-10): a due encounter check dismissed, by its shown name; the GM's line alone.
// The lines' words are built in core's log wording (src/core/events.ts) from the event alone.
import { defineCommand, failed, fromError, isGm, ok, type ChangeTarget, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { dismissCheckSentence, encounterAnswerSentence } from './clockLog.ts';

/** The steps an answer can be for. */
export type EncounterStepKind = 'surprise' | 'distance' | 'initiative' | 'reaction';
/** Who was surprised: the party, the other side, both or neither. */
export type SurpriseAnswer = 'party' | 'others' | 'both' | 'neither';
/** Who won initiative: the party, the other side, or a tie. */
export type InitiativeAnswer = 'party' | 'others' | 'tie';

/** One answer to one step of a waiting encounter, in one run. */
export interface EncounterAnswer {
  id: string;
  campaignId: string;
  encounterId: string;
  run: number;
  kind: EncounterStepKind;
  /** The surprise's or initiative's answer, or the reaction row's result; null for distance. */
  answer: string | null;
  /** The other side's short name, as the buttons said it. */
  otherName: string;
  /** Distance: the whole number and the unit as shown; null for the other steps. */
  distance: number | null;
  unit: string | null;
  undone: boolean;
  createdAt: string;
}

/** A due check the GM dismissed (G-225). */
export interface CheckDismissal {
  id: string;
  campaignId: string;
  checkKey: string;
  name: string;
  undone: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const KINDS: readonly EncounterStepKind[] = ['surprise', 'distance', 'initiative', 'reaction'];

export function toEncounterAnswer(row: Record<string, unknown>): EncounterAnswer {
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    encounterId: String(row.encounter_id),
    run: typeof row.run === 'number' ? row.run : 1,
    kind: KINDS.includes(row.kind as EncounterStepKind) ? (row.kind as EncounterStepKind) : 'surprise',
    answer: typeof row.answer === 'string' ? row.answer : null,
    otherName: String(row.other_name ?? ''),
    distance: typeof row.distance === 'number' ? row.distance : null,
    unit: typeof row.unit === 'string' ? row.unit : null,
    undone: row.undone === true,
    createdAt: String(row.created_at ?? ''),
  };
}

type CampaignTarget = { campaignId: string };
const gmOnly = (user: CurrentUser, target: CampaignTarget) => isGm(user, target.campaignId);

async function firstRow<T>(call: PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>, read: (row: Record<string, unknown>) => T): Promise<CommandResult<T>> {
  const { data, error } = await call;
  if (error) return fromError(error);
  const row = Array.isArray(data) ? data[0] : data;
  return isRecord(row) ? ok(read(row)) : fromError({ code: '42501', message: '' });
}

/** What every step is given: the waiting encounter, the run (1, then Again's 2, …) and the other side's short name. */
interface StepInput {
  campaignId: string;
  encounterId: string;
  run: number;
  otherName: string;
}

const answerStep = (db: Db, input: StepInput, kind: EncounterStepKind, answer: string | null, distance?: number, unit?: string) =>
  firstRow(
    db.rpc('answer_encounter', { encounter: input.encounterId, run: input.run, kind, answer: answer ?? '', other_name: input.otherName, distance, unit }),
    toEncounterAnswer,
  );

/** The row a step of the run answers (FX3-15, #940): its own answer, which Back and the closing toast undo. */
const onAnswer = (answer: EncounterAnswer): ChangeTarget => ({ table: 'encounter_answers', id: answer.id });

/** The words for a distance that isn't a whole number of 0 or more (the database says the same). */
export const DISTANCE_REFUSED = 'The distance is a whole number, 0 or more.';

/** Surprise (enc-3): who was surprised. Its line is every member's (a split party: the encounter's group's). */
export const answerSurprise = defineCommand({
  name: 'encounter.surprise',
  describe: encounterAnswerSentence,
  // Undo marks the step's answer undone, never removed; Back uses the same Undo (EN2); the database lists it in public.undoable_makings.
  undo: ['making'],
  wrote: (_input, answer: EncounterAnswer) => onAnswer(answer),
  target: (input: StepInput & { answer: SurpriseAnswer }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) => answerStep(db, input, 'surprise', input.answer),
});

/** Distance (enc-5, enc-23): a whole number, 0 or more, and the unit as shown. Its line is the members' too. */
export const answerDistance = defineCommand({
  name: 'encounter.distance',
  describe: encounterAnswerSentence,
  // Undo marks the step's answer undone, never removed; Back uses the same Undo (EN2); the database lists it in public.undoable_makings.
  undo: ['making'],
  wrote: (_input, answer: EncounterAnswer) => onAnswer(answer),
  target: (input: StepInput & { distance: number; unit: string }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: async (db, _user, input) => {
    if (!Number.isInteger(input.distance) || input.distance < 0) return failed<EncounterAnswer>(DISTANCE_REFUSED);
    return answerStep(db, input, 'distance', null, input.distance, input.unit);
  },
});

/** Initiative (enc-20): who won. Its line is the members' too. */
export const answerInitiative = defineCommand({
  name: 'encounter.initiative',
  describe: encounterAnswerSentence,
  // Undo marks the step's answer undone, never removed; Back uses the same Undo (EN2); the database lists it in public.undoable_makings.
  undo: ['making'],
  wrote: (_input, answer: EncounterAnswer) => onAnswer(answer),
  target: (input: StepInput & { answer: InitiativeAnswer }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) => answerStep(db, input, 'initiative', input.answer),
});

/** The reaction (enc-6, enc-14): the reaction row's result. The GM's alone, record and line. */
export const answerReaction = defineCommand({
  name: 'encounter.reaction',
  describe: encounterAnswerSentence,
  // Undo marks the step's answer undone, never removed; Back uses the same Undo (EN2); the database lists it in public.undoable_makings.
  undo: ['making'],
  wrote: (_input, answer: EncounterAnswer) => onAnswer(answer),
  target: (input: StepInput & { result: string }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) => answerStep(db, input, 'reaction', input.result),
});

/**
 * Dismiss on a due encounter check (G-225, enc-10): a record and the GM's line, "You dismissed an encounter check
 * (<name>)." `name` is the check's shown name (its own, else its table's; the database says "Encounter check" when
 * it's empty, p2p-18). Undo marks it undone; the card line itself stays the device's (SB-2).
 */
export const dismissCheck = defineCommand({
  name: 'check.dismiss',
  describe: dismissCheckSentence,
  // Undo marks the dismissal undone, never removed (G-225); the database lists it in public.undoable_makings.
  undo: ['making'],
  wrote: (_input, dismissal: CheckDismissal) => ({ table: 'check_dismissals', id: dismissal.id }),
  target: (input: { campaignId: string; checkKey: string; name: string }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) =>
    firstRow(db.rpc('dismiss_check', { campaign: input.campaignId, check_key: input.checkKey, name: input.name }), (row) => ({
      id: String(row.id),
      campaignId: String(row.campaign_id),
      checkKey: String(row.check_key ?? ''),
      name: String(row.name ?? ''),
      undone: row.undone === true,
    }) satisfies CheckDismissal),
});

export const ENCOUNTER_STEP_COMMANDS = [answerSurprise, answerDistance, answerInitiative, answerReaction, dismissCheck] as const;

/**
 * Of these dismissals (G-225; EN6), the ids now undone, by the toast's Undo or the log's (one Undo, SB-2): the device
 * that dismissed them puts their card lines back. The GM's alone to read; null when the read failed.
 */
export async function loadUndoneDismissals(db: Db, ids: readonly string[]): Promise<string[] | null> {
  if (ids.length === 0) return [];
  const { data, error } = await db.from('check_dismissals').select('id, undone').in('id', [...ids]);
  if (error || !Array.isArray(data)) return null;
  return data.filter((row) => isRecord(row) && row.undone === true).map((row) => String((row as Record<string, unknown>).id));
}
