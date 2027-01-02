// The jetty with one chest of stacks (#2384), for the layout page (`&bookRows=stack&coin=1`; tests/layout/howMany2384.spec.ts): a
// lot whose price divides, one whose price does not, 12,000 of a thing with long words, coin, and two of a magic item with
// its rows. Invented (hard rule 2).
const CHEST = 'Boat chest';

export const STACK: { place: Record<string, unknown>; entries: readonly never[] } = {
  place: {
    hoards: [{ name: CHEST, text: 'Boat chest' }],
    treasure: [
      { text: 'Glass beads', qty: 8, value: { heron: 400 }, hoard: CHEST },
      { text: 'Odd pearls', qty: 3, value: { heron: 100 }, hoard: CHEST },
      { text: 'Square iron nails of the Nine Drowned Wardens and the Long Sedge Causeway', qty: 12000, value: { heron: 9 }, valueOf: 'each', hoard: CHEST },
      { text: '240 herons', coins: { heron: 240 }, hoard: CHEST },
      {
        text: 'Green glass dagger',
        qty: 2,
        hoard: CHEST,
        magicItem: { name: 'Tideglass dagger', noticed: 'Cold to the touch.', properties: [{ id: 'keen', lead: 'Keen', text: '+1 to hit and damage.' }, { id: 'curse', lead: 'Curse', text: 'Its holder can never swim.' }] },
      },
      { text: 'Tin whistle', value: { heron: 2 }, hoard: CHEST },
    ],
    gm: { text: { blocks: [{ id: 'loft', p: 'A low loft under the thatch.' }, { id: 'chest', lead: CHEST, text: 'Bolted to the floor.', tap: { hoard: CHEST } }] } },
  },
  entries: [],
};
