// The GM's side of a rest (scene-build SB11; #1684; no frame draws it): the answer the GM may give for the party, which the
// "!" item "Rest is due" and ⋯ Rest open, and the notice "Party rests." once anyone has given it (97-G39).
import { groupName } from '../core/partyGroups.ts';
import { callerIn, type GroupAnswer, type RestFlow } from '../modules/expedition/restFlow.ts';
import type { CharacterRest } from '../modules/expedition/statusPlay.ts';
import type { GmNotice } from './gmNotices.tsx';
import { RestChoice, RestRule } from './RestRule.tsx';
import { REST_WORDS, restAnswerWords, type RestRuleText } from './restWords.ts';

/** Whose answer the rest waits for: "Wren answers for the party." */
export function restWaitsForWords(flow: RestFlow, caller: string | null, nameOf: (id: string) => string, split: boolean): string {
  const id = callerIn(flow, caller);
  return id ? `${nameOf(id)} answers for the ${split ? 'group' : 'party'}.` : 'No caller to answer. The players are asked to elect one.';
}

const groupWords = (flow: RestFlow, split: boolean) => (split ? groupName(flow.group) : 'The party');

/** An answer's first line, on the ✕'s row in the sheet (no title repeats the tap, pts-7): the group's name, or who answers. */
export function GmRestFirstLine({ flow, waitsFor, split }: { flow: RestFlow; waitsFor: (flow: RestFlow) => string; split: boolean }) {
  return split ? <h3 className="rest-answer__title">{groupWords(flow, split)}</h3> : <p className="rest-answer__words">{`${waitsFor(flow)} You can answer too.`}</p>;
}

/** One group's answer: who gives it, Push on and Rest, and what the next move does with it. */
export function GmRestAnswer({ flow, waitsFor, split, headed = true, inSheet = false, step, onAnswer }: { flow: RestFlow; waitsFor: (flow: RestFlow) => string; split: boolean; /** False: its first line stands elsewhere. */ headed?: boolean; /** In the Rest sheet, not on the page. */ inSheet?: boolean; /** "Next turn", or "Next day". */ step: string; onAnswer: (answer: GroupAnswer) => void }) {
  const who = groupWords(flow, split);
  return (
    <section className="rest-answer" aria-label={`${split ? `${who}: ` : ''}${REST_WORDS.due}`}>
      {headed && <GmRestFirstLine flow={flow} waitsFor={waitsFor} split={split} />}
      {flow.forced && !flow.due && <p className="rest-answer__words">Due after a forced march.</p>}
      {split && <p className="rest-answer__words">{`${waitsFor(flow)} You can answer too.`}</p>}
      <RestChoice given={flow.answer} inPopUp={inSheet} onAnswer={(answer) => answer !== flow.answer && onAnswer(answer)} />
      <p className="rest-answer__words" role="status">
        {flow.answer ? `${restAnswerWords(who, flow.answer)} when you tap ${step}.` : `With no answer, ${split ? who : 'the party'} pushes on when you tap ${step}.`}
      </p>
    </section>
  );
}

/** The answers of the rests under way, one for each group, over the setting's rule. */
export function GmRestAnswers({ flows, inSheet = false, rule, waitsFor, split, step, onAnswer }: { /** In the sheet the first group's first line is on the ✕'s row (`GmRestFirstLine`). */ inSheet?: boolean; flows: readonly RestFlow[]; rule: RestRuleText | null; waitsFor: (flow: RestFlow) => string; split: boolean; step: string; onAnswer: (flow: RestFlow, answer: GroupAnswer) => void }) {
  return (
    <div className="rest-answers">
      {flows.map((flow, i) => (
        <GmRestAnswer key={flow.group} flow={flow} waitsFor={waitsFor} split={split} headed={!inSheet || i > 0} inSheet={inSheet} step={step} onAnswer={(answer) => onAnswer(flow, answer)} />
      ))}
      {rule && <RestRule rule={rule} />}
    </div>
  );
}

/**
 * "Party rests.", "Group 2 pushes on.": one for each open rest that has its answer, until the next move applies it. Its
 * id holds the rows' versions, so an answer changed and changed back shows again after the GM closed the first.
 */
export function restNotices(flows: readonly RestFlow[], rests: readonly CharacterRest[]): (Omit<GmNotice, 'onClose'> & { group: number })[] {
  return flows.flatMap(({ group, members, open, answer }) => {
    if (!open || !answer) return [];
    const version = rests.reduce((sum, r) => (members.includes(r.actorId) ? sum + r.version : sum), 0);
    return [{ group, id: `rest:${group}:${version}`, icon: answer === 'rest' ? ('night-sleep' as const) : ('leather-boot' as const), words: `${restAnswerWords(flows.length > 1 ? groupName(group) : 'Party', answer)}.` }];
  });
}
