import './Embers.css';

/**
 * The kind of magic whose embers they are: a caster's (the head's chip, mt-2), or `plain` for a count of uses that is
 * neither arcane nor divine (lsc-6: an ability, a trait, an item's power; verdigris green); null: a class with no
 * `castingType`, its castings in the muted ink.
 */
export type EmberKind = 'arcane' | 'divine' | 'plain' | null;

/** The most embers drawn one by one: past it, one ember and one ring carry the counts ("×98 ×1"), as `UsePips` do. */
const EMBERS_ONE_BY_ONE = 5;

/** Whether so many uses show as counts ("×98 ×1"), not mark by mark. */
export const embersAsCounts = (of: number): boolean => of > EMBERS_ONE_BY_ONE;

/**
 * **Embers** (loop 9a, RC-5; mt-23, mt-25; frames 84-L1 and 84-M, approved 2026-12-10): the marks for castings left
 * today on the Magic tab. A casting left is a glowing ember in the caster chip's colour (blue arcane, gold divine; the
 * muted ink for a class with no kind); a casting spent is a cold dashed ring in the muted colour, the same for every
 * kind. The left ones first. Past five, one ember "×N" and one ring "×N". Hidden from a screen reader: the row's or
 * tile's words say what is left, or `said` does, a visually hidden line just before the marks where the words left the row
 * (lsc-6: "1 of 1 left, back each day"). `large`: the In memory today tile's size; a spell row's (and a pinned spell's)
 * small. `of`: the uses in all, where these marks are only a part of them (`UseDots`' two buttons), so both parts change
 * to "×N" together. The app's one mark for uses left and spent (lsc-6; 91-E1, 91-E2 colour A): its readers are `SpellLevel`'s
 * rows, the In memory today tile, `PinnedSpells`, and in the plain kind the trait chips, `UseDots`, `PlayerTraits`'
 * rows, `MagicBlock`'s spells a day and `PinnedItemPowers`.
 */
export function Embers({ left, spent, kind, size = 'small', said, of }: { left: number; spent: number; kind: EmberKind; size?: 'small' | 'large'; said?: string; of?: number }) {
  const lit = Math.max(0, left);
  const cold = Math.max(0, spent);
  const many = embersAsCounts(of ?? lit + cold);
  const ember = (key: string) => <span key={key} className="embers__ember" />;
  const ring = (key: string) => <span key={key} className="embers__spent" />;
  const marks = (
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
  // The words go before the marks: a browser reads the marks' inline box as a break, so after them a space would come
  // before the words' comma ("Steady flame , 1 of 1 left").
  return said ? (
    <>
      <span className="visually-hidden">{said}</span>
      {marks}
    </>
  ) : (
    marks
  );
}
