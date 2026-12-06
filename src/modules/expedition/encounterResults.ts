// The results line on the GM's "An encounter" card, and which run comes next (the encounter loop, EN4:
// docs/specs/encounter-loop.md, "EN4. The card" and EN2's "Runs and the results line"; SB-1; page 65, 65-7, 65-11 B).
//   * The line reads the newest run that has a standing (not undone) answer, whole, in the steps' order: the old run's
//     line stays until the new run's first answer, then the new run's replaces it whole (a step skipped in the new run
//     is left out even if the old run answered it). With no answer standing in any run there is no line.
//   * The words are the app's: "Lurkers surprised" / "Party surprised" / "Both surprised" / "No surprise"; "40 ft";
//     "Party first" / "Lurkers first" / "Tie"; the reaction row's result. "feet" and "yards" shorten to "ft" and "yd";
//     any other unit as the pack wrote it. A comma between them (Francis, "A", at EN3a's ⚑: words rule 11, no middle dot).
//   * Again starts the next run: one past every run that has an answer, undone or not.
// The GM's alone (the answers' records are the GM's to read). Pure but for the one read.
import type { Db } from '../../core/supabase.ts';
import { toEncounterAnswer, type EncounterAnswer, type EncounterStepKind } from './encounterSteps.ts';

/** The steps' order when the caller gives none: the four sheets as the app knows them. */
const PLAIN_ORDER: readonly EncounterStepKind[] = ['surprise', 'distance', 'initiative', 'reaction'];

/** A distance's unit on the results line: "ft" and "yd" for feet and yards, any other as written. */
export const shortUnit = (unit: string): string => (unit === 'feet' ? 'ft' : unit === 'yards' ? 'yd' : unit);

function answerWords(a: EncounterAnswer): string | null {
  switch (a.kind) {
    case 'surprise':
      return a.answer === 'party' ? 'Party surprised' : a.answer === 'others' ? `${a.otherName} surprised` : a.answer === 'both' ? 'Both surprised' : a.answer === 'neither' ? 'No surprise' : null;
    case 'distance':
      return a.distance === null ? null : `${a.distance} ${shortUnit(a.unit ?? '')}`.trim();
    case 'initiative':
      return a.answer === 'party' ? 'Party first' : a.answer === 'others' ? `${a.otherName} first` : a.answer === 'tie' ? 'Tie' : null;
    case 'reaction':
      return a.answer;
  }
}

/**
 * The card's results line (65-7): the newest run with a standing answer, its answers in the steps' order (`order`, the
 * sequence's kinds; the four plain kinds where not given), joined by commas. Null when no answer stands.
 */
export function resultsLine(answers: readonly EncounterAnswer[], order: readonly EncounterStepKind[] = PLAIN_ORDER): string | null {
  const standing = answers.filter((a) => !a.undone);
  if (standing.length === 0) return null;
  const run = Math.max(...standing.map((a) => a.run));
  const place = (kind: EncounterStepKind) => {
    const at = order.indexOf(kind);
    return at >= 0 ? at : order.length + PLAIN_ORDER.indexOf(kind);
  };
  const words = standing
    .filter((a) => a.run === run)
    .sort((x, y) => place(x.kind) - place(y.kind))
    .flatMap((a) => answerWords(a) ?? []);
  return words.length > 0 ? words.join(', ') : null;
}

/** The run a Start encounter or an Again opens (SB-1): one past every run with an answer, undone or not; 1 with none. */
export const nextRun = (answers: readonly EncounterAnswer[]): number => answers.reduce((most, a) => Math.max(most, a.run), 0) + 1;

/**
 * The answers to these waiting encounters, every run, undone ones included (the GM's alone: a player reads no row).
 * Null when they can't be read.
 */
export async function loadEncounterAnswers(db: Db, campaignId: string, encounterIds: readonly string[]): Promise<EncounterAnswer[] | null> {
  if (encounterIds.length === 0) return [];
  const { data, error } = await db.from('encounter_answers').select('*').eq('campaign_id', campaignId).in('encounter_id', [...encounterIds]);
  if (error) return null;
  return ((data ?? []) as Record<string, unknown>[]).map(toEncounterAnswer);
}
