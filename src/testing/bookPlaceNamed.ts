// The place whose sentences name things (`&bookRows=named`, #2385): Odo has the gin and the lantern of the long name, a
// whistle lies in the chest, and nobody has the bell. Invented (hard rule 2).
import type { BookPlace } from './bookPlaces.ts';

export const NAMED: BookPlace = {
  place: {
    hoards: [{ name: 'Boat chest', text: 'A tin whistle.' }],
    treasure: [{ text: 'Tin whistle', itemId: 'tin-whistle', hoard: 'Boat chest' }],
    gm: {
      text: {
        blocks: [
          { id: 'loft', aloud: true, p: 'A net loft over the water, and a man at a barrel.' },
          { title: 'Odo Marsh', box: [{ p: 'He gives up drinking and gives away his last bottle of [[item:reed-gin|reed gin]] (three cups, each a night’s sleep).' }], tap: { npc: 'odo-marsh' } },
          { id: 'debt', lead: 'His debt', text: 'He would sooner part with [[item:long-lantern|the hooded lantern of the nine drowned wardens of Saltwick Quay]] than with his boat.' },
          { id: 'talk', lead: 'Talk', text: 'He asks after the [[item:tin-bell|tin bell]] of the weir. It hung there until the flood.' },
          { id: 'chest', lead: 'Boat chest', text: 'A [[item:tin-whistle|tin whistle]] in wet straw.', tap: { hoard: 'Boat chest' } },
          { source: 'p. 15' },
        ],
      },
    },
  },
  entries: [
    { kind: 'npc', id: 'odo-marsh', name: 'Odo Marsh', data: { role: 'A tired smuggler.', holds: [{ itemId: 'reed-gin' }, { itemId: 'long-lantern' }] } },
    { kind: 'item', id: 'reed-gin', name: 'Reed gin', data: { description: 'It burns all the way down.' } },
    { kind: 'item', id: 'long-lantern', name: 'The Hooded Lantern of the Nine Drowned Wardens of Saltwick Quay', data: { description: 'Burns under water for one hour a day. While lit, no one within 10′ can drown.' } },
    { kind: 'item', id: 'tin-bell', name: 'Tin bell', data: { description: 'It is cracked.' } },
    { kind: 'item', id: 'tin-whistle', name: 'Tin whistle', data: { description: 'It is shrill.' } },
  ],
};
