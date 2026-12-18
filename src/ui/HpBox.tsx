// The hit points box (06 Components, new 2026-11-08; mockup players/04-hit-points-inline, alternative C): the label,
// then "8 of 8" at the left (the screen's one 48 px figure; its tap types a value) and the − and + squares (56 px,
// 8 px apart) together at the right, then the segmented bar. Each square applies at once; the screen folds the taps
// and shows the toast. With no hit points yet the figure reads "—, tap to set" and the squares don't draw. The
// squares always draw for a character the viewer can't change: their tap says who may (never a greyed button).
// Bonus hit points held (pp-33; page 66, 66-C1): the bar's bonus band under it; the figure never counts them.
import { BONUS_PIPS_MOST, bonusWords } from '../modules/characters/hp.ts';
import { Icon } from './icons.tsx';
import { HpBar, HpBonusBand, ValueReturn } from './parts.tsx';
import './HpBox.css';

export function HpBox({
  hp,
  max,
  fills,
  figureLabel,
  onFigure,
  onStep,
  bonus,
  returnedAt = 0,
}: {
  /** When a tap's hit points went back after a refusal or no answer (pst-8, perf P7b): the figure's fade. 0: none. */
  returnedAt?: number;
  /** Bonus hit points held: how many, and the band's muted words ("Bark hide, until you rest"). None: no band. */
  bonus?: { amount: number; source: string } | null;
  /** The hit points shown (null: none set yet). */
  hp: number | null;
  max: number | null;
  /** The bar's segments (`hpSegments`). */
  fills: number[];
  /** What a screen reader hears for the figure ("Hit points 5 of 8. Type a value"). */
  figureLabel: string;
  onFigure: () => void;
  /** − (−1) or + (+1). */
  onStep: (step: 1 | -1) => void;
}) {
  return (
    <div className="hp-box" role="group" aria-label="Hit points">
      <span className="stat-tile__label">hit points</span>
      <div className="hp-box__row">
        <button type="button" className="hp-box__figure" aria-label={figureLabel} onClick={onFigure}>
          <ValueReturn at={returnedAt} className="hp__number">
            {hp === null ? '—' : hp}
          </ValueReturn>
          {hp !== null && max !== null && <span className="hp__of">of {max}</span>}
          {hp === null && <span className="hp__of">tap to set</span>}
        </button>
        {hp !== null && (
          <span className="hp-box__steps">
            {/* #1133 B, I3 (Francis, 2026-12-17): the minus and plus icons, no text. */}
            <button type="button" className="hp-box__step" aria-label="Take 1 damage" onClick={() => onStep(-1)}>
              <Icon name="minus" size={24} />
            </button>
            <button type="button" className="hp-box__step" aria-label="Heal 1" onClick={() => onStep(1)}>
              <Icon name="plus" size={24} />
            </button>
          </span>
        )}
      </div>
      <HpBar fills={fills} />
      {hp !== null && max !== null && hp > max && <span className="hp__over">over max</span>}
      {hp !== null && bonus && bonus.amount > 0 && <HpBonusBand amount={bonus.amount} words={bonusWords(bonus.amount)} source={bonus.source} most={BONUS_PIPS_MOST} />}
    </div>
  );
}
