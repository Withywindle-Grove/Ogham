// Conditions put on a thing and taken off it (KM1, #1869; docs/specs/pack-tab.md, PKT1): its owner or the GM, and only the
// GM in the Party stash. Part of a stack is split off with its condition in the same change; with its last condition gone
// it joins the stack again. The database does each in one step and checks all of this
// (supabase/migrations/20261230000020_km1_1869_conditions_stored.sql).
import { defineCommand, failed, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import { endConditionSentence, markConditionSentence } from './conditionLog.ts';
import { mayChangeCarrier, onLine, type CarrierRef, type LineRef } from './inventory.ts';
import { CONDITION_NAME_MAX, CONDITION_WORDS_MAX, CONDITIONS_MAX } from './thingConditions.ts';

export { CONDITION_NAME_MAX, CONDITION_WORDS_MAX, CONDITIONS_MAX };

/** One of the setting rules' conditions (`offeredThingConditions`), or one a person writes. */
export type ConditionToMark = { id: string } | { name: string; words: string };

/** In the Party stash only the GM marks a thing (B1). */
const mayMark = (user: CurrentUser, carrier: CarrierRef) => isGm(user, carrier.campaignId) || (carrier.actorId !== null && mayChangeCarrier(user, carrier));

/** The line the condition is on: the thing's own, or the part split off its stack. */
export const markCondition = defineCommand({
  name: 'inventory.markCondition',
  describe: markConditionSentence,
  undo: ['making'],
  target: (input: { line: LineRef; qty: number; condition: ConditionToMark }) => input.line.carrier,
  allowed: mayMark,
  wrote: (_input, lineId: string) => onLine(lineId),
  run: async (db, _user, { line, qty, condition }): Promise<CommandResult<string>> => {
    if (!Number.isInteger(qty) || qty < 1) return failed('How many must be a whole number, 1 or more.');
    if ('name' in condition) {
      const name = condition.name.trim();
      if (name === '' || [...name].length > CONDITION_NAME_MAX) return failed(`A condition's name is 1 to ${CONDITION_NAME_MAX} characters.`);
      if ([...condition.words.trim()].length > CONDITION_WORDS_MAX) return failed(`A condition's words are ${CONDITION_WORDS_MAX} characters at most.`);
    }
    const { data, error } = await db.rpc('mark_condition', {
      line: line.id,
      how_many: qty,
      ...('id' in condition ? { condition_id: condition.id } : { custom_name: condition.name, custom_words: condition.words }),
      ...(line.version !== undefined ? { seen_version: line.version } : {}),
    });
    return error ? fromError(error) : ok(data);
  },
});

/** Takes one off, by its id on the line. Answers the line the thing is now: its own, or the stack it joined. */
export const endCondition = defineCommand({
  name: 'inventory.endCondition',
  describe: endConditionSentence,
  undo: ['deletion'],
  target: (input: { line: LineRef; conditionId: string }) => input.line.carrier,
  allowed: mayMark,
  wrote: (_input, lineId: string) => onLine(lineId),
  run: async (db, _user, { line, conditionId }): Promise<CommandResult<string>> => {
    const { data, error } = await db.rpc('end_condition', {
      line: line.id,
      condition_id: conditionId,
      ...(line.version !== undefined ? { seen_version: line.version } : {}),
    });
    return error ? fromError(error) : ok(data);
  },
});
