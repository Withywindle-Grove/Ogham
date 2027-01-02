// The review that the GM sent back, in the look of creation's review (#2501; page 106, frame 106-5): creation's bar with
// Back, the character's name and ⋯, the GM's message, the raised tiles, and the foot of a creation step. The GM's own
// page keeps `ReviewScreen` (organisms.tsx).
import type { ReactNode } from 'react';
import { CreationLeave, CreationStep, ReviewSections, useBackWord, type ReviewPart } from './creation.tsx';
import type { ReviewSection } from './organisms.tsx';

/** One section as a tile: its Change, the GM's mark, and before a line "Changed:" or "Broken rule:". */
export function sentBackPart(section: ReviewSection, onChange: () => void): ReviewPart {
  const flagged = !!section.flagged;
  return {
    id: section.id,
    title: section.title,
    ...(section.readOnly ? {} : { onChange }),
    ...(flagged ? { flagged: 'Your GM asks for a change' } : {}),
    lines: section.lines.map((l) => ({
      text: l.text,
      ...(l.why ? { why: l.why } : {}),
      // In a marked tile only the GM's line carries the sign.
      ...(l.mark === 'broken' ? { lead: { text: 'Broken rule:', warn: true, sign: !flagged } } : l.mark === 'override' ? { lead: { text: 'Changed:' } } : l.lead ? { lead: { text: `${l.lead}:`, quiet: true } } : {}),
    })),
  };
}

export interface SentBackReviewProps {
  /** The character's name, the page's title. */
  heading: string;
  sections: ReviewSection[];
  /** The GM's message (`PinnedNote`), above the tiles. */
  note: ReactNode;
  action: string;
  /** Said in place of `action` while it goes. */
  waitWords?: string | undefined;
  /** What the player must still change before sending (empty when nothing is): the action then says it. */
  stillNeeded: string[];
  onOpenStep: (id: string) => void;
  onAction: () => void;
  onExplain: (needed: string[]) => void;
  onBack: () => void;
  /** The app's own items in ⋯. */
  menu?: ReactNode;
  /** Before ⋯: Messages and the Log, which ⋯ does not hold. */
  barActions?: ReactNode;
}

export function SentBackReview({ menu, ...rest }: SentBackReviewProps) {
  return (
    <CreationLeave onLeave={rest.onBack} menu={menu}>
      <Steps {...rest} />
    </CreationLeave>
  );
}

function Steps({ heading, sections, note, action, waitWords, stillNeeded, onOpenStep, onAction, onExplain, onBack, barActions }: Omit<SentBackReviewProps, 'menu'>) {
  // It goes to Your characters, not to a step before.
  useBackWord('Back');
  const marked = sections.filter((s) => s.flagged).length;
  return (
    <CreationStep
      title={heading}
      why=""
      help={null}
      onBack={onBack}
      barActions={barActions}
      hint={marked > 0 ? `${marked} ${marked === 1 ? 'part' : 'parts'} marked` : ''}
      nextLabel={action}
      waitWords={waitWords}
      onNext={() => (stillNeeded.length > 0 ? onExplain(stillNeeded) : onAction())}
    >
      {note}
      <ReviewSections parts={sections.map((s) => sentBackPart(s, () => onOpenStep(s.id)))} />
    </CreationStep>
  );
}
