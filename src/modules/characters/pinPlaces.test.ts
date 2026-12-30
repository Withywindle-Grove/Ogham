// Where a pin shows on the Player tab, and in what order (#1824; spec player-tab, PLT1; ptb-22 to ptb-24). Invented names.
import { describe, expect, it } from 'vitest';
import { placePins, type PinnableAbility, type PinnableThings } from './pinPlaces.ts';
import { referencePinKey, traitsWithUsesOf, type Pin } from './playState.ts';

const YEARS = referencePinKey('pack-fen', 'rm-years');
const has = (...keys: string[]) => (key: string) => keys.includes(key);
const things = (over: Partial<PinnableThings> = {}): PinnableThings => ({
  spell: has('mire-lamp', 'fog-ring'),
  abilities: [{ name: 'Horn charge', uses: 3 }, { name: 'Bramble blade: Bolster courage', uses: 1 }, { name: 'Turn the drowned', ownAct: true }, { name: 'Sure-footed' }],
  skill: has('reed-climbing'),
  detail: has('languages', 'patron'),
  reference: has(YEARS),
  ...over,
});
const PINS: Pin[] = [
  { kind: 'reference', key: YEARS },
  { kind: 'trait', key: 'Turn the drowned' },
  { kind: 'spell', key: 'fog-ring' },
  { kind: 'detail', key: 'patron' },
  { kind: 'trait', key: 'Sure-footed' },
  { kind: 'trait', key: 'Bramble blade: Bolster courage' },
  { kind: 'skill', key: 'reed-climbing' },
  { kind: 'trait', key: 'Horn charge' },
  { kind: 'spell', key: 'mire-lamp' },
  { kind: 'detail', key: 'languages' },
];
const keys = (pins: readonly Pin[]) => pins.map((p) => p.key);

describe('where a pin shows (#1824)', () => {
  // Purpose: what a character spends or does stands at the left, by kind and then in the player's order, and the details
  // after them (Francis, 29 Dec 2026: "at the bottom of the left column"); what else they are stands at the right, in the
  // player's order alone.
  it('puts spells, then abilities with uses and acts with a button, then items, then details at the left, and the rest at the right', () => {
    const { left, right } = placePins(PINS, things(), ['Marsh tonic', 'Eel rope']);
    expect(keys(left.spells)).toEqual(['fog-ring', 'mire-lamp']);
    expect(keys(left.abilities)).toEqual(['Turn the drowned', 'Bramble blade: Bolster courage', 'Horn charge']);
    expect(left.items).toEqual(['Marsh tonic', 'Eel rope']);
    expect(keys(left.details)).toEqual(['patron', 'languages']);
    expect(keys(right)).toEqual([YEARS, 'Sure-footed', 'reed-climbing']);
  });

  // Purpose: when a pack update gives an ability uses, its pin moves to the left by itself, and back when they go.
  it('moves an ability that gains uses in its pack to the left', () => {
    const side = (ability: Record<string, unknown>) => {
      const abilities: PinnableAbility[] = [{ name: 'Sure-footed' }, ...traitsWithUsesOf({ abilities: [{ name: 'Sure-footed', ...ability }] }, null, 1)];
      const { left, right } = placePins([{ kind: 'trait', key: 'Sure-footed' }], things({ abilities }));
      return { left: keys(left.abilities), right: keys(right) };
    };
    expect(side({})).toEqual({ left: [], right: ['Sure-footed'] });
    expect(side({ uses: { count: 2, per: 'day' } })).toEqual({ left: ['Sure-footed'], right: [] });
  });

  // Purpose: a pin of any kind whose thing is gone shows nowhere, and shows at its old place when the thing is back.
  it('leaves out a pin of each kind whose thing is gone, and shows it again with the thing', () => {
    const none = () => false;
    const gone = placePins(PINS, { spell: none, abilities: [], skill: none, detail: none, reference: none });
    expect(gone).toEqual({ left: { spells: [], abilities: [], items: [], details: [] }, right: [] });
    expect(keys(placePins(PINS, things({ skill: none })).right)).toEqual([YEARS, 'Sure-footed']);
    expect(keys(placePins(PINS, things()).right)).toEqual([YEARS, 'Sure-footed', 'reed-climbing']);
    expect(keys(placePins(PINS, things({ detail: has('languages') })).left.details)).toEqual(['languages']);
  });

  // Purpose: a key is read under its own kind only, so a skill and an ability of one name are two pins.
  it('keeps two pins with one key and two kinds apart', () => {
    const pins: Pin[] = [{ kind: 'skill', key: 'listening' }, { kind: 'trait', key: 'listening' }];
    const { left, right } = placePins(pins, things({ abilities: [{ name: 'listening', uses: 1 }], skill: has('listening') }));
    expect(left.abilities).toEqual([{ kind: 'trait', key: 'listening' }]);
    expect(right).toEqual([{ kind: 'skill', key: 'listening' }]);
  });
});
