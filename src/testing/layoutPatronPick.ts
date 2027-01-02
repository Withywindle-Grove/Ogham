// A character in play with a circle still to pick (#2681; page 123), for the layout checks, with &circle=… beside
// &magic=1&magicTab=1&embers=divine&patronKind=circle: `1`, Wren, who is Neutral, and five circles, one of them for
// Chaotic followers only; `long`, circles, garb and swapped spells with long names; `worn`, as `1`, and the garb is put on
// just before an Undo is sent. Every word is invented.
import type { FakeWorld } from './fakeDb.ts';

export function addPatronPick(world: FakeWorld, flag: string, wren: Record<string, unknown>) {
  const long = flag === 'long';
  const add = (kind: string, id: string, name: string, data: Record<string, unknown> = {}) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  const circle = (id: string, name: string, blurb: string, alignments: string[], rest: Record<string, unknown> = {}) =>
    add('patron', id, name, { kind: 'circle', blurb, followers: { classes: ['lantern-warden'], alignments }, ...rest });
  world.tables.library_entries = world.tables.library_entries.filter((e) => e.id !== 'entry-lantern-saint');
  circle('ombrey', long ? 'Circle of the Moth-keepers who walk the drowned abbey road at dusk' : 'Circle Ombrey', 'Moth-keepers who walk at dusk and put out no flame.', ['Lawful', 'Neutral'], {
    title: 'The Dusk Walkers',
    holyGarb: [
      { atSpellLevel: 0, text: 'A dusk-grey hood', itemIds: ['dusk-hood'] },
      { atSpellLevel: 1, text: 'A lamp of pierced horn', itemIds: ['pierced-lamp'] },
      { atSpellLevel: 6, text: 'A cloak of moth wings', itemIds: ['moth-cloak'] },
    ],
    spells: { swap: [{ level: 1, replaces: 'mire-grip', with: 'damp-wick' }, ...(long ? [{ level: 2, replaces: 'glimmer', with: 'long-lantern' }] : [])] },
    marks: [{ atSpellLevel: 1, text: 'Moths rest on the sleeves.' }],
  });
  circle('hesker', 'Circle Hesker', 'Salt-gatherers who mark each tide line with white stones.', ['Neutral']);
  circle('tallis', 'Circle Tallis', 'Chalk-cutters who draw the white hare anew each spring.', ['Lawful', 'Neutral', 'Chaotic']);
  circle('pellow', 'Circle Pellow', 'Kite-flyers who read the year in the upper wind.', ['Neutral', 'Chaotic']);
  circle('wrenlow', long ? 'Reedreedreedreedreedreedreedreedreedreedreedreed' : 'Circle Wrenlow', 'Bee-wives who tell the hives each birth and each death.', ['Chaotic']);
  add('item', 'dusk-hood', long ? 'Hood of dusk-grey wool from the lower fen with a hem of moth wings' : 'Dusk hood');
  add('item', 'pierced-lamp', 'Pierced lamp');
  add('item', 'moth-cloak', 'Moth cloak');
  const campaign = wren.campaign_id as string;
  world.tables.field_definitions.push({
    id: 'field-circle-alignment', campaign_id: campaign, applies_to: 'pc', key: 'alignment', label: 'Alignment', type: 'list', choices: ['Lawful', 'Neutral', 'Chaotic'], field_group: '', sort_order: 90, show_on_card: false, hidden: false, fill: null, required: false,
    from_list: null, created_at: '2026-12-30T12:00:00Z',
  });
  (world.tables.character_alignments ??= []).push({ actor_id: wren.id, campaign_id: campaign, alignment: 'Neutral' });
  wren.creation = {};
  const play = world.tables.character_play.find((r) => r.actor_id === wren.id)!;
  Object.assign(play, { prepared: [{ spell: 'mire-grip', level: 1 }, { spell: 'reed-whisper', level: 1 }, { spell: 'long-lantern', level: 2 }], spells_cast: {}, rested_once: true });
  if (flag !== 'worn') return;
  const db = world.db as unknown as { rpc: (name: string, ...rest: unknown[]) => unknown };
  const send = db.rpc.bind(db);
  db.rpc = (name, ...rest) => {
    if (name === 'undo_pick_patron') for (const line of world.tables.inventory_lines.filter((l) => l.actor_id === wren.id)) Object.assign(line, { equipped: true, version: 2 });
    return send(name, ...rest);
  };
}
