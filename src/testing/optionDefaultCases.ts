// One table of cases for an optional rule's choice with its default (tickets #471, #486 and #529; cs-36), shared by the
// readers' tests so they cannot drift: the app and the database, for weather that names the option itself, for a rules
// set the option switches on and for the load tiers (supabase/tests/weather-default-471.test.ts); the app's load tiers
// alone (src/app/optionDefaultLoad.test.ts); and the fake database's Down mark (src/testing/fakeDb.purses.test.ts). In
// each, "lamp-oil" has the choices on and off, and was "lantern-oil" before.

/** One of the campaign's packs: its own "lamp-oil" (absent: it has none), and the choices stored on its link. */
export interface OptionDefaultPack {
  option?: { default?: unknown; extends?: unknown };
  choices?: Record<string, string>;
}

/** One case: the packs, the entry ids of their options in this order; the first has the rules set unless `rulesIn` says. */
export interface OptionDefaultCase {
  name: string;
  packs: OptionDefaultPack[];
  rulesIn?: number;
  on: boolean;
}

export const OPTION_DEFAULT_CASES: OptionDefaultCase[] = [
  { name: 'nothing stored, on by default: on', packs: [{ option: { default: 'on' } }], on: true },
  { name: 'nothing stored, off by default: off', packs: [{ option: { default: 'off' } }], on: false },
  { name: 'a stored choice wins over the default, off', packs: [{ option: { default: 'on' }, choices: { 'lamp-oil': 'off' } }], on: false },
  { name: 'a stored choice wins over the default, on', packs: [{ option: { default: 'off' }, choices: { 'lamp-oil': 'on' } }], on: true },
  { name: 'a choice stored under an old id wins over the default too', packs: [{ option: { default: 'on' }, choices: { 'lantern-oil': 'off' } }], on: false },
  { name: 'an option with no default stays off, with "on" as its first choice', packs: [{ option: {} }], on: false },
  { name: 'an option that extends another has no choice of its own', packs: [{ option: { default: 'on', extends: 'reed-oil' } }], on: false },
  // Written loosely: `extends` counts only as a text with something in it, and a default is read as written.
  { name: 'an `extends` of spaces extends nothing', packs: [{ option: { default: 'on', extends: '  ' } }], on: true },
  { name: 'an `extends` of a tab and a line end extends nothing', packs: [{ option: { default: 'on', extends: '\t\r\n' } }], on: true },
  { name: 'an `extends` that is a number extends nothing', packs: [{ option: { default: 'on', extends: 7 } }], on: true },
  { name: 'a padded default is no choice', packs: [{ option: { default: ' on ' } }], on: false },
  // Two packs: the option read is the first by entry id, whichever pack has the rules set.
  { name: 'two packs, same option id: the first by entry id counts, on', packs: [{ option: { default: 'on' } }, { option: { default: 'off' } }], rulesIn: 1, on: true },
  { name: 'two packs, same option id: the first by entry id counts, off', packs: [{ option: { default: 'off' } }, { option: { default: 'on' } }], rulesIn: 1, on: false },
  { name: 'two packs, same option id: the first extends another, so neither default counts', packs: [{ option: { default: 'on', extends: 'reed-oil' } }, { option: { default: 'on' } }], rulesIn: 1, on: false },
  { name: "another pack's option: its default counts", packs: [{}, { option: { default: 'on' } }], on: true },
  { name: "another pack's option: the choice stored there wins over its default, off", packs: [{}, { option: { default: 'on' }, choices: { 'lamp-oil': 'off' } }], on: false },
  { name: "another pack's option: the choice stored there wins over its default, on", packs: [{}, { option: { default: 'off' }, choices: { 'lamp-oil': 'on' } }], on: true },
  { name: "another pack's option: a choice stored there under an old id wins over its default too", packs: [{}, { option: { default: 'off' }, choices: { 'lantern-oil': 'on' } }], on: true },
];
