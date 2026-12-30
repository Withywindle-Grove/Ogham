// The icon of each act of a thing (ic-3): Wield, Use, Light, Put out, Fire, Drink, Eat, and a weapon's ways.
import type { SetIconName } from '../ui/iconSet.ts';

/**
 * Each button's icon (ic-3, ruled by Francis 2026-11-14, page 20 frame IC1; Attack's raised sword, `sword-brandish`,
 * as frame P1 draws it); Fire, Drink, Eat and Stance as Francis picked them on frame 47-2 (p47-2, 2026-11-28). A word
 * not here has no ruled icon yet and carries the set's generic mark (sb-2).
 */
export const ACTION_ICONS: Readonly<Record<string, SetIconName>> = {
  Wield: 'sword-hilt',
  Grip: 'fist',
  // Gear taken in hand (#2579; Francis, 30 Dec 2026).
  Hold: 'fist',
  Quiver: 'quiver',
  Pouch: 'swap-bag',
  Use: 'pointing',
  Light: 'torch',
  'Put out': 'smoking-finger',
  Refill: 'jug',
  Attack: 'sword-brandish',
  Fire: 'striking-arrows',
  Drink: 'round-bottom-flask',
  Eat: 'bread',
  Stance: 'pikeman',
};

/** The ruled icon for a button's word, or null for the generic mark. */
export const actionIcon = (word: string): SetIconName | null => ACTION_ICONS[word] ?? null;
