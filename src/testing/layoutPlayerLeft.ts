// What stands at the left of the new Player tab, on the layout page and in its tests (#1835; page 99, 99-P2), put on the
// P1-like character who casts (`?new=player&p1=spells&left=…`):
//   &left=ten   the ten pinned things 99-P2 draws: three spells, two abilities, five items; the spear in hand
//   &left=uses  abilities with 0, 5, 6 and 28 uses left; in hand the spear (hidden from At hand) and a torch held as a
//               weapon, with a shield worn; an ability by itself with no pin; a thing hidden and pinned, with no act; the
//               turning of the undead and a carried item's power, both pinned
//   &left=long  long names on every kind, 999 of a thing
// Every name is invented (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';

export const LEFT_FLAGS = ['ten', 'uses', 'long'] as const;
export type LeftFlag = (typeof LEFT_FLAGS)[number];
export const isLeftFlag = (flag: string | null): flag is LeftFlag => LEFT_FLAGS.some((f) => f === flag);

export const LONG_POWER = 'Song that calls the drowned bell-ringers of the Seven Cairns home before the tide';
export const TURNING = 'Send back the restless';
export const ITEM_POWER = 'Heron bell: Call the tide';
export const LONG_THING = 'Stoppered flask of the elder weir-keeper’s bitter black moss draught';

const ability = (name: string, count: number) => ({ name, note: 'Hold the lantern high and speak the name.', uses: { count, per: 'day' } });
const trait = (key: string) => ({ kind: 'trait', key });
const spell = (key: string) => ({ kind: 'spell', key });
const torch = { category: 'light', item_data: { lightTypeId: 'reed-torch', slot: 'hand', weapon: { damage: '1d4' } } };
const wand = { category: 'wand', item_data: { charges: { initial: '2d4' } } };

export function addLeft(world: FakeWorld, character: string, flag: LeftFlag): void {
  const actor = world.tables.actors.find((a) => a.id === character)!;
  const warden = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-fen-class-lantern-warden')!;
  const play = world.tables.character_play.find((p) => p.actor_id === character)!;
  const like = world.tables.inventory_lines.find((l) => l.id === 'line-p1-knife')!;
  const abilities = (...more: ReturnType<typeof ability>[]) => {
    const data = warden.data as { abilities?: unknown[] };
    data.abilities = [...(data.abilities ?? []), ...more];
  };
  const line = (id: string, name: string, extra: Record<string, unknown>) =>
    world.tables.inventory_lines.push({
      ...like, id: `line-left-${id}`, name, category: 'gear', weight_coin: 1, qty: 1, stack: 1, pinned: true, at_hand_hidden: false, equipped: false,
      item_data: {}, source_pack_id: null, source_entry_id: null, charges_left: null, campaign_id: actor.campaign_id, ...extra,
    });

  if (flag === 'ten') {
    abilities(ability('Heron thoughts', 8));
    play.pins = [spell('marsh-light'), spell('hush'), spell('reed-whisper'), trait('Steady flame'), trait('Heron thoughts')];
    play.uses_spent = { 'Heron thoughts': 2 };
    line('wand', 'Wand of reeds', { ...wand, charges_left: 3 });
    line('draught', 'Moss draught', { category: 'draught', qty: 2, stack: 5 });
    line('torch', 'Reed torch', torch);
    line('oil', 'Heron oil', { category: 'oil', qty: 1, stack: 5, source_pack_id: 'pack-p1-lantern' });
  }
  if (flag === 'uses') {
    abilities(ability('Beacon call', 5), ability('Eel grip', 5), ability('Fen whisper', 6), ability('Tide count', 28), ability('Unpinned hum', 3));
    (warden.data as { abilities: unknown[] }).abilities.push({ name: TURNING, note: 'Hold up the lantern and roll; your GM says what turns.', fromLevel: 1, icon: 'shambling-zombie', uses: { count: 2, per: 'day' }, turningTableId: 'fen-sending', turning: { outcomes: ['sent back', 'unmade'] } });
    world.tables.library_entries.push({
      id: 'entry-left-sending', pack_id: 'pack-p1-fen', kind: 'table', pack_entry_id: 'fen-sending', name: 'Sending back the restless',
      data: { id: 'fen-sending', name: 'Sending back the restless', gmOnly: false, kind: 'matrix', description: 'Roll d20 and reach the number.', columns: ['1 HD', '2 HD', '3 HD'], rows: [{ level: '1-2', results: ['7', '10', '13'] }, { level: '3+', results: ['S', '5', '9'] }] },
    });
    line('bell', 'Heron bell', { pinned: false, item_data: { abilities: [ability('Call the tide', 2)] } });
    play.pins = ['Beacon call', 'Eel grip', 'Fen whisper', 'Tide count', TURNING, ITEM_POWER].map(trait);
    play.uses_spent = { 'Beacon call': 5 };
    Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-p1-spear')!, { at_hand_hidden: true });
    like.pinned = false;
    line('held', 'Reed torch', { ...torch, equipped: true, pinned: false });
    line('shield', 'Reed shield', { category: 'armour', equipped: true, pinned: false, item_data: { slot: 'shield', armour: { acBonus: 1 } } });
    line('charm', 'Heron charm', { at_hand_hidden: true });
  }
  if (flag === 'long') {
    abilities(ability(LONG_POWER, 999));
    play.pins = [spell('lady-lanterns'), trait(LONG_POWER)];
    Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-p1-spear')!, { name: 'Hooked eel-spear of the Seven Drowned Cairns, twice reforged in barrow-bronze' });
    line('draught', LONG_THING, { category: 'draught', qty: 999, stack: 999 });
    line('wand', 'Wand of the seven reeds that never bend in any wind', { ...wand, charges_left: 999 });
  }
}
