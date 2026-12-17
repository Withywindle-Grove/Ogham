// Who has the Magic tab (`hasSpells`, MagicTab.tsx; spec magic-tab-read-and-cast, The readers: who has the tab; story
// 35, 36): a caster with slots, anything ready, and from loop 9a a class that turns at the character's level. Invented
// class: a Lantern Warden who sends back the restless from level 2, with no spells.
import { describe, expect, it } from 'vitest';
import { hasSpells } from './MagicTab.tsx';

const warden = { name: 'Lantern Warden', abilities: [{ name: 'Send back the restless', note: 'Hold up the lantern.', fromLevel: 2, turning: { outcomes: ['sent back'] } }] };
const figures = (klass: Record<string, unknown> | null) => ({ klass, filled: {} }) as never;

describe('who has the Magic tab (hasSpells)', () => {
  // Purpose: a class that turns but casts nothing gets the tab at a level where it turns (story 36).
  it('a turner with no spells has the tab', () => {
    expect(hasSpells(figures(warden), { prepared: [] }, 2)).toBe(true);
  });

  // Purpose: before the level it turns from, the same class has no tab (story 35).
  it('not before the turning’s level', () => {
    expect(hasSpells(figures(warden), { prepared: [] }, 1)).toBe(false);
  });

  // Purpose: a class with neither spells nor turning still has no tab; anything ready still gives one.
  it('nothing to cast or turn: no tab; anything ready: a tab', () => {
    const plain = { name: 'Reed cutter', abilities: [{ name: 'Wade', note: 'Crosses bogs.' }] };
    expect(hasSpells(figures(plain), { prepared: [] }, 5)).toBe(false);
    expect(hasSpells(figures(plain), { prepared: [{ spell: 'marsh-light', level: 1 }] }, 5)).toBe(true);
  });
});
