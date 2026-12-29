// What lasts "until rest" on the sleepers of a night (nightEffects.ts; #2425). Invented names.
import { describe, expect, it } from 'vitest';
import { nightEffects } from './nightEffects.ts';
import type { CharacterStatus } from './statusPlay.ts';

const status = (id: string, over: Partial<CharacterStatus> = {}) => ({ id, actorId: 'ash', name: id, source: 'typed', levels: null, level: null, endedAt: null, untilRest: true, ...over }) as CharacterStatus;
const bonus = (over: object = {}) => ({ bonus_hp: 3, bonus_hp_source: { name: 'Lamp blessing' }, bonus_hp_until_rest: true, bonus_hp_ends_at: null, ...over });

describe('the effects a bad sleeper is asked about', () => {
  // Purpose: they are what the night's end would end, no more and no less: "until rest", and what a missed rest put on.
  // A timed one, one ended and another group's are not asked about. A status with levels is named as its player sees it.
  it('are those that end with a rest', () => {
    const statuses = [
      status('Heron sight'), status('Weary', { source: 'rest', untilRest: false }), status('Glow', { untilRest: false }), status('Gone', { endedAt: 5 }), status('Far', { actorId: 'pike' }),
      status('Chilled', { levels: [{ id: 'cool', name: 'Cool' }, { id: 'cold', name: 'Cold' }], level: 1 }),
    ];
    expect(nightEffects([{ id: 'ash' }], statuses, 0).map((e) => e.name)).toEqual(['Heron sight', 'Weary', 'Cold']);
  });

  // Purpose: bonus hit points "until rest" are one of them, by the name of what gave them; those with a time, and those
  // whose time is up, are not.
  it('count bonus hit points until rest', () => {
    const of = (over?: object) => nightEffects([{ id: 'ash', bonusHp: bonus(over) }], [], 100);
    expect(of()).toEqual([{ id: 'bonus:ash', characterId: 'ash', name: 'Lamp blessing', bonus: true }]);
    expect(of({ bonus_hp_source: null })).toMatchObject([{ name: 'Bonus HP' }]);
    expect([of({ bonus_hp_until_rest: false }), of({ bonus_hp_ends_at: 50 }), of({ bonus_hp: null })]).toEqual([[], [], []]);
  });
});
