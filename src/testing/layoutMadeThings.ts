// The setting's modifiers and qualities for the custom item's form on the layout page (PKT13; #2229; page 100, 100-P33 to
// P36), in the River rules:
//   &made=1      two modifiers (Iron, Silvered) and four qualities (100-P36's);
//   &made=many   ten more of each, one with a long name and long words.
// Invented names and words.
import type { FakeWorld } from './fakeDb.ts';

const LONG = 'Quenched in the drowned market at the edge of the long fen';
const LONG_WORDS = 'The smiths of the ferry guild quench it three times: in sea water, in marsh water and in eel oil. It smells of eels, and it hums when the tide turns.';
const MORE = ['Bent', 'Bog oak', 'Bone', 'Cold iron', 'Damp', 'Green glass', 'Hollow', 'Rusted', 'Tarred'];

export function addMadeThings(world: FakeWorld, flag: string): void {
  if (flag !== '1' && flag !== 'many') return;
  const more = flag === 'many' ? [...MORE.map((name) => ({ name, text: `${name} all through.` })), { name: LONG, text: LONG_WORDS }] : [];
  const rules = world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>;
  rules.itemQualities = [
    { name: 'Floats', text: 'It does not sink in still water.' },
    { name: 'Melee', text: 'For a fight within arm’s length.' },
    { name: 'Pole', text: 'You can test the depth of the water with it, or push off a punt.' },
    { name: 'Rings', text: 'It hums when iron comes near.' },
    ...more,
  ];
  const modifiers = [{ name: 'Iron', text: 'It rusts in the wet.' }, { name: 'Silvered', text: 'Marsh ghosts feel it.' }, ...more];
  for (const [n, { name, text }] of modifiers.entries()) {
    const id = `made-${n}`;
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-river', kind: 'condition', pack_entry_id: id, name, data: { id, name, appliesTo: 'item', notes: text } });
  }
}
