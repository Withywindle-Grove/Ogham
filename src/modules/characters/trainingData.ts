// Training's reads (the level-up loop, LU10, #832): the GM's mentor list (the table is the GM's alone), the words of the
// mentors shown (a member reads no more: hard rule 5, public.shown_mentors, LU7b), one training, the answers to asked
// trainings, a running training's mentor's place, and who is in training now. The screens call these; they never read
// the database themselves.
import type { Db } from '../../core/supabase.ts';
import { toMentor, toTraining, type Mentor, type Training } from './levelUpData.ts';
import type { TrainingMentor } from './training.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The campaign's mentors, shown or not: the GM's read (a player reads none here). Null on a failed read. */
export async function loadMentors(db: Db, campaignId: string): Promise<Mentor[] | null> {
  const { data, error } = await db.from('mentors').select('*').eq('campaign_id', campaignId);
  return error ? null : (data ?? []).filter(isRecord).map(toMentor);
}

/** The mentors the GM has shown, by their words, never who each is in the pack or the campaign. Null on a failed read. */
export async function loadShownMentors(db: Db, campaignId: string): Promise<TrainingMentor[] | null> {
  const { data, error } = await db.rpc('shown_mentors', { campaign: campaignId });
  if (error) return null;
  return (data ?? []).map((m) => ({ id: m.id, name: m.name, classes: Array.isArray(m.classes) ? m.classes.map(String) : 'any', level: m.level, trainsTo: m.trains_to, place: m.place }));
}

/** One training; null when it can't be read. */
export async function loadTraining(db: Db, id: string): Promise<Training | null> {
  const { data, error } = await db.from('trainings').select('*').eq('id', id).maybeSingle();
  return error || !isRecord(data) ? null : toTraining(data);
}

/**
 * Of these asked trainings' requests, those that no longer wait for an answer that could still be Yes: answered Not
 * yet, withdrawn or undone (a new ask is let through then, lu-17). Empty on a failed read.
 */
export async function loadClosedAsks(db: Db, requestIds: readonly string[]): Promise<Set<string>> {
  if (requestIds.length === 0) return new Set();
  const { data } = await db.from('requests').select('id, status, answer, undone').in('id', [...requestIds]);
  return new Set(
    ((data ?? []) as unknown[]).filter(isRecord).flatMap((r) => {
      const no = r.status === 'answered' && isRecord(r.answer) && r.answer.yes === false;
      return no || r.status === 'withdrawn' || r.undone === true ? [String(r.id)] : [];
    }),
  );
}

/** Where to find a shown mentor, in words ('' when unread, hidden or none). */
export async function loadMentorPlace(db: Db, campaignId: string, mentorId: string): Promise<string> {
  return (await loadShownMentors(db, campaignId))?.find((m) => m.id === mentorId)?.place ?? '';
}

/**
 * The characters whose training runs now (lu-18): allowed, not undone, its weeks not yet run on the campaign clock
 * (`week`: a week's seconds; 0 or less, any allowed training runs). Null when it can't be read.
 */
export async function loadInTraining(db: Db, campaignId: string, week: number): Promise<Set<string> | null> {
  const [trainings, clock] = await Promise.all([
    db.from('trainings').select('actor_id, state, weeks, started_clock, undone').eq('campaign_id', campaignId).eq('state', 'allowed'),
    db.from('campaign_clocks').select('seconds').eq('campaign_id', campaignId).maybeSingle(),
  ]);
  if (trainings.error || clock.error) return null;
  const now = isRecord(clock.data) && typeof clock.data.seconds === 'number' ? clock.data.seconds : 0;
  const running = (trainings.data ?? []).filter(isRecord).filter((t) => {
    if (t.undone === true || t.state !== 'allowed') return false;
    const started = typeof t.started_clock === 'number' ? t.started_clock : now;
    const weeks = typeof t.weeks === 'number' ? t.weeks : 0;
    return week <= 0 || now - started < weeks * week;
  });
  return new Set(running.map((t) => String(t.actor_id)));
}
