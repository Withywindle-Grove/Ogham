// What lasts "until rest" on the sleepers of a night (#2425; docs/specs/big-test-repairs.md, BT11; tsr-29). A good
// sleeper's ends with the night; for a bad sleeper's the GM says of each whether it ends or stays. Pure.
import { bonusHpNow, type BonusHpColumns } from '../characters/hp.ts';
import { shownName, type CharacterStatus } from './statusPlay.ts';

export interface NightEffect {
  /** The status's id, or `bonus:<character>` for bonus hit points. */
  id: string;
  characterId: string;
  name: string;
  /** Bonus hit points, kept on the character and not as a status. */
  bonus: boolean;
}

/** The effects "until rest" of these characters, each one's statuses in the order they came, then the bonus hit points. */
export function nightEffects(group: readonly { id: string; bonusHp?: BonusHpColumns }[], statuses: readonly CharacterStatus[], now: number): NightEffect[] {
  return group.flatMap(({ id: characterId, bonusHp }) => {
    const own = statuses.filter((s) => s.actorId === characterId && s.endedAt === null && (s.untilRest || s.source === 'rest'));
    const bonus = bonusHp ? bonusHpNow(bonusHp, now) : null;
    return [
      ...own.map((s): NightEffect => ({ id: s.id, characterId, name: shownName(s), bonus: false })),
      ...(bonus?.untilRest ? [{ id: `bonus:${characterId}`, characterId, name: bonus.source.name || 'Bonus HP', bonus: true }] : []),
    ];
  });
}
