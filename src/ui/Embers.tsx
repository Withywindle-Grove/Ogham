import './Embers.css';

/** The kind of caster whose embers they are (the head's chip, mt-2); null: a class with no `castingType`. */
export type EmberKind = 'arcane' | 'divine' | null;

/** The most embers drawn one by one: past it, one ember and one ring carry the counts ("×98 ×1"), as `UsePips` do. */
const EMBERS_ONE_BY_ONE = 5;

/**
 * **Embers** (loop 9a, RC-5; mt-23, mt-25; frames 84-L1 and 84-M, approved 2026-12-10): the marks for castings left
 * today on the Magic tab. A casting left is a glowing ember in the caster chip's colour (blue arcane, gold divine; the
 * muted ink for a class with no kind); a casting spent is a cold dashed ring in the muted colour, the same for every
 * kind. The left ones first. Past five, one ember "×N" and one ring "×N". Hidden from a screen reader: the row's or
 * tile's words say what is left. `large`: the In memory today tile's size; a spell row's (and a pinned spell's) small.
 * Its readers: `SpellLevel`'s rows, the In memory today tile, `PinnedSpells`. The trait chips, `PlayerTraits` and
 * `MagicBlock` keep `UsePips`.
 */
export function Embers({ left, spent, kind, size = 'small' }: { left: number; spent: number; kind: EmberKind; size?: 'small' | 'large' }) {
  const lit = Math.max(0, left);
  const cold = Math.max(0, spent);
  const many = lit + cold > EMBERS_ONE_BY_ONE;
  const ember = (key: string) => <span key={key} className="embers__ember" />;
  const ring = (key: string) => <span key={key} className="embers__spent" />;
  return (
    <span className={`embers embers--${kind ?? 'none'}${size === 'large' ? ' embers--large' : ''}`} aria-hidden="true">
      {many ? (
        <>
          {lit > 0 && (
            <span className="embers__count">
              {ember('lit')}×{lit}
            </span>
          )}
          {cold > 0 && (
            <span className="embers__count">
              {ring('cold')}×{cold}
            </span>
          )}
        </>
      ) : (
        <>
          {Array.from({ length: lit }, (_, i) => ember(`l${i}`))}
          {Array.from({ length: cold }, (_, i) => ring(`s${i}`))}
        </>
      )}
    </span>
  );
}
