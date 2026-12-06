// A cap on effects running at once, the pure parts (pp-17, ticket #631; seam 2). Invented: Ada Fenwright's Lantern
// wards (Mist ward and Lamp ward), two at level 1 and three from level 5.
import { describe, expect, it } from 'vitest';
import { anyCaps, capAsk, capAskTitle, capAtLevel, capLine, capSource, castersFor, capsOfClass, runningUnder, type Caster } from './statusCaps.ts';
import { toCharacterStatus } from './statusPlay.ts';

const wards = { name: 'Lantern wards', note: 'Two wards at once.', cap: { byLevel: [{ level: 1, count: 2 }, { level: 5, count: 3 }], conditions: ['mist-ward', 'lamp-ward'] } };
const warden = { name: 'Lantern Warden', abilities: [{ name: 'Lamp sense', note: 'Sees by lamplight.' }, wards] };
const ada: Caster = { id: 'ada', name: 'Ada Fenwright', caps: capsOfClass(warden, 1) };
const names = new Map([
  ['ada', 'Ada Fenwright'],
  ['bram', 'Bram Underhollow'],
  ['cole', 'Cole Ashgrove-under-the-Long-Causeway'],
]);
let n = 0;
const on = (actor: string, condition: string, caster: string | null = 'ada') =>
  toCharacterStatus({ id: `s${++n}`, campaign_id: 'c', actor_id: actor, name: condition, condition_id: condition, caster_id: caster, stacks: 1, started_at: 0, version: 1 });

describe('reading a cap (07, a class ability`s cap)', () => {
  // Purpose: `count` is read as it stands; `byLevel` gives the row at the character's level; below the first row, a
  // count under 1, a count that isn't whole, or no condition named, the cap counts nothing.
  it('reads count, and byLevel at the level, and passes over what it cannot read', () => {
    expect(capAtLevel({ count: 2, conditions: ['mist-ward'] }, 1)).toEqual({ count: 2, conditions: ['mist-ward'] });
    expect(capAtLevel(wards.cap, 4)).toEqual({ count: 2, conditions: ['mist-ward', 'lamp-ward'] });
    expect(capAtLevel(wards.cap, 7)).toEqual({ count: 3, conditions: ['mist-ward', 'lamp-ward'] });
    expect(capAtLevel({ byLevel: [{ level: 3, count: 1 }], conditions: ['mist-ward'] }, 2)).toBeNull();
    expect(capAtLevel({ count: 0, conditions: ['mist-ward'] }, 1)).toBeNull();
    expect(capAtLevel({ count: 1.5, conditions: ['mist-ward'] }, 1)).toBeNull();
    expect(capAtLevel({ count: 2, conditions: [] }, 1)).toBeNull();
    expect(capAtLevel({ conditions: ['mist-ward'] }, 1)).toBeNull();
    expect(capAtLevel('two', 1)).toBeNull();
  });

  // Purpose: a class's caps are its abilities with a cap the character has reached (`fromLevel`); a class with none
  // gives none, and only a class carrying a cap makes the screens read the party.
  it('lists a class`s caps at a level, minding fromLevel', () => {
    expect(capsOfClass(warden, 1)).toEqual([{ ability: 'Lantern wards', count: 2, conditions: ['mist-ward', 'lamp-ward'] }]);
    expect(capsOfClass({ abilities: [{ ...wards, fromLevel: 3 }] }, 2)).toEqual([]);
    expect(capsOfClass(null, 1)).toEqual([]);
    expect(anyCaps([{ kind: 'class', data: warden }])).toBe(true);
    expect(anyCaps([{ kind: 'class', data: { abilities: [{ name: 'Lamp sense' }] } }, { kind: 'race', data: { abilities: [wards] } }])).toBe(false);
  });
});

describe('the count and the ask (pp-17)', () => {
  // Purpose: the count is per caster, on anyone: a ward Ada put on Bram counts for Ada, one Cole's caster put on
  // counts for nobody else, and a status with no caster counts for no one; the oldest comes first.
  it('counts per caster on anyone, oldest first', () => {
    const first = on('bram', 'mist-ward');
    const second = on('cole', 'lamp-ward');
    const statuses = [first, on('bram', 'lamp-ward', 'someone-else'), on('ada', 'fen-chill'), second, on('cole', 'mist-ward', null)];
    expect(runningUnder(statuses, 'ada', ada.caps[0]!).map((s) => s.id)).toEqual([first.id, second.id]);
  });

  // Purpose: under the cap nothing is asked; at the cap the ask lists the running effects oldest first; an add onto a
  // wearer who has that condition on already (it stacks or steps, ending nothing) is never asked; a condition no cap
  // counts, or a status with no caster, is never asked.
  it('asks only at the cap, and only when the add makes a new status', () => {
    const one = on('bram', 'mist-ward');
    expect(capAsk([one], [ada], { casterId: 'ada', conditionId: 'lamp-ward', wearerId: 'ada' })).toBeNull();
    const two = on('cole', 'lamp-ward');
    const ask = capAsk([one, two], [ada], { casterId: 'ada', conditionId: 'lamp-ward', wearerId: 'ada' });
    expect(ask?.running.map((s) => s.id)).toEqual([one.id, two.id]);
    expect(ask?.cap.count).toBe(2);
    expect(capAsk([one, two], [ada], { casterId: 'ada', conditionId: 'lamp-ward', wearerId: 'cole' })).toBeNull();
    expect(capAsk([one, two], [ada], { casterId: 'ada', conditionId: 'fen-chill', wearerId: 'ada' })).toBeNull();
    expect(capAsk([one, two], [ada], { casterId: null, conditionId: 'lamp-ward', wearerId: 'ada' })).toBeNull();
  });

  // Purpose: "Whose?" offers only the characters whose ability caps the condition.
  it('"Whose?" offers the casters with the ability', () => {
    const cole: Caster = { id: 'cole', name: 'Cole', caps: [] };
    expect(castersFor([ada, cole], 'mist-ward').map((c) => c.id)).toEqual(['ada']);
    expect(castersFor([ada, cole], 'fen-chill')).toEqual([]);
    expect(castersFor([ada], null)).toEqual([]);
  });

  // Purpose: the pop-up is titled from the ability: "Lantern wards" asks "Which ward ends?"; a name that is not a
  // plural asks "Which effect ends?".
  it('titles the ask from the ability', () => {
    expect(capAskTitle('Lantern wards')).toBe('Which ward ends?');
    expect(capAskTitle('Reed bindings')).toBe('Which binding ends?');
    expect(capAskTitle('Wardcraft')).toBe('Which effect ends?');
    expect(capAskTitle('Glass')).toBe('Which effect ends?');
  });

  // Purpose: the sheet says "Yours: 2 of 2 running" and on whom on the caster's own sheet, the caster's name on
  // another's; its Source names the caster's ability; nothing for a status no cap counts.
  it('words the sheet`s line and Source', () => {
    const lamp = on('ada', 'lamp-ward');
    const mist = on('cole', 'mist-ward');
    expect(capLine(lamp, [lamp, mist], [ada], names, 'ada')).toBe('Yours: 2 of 2 running (on Ada Fenwright, on Cole Ashgrove-under-the-Long-Causeway).');
    expect(capLine(mist, [lamp, mist], [ada], names, 'cole')).toBe("Ada Fenwright's: 2 of 2 running (on Ada Fenwright, on Cole Ashgrove-under-the-Long-Causeway).");
    expect(capSource(mist, [ada])).toBe("Ada Fenwright's Lantern wards");
    const plain = on('bram', 'fen-chill');
    expect(capLine(plain, [plain], [ada], names, 'bram')).toBeNull();
    expect(capSource(on('bram', 'mist-ward', null), [ada])).toBeNull();
  });
});
