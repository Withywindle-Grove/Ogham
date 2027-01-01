// The place whose text links people's requests (`&bookRows=requests`, #2417): Odo asks for one thing in his row, two more in
// a list, and one with a long label from a small-arrow row; his gin is given in the same paragraph as a request. Invented
// (hard rule 2).
import type { BookPlace } from './bookPlaces.ts';

const giver = { giverNpcId: 'odo-marsh', giver: { name: 'Odo Marsh', role: 'ferryman', place: '1 The Jetty' } };

export const REQUESTS: BookPlace = {
  place: {
    hoards: [{ name: 'Barrel', text: 'A bottle.' }],
    treasure: [{ text: 'Reed gin', itemId: 'reed-gin', hoard: 'Barrel' }],
    gm: {
      text: {
        blocks: [
          { id: 'loft', aloud: true, p: 'A net loft over the water, and a man at a barrel.' },
          { id: 'ask', lead: '[[adventureHook:odo-request|Requests]]', text: 'Find my brother’s lantern. He went under the old weir with it on the night the bell stopped, and I will not row there alone.' },
          { id: 'wants', list: ['He pays in dried eels.', '[[adventureHook:odo-fare|A fare unpaid]]: three nights owed by the warden.', '[[adventureHook:odo-bell|The bell]]: hang it again.'] },
          { id: 'long', sub: true, p: 'He whispers [[adventureHook:odo-long|a favour for the nine drowned wardens of Saltwick Quay]] to those he trusts.' },
          { id: 'both', p: 'He pours [[item:reed-gin|reed gin]] for all who hear of [[adventureHook:odo-bell|the bell]] and stay.' },
          { id: 'none', p: 'Once he asked for [[adventureHook:odo-gone|a new boat]].' },
          { source: 'p. 16' },
        ],
      },
    },
  },
  entries: [
    { kind: 'npc', id: 'odo-marsh', name: 'Odo Marsh', data: { role: 'A tired ferryman.', locationId: 'the-jetty' } },
    { kind: 'item', id: 'reed-gin', name: 'Reed gin', data: { description: 'It burns all the way down.' } },
    { kind: 'adventureHook', id: 'odo-request', name: 'Odo Marsh: Requests', data: { text: 'Find my brother’s lantern. He went under the old weir with it on the night the bell stopped, and I will not row there alone.', pays: 'His second boat', suits: 'Suits one who owes Odo a fare.', order: 0, ...giver } },
    { kind: 'adventureHook', id: 'odo-fare', name: 'Odo Marsh: A fare unpaid', data: { text: 'The warden owes three nights.', pays: '', order: 1, ...giver } },
    { kind: 'adventureHook', id: 'odo-bell', name: 'Odo Marsh: The bell', data: { text: 'Hang the bell again.', pays: '', order: 2, ...giver } },
    { kind: 'adventureHook', id: 'odo-long', name: 'Odo Marsh: A favour for the nine drowned wardens of Saltwick Quay', data: { text: `Light nine lamps on the quay. ${'Each lamp must burn until the tide turns, and no lamp may be lit from another. '.repeat(16)}`, pays: '999 herons', order: 3, ...giver } },
  ],
};
