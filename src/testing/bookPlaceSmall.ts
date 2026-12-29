// The jetty with rows of the book's small arrow (#2415), for the layout page (`&bookRows=small`). Invented (hard rule 2).
import type { BookPlace } from './bookPlaces.ts';

/**
 * Rows with the book's small arrow (#2415): under a lead, one with a bold lead and a tap, a paragraph, one with no eye and a
 * long one, then a list; leads that end in a comma, a colon and nothing; and an older pack's lead, which gets its full stop.
 */
export const SMALL: BookPlace = {
  place: {
    hoards: [{ name: 'Sea chest', text: 'Sea chest' }, { name: 'Loose brick', text: 'Loose brick' }],
    treasure: [
      { text: '40 herons', coins: { heron: 40 }, hoard: 'Sea chest' },
      { text: 'Tin whistle', hoard: 'Loose brick' },
    ],
    gm: {
      text: {
        blocks: [
          { id: 'loft', aloud: true, p: 'A net loft over the water. Something ticks behind the wall.' },
          { id: 'nets', lead: 'Nets,', text: 'heaped to the rafters and stiff with salt.' },
          { id: 'chest', sub: true, lead: 'Sea chest:', text: 'Nailed shut.', tap: { hoard: 'Sea chest' } },
          { sub: true, p: 'Loose brick behind it.', tap: { hoard: 'Loose brick' } },
          { id: 'tick', sub: true, p: 'The ticking is a deathwatch beetle.' },
          { id: 'ledger', sub: true, lead: 'The ledger of Bartholomew Underhill of the Nine Drowned Tides and the Long Sedge Causeway', text: 'Every page is wet through, and the last line says who paid 999 herons for the tide bell.' },
          { id: 'pegs', list: ['A cloak.', 'A coil of rope.'] },
          { id: 'hall', lead: 'Low hall', text: '(knee-deep in black water).', asPrinted: true },
          { id: 'window', lead: 'Window', text: 'Looks down on the jetty.' },
          { source: 'p. 15' },
        ],
      },
    },
  },
  entries: [],
};
