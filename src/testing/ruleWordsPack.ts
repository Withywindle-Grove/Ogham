// An invented pack's optional rules and the book's words that carry their marks (#2493), for the reader's tests, the
// screens' tests and the layout check. Invented content only.
const ON_OFF = [
  { id: 'off', name: 'Off' },
  { id: 'on', name: 'On' },
];

/** Three on/off rules, one of them with no words marked for it, and one with four choices. */
export const TIDE_OPTIONS = [
  {
    id: 'tides',
    name: 'Tides',
    source: 'p. 40',
    notes: 'The short line on the tides.',
    choices: [
      { id: 'off', name: 'Off', notes: 'The water keeps to its bed.' },
      { id: 'on', name: 'On', notes: 'The water comes in twice a day.' },
    ],
  },
  { id: 'fog', name: 'Fog', source: 'p. 44', notes: 'The short line on the fog.', choices: ON_OFF },
  { id: 'eel-luck', name: 'Eel luck', source: 'p. 50', notes: 'The short line on the eels.', choices: ON_OFF },
  {
    id: 'night-watch',
    name: 'Night watch',
    source: 'p. 52',
    notes: 'The short line on the watch.',
    default: 'two',
    choices: [
      { id: 'none', name: 'None' },
      { id: 'two', name: 'Two watches' },
      { id: 'three', name: 'Three watches' },
      { id: 'lot', name: 'By lot' },
    ],
  },
];

const NIGHTS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];

/** Two panels: one a player may read, and one that is the GM's alone. */
export const TIDE_PANELS = [
  {
    id: 'fen-water',
    title: 'The water',
    entries: [
      {
        heading: 'Tides',
        optionalRule: 'tides',
        source: 'p. 40',
        text: { blocks: [{ p: 'The sea comes up the fen [[mark:b|twice a day]], and nobody may stop it.' }, { list: ['A raft rises with it.', 'A [[mark:i|lantern]] does not.'] }] },
      },
      { heading: 'Mud', source: 'p. 40', text: 'Mud is mud.' },
      { heading: 'High Water in Fog', optionalRule: ['tides', 'fog'], source: 'p. 41', text: 'When both come at once, the causeway is lost until noon.' },
    ],
  },
  {
    id: 'fen-secrets',
    title: 'For the GM',
    gmOnly: true,
    entries: [
      { heading: 'Who Calls the Tide', optionalRule: 'tides=on', source: 'p. 42', text: 'The heron under the mill calls it.' },
      {
        heading: 'The Watch',
        optionalRule: 'night-watch',
        source: 'p. 52',
        tableId: 'watch-table',
        text: {
          blocks: NIGHTS.map((night) => ({
            p: `On the ${night} night the ferrymen count the lanterns along the causeway, and each one that is out costs the company a coin and an hour of the morning.`,
          })),
        },
      },
    ],
  },
];

/** The table that the long rule's words name. */
export const WATCH_TABLE = {
  id: 'watch-table',
  name: 'Who Wakes',
  die: 'd4',
  rows: [
    { min: 1, max: 2, result: 'The youngest of the company' },
    { min: 3, max: 4, result: 'The one who sang last' },
  ],
};
