// Arcana and Divinity for the layout checks (specs/magic-tab.md, MGT11, #2142; page 104, frames 104-E1 to E8 and Q12 to
// Q15), with &arcana=… beside &magic=1&embers=arcane|divine&magicTab=1: `frame`, the activities and the power that the
// frames draw; `messy`, long names, a word that cannot break, 0 and 999; `many`, 30 activities. A divine caster has the
// powers too, after the turning of &turning=1. Without the flag nothing is listed. Every word is invented.
import type { FakeWorld } from './fakeDb.ts';

const ARCANE = ['arcane'];
const BOTH = ['arcane', 'divine'];
const FRAME = [
  {
    id: 'mentor', name: 'Learn from a mentor', castingTypes: ARCANE, icon: 'pointy-hat', button: 'Seek counsel', source: 'p. 80',
    duration: { amount: 1, unit: 'week' }, costs: [{ amount: 'a favour' }],
    rules: { blocks: [{ p: 'A caster of a higher level may teach you one spell that they know. They ask a favour for it, and they name it first.' }, { lead: 'No mentor.', text: 'The GM says where one may be found.' }] },
  },
  {
    id: 'research', name: 'Research a spell', castingTypes: BOTH, icon: 'round-bottom-flask', button: 'Research', source: 'p. 81',
    duration: { amount: 3, unit: 'week' }, costs: [{ amount: '400 silver', per: 'level' }],
    roll: { dice: 'd20', bands: [{ range: '1-7', label: 'It fails', result: 'The silver and the weeks are lost. The caster may start again.' }, { range: '8+', label: 'A new spell', result: 'The player writes what it does. The GM sets its level.' }] },
    rules: { blocks: [{ p: 'A caster may work out a spell that no book holds, or one that they have only heard of.' }] },
  },
  {
    id: 'item', name: 'Make a magic item', castingTypes: ARCANE, icon: 'crystal-wand', button: 'Craft item', source: 'p. 82',
    duration: 'The GM sets the time and cost',
    rules: { blocks: [{ p: 'A caster may bind a spell into a thing that they have made.' }, { lead: 'Parts.', text: 'The GM names one rare part for each power of the item.' }] },
  },
  {
    id: 'rewrite', name: 'Rewrite a lost book', castingTypes: ARCANE, icon: 'spell-book', button: 'Rewrite', source: 'p. 83',
    duration: { amount: 5, unit: 'day' }, costs: [{ amount: '200 silver', per: 'level' }],
    rules: { blocks: [{ p: 'A caster may write again, from memory, the spells of a book that is lost.' }] },
  },
];
const MESSY = [
  {
    id: 'long', name: 'Copy the drowned abbot’s ledger of lantern songs by the light of one candle', castingTypes: BOTH, button: 'Copy the whole ledger by candlelight', source: 'p. 999',
    duration: { amount: 999, unit: 'week' }, costs: [{ amount: '999,999 silver', per: 'page that the abbot wrote before the water came' }],
    roll: { dice: 'd20', bands: Array.from({ length: 6 }, (_, i) => ({ range: `${i * 3 + 1}-${i * 3 + 3}`, label: 'The ink runs, and the page is as wet as the day it drowned', result: 'Start the page again, and pay for the ink again.' })) },
    rules: { blocks: [{ p: 'Every page must be copied by hand.' }, { p: 'Reedreedreedreedreedreedreedreedreedreedreedreedreedreedreedreed' }] },
  },
  { id: 'none', name: 'Reedreedreedreedreedreedreedreedreedreedreed', castingTypes: BOTH, duration: { amount: 0, unit: 'day' }, costs: [{ amount: '0 silver' }] },
];
const LISTS: Record<string, unknown[]> = {
  frame: FRAME,
  messy: MESSY,
  many: Array.from({ length: 30 }, (_, i) => ({ ...FRAME[1], id: `verse-${i}`, name: `Study reed verse ${i + 1}` })),
};

export function addArcana(world: FakeWorld, search: URLSearchParams) {
  const flag = search.get('arcana') ?? '';
  const pack = world.tables.packs.find((p) => p.id === 'pack-fen')!;
  pack.extra_meta = { ...(pack.extra_meta as Record<string, unknown> | null), $downtime: { activities: LISTS[flag] ?? [] } };
  if (search.get('embers') !== 'divine') return;
  const warden = world.tables.library_entries.find((e) => e.id === 'entry-fen-warden')!.data as { abilities?: Record<string, unknown>[] };
  const messy = flag === 'messy';
  warden.abilities = [
    ...(warden.abilities ?? []),
    {
      name: messy ? 'Hold the steady flame of the last lantern against everything the fog brings' : 'Steady flame', icon: 'candle-flame', source: 'p. 18',
      blurb: messy ? 'while the lamp burns, and for as long after as the warden can still smell the smoke' : 'while the lamp burns', uses: { count: messy ? 999 : 1, per: 'day' },
      note: 'Once a day you may hold up a lit lamp and speak the oath. Until the lamp goes out, no creature of the mist may cross into its light of its own will.',
    },
  ];
}
