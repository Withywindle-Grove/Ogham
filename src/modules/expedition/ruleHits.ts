// "Who slipped?" (M14 of the Scene build, #1911; docs/specs/scene-build.md, SB4; …_m14_1911_rule_hits.sql): the GM says
// who a place's rule caught, and the app records it, takes the hit points and puts the condition on, all of it or none,
// with one Undo. Data and logic only: the sheet, its button and what a pack says a rule does come with #1912.
//   * rule.hit: the GM's, for a rule of the place the group is at or of a place that one sits in. The device sends who,
//     how much, and which condition; every name, and who may read what, is the database's.
//   * Its lines (hard rule 5): the record's line is the GM's alone, for every rule, open or not. The players' lines are
//     what happened to people, in the words of harmLog.ts, which say no rule did it.
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { LogSentence } from '../../core/events.ts';
import { harmUndone, harmWords } from './harmLog.ts';

/** One person the rule caught, and the hit points it takes: a whole number, 0 to 9999. */
export interface RuleHitPerson {
  characterId: string;
  damage: number;
}

/** A condition of the campaign's setting rules for everyone caught, with its length if it has one: a time, or until a rest. */
export interface RuleHitCondition {
  id: string;
  timer?: { seconds: number; unit: string } | null;
  /** It ends when they rest (#1954). Never beside a timer: the database refuses both. With `hidden` it goes on with no end. */
  untilRest?: boolean;
  /** Its length is the GM's alone. */
  hidden?: boolean;
}

/** The record, as the GM reads it. */
export interface RuleHit {
  id: string;
  group: number;
  placeId: string;
  packId: string;
  entryId: string;
  ruleId: string;
  ruleName: string;
  placeName: string;
  people: { characterId: string; name: string; damage: number }[];
  /** The condition put on, by its true name; `untilRest`: a rest ends it (never so for a secret length, #1274). */
  condition: { id: string; name: string; untilRest: boolean } | null;
}

export interface HitByRule {
  campaignId: string;
  group: number;
  /** The place the group is at. */
  placeId: string;
  /** The pack's location that has the rule (`ChainEntry.entryId`): this place's own, or one it sits in. */
  entryId: string;
  /** `PlaceRule.id`. */
  ruleId: string;
  /** At least one; each named once. */
  people: readonly RuleHitPerson[];
  condition?: RuleHitCondition | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A row of rule_hits. Pure. */
export const toRuleHit = (row: Record<string, unknown>): RuleHit => ({
  id: String(row.id),
  group: Number(row.group_number),
  placeId: String(row.place_id),
  packId: String(row.pack_id),
  entryId: String(row.entry_id),
  ruleId: String(row.rule_id),
  ruleName: String(row.rule_name ?? ''),
  placeName: String(row.place_name ?? ''),
  people: (Array.isArray(row.hits) ? row.hits : []).filter(isRecord).map((h) => ({ characterId: String(h.actor), name: String(h.name ?? ''), damage: Number(h.damage ?? 0) })),
  condition: isRecord(row.condition) ? { id: String(row.condition.id), name: String(row.condition.name ?? ''), untilRest: row.condition.untilRest === true } : null,
});

/** "The Slick Ledge caught Ash and Wren. Ash lost 4 HP. Wren lost 2 HP and has On fire." The GM's alone. */
const hitSentence: LogSentence = (entry, words) => {
  const row = entry.events.find((e) => e.targetTable === 'rule_hits')?.after;
  if (!row) return null;
  const { ruleName, placeName, people } = toRuleHit(row);
  const caught = people.map((p) => p.name).sort((a, b) => a.localeCompare(b));
  const what = harmWords(entry, words);
  return `${ruleName}${placeName ? ` (${placeName})` : ''} caught ${words.listWords(caught)}.${what ? ` ${what}` : ''}`;
};

/** An Undo of a hit, or of the harm in it as a player reads it (which says nothing of a rule). */
const undoneLine: LogSentence = (entry, words) => {
  const whose = harmUndone(entry, words);
  const people = whose.length > 0 ? words.listWords(whose) : '';
  // A sprung trap's own line is trapState.ts's (#1796); its harm alone, as a player reads it, is said here too.
  if (['actors', 'character_statuses'].includes(entry.main.targetTable)) return people ? words.by(`undid the harm to ${people}`) : null;
  if (entry.main.targetTable !== 'rule_hits') return null;
  if (entry.main.after?.undone === false) return words.by("put back what a place's rule did");
  return words.by(`undid what a place's rule did${people ? ` to ${people}` : ''}`);
};

/** A condition as the database takes it (private.condition_to_put_on): its id, its length, and whether that is hidden. */
export const conditionSent = ({ id, timer, untilRest, hidden }: RuleHitCondition) => ({
  id, ...(timer ? { seconds: timer.seconds, unit: timer.unit } : {}), ...(untilRest ? { untilRest: true } : {}), ...(hidden ? { hidden: true } : {}),
});

/** rule.hit: a place's rule caught these people. A repeat of the request changes nothing and answers the same record. */
export const hitByRule = defineCommand({
  name: 'rule.hit',
  describe: hitSentence,
  describeUndo: undoneLine,
  // The record, and the statuses put on, are marked undone.
  undo: ['making'],
  target: (input: HitByRule) => ({ campaignId: input.campaignId }),
  allowed: (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId),
  wrote: (_input, hit: RuleHit) => ({ table: 'rule_hits', id: hit.id }),
  run: async (db, _user, input): Promise<CommandResult<RuleHit>> => {
    const { condition } = input;
    const { data, error } = await db.rpc('hit_by_rule', {
      campaign: input.campaignId,
      party_group: input.group,
      place: input.placeId,
      entry_id: input.entryId,
      rule_id: input.ruleId,
      people: input.people.map(({ characterId, damage }) => ({ actor: characterId, damage })) as unknown as Json,
      ...(condition ? { condition: conditionSent(condition) } : {}),
    });
    if (error) return fromError(error);
    return isRecord(data) ? ok(toRuleHit(data)) : fromError({ code: '42501', message: '' });
  },
});

export const RULE_HIT_COMMANDS = [hitByRule] as const;
