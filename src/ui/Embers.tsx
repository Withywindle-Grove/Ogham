import './Embers.css';

/**
 * The kind of magic whose embers they are: arcane or divine for a caster's spells (the head's chip, mt-2), plain for
 * every other count of uses (an ability, a trait, an item's power; lsc-6). null: a caster with no `castingType`, drawn
 * plain.
 */
export type EmberKind = 'arcane' | 'divine' | 'plain' | null;

/** The most embers drawn one by one: past it, one ember and one ring carry the counts ("×98 ×1"), as `UsePips` do. */
const EMBERS_ONE_BY_ONE = 5;

/**
 * **Embers** (loop 9a, RC-5; mt-23, mt-25; frames 84-L1 and 84-M, approved 2026-12-10; lsc-6, frames 91-E1 and 91-E2,
 * approved 2026-12-17): the app's one mark for uses left and spent, everywhere a count of uses shows. A use left is a
 * glowing ember in its kind's colour (blue arcane, gold divine, verdigris green plain); a use spent is a cold dashed
 * ring in the muted colour, the same for every kind. The left ones first. Past five, one ember "×N" and one ring "×N".
 * Hidden from a screen reader: the row's or tile's words (or its accessible name) say what is left. `large`: the In
 * memory today tile's size; a row's small. Its readers: `SpellLevel`'s rows, the In memory today tile, `PinnedSpells`,
 * the trait chips, `PlayerTraits`' rows, `UseDots`, `MagicBlock`'s spells a day, `PinnedItemPowers`.
 */
export function Embers({ left, spent, kind, size = 'small' }: { left: number; spent: number; kind: EmberKind; size?: 'small' | 'large' }) {
  const lit = Math.max(0, left);
  const cold = Math.max(0, spent);
  const many = lit + cold > EMBERS_ONE_BY_ONE;
  const ember = (key: string) => <span key={key} className="embers__ember" />;
  const ring = (key: string) => <span key={key} className="embers__spent" />;
  return (
    <span className={`embers embers--${kind ?? 'plain'}${size === 'large' ? ' embers--large' : ''}`} aria-hidden="true">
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
