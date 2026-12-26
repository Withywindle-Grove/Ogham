// What a page gives a thing's row and its pop-up (#1887), for the tests that draw one alone: a thing with nothing to say
// of itself. A test changes the part that it is about.
import type { ItemPopUpPart, WeaponPart } from '../app/ItemPopUp.tsx';
import type { PlaceRow } from '../app/ItemRow.tsx';
import { thingRulesOf } from '../app/thingRules.ts';

export const plainPlace: PlaceRow = {
  weight: null,
  weightWord: 'weight',
  states: [],
  total: 0,
  holds: null,
  useThese: null,
  thingRules: thingRulesOf({ all: [], packs: [] }),
  setting: { all: [] },
  follow: () => undefined,
};

/** A weapon with a figure and no rolls. */
export const plainWeapon: WeaponPart = { choice: null, rolls: [], figure: '1d8', range: null, qualities: [], inflicts: [] };

export const plainPart: ItemPopUpPart = { icon: 'swap-bag', inHand: false, left: null, act: null, weapon: null, rows: null };
