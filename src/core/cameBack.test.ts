// What a toast says when an Undo could not bring all of it back (#1870: a death's). The database's answer is held by
// src/testing/scenarios/deadToStash.scenario.ts; here are the words alone. Invented names only.
import { describe, expect, it } from 'vitest';
import { cameBackText, type CameBack } from './undo.ts';

const death = (notBack: CameBack['notBack'], coins: CameBack['coins'] = []): CameBack => ({ left: 0, of: 0, name: '', by: '', notBack, coins });
const spear = { name: 'Reed spear', qty: 1, of: 1, who: ['Wren'] };
const herons = (key: string, n: number) => `${n} ${key}s`;

describe('what an Undo of a death did not bring back', () => {
  // Purpose: one thing, part of a stack and coin read as a person says them, with the coin in the setting's words.
  it.each([
    ['one thing', death([spear]), 'Reed spear did not come back. Wren took it.'],
    ['part of a stack', death([{ name: 'Reed arrow', qty: 5, of: 20, who: ['Wren'] }]), 'Reed arrow ×5 did not come back. Wren took them.'],
    ['one of a stack', death([{ name: 'Reed arrow', qty: 1, of: 20, who: ['Wren'] }]), 'Reed arrow ×1 did not come back. Wren took it.'],
    ['a thing and coin, one taker', death([spear], [{ coin: 'heron', qty: 12, who: ['Wren'] }]), 'Reed spear and 12 herons did not come back. Wren took them.'],
    ['two takers of one stack', death([{ name: 'Reed arrow', qty: 5, of: 20, who: ['Ash', 'Wren'] }]), 'Reed arrow ×5 did not come back. Ash and Wren took them.'],
    ['a thing nobody has', death([{ ...spear, who: [] }]), 'Reed spear did not come back.'],
  ])('%s', (_, back, words) => {
    expect(cameBackText(back, undefined, herons)).toBe(words);
  });

  // Purpose: each taker has their own sentence, in the order the things are named.
  it('names each taker beside what they took', () => {
    expect(cameBackText(death([spear, { ...spear, name: 'Tin lantern', who: ['Ash'] }, { ...spear, name: 'Bone comb' }]))).toBe(
      'Reed spear and Bone comb did not come back. Wren took them. Tin lantern did not come back. Ash took it.',
    );
  });

  // Purpose: a toast stays short: four are named and the rest are counted.
  it('names four at most and counts the rest', () => {
    const many = (n: number) => death(Array.from({ length: n }, (_, i) => ({ ...spear, name: `Reed ${i + 1}` })));
    expect(cameBackText(many(4))).toBe('Reed 1, Reed 2, Reed 3 and Reed 4 did not come back. Wren took them.');
    expect(cameBackText(many(5))).toBe('Reed 1, Reed 2, Reed 3 and Reed 4 did not come back. Wren took them. 1 more thing did not come back.');
    expect(cameBackText(many(103))).toMatch(/ 99 more things did not come back\.$/);
  });

  // Purpose: nothing missing says nothing, and the older answer (a give some of which was used) reads as before.
  it('says nothing when all of it came back, and a used gift as before', () => {
    expect(cameBackText(death([], []))).toBeNull();
    expect(cameBackText(null)).toBeNull();
    expect(cameBackText({ left: 12, of: 17, name: 'Reed arrows', by: 'Ash' })).toBe('12 of 17 Reed arrows came back, Ash used 5');
  });
});
