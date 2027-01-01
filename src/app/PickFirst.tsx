// "Pick before you start" (docs/specs/pick-before-start.md, PB2; page 107): the rules whose books prefer no choice, at
// the top of New campaign's last step, with nothing picked. The tile has the red edge and the glow until none is left.
import { useId, type ReactNode } from 'react';
import type { RuleLeft } from '../modules/library/leftToPick.ts';
import { RuleGroupTile } from '../ui/ruleRows.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';

/** The group: a row for each rule asked here. `left` keeps the edge and the glow. Nothing is drawn with no rows. */
export function PickFirst({ rows, left }: { rows: readonly ReactNode[]; left: boolean }) {
  const id = useId();
  if (rows.length === 0) return null;
  return (
    <section className="new-campaign__pick-first" aria-labelledby={id}>
      <SectionHeading level={2} id={id}>
        Pick before you start
      </SectionHeading>
      <RuleGroupTile glowing={left}>{rows}</RuleGroupTile>
    </section>
  );
}

/** A rule left to pick, as the pop-up names it: a shared topic as its card does. */
const nameOf = ({ rule, topic }: RuleLeft) => (topic ? topic.charAt(0).toUpperCase() + topic.slice(1) : rule.name);

/** The pop-up over Create campaign while rules are left (107-S1): how many, and which. */
export function leftWords(left: readonly RuleLeft[]): { title: string; why: string } {
  return { title: left.length === 1 ? 'Pick one more rule' : `Pick ${left.length} more rules`, why: left.map(nameOf).join(', ') };
}
