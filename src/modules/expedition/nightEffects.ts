// What lasts "until rest" on the sleepers of a night, where the book leaves its end open (#2425, #2462;
// docs/specs/big-test-repairs.md, BT11; tsr-29; Francis, 2026-12-29). A good sleeper's ends with the night; for a bad
// sleeper's the GM says of each whether it ends or stays, beside the book's words. One that the book ends
// (`night: "ends"`) is not here: the night ends it. One that the book says stays has no mark "until rest". Pure.
import { bonusHpNow, type BonusHpColumns } from '../characters/hp.ts';
import { restEnd, type NightEnd } from './nightLength.ts';
import { shownName, type CharacterStatus, type Condition } from './statusPlay.ts';

export interface NightEffect {
  /** The status's id, or `bonus:<character>` for bonus hit points. */
  id: string;
  characterId: string;
  name: string;
  /** Bonus hit points, kept on the character and not as a status. */
  bonus: boolean;
  /** The book's words on its end, its marks kept, or the GM's own note on one typed by hand. */
  words: string | null;
}

/** Where the ends stand: the setting's conditions and spells, and the way of exploring's `rest`. */
export interface NightBook {
  conditions: readonly Condition[];
  spells: readonly Record<string, unknown>[];
  pressingOn: NightEnd | null;
}

const OPEN: NightEnd = { night: null, words: null };
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
/** A spell's field in each form it has: one for all its classes, or one a class. */
const everyClass = (value: unknown): unknown[] => (isRecord(value) && !('unit' in value) ? Object.values(value) : [value]);
const same = <T>(values: readonly T[]): T | null => (values.every((v) => v === values[0]) ? (values[0] ?? null) : null);

/** The end a cast's status has: that of each spell that puts it on. The row keeps no spell, so where two differ, it is open. */
function castEnd(status: CharacterStatus, spells: NightBook['spells']): NightEnd | null {
  const ends = spells.flatMap((spell) => {
    const reversed = isRecord(spell.reversed) ? spell.reversed : null;
    return [spell, ...(reversed ? [{ ...reversed, duration: reversed.duration ?? spell.duration }] : [])].flatMap((form: Record<string, unknown>) => {
      const gives = status.conditionId ? everyClass(form.conditionId).includes(status.conditionId) : form.name === status.name;
      return gives ? everyClass(form.duration).flatMap((duration) => restEnd(duration) ?? []) : [];
    });
  });
  return ends.length > 0 ? { night: same(ends.map((e) => e.night)), words: same(ends.map((e) => e.words)) } : null;
}

function endOf(status: CharacterStatus, { conditions, spells, pressingOn }: NightBook): NightEnd {
  if (status.source === 'rest') return pressingOn ?? OPEN;
  const cast = status.casterId ? castEnd(status, spells) : null;
  if (cast) return cast;
  if (!status.conditionId) return { night: null, words: status.note };
  return restEnd(conditions.find((c) => c.id === status.conditionId)?.duration) ?? OPEN;
}

/** The effects of these characters that the GM is asked about: each one's statuses in the order they came, then the bonus hit points. */
export function nightEffects(group: readonly { id: string; bonusHp?: BonusHpColumns }[], statuses: readonly CharacterStatus[], now: number, book: NightBook): NightEffect[] {
  return group.flatMap(({ id: characterId, bonusHp }) => {
    const own = statuses.filter((s) => s.actorId === characterId && s.endedAt === null && (s.untilRest || s.source === 'rest'));
    const bonus = bonusHp ? bonusHpNow(bonusHp, now) : null;
    return [
      ...own.flatMap((s): NightEffect[] => {
        const { night, words } = endOf(s, book);
        return night === 'ends' ? [] : [{ id: s.id, characterId, name: shownName(s), bonus: false, words }];
      }),
      ...(bonus?.untilRest && !bonus.source.restEnds ? [{ id: `bonus:${characterId}`, characterId, name: bonus.source.name || 'Temporary HP', bonus: true, words: bonus.source.words ?? null }] : []),
    ];
  });
}
