// One table of cases for a campaign's rule choice read through a renamed option (tickets #470 and #482; cs-36), shared by
// the readers' tests so they cannot drift: the app's choicesReadThrough (src/modules/library/renamedChoices.test.ts), the
// database's rules sets and load tiers (supabase/tests/rules-rename-470.test.ts) and the fake database's Down mark
// (src/testing/fakeDb.purses.test.ts). In each, the pack's option "lamp-oil" lists `replaces`, beside the `others`.

/** One case: the old ids lamp-oil lists, the pack's other options, the stored choices, and lamp-oil's choice as read. */
export interface RenamedChoiceCase {
  name: string;
  replaces: unknown;
  others?: { id: string; replaces?: unknown }[];
  choices: Record<string, string>;
  reads: 'on' | 'off' | undefined;
}

export const RENAMED_CHOICE_CASES: RenamedChoiceCase[] = [
  { name: 'a choice under an old id counts', replaces: ['lantern-oil'], choices: { 'lantern-oil': 'on' }, reads: 'on' },
  { name: 'a choice under an old id counts as it was made', replaces: ['lantern-oil'], choices: { 'lantern-oil': 'off' }, reads: 'off' },
  { name: "the option's own id wins, on", replaces: ['lantern-oil'], choices: { 'lamp-oil': 'on', 'lantern-oil': 'off' }, reads: 'on' },
  { name: "the option's own id wins, off", replaces: ['lantern-oil'], choices: { 'lamp-oil': 'off', 'lantern-oil': 'on' }, reads: 'off' },
  { name: 'of two old ids the first listed wins, on', replaces: ['lantern-oil', 'rush-oil'], choices: { 'lantern-oil': 'on', 'rush-oil': 'off' }, reads: 'on' },
  { name: 'of two old ids the first listed wins, off', replaces: ['lantern-oil', 'rush-oil'], choices: { 'lantern-oil': 'off', 'rush-oil': 'on' }, reads: 'off' },
  { name: 'an old id still in the pack is no rename', replaces: ['lantern-oil'], others: [{ id: 'lantern-oil' }], choices: { 'lantern-oil': 'on' }, reads: undefined },
  { name: 'an old id two options claim is no rename', replaces: ['lantern-oil'], others: [{ id: 'candle-oil', replaces: ['lantern-oil'] }], choices: { 'lantern-oil': 'on' }, reads: undefined },
  // Old ids are trimmed before anything is asked of them.
  { name: 'a padded old id counts', replaces: ['lantern-oil '], choices: { 'lantern-oil': 'on' }, reads: 'on' },
  { name: 'an old id padded with a tab, a line end and a no-break space counts', replaces: ['\tlantern-oil\u00a0\n'], choices: { 'lantern-oil': 'on' }, reads: 'on' },
  { name: 'a padded old id still in the pack is no rename', replaces: ['lantern-oil '], others: [{ id: 'lantern-oil' }], choices: { 'lantern-oil': 'on' }, reads: undefined },
  { name: "another option's padded claim refuses the rename", replaces: ['lantern-oil'], others: [{ id: 'candle-oil', replaces: [' lantern-oil'] }], choices: { 'lantern-oil': 'on' }, reads: undefined },
  // Only a text that is a valid id is an old id.
  { name: 'a number is no old id', replaces: [7], choices: { '7': 'on' }, reads: undefined },
  { name: "another option's number claims nothing", replaces: ['7'], others: [{ id: 'candle-oil', replaces: [7] }], choices: { '7': 'on' }, reads: 'on' },
  { name: 'an id with capitals is no old id', replaces: ['Lantern-Oil'], choices: { 'Lantern-Oil': 'on' }, reads: undefined },
  { name: 'a plain text in place of the list claims nothing', replaces: ['lantern-oil'], others: [{ id: 'candle-oil', replaces: 'lantern-oil' }], choices: { 'lantern-oil': 'on' }, reads: 'on' },
  { name: 'a name every object inherits is an id like any other', replaces: ['constructor'], choices: { constructor: 'on' } as unknown as Record<string, string>, reads: 'on' },
];
