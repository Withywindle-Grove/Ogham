// The layout page's packs whose books leave rules open (`noDefault`; docs/specs/pick-before-start.md, tickets #2546
// and #2547): `?as=gm&leftOpen=attached|library|messy`. The two invented packs of scripts/fixtures (pick-1, pick-2).
//   attached  River's rules in the campaign, three picked away from their stored default, one with a default changed;
//             who boards first has a line break in its notes and in a choice's (#570)
//   library   River and Delta in the GM's library only, for New campaign and for adding a pack to a running campaign
//   messy     as library, River with long names, a rule of six choices and twelve rules left open
import riverFixture from '../../scripts/fixtures/pick-1-river-setting.fixture.json?raw';
import deltaFixture from '../../scripts/fixtures/pick-2-delta-zine.fixture.json?raw';
import { readPackJson } from '../modules/library/packFile.ts';
import { entryByRef } from '../modules/library/stack.ts';
import type { FakeWorld } from './fakeDb.ts';

const LONG = 'What fits in the hold of a ferry-barge when the reeds are high and the river-wardens are asleep';
/** An option's notes and a choice's, each with a line break inside (`attached`; #570). */
const BROKEN_NOTES = 'Who steps aboard.\nThe ferryman has the last word.';
const BROKEN_CHOICE = 'Each draws a reed.\nThe longest boards first.';

function addPack(world: FakeWorld, gm: string, id: string, name: string, fixture: string, messy: boolean, broken = false) {
  const read = readPackJson(fixture);
  if (!read.ok) throw new Error(read.message);
  const { meta, entries } = read.pack;
  world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: meta.version, kind: 'setting', format_version: 2, source: 'Invented for layout checks', notes: '', extra_meta: { ...meta.extra, shortName: name }, updated_at: '2026-12-29T12:00:00Z' });
  const push = (kind: string, entryId: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `${id}-${entryId}`, pack_id: id, kind, pack_entry_id: entryId, name: String(data.name), data });
  if (broken) {
    const { data } = entryByRef(entries, 'option', 'ferry-order')!;
    data.notes = BROKEN_NOTES;
    (data.choices as Record<string, unknown>[]).find((c) => c.id === 'lots')!.notes = BROKEN_CHOICE;
  }
  for (const { kind, packEntryId, data } of entries) push(kind, packEntryId, messy && packEntryId === 'hold-room' ? { ...data, name: LONG } : data);
  if (!messy) return;
  const six = Array.from({ length: 6 }, (_, i) => ({ id: `way-${i + 1}`, name: `Way ${i + 1} of reading the river when nobody aboard can swim`, notes: 'The ferryman decides.' }));
  push('option', 'river-reading', { id: 'river-reading', name: 'Reading the river', noDefault: true, default: 'way-1', choices: six });
  for (let i = 1; i <= 8; i++) push('option', `toll-${i}`, { id: `toll-${i}`, name: `Toll ${i === 8 ? 999 : i}`, noDefault: true, default: 'coin', choices: [{ id: 'coin', name: 'Coin' }, { id: 'goods', name: 'Goods' }] });
}

/** Adds the packs the page's `leftOpen` flag asks for; nothing without it. */
export function addLeftOpenRules(world: FakeWorld, gm: string, campaign: string, flag: string | null) {
  if (!flag) return;
  addPack(world, gm, 'pack-open-river', 'Open River', riverFixture, flag === 'messy', flag === 'attached');
  addPack(world, gm, 'pack-open-delta', 'Delta', deltaFixture, false);
  if (flag !== 'attached') return;
  const option_choices = { 'hold-room': 'stones', 'ferry-order': 'lots', 'lost-current': 'secret', 'reed-songs': 'on' };
  world.tables.campaign_packs.push({ id: 'campaign-pack-open-river', campaign_id: campaign, pack_id: 'pack-open-river', option_choices, overrides: {}, priority: 8 });
}
