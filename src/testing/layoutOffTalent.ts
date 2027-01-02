// Page 129 (#2817): a talent that an optional rule switches off, on the app's own pages. `&page129=1` with creation's
// world: the stone kin pick a fen knack, and Blade oath is off while the rule "Weapon skills" is on; `&page129=none`: the
// list has nothing else. `&page129=draft` or `waiting`: Jo's Tam has it, not sent yet or waiting for the GM. With
// `&levelUp=previewtwice`: Wren's list holds it; `&page129=mine`: Wren has it. Invented names only.
import type { FakeWorld } from './fakeDb.ts';

const OATH = {
  id: 'blade-oath',
  name: 'Blade oath',
  blurb: 'Swear to one kind of blade, and fight better with it.',
  notes: 'Name one kind of blade when you take the oath. You hit more often with it, and no oath covers a borrowed one.',
  option: 'oath-drills=off',
};

const flag = () => new URLSearchParams(window.location.search).get('page129');

type Entry = FakeWorld['tables']['library_entries'][number];

/** The list with Blade oath first, and the rule that switches it off, in the list's own pack. */
function addOath(world: FakeWorld, list: Entry, data: Record<string, unknown>): void {
  list.data = { ...data, entries: [OATH, ...(data.entries as Record<string, unknown>[])] };
  const rule = { id: 'oath-drills', name: 'Weapon skills', default: 'on', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] };
  world.tables.library_entries.push({ id: `entry-${String(list.pack_id)}-option-oath-drills`, pack_id: list.pack_id, kind: 'option', pack_entry_id: rule.id, name: rule.name, data: rule });
}

/** Creation: the stone kin's list is the fen knacks; and Tam, a stone kin Reed Witch who picked Blade oath before the rule was on. */
export function offKnackAtCreation(world: FakeWorld, list: Entry, campaign: string, owner: string): void {
  if (!flag()) return;
  if (flag() === 'draft' || flag() === 'waiting') {
    const tam = world.addCharacter(campaign, 'Tam', { ownerId: owner, approval: flag() === 'draft' ? 'draft' : 'pending' });
    const scores = Object.fromEntries(['MUS', 'NIM', 'GRT', 'WIT', 'LORE', 'CHARM'].map((key) => [key, 13]));
    Object.assign(world.tables.actors.find((a) => a.id === tam)!, {
      level: 1, classes: [{ classRef: 'reed-witch', level: 1, xp: 0 }], race_ref: 'stone-kin', hp_max: 3, hp_current: 3, fields: { ...scores, alignment: 'Reed', background: 'Blade oath' },
      creation: { method: 'kindred-first', rolled: scores, scores, gearDone: true, patron: { id: 'the-drowned-lamp', name: 'The Drowned Lamp' }, toFinish: ['spells', 'languages', 'weaponSkills'] },
    });
  }
  list.name = 'Fen knack';
  addOath(world, list, {
    ...(list.data as Record<string, unknown>),
    name: 'Fen knack',
    notes: 'Pick one knack.',
    die: undefined,
    entries: flag() === 'none' ? [] : [
      { id: 'reed-step', name: 'Reed-step', blurb: 'Walk the soft fen at full speed.', notes: 'The fen floor holds you as a road does.' },
      { id: 'eel-grip', name: 'Eel grip', blurb: 'Hold what slips.', notes: 'What you hold does not slip from your hand, wet or not.' },
      { id: 'mist-eye', name: 'Mist eye', blurb: 'See through fen mist.', notes: 'Mist does not shorten your sight.' },
    ],
  });
}

/** Level up: after `takeKnacks` (layoutLevelRolls.ts). */
export function offKnackAtLevelUp(world: FakeWorld, character: string): void {
  if (!flag()) return;
  const list = world.tables.library_entries.find((e) => e.pack_entry_id === 'fen-knack')!;
  addOath(world, list, list.data as Record<string, unknown>);
  const wren = world.tables.actors.find((a) => a.id === character)!;
  if (flag() === 'mine') wren.fields = { ...(wren.fields as Record<string, unknown>), knacks: 'blade-oath; bane (toads)' };
}
