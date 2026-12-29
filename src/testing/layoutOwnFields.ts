// A campaign's own character fields for the layout page (&ownFields=1|long; #2399, #2483): one of each kind, two under
// "Body". `long`: the Yes/No and the number have long names, and a second number is there that is long when it is saved.
// Invented names only.
import type { FakeWorld } from './fakeDb.ts';

export type OwnFieldsFlag = '1' | 'long';
export const isOwnFieldsFlag = (flag: string | null): flag is OwnFieldsFlag => flag === '1' || flag === 'long';

export function addOwnFields(world: FakeWorld, { campaign, flag }: { campaign: string; flag: OwnFieldsFlag }): void {
  const long = flag === 'long';
  const rows: [key: string, label: string, type: string, group: string, choices: string[]][] = [
    ['oath', 'The oath sworn on the causeway at the first lantern of the long fen winter', 'text', 'Who they are', []],
    ['lamp', long ? 'Carries a lamp for the drowned bells of the Lower Causeway' : 'Carries a lamp', 'checkbox', 'Who they are', []],
    ['kin', long ? 'Kin still living beyond the Saltwick breakwater' : 'Kin still living', 'number', 'Who they are', []],
    ...(long ? [['born', 'Year of birth', 'number', 'Who they are', []] as [string, string, string, string, string[]]] : []),
    ['hand', 'Hand', 'list', 'Body', ['Left', 'Right']],
    ['marks', 'Marks and scars', 'longtext', 'Body', []],
  ];
  for (const [at, [key, label, type, group, choices]] of rows.entries())
    world.tables.field_definitions.push({ id: `field-full-${key}`, campaign_id: campaign, applies_to: 'pc', key, label, type, choices, field_group: group, sort_order: 90 + at, show_on_card: false, hidden: false, fill: null, required: false, from_list: null, created_at: '2026-11-24T12:00:00Z' });
}

/** What the character has written in them: the lamp on, three kin, and a year of four digits. */
export function fillOwnFields(world: FakeWorld, character: string): void {
  const actor = world.tables.actors.find((a) => a.id === character)!;
  actor.fields = { ...(actor.fields as Record<string, unknown>), lamp: true, kin: 3, born: 1207 };
}
