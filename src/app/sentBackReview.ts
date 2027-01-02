// A character that the GM sent back, on creation's review (#672; rulings creation-672 sb-1 to sb-6; page creation/18).
// The GM ticks the sections of their own card (reviewSections.ts); creation has a card for each step walked. Pure: which
// cards carry the GM's mark, which ticked sections changed since, and what is still to do before it goes again.
import type { SentBackChanges } from '../core/myCharacters.ts';
import { holdsAbility } from '../modules/characters/creation.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { cardOf, type StepCheck } from './creationReview.ts';
import { stillToDo, type ReviewStep } from './reviewSections.ts';

const recordOf = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** The words under a marked card's title (18-A1). */
export const MARKED_HERE = 'Your GM asks for a change here';

/** A card of the review (`ReviewPart`), as far as this needs it. */
interface Card {
  id: string;
  title: string;
  flagged?: string;
}

/** What the creation record keeps for each of the GM's sections. */
const RECORD_PARTS: readonly [ReviewStep, readonly string[]][] = [
  ['who', ['patron', 'spellList']],
  ['scores', ['scores', 'rolled']],
  ['details', ['toFinish']],
  ['gear', ['bought', 'givenPicks', 'classGear', 'trinket', 'traitGear']],
  ['money', ['startingMoney', 'bought', 'spentBase', 'traitMoney']],
];
const ROW_PARTS: readonly [ReviewStep, readonly string[]][] = [
  ['who', ['name', 'level', 'classes', 'race_ref', 'portrait_asset_id']],
  ['hp', ['hp_max']],
  ['story', ['backstory']],
];

/**
 * The GM's sections that hold another value now than when the character was sent back, from the log: changed on any
 * device, and a change taken back again is none. A figure the rules fill, and a score, is no change of Details.
 */
export function changedSections({ was, now }: SentBackChanges, fieldDefs: readonly FieldDefinition[]): Set<ReviewStep> {
  const differs = (a: unknown, b: unknown) => JSON.stringify(a ?? null) !== JSON.stringify(b ?? null);
  const changed = new Set<ReviewStep>();
  const look = (parts: typeof ROW_PARTS, before: Record<string, unknown>, after: Record<string, unknown>) => {
    for (const [step, keys] of parts) if (keys.some((key) => differs(before[key], after[key]))) changed.add(step);
  };
  look(ROW_PARTS, was, now);
  const records = [recordOf(was.creation), recordOf(now.creation)] as const;
  look(RECORD_PARTS, ...records);
  const scores = Object.keys({ ...recordOf(records[0].scores), ...recordOf(records[1].scores) });
  const [fieldsWas, fieldsNow] = [recordOf(was.fields), recordOf(now.fields)];
  const filled = new Set(fieldDefs.filter((def) => !!def.fill).map((def) => def.key));
  const own = (key: string) => !filled.has(key) && key.toLowerCase() !== 'race' && !scores.some((score) => holdsAbility(key, score));
  if (Object.keys({ ...fieldsWas, ...fieldsNow }).some((key) => own(key) && differs(fieldsWas[key], fieldsNow[key]))) changed.add('details');
  return changed;
}

/**
 * The ids of creation's cards that hold a section of the GM's card. Hit points and the backstory stand on Who they are;
 * the GM's Who they are also names the kindred and the class, and their Details is every field that is not a score:
 * the alignment and the rest of Who they are (`whoHoldsFields`), the languages, each trait list and Details.
 */
function cardsFor(section: string, parts: readonly Card[], whoHoldsFields: boolean): string[] {
  const holds = (id: string) => {
    if (section === 'who') return id === 'class' || id === 'who';
    if (section === 'hp' || section === 'story') return id === 'who';
    if (section === 'money') return id === 'gear';
    if (section === 'details') return id === 'languages' || id === 'details' || id.startsWith('trait:') || (id === 'who' && whoHoldsFields);
    return id === section;
  };
  return parts.map((part) => part.id).filter(holds);
}

export interface SentBackToDo {
  text: string;
  /** The step that Fix opens, and its card's title. Null where creation has no card for it. */
  fix: { step: string; title: string } | null;
}

export interface SentBackBuilt<T extends Card = Card> {
  /** The cards, those that the GM asks about marked. They stay marked until it is sent again (sb-3). */
  parts: T[];
  marked: number;
  /** What the pop-up names before it goes again; empty, it goes at once. */
  todo: SentBackToDo[];
  /** What no send gets past: a name, a required field or a patron missing. */
  problem: { step: string; message: string } | null;
}

export function sentBackReview<T extends Card>({
  parts,
  checks,
  ticked,
  changed,
  hpAsked,
  whoHoldsFields,
}: {
  parts: readonly T[];
  /** Every step's check, as a draft's Send runs them. */
  checks: readonly StepCheck[];
  ticked: readonly string[];
  changed: ReadonlySet<string>;
  /** The campaign asks for hit points and there are none: the GM asked for another level. */
  hpAsked: boolean;
  whoHoldsFields: boolean;
}): SentBackBuilt<T> {
  const marks = new Set(ticked.flatMap((section) => cardsFor(section, parts, whoHoldsFields)));
  const fixOf = (card: Card | undefined, step = card?.id) => (card && step ? { step, title: card.title } : null);
  const asked = stillToDo({ flagged: ticked, changed, hpAsked, hpEntered: false, over: null }).map((item) => {
    const id = cardsFor(item.step, parts, whoHoldsFields)[0];
    return { text: item.text, fix: fixOf(parts.find((part) => part.id === id)) };
  });
  const failing = checks.flatMap((check) => (check.problem ? [{ ...check, problem: check.problem }] : []));
  const holdsBack = (check: StepCheck) => (check.step === 'who' && !check.hitPoints) || check.step === 'patron';
  const first = failing.find(holdsBack);
  const unfinished = failing
    .filter((check) => !holdsBack(check) && !check.hitPoints)
    .map((check) => {
      const card = cardOf(parts, check.step);
      return { text: card ? `${card.title}: ${check.problem}` : check.problem, fix: fixOf(card, check.step) };
    });
  return {
    parts: parts.map((part) => (marks.has(part.id) ? { ...part, flagged: MARKED_HERE } : part)),
    marked: marks.size,
    todo: [...asked, ...unfinished],
    problem: first ? { step: first.step, message: first.problem } : null,
  };
}
