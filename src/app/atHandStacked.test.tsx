// The icon of each act's word (plan dec-13 C6; ic-3; icons page 20, frame IC1; page 47, frame 47-2). The Player tab's
// rows and their buttons are playerPage/playerPageLeft.test.tsx's. Purpose:
//   Each word maps to its ruled icon (Fire, Drink, Eat and Stance too, p47-2), and a word without one to the generic mark.
import { describe, expect, it } from 'vitest';
import { ACTION_ICONS, actionIcon } from './ItemAction.tsx';

describe('the buttons’ icons (ic-3)', () => {
  it('maps each ruled word to its icon, and a word with none to the generic mark', () => {
    expect(ACTION_ICONS).toMatchObject({ Wield: 'sword-hilt', Grip: 'fist', Quiver: 'quiver', Pouch: 'swap-bag', Use: 'pointing', Light: 'torch', 'Put out': 'smoking-finger', Refill: 'jug' });
    // Frame 47-2's picks (p47-2, Francis 2026-11-28: "Fire 1, Drink 3, Eat 1, Stance 1").
    expect(['Fire', 'Drink', 'Eat', 'Stance'].map(actionIcon)).toEqual(['striking-arrows', 'round-bottom-flask', 'bread', 'pikeman']);
    expect(actionIcon('Sing')).toBeNull();
  });
});
