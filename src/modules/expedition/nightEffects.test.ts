// What lasts "until rest" on the sleepers of a night, where the book leaves its end open (nightEffects.ts; #2425, #2462).
// Invented names.
import { describe, expect, it } from 'vitest';
import { nightEffects, type NightBook } from './nightEffects.ts';
import { readCondition, type CharacterStatus } from './statusPlay.ts';

const status = (id: string, over: Partial<CharacterStatus> = {}) => ({ id, actorId: 'ash', name: id, source: 'typed', levels: null, level: null, endedAt: null, untilRest: true, conditionId: null, casterId: null, note: null, ...over }) as CharacterStatus;
const bonus = (over: object = {}) => ({ bonus_hp: 3, bonus_hp_source: { name: 'Lamp blessing' }, bonus_hp_until_rest: true, bonus_hp_ends_at: null, ...over });
const BOOK: NightBook = { conditions: [], spells: [], pressingOn: null };
const rest = (over: object = {}) => ({ value: 1, unit: 'rest', ...over });
const condition = (id: string, duration: object) => readCondition(id, { id, name: id, duration })!;
const asked = (statuses: CharacterStatus[], book: Partial<NightBook> = {}) => nightEffects([{ id: 'ash' }], statuses, 0, { ...BOOK, ...book }).map((e) => [e.id, e.words]);

describe('the effects a bad sleeper is asked about', () => {
  // Purpose: they are what the night's end would end, no more and no less: "until rest", and what a missed rest put on.
  // A timed one, one ended and another group's are not asked about. A status with levels is named as its player sees it.
  it('are those that end with a rest', () => {
    const statuses = [
      status('Heron sight'), status('Weary', { source: 'rest', untilRest: false }), status('Glow', { untilRest: false }), status('Gone', { endedAt: 5 }), status('Far', { actorId: 'pike' }),
      status('Chilled', { levels: [{ id: 'cool', name: 'Cool' }, { id: 'cold', name: 'Cold' }], level: 1 }),
    ];
    expect(nightEffects([{ id: 'ash' }], statuses, 0, BOOK).map((e) => e.name)).toEqual(['Heron sight', 'Weary', 'Cold']);
  });

  // Purpose: bonus hit points "until rest" are one of them, by the name of what gave them; those with a time, and those
  // whose time is up, are not. Those the book ends are not asked; an open one has the book's words (#2462).
  it('count bonus hit points until rest, unless the book ends them', () => {
    const of = (over?: object) => nightEffects([{ id: 'ash', bonusHp: bonus(over) }], [], 100, BOOK);
    expect(of()).toEqual([{ id: 'bonus:ash', characterId: 'ash', name: 'Lamp blessing', bonus: true, words: null }]);
    expect(of({ bonus_hp_source: null })).toMatchObject([{ name: 'Temporary HP' }]);
    expect([of({ bonus_hp_until_rest: false }), of({ bonus_hp_ends_at: 50 }), of({ bonus_hp: null })]).toEqual([[], [], []]);
    expect(of({ bonus_hp_source: { name: 'Lamp blessing', restEnds: true } })).toEqual([]);
    expect(of({ bonus_hp_source: { name: 'Lamp blessing', words: 'Until you *sleep*.' } })).toMatchObject([{ words: 'Until you *sleep*.' }]);
  });

  // Purpose: a condition's own length says it: "ends" gives no row, an open end gives a row with the book's words as they
  // are printed. One already on when a new pack says "stays" is asked, for its row still ends with a rest.
  it('leave out what the book ends, and carry the words of what it leaves open', () => {
    const conditions = [condition('ended', rest({ night: 'ends', text: 'Gone by morning.' })), condition('open', rest({ text: ' Until the traveler [[mark:b|rests]]. ' })), condition('silent', rest()), condition('kept', rest({ night: 'stays', text: 'No sleep ends it.' }))];
    const on = (id: string) => status(id, { conditionId: id });
    expect(asked([on('ended'), on('open'), on('silent'), on('kept'), on('unknown')], { conditions })).toEqual([['open', 'Until the traveler [[mark:b|rests]].'], ['silent', null], ['kept', 'No sleep ends it.'], ['unknown', null]]);
  });

  // Purpose: a status typed by hand has no book, so it is asked, with the GM's own note.
  it('ask of a status typed by hand, with the note of the GM', () => {
    expect(asked([status('blessing', { note: 'From the shrine keeper.' })])).toEqual([['blessing', 'From the shrine keeper.']]);
  });

  // Purpose: the condition of pressing on goes by the way of exploring's `rest`, not by the condition's own length.
  it('take the end of the condition of pressing on from the rest rule', () => {
    const weary = status('weary', { source: 'rest', untilRest: false, conditionId: 'weary' });
    const conditions = [condition('weary', rest({ night: 'ends' }))];
    expect(asked([weary], { conditions })).toEqual([['weary', null]]);
    expect(asked([weary], { conditions, pressingOn: { night: null, words: 'Until they rest.' } })).toEqual([['weary', 'Until they rest.']]);
    expect(asked([weary], { pressingOn: { night: 'ends', words: null } })).toEqual([]);
  });

  // Purpose: a cast's status goes by its spell before its condition, in the spell's own form, its reversed form and a
  // length that differs by class. Two spells that disagree leave it open; a spell with no such length leaves it to the condition.
  it('take the end of a cast from its spell, and from its condition where the spell says none', () => {
    const cast = [status('ward', { conditionId: 'warded', casterId: 'wren' })];
    const conditions = [condition('warded', rest({ text: 'The condition says.' }))];
    const spell = (duration: unknown, over: object = {}) => ({ name: 'Ward', conditionId: 'warded', duration, ...over });
    const by = (...spells: Record<string, unknown>[]) => asked(cast, { conditions, spells });
    expect(by(spell(rest({ night: 'ends' })))).toEqual([]);
    expect(by(spell(rest({ text: 'The spell says.' })))).toEqual([['ward', 'The spell says.']]);
    expect(by(spell({ 'mere-walker': rest({ night: 'ends' }) }))).toEqual([]);
    expect(by({ name: 'Fear', reversed: { name: 'Ward', conditionId: 'warded', duration: rest({ night: 'ends' }) } })).toEqual([]);
    expect(by(spell(rest({ night: 'ends' })), spell(rest({ night: 'stays' })))).toEqual([['ward', null]]);
    expect(by(spell({ value: 1, unit: 'hour' }))).toEqual([['ward', 'The condition says.']]);
    // Put on by hand, the same condition does not ask the spell.
    expect(asked([status('ward', { conditionId: 'warded' })], { conditions, spells: [spell(rest({ night: 'ends' }))] })).toEqual([['ward', 'The condition says.']]);
  });
});
