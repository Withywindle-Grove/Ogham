// The weapon in hand's roll lines (dec-13 C14; ps-2, ps-9, frames P1 and P2 of december/14, approved 2026-11-14): under
// the weapon's name, the roll to hit and the damage, each its die's glyph, the die and what the line adds in bold, and a
// small muted word ("d20 +2 to hit", "d8 +1 damage"). The sum is the Attack sheet's own (weaponRolls' `adds`), never added
// again here. The block itself is ItemRow's `inHand` variant ("the weapon in hand", 06's inventory).
import { Fragment, type ReactNode } from 'react';
import { capitalised } from '../core/chargeUnit.ts';
import type { AttackRoll } from '../modules/characters/play.ts';
import type { AtTimesRow } from '../ui/AtTimes.tsx';
import { Icon } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { DieGlyph, dieOf, type DieSize } from '../ui/dice.tsx';
import './WeaponInHand.css';

export interface RollFace {
  die: DieSize | null;
  /** The die without a leading 1, then the sum, signed with the true minus: "d20 +2", "d8", "2d4 −1". */
  figure: string;
  /** "to hit" or "damage", with the kind when the weapon has both ("to hit, in melee") and what a condition does to the whole damage ("damage, halved"); empty for a to-hit read from a target. */
  label: string;
}

/** The die without a leading 1, then a sum that isn't nought: "d6", "2d4 −1". */
const diceAdding = (dice: string, adds: number) => `${dice.replace(/^1(?=d\d)/i, '')}${adds === 0 ? '' : ` ${signed(adds)}`}`;

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
/** What a condition on the weapon does to the whole damage (PKT6): ", halved". */
const limited = (roll: AttackRoll) => (roll.limits ? `, ${roll.limits}` : '');
const WHICH = { melee: ', in melee', missile: ', as a missile' } as const;

/**
 * How one roll reads in the block (frame P1). The to-hit always says its sum, a zero too ("d20 +0", P2 and P5b); a
 * damage that adds nothing is the die alone ("d6", P5b). A to-hit read against a target figure (descending AC) has no
 * "to hit" beside it (as-1: never roll-high-and-add), and no note under the lines (tfw-2, 2026-11-19).
 */
export function rollFace(roll: AttackRoll): RollFace {
  const dice = roll.dice.replace(/^1(?=d\d)/i, '');
  const adds = roll.roll === 'hit' || roll.adds !== 0 ? ` ${signed(roll.adds)}` : '';
  const which = roll.which ? WHICH[roll.which] : '';
  const label = roll.roll === 'damage' ? `${roll.burning ? 'fire damage' : 'damage'}${which}${roll.burning ? ', if lit' : ''}${limited(roll)}` : roll.againstTarget ? '' : `to hit${which}`;
  return { die: dieOf(roll.dice), figure: `${dice}${adds}`, label };
}

/**
 * The roll lines' short variant (frame P1's At hand: a weapon pinned but not in hand reads "d20 +0  d6" under its
 * name): each roll its die's glyph and its figure, side by side on one line, without the words, but with what a condition
 * does to the whole damage ("d6, halved"), or the figure would be wrong. Spans only, as it sits
 * inside the row's button; the Attack sheet keeps the words and any note.
 */
export function RollFigures({ rolls }: { rolls: readonly AttackRoll[] }) {
  if (rolls.length === 0) return null;
  return (
    <span className="roll-figures">
      {rolls.map((r, at) => {
        const face = rollFace(r);
        // Keyed by place and text: two rolls may read the same (audit of 2 Dec, finding 9).
        return (
          <span key={`${at}:${r.line}`} className="roll-figures__roll">
            {face.die && <DieGlyph die={face.die} size={16} />}
            {face.figure}
            {limited(r)}
          </span>
        );
      })}
    </span>
  );
}

/**
 * Dice written in a pack ("d6+2", "1d4 - 1") as a roll line reads them: the die without a leading 1, the sum signed with
 * the true minus ("d6 +2", "d4 −1"), and the words beside. The pinned spell's block's roll (frame M4g, "d6 +2 turns").
 */
export function diceFace(dice: string, label: string): RollFace {
  const [, die, sign, sum] = /^\s*(\d*d\d+)\s*(?:([+-])\s*(\d+))?\s*$/i.exec(dice) ?? [];
  if (die === undefined) return { die: dieOf(dice), figure: dice.trim(), label };
  const adds = sign ? ` ${sign === '-' ? '−' : '+'}${sum}` : '';
  return { die: dieOf(dice), figure: `${die.replace(/^1(?=d\d)/i, '')}${adds}`, label };
}

/**
 * The roll lines, to hit first (weaponRolls' order). No note under them: the one there was, on who reads a hit made
 * against a target, went with tfw-2 (2026-11-19).
 */
export function RollLines({ rolls }: { rolls: readonly AttackRoll[] }) {
  return <FaceLines faces={rolls.map((r) => ({ key: r.line, face: rollFace(r) }))} />;
}

/**
 * The roll lines from their faces: each the die's glyph (none for a figure that is no roll, the spell's range), the
 * figure in bold and the small word. `stacked` puts each on its own line, as the pinned spell's block draws its roll and
 * its range (frame M4g); the weapon's sit side by side. Nothing at all with no line.
 */
export function FaceLines({ faces, stacked = false }: { faces: readonly { key: string; face: RollFace }[]; stacked?: boolean }) {
  if (faces.length === 0) return null;
  return (
    <div className="weapon-in-hand__rolls">
      <ul className={stacked ? 'weapon-in-hand__roll-list weapon-in-hand__roll-list--stacked' : 'weapon-in-hand__roll-list'}>
        {faces.map(({ key, face }, at) => (
          // Keyed by place and text: two lines may read the same, or both be empty (audit of 2 Dec, finding 9).
          <li key={`${at}:${key}`} className="weapon-in-hand__roll">
            {face.die && <DieGlyph die={face.die} size={20} />}
            <b className="weapon-in-hand__figure">{face.figure}</b>
            {face.label && <span className="weapon-in-hand__label"> {face.label}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A roll's figure with its die's glyph before it, never parted from it (std-35; Francis, 30 Dec 2026): "(die) d20 +3". */
export function FaceFigure({ face, size, children }: { face: RollFace; size: number; children?: ReactNode }) {
  return (
    <span className="face-figure">
      {face.die && <DieGlyph die={face.die} size={size} />}
      {children ?? face.figure}
    </span>
  );
}

/**
 * A weapon's rows "Only at times" (#2598; frames situation-weapon and situation-sling, approved 2026-12-30): each
 * situation once, with what changes in it and who gives that, and at the right the finished rolls.
 */
export function atTimesRows(rolls: readonly AttackRoll[]): AtTimesRow[] {
  const rows = new Map<string, { when: string; changes: Map<string, Set<string>>; then: ReactNode[] }>();
  for (const roll of rolls) {
    for (const at of roll.atTimes) {
      const key = at.when.toLowerCase();
      const row = rows.get(key) ?? { when: at.when, changes: new Map<string, Set<string>>(), then: [] };
      rows.set(key, row);
      row.changes.set(at.source, (row.changes.get(at.source) ?? new Set<string>()).add(at.change));
      const dice = roll.roll === 'hit' ? `d20 ${signed(at.adds)}` : diceAdding(at.dice, at.adds);
      const figure = [dice, at.limits].filter(Boolean).join(', ');
      row.then.push(<FaceFigure face={{ die: dieOf(at.dice), figure: `${figure}${roll.which ? WHICH[roll.which] : ''}`, label: '' }} size={20} />);
    }
  }
  return [...rows.values()].map((r) => ({ words: capitalised(r.when), from: [...r.changes].map(([source, changes]) => `${[...changes].join(', ')}, from ${source}`).join('; '), then: r.then }));
}

/** What a pinned thing's quiet line says: a weapon's or a spell's rolls, each with its die ("(die) d20 +3 to hit (die) d4 damage"; frame situation-page), then any words, with commas. */
export function QuietLine({ faces, words = [] }: { faces: readonly RollFace[]; words?: readonly string[] }) {
  return (
    <>
      {faces.map((face, at) => (
        <Fragment key={at}>
          {at > 0 && ' '}
          <span className={faces[at + 1]?.die ? 'quiet-roll quiet-roll--apart' : 'quiet-roll'}>
            <FaceFigure face={face} size={16} />
            {face.label && ` ${face.label}`}
            {/* The die parts two rolls for the eye; the comma is for the ear. */}
            {faces[at + 1]?.die ? <span className="visually-hidden">,</span> : (at < faces.length - 1 || words.length > 0) && ','}
          </span>
        </Fragment>
      ))}
      {faces.length > 0 && words.length > 0 && ' '}
      {words.join(', ')}
    </>
  );
}

/**
 * The weapon in hand on the new Player tab (#1835; page 99, 99-P1, Q2): one tile with the ink edge, the sword, the name
 * and the rolls at its right (under the name on a phone). The whole tile is one tap, which opens the weapon's pop-up; it
 * has no button of its own. `line` is a quiet line, only where there is something to say.
 */
export function WeaponTile({ name, icon = 'broadsword', rolls, line = null, onOpen }: { name: ReactNode; /** Gear held as a weapon keeps its own icon. */ icon?: SetIconName | 'gem'; rolls: readonly AttackRoll[]; line?: ReactNode; onOpen: () => void }) {
  return (
    <button type="button" className="tile-surface weapon-tile" aria-haspopup="dialog" onClick={onOpen}>
      <span className="weapon-tile__icon">
        <Icon name={icon} size={32} />
      </span>
      <span className="weapon-tile__words">
        <span className="weapon-tile__name">{name}</span>{' '}
        {line && <span className="weapon-tile__line">{line} </span>}
      </span>
      <span className="weapon-tile__rolls">
        {rolls.map((r, at) => {
          const face = rollFace(r);
          return (
            <span key={`${at}:${r.line}`} className="weapon-tile__roll">
              <FaceFigure face={face} size={20}>
                <b>{face.figure}</b>
              </FaceFigure>{' '}
              {face.label}{' '}
            </span>
          );
        })}
      </span>
    </button>
  );
}
