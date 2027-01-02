// The Attack pop-up, one piece for the Player tab and the full sheet (#2598, #2600; frame situation-attack, approved
// 2026-12-30): the figure's working rows, what holds only at times, and the to-hit table where the setting has one.
import { explainAttack, type Explaining } from '../modules/characters/explain.ts';
import type { AttackFigures } from '../modules/characters/sheetCombat.ts';
import { BreakdownSheet } from '../ui/BreakdownSheet.tsx';

const commas = (text: string) => text.replace(/ · /g, ', ');

export function AttackSheet({ attack, figure, explaining, source, onClose }: { attack: AttackFigures; /** The figure in the head; null for none. */ figure: string | null; explaining: Explaining; source: string | null; onClose: () => void }) {
  return (
    <BreakdownSheet
      title={attack.label}
      figure={figure ?? undefined}
      figureHead
      {...(attack.working.length > 0
        ? { working: attack.working, toHit: attack.toHit, ...(attack.ending ? { ending: commas(attack.ending) } : {}) }
        : { lines: explainAttack(explaining, attack.label) })}
      atTimes={attack.atTimes}
      source={source}
      onClose={onClose}
    />
  );
}
