// The ways players are sent, and what the campaign has switched off (#2086; 07 "Supplements: parts, groups and pick
// lists"): the rule of the GM's Move on (`waysInPlay`), in the database. Every name is invented ("The Gull Tower").
import { expect } from 'vitest';
import { attachPack, setPackOptions } from '../../modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { inTheHall, placeOf, PLACES_WITH_LOOKS, sent, towerPack, type Entry, type Tower } from './gullTower.ts';
import type { Scenario, ScenarioContext } from './scenario.ts';

const mirrors = { rule: 'private.entry_in_play and public.campaign_ways_on in supabase/migrations/20261226020725_ways_2086_switched_off.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' };

/** A way from the hall, to the store when no other end is said. */
const way = (id: string, extra: Partial<Entry> = {}): Entry => ({ id, from: 'gt-hall', to: 'gt-store', type: 'path', travel: { value: 1, unit: 'turn' }, ...extra });
const onOff = (id: string, extra: Partial<Entry> = {}): Entry => ({ id, name: id, default: 'off', choices: [{ id: 'off', name: 'No' }, { id: 'on', name: 'Yes' }], ...extra });
const PARTS = [{ id: 'cellars', name: 'The Drowned Cellars', kind: 'adventure' }, { id: 'advice', name: 'Advice', kind: 'rules' }];
const LAMPS = onOff('lamps');

/** The cellars, an adventure part: a cistern and a crypt; the store and the moor are the tower's own. */
const PLACES: Entry[] = [
  ...PLACES_WITH_LOOKS.map((p) => (p.id === 'gt-cistern' ? { ...p, part: 'cellars' } : p)),
  { id: 'gt-crypt', name: 'Crypt', type: 'room', parentId: 'gt-ground', key: '4', part: 'cellars' },
  { id: 'gt-loft', name: 'Loft', type: 'room', parentId: 'gt-ground', key: '5', option: 'lamps' },
];
const WAYS: Entry[] = [
  way('gt-path'),
  way('gt-stair', { to: 'gt-cistern' }),
  way('gt-shaft', { to: 'gt-crypt' }),
  way('gt-ladder', { to: 'gt-loft' }),
  way('gt-drain', { part: 'cellars' }),
  way('gt-rope', { to: 'gt-cistern', option: 'lamps' }),
];
const more = { parts: PARTS, options: [LAMPS] };

/** The GM's choices for the tower's pack (or another), all of them. */
async function choose(ctx: ScenarioContext, t: Tower, optionChoices: Record<string, string>, packId = t.packId) {
  const [link] = await ctx.stored('campaign_packs', { campaign_id: t.campaign.id, pack_id: packId });
  await ctx.as('gm', setPackOptions, { campaignId: t.campaign.id, campaignPackId: String(link!.id), optionChoices });
}

/** A second pack of the GM's, with one option. */
async function fenPack(ctx: ScenarioContext, option: Entry): Promise<string> {
  const fen = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'fen-rules', name: 'Fen rules', version: '1.0.0', kind: 'adventure' }, options: [option] }));
  if (!fen.ok) throw new Error(fen.message);
  return ctx.as('gm', importPack, { pack: fen.pack });
}

/** Ways to the store, each on by one reading of the options; the names say which. */
const OPTIONS = [
  LAMPS,
  { id: 'tide', name: 'Tide', default: 'low', choices: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] },
  { id: 'spring-tide', name: 'Spring tide', extends: 'tide', choices: [{ id: 'spring', name: 'Spring' }] },
  onOff('nets', { part: 'cellars' }),
  onOff('hooks', { requires: { tide: ['high', 'spring'] } }),
  onOff('floats', { replaces: ['old-floats'] }),
  onOff('bells', { default: 'on' }),
  // Two that need each other, and a third that needs one of them.
  onOff('sluice', { requires: { weir: 'on' } }),
  onOff('weir', { requires: { sluice: 'on' } }),
  onOff('mill', { requires: { sluice: 'on' } }),
];
const READINGS: Entry[] = [
  way('by-nothing'),
  way('by-rules-part', { part: 'advice' }),
  way('by-lost-part', { part: 'no-such-part' }),
  way('by-lamps', { option: 'lamps' }),
  way('by-lamps-older', { onlyWithOption: 'lamps:on' }),
  way('by-lamps-kept', { option: 'lamps', gmOnly: ['option'] }),
  way('by-lamps-off', { option: 'lamps=off' }),
  way('by-list', { option: ['lamps', 'tide=high'] }),
  way('by-tide', { option: 'tide=high' }),
  way('by-spring', { option: 'tide=spring' }),
  way('by-nets', { option: 'nets' }),
  way('by-hooks', { option: 'hooks' }),
  way('by-floats', { option: 'floats' }),
  way('by-bells', { option: 'bells' }),
  way('by-no-option', { option: 'no-such-option' }),
  way('by-fen', { option: 'fen-rules:drains=on' }),
  way('by-lost-pack', { option: 'no-such-pack:drains=on' }),
  way('by-mill', { option: 'mill' }),
  way('by-patch'),
  way('by-patch-old', { replaces: ['by-patch-before'] }),
  way('by-patch-kind', { category: 'wet' }),
  way('by-patch-turned', { byOption: { 'tide=high': { category: 'wet' } } }),
  way('by-patch-place', { to: 'gt-cellar' }),
  // It had the id of a way that is still there: a patch by that id is not about this one.
  way('by-no-patch', { replaces: ['by-patch'] }),
  way('by-patch-off-part'),
];
const takesOut = (id: string, match: Record<string, unknown>, extra: Partial<Entry> = {}): Entry => ({ id, byOption: 'tide=high', match, option: null, ...extra });
const PATCHES = [
  takesOut('high-water', { kind: 'route', ids: ['by-patch', 'by-patch-before'] }, { byOption: 'tide=high,=' }),
  takesOut('wet-ways', { kind: 'route', category: 'wet' }),
  takesOut('full-cellar', { kind: 'location', ids: ['gt-cellar'] }),
  takesOut('cellar-water', { kind: 'route', ids: ['by-patch-off-part'] }, { part: 'cellars' }),
  // Neither is ever on: one names no choice, the other no option.
  takesOut('no-choice', { kind: 'route', ids: ['by-nothing'] }, { byOption: 'bells' }),
  takesOut('no-option', { kind: 'route', ids: ['by-nothing'] }, { byOption: '=high' }),
];
const ALWAYS = ['by-nothing', 'by-rules-part', 'by-lost-part', 'by-no-patch'];

export const scenarios: Scenario[] = [
  {
    says: 'players are sent no way that is switched off, nor one to a place that is, and each comes with its own switch',
    mirrors,
    async run(ctx) {
      const t = await inTheHall(ctx, WAYS, { places: PLACES, more });
      expect(await sent(ctx, t), `nothing on (${ctx.side})`).toEqual(['gt-path']);
      await choose(ctx, t, { lamps: 'on' });
      expect(await sent(ctx, t), `the lamps (${ctx.side})`).toEqual(['gt-ladder', 'gt-path']);
      await choose(ctx, t, { '$part:cellars': 'on' });
      expect(await sent(ctx, t), `the cellars (${ctx.side})`).toEqual(['gt-drain', 'gt-path', 'gt-shaft', 'gt-stair']);
      await choose(ctx, t, { '$part:cellars': 'on', lamps: 'on' });
      expect(await sent(ctx, t), `both (${ctx.side})`).toEqual(WAYS.map((w) => w.id).sort());
      await choose(ctx, t, { '$part:cellars': 'off', lamps: 'off' });
      expect(await sent(ctx, t), `off again (${ctx.side})`).toEqual(['gt-path']);
    },
  },
  {
    says: 'a way to a place the campaign has already stays when its part is switched off, but not one whose own option is off',
    mirrors,
    async run(ctx) {
      const t = await inTheHall(ctx, WAYS, { places: PLACES, more });
      await choose(ctx, t, { '$part:cellars': 'on', lamps: 'on' });
      for (const id of ['gt-cistern', 'gt-store']) await placeOf(ctx, t, id);
      await choose(ctx, t, {});
      // The cistern by its stair, the store by its drain; never the crypt, which nobody has seen, nor the rope, off itself.
      expect(await sent(ctx, t), ctx.side).toEqual(['gt-drain', 'gt-path', 'gt-stair']);
    },
  },
  {
    says: 'a party in a place that is switched off is sent all its ways',
    mirrors,
    async run(ctx) {
      const t = await inTheHall(ctx, WAYS, { places: PLACES.map((p) => (p.id === 'gt-hall' ? { ...p, option: 'tide=high' } : p)), more: { ...more, options: OPTIONS } });
      expect(await sent(ctx, t), `the hall is off (${ctx.side})`).toEqual(WAYS.map((w) => w.id).sort());
      await choose(ctx, t, { tide: 'high' });
      expect(await sent(ctx, t), `the hall is on (${ctx.side})`).toEqual(['gt-path']);
    },
  },
  {
    says: 'a way to a place that the pack’s newest version took out is not sent, unless the campaign has the place',
    mirrors,
    async run(ctx) {
      const ways = [way('gt-path'), way('gt-shaft', { to: 'gt-cistern' }), way('gt-stair', { to: 'gt-cellar' })];
      const t = await inTheHall(ctx, ways);
      await placeOf(ctx, t, 'gt-cellar');
      // Another campaign has the cistern, so the pack keeps it, marked removed; this one has never seen it.
      const other = await ctx.build.campaign({ mode: 'adventure' });
      await ctx.as('gm', attachPack, { campaignId: other.id, packId: t.packId });
      await placeOf(ctx, { ...t, campaign: other }, 'gt-cistern');
      expect(await sent(ctx, t), `before (${ctx.side})`).toEqual(['gt-path', 'gt-shaft', 'gt-stair']);
      const pack = towerPack(ways, PLACES_WITH_LOOKS.filter((p) => p.id !== 'gt-cistern' && p.id !== 'gt-cellar'), '2.0.0');
      await ctx.as('gm', updatePack, { packId: t.packId, ownerUserId: ctx.who('gm').userId, pack });
      expect(await sent(ctx, t), `after (${ctx.side})`).toEqual(['gt-path', 'gt-stair']);
    },
  },
  {
    says: 'an option is on for a way exactly as the setting rules read it: its default, a list, an old id, an add-on, a part, another pack’s, a patch',
    mirrors,
    async run(ctx) {
      const t = await inTheHall(ctx, READINGS, { more: { parts: PARTS, options: OPTIONS, patches: PATCHES } });
      const fenId = await fenPack(ctx, onOff('drains'));
      const patched = ['by-patch', 'by-patch-old', 'by-patch-kind', 'by-patch-turned', 'by-patch-place', 'by-patch-off-part'];
      const is = async (choices: Record<string, string>, more: string[], why: string) => {
        await choose(ctx, t, choices);
        expect(await sent(ctx, t), `${why} (${ctx.side})`).toEqual([...ALWAYS, ...more].sort());
      };
      await is({}, ['by-lamps-off', 'by-bells', ...patched], 'defaults');
      await ctx.as('gm', attachPack, { campaignId: t.campaign.id, packId: fenId });
      await is({ lamps: 'on' }, ['by-lamps', 'by-lamps-older', 'by-lamps-kept', 'by-list', 'by-bells', ...patched], 'the lamps');
      // High tide: the patch takes its way out, and the add-on's own choice counts. The nets' part is off, and so is its patch.
      await is({ tide: 'high', hooks: 'on', nets: 'on', bells: 'off' }, ['by-lamps-off', 'by-list', 'by-tide', 'by-hooks', 'by-patch-off-part'], 'high tide');
      await is({ tide: 'high', nets: 'on', '$part:cellars': 'on' }, ['by-lamps-off', 'by-list', 'by-tide', 'by-nets', 'by-bells'], 'high tide in the cellars');
      // Low tide: the add-on is at its default whatever is stored. A choice the option does not list reads its default.
      await is({ hooks: 'on', bells: 'cracked', 'old-floats': 'on' }, ['by-lamps-off', 'by-floats', 'by-bells', ...patched], 'an old id');
      await is({ tide: 'spring', hooks: 'on' }, ['by-lamps-off', 'by-spring', 'by-hooks', 'by-bells', ...patched], 'a choice an overlay brings');
      await is({ sluice: 'on', weir: 'on', mill: 'on' }, ['by-lamps-off', 'by-bells', 'by-mill', ...patched], 'two that need each other, both on');
      await is({ sluice: 'on', mill: 'on' }, ['by-lamps-off', 'by-bells', ...patched], 'two that need each other, one on');
      await choose(ctx, t, { drains: 'on' }, fenId);
      await is({}, ['by-lamps-off', 'by-bells', 'by-fen', ...patched], 'another pack’s option');
    },
  },
  {
    says: 'where two packs have an option of one id, players are never sent a way that the choice in one of them takes out',
    mirrors,
    async run(ctx) {
      // The fen's tide stays low. The nets need high tide, and are on by default; the GM switched them off.
      const nets = onOff('nets', { default: 'on', requires: { tide: 'high' } });
      const ways = [way('gt-path'), way('gt-ford'), way('gt-net', { option: 'nets' })];
      const t = await inTheHall(ctx, ways, { more: { options: [OPTIONS[1], nets], patches: [takesOut('high-water', { kind: 'route', ids: ['gt-ford'] })] } });
      await ctx.as('gm', attachPack, { campaignId: t.campaign.id, packId: await fenPack(ctx, OPTIONS[1]!) });
      expect(await sent(ctx, t), `low tide in both (${ctx.side})`).toEqual(['gt-ford', 'gt-net', 'gt-path']);
      await choose(ctx, t, { tide: 'high', nets: 'off' });
      expect(await sent(ctx, t), `high tide in the tower (${ctx.side})`).toEqual(['gt-path']);
    },
  },
  {
    says: 'where two packs have an option of one id, a place that only may be off does not send all its ways',
    mirrors,
    async run(ctx) {
      const places = PLACES.map((p) => (p.id === 'gt-hall' ? { ...p, option: 'tide=high' } : p));
      const t = await inTheHall(ctx, WAYS, { places, more: { ...more, options: [LAMPS, OPTIONS[1]] } });
      await ctx.as('gm', attachPack, { campaignId: t.campaign.id, packId: await fenPack(ctx, OPTIONS[1]!) });
      await choose(ctx, t, { tide: 'high' });
      expect(await sent(ctx, t), ctx.side).toEqual(['gt-path']);
    },
  },
  {
    says: 'a place that a patch may take out, but does not surely, does not send all its ways',
    mirrors,
    async run(ctx) {
      const hall = (extra: Partial<Entry>, store: Partial<Entry> = {}) => PLACES.map((p) => (p.id === 'gt-hall' ? { ...p, ...extra } : p.id === 'gt-store' ? { ...p, ...store } : p));
      const at = async (places: Entry[], match: Record<string, unknown>, why: string, expected: string[], fensToo = false) => {
        const t = await inTheHall(ctx, WAYS, { places, more: { ...more, options: [LAMPS, OPTIONS[1]], patches: [takesOut('high-water', { kind: 'location', ...match })] } });
        if (fensToo) await ctx.as('gm', attachPack, { campaignId: t.campaign.id, packId: await fenPack(ctx, OPTIONS[1]!) });
        await choose(ctx, t, { tide: 'high' });
        expect(await sent(ctx, t), `${why} (${ctx.side})`).toEqual(expected);
      };
      const all = WAYS.map((w) => w.id).sort();
      await at(hall({ category: 'wet' }), { category: 'wet' }, 'surely, by its category', all);
      await at(hall({ category: 'wet', byOption: { 'tide=high': { category: 'dry' } } }), { category: 'wet' }, 'the tide turns its category', ['gt-path']);
      await at(hall({ replaces: ['gt-both'] }, { replaces: ['gt-both'] }), { ids: ['gt-both'] }, 'the store claims the old id too', ['gt-path']);
    },
  },
  {
    says: 'an add-on whose need is itself an add-on with its need not met has the choice the GM made',
    mirrors,
    async run(ctx) {
      // The tide is stored high, but falls back to low without the lamps; so the nets have what they need, and the GM's "off" counts.
      const tide = { ...OPTIONS[1]!, requires: { lamps: 'on' } };
      const t = await inTheHall(ctx, [way('gt-path'), way('gt-net', { option: 'nets' })], { more: { options: [LAMPS, tide, onOff('nets', { default: 'on', requires: { tide: 'low' } })] } });
      await choose(ctx, t, { tide: 'high', nets: 'off' });
      expect(await sent(ctx, t), ctx.side).toEqual(['gt-path']);
    },
  },
  {
    says: 'where two packs have an option of one id, a way that names one of the packs is never sent by the default of a need not met',
    mirrors,
    async run(ctx) {
      const t = await inTheHall(ctx, [way('gt-path'), way('gt-net', { option: 'fen-rules:nets=on' })], { more: { options: [OPTIONS[1], onOff('nets')] } });
      const fenId = await fenPack(ctx, onOff('nets', { default: 'on', requires: { tide: 'high' } }));
      await ctx.as('gm', attachPack, { campaignId: t.campaign.id, packId: fenId });
      await choose(ctx, t, { nets: 'off' }, fenId);
      expect(await sent(ctx, t), ctx.side).toEqual(['gt-path']);
    },
  },
  {
    says: 'another pack’s option that extends one, kept for the GM, brings it its choice',
    mirrors,
    async run(ctx) {
      const t = await inTheHall(ctx, [way('gt-path'), way('gt-weir', { option: 'tide=ebb' })], { more: { options: [OPTIONS[1]] } });
      await choose(ctx, t, { tide: 'ebb' });
      expect(await sent(ctx, t), `no pack has the choice (${ctx.side})`).toEqual(['gt-path']);
      await ctx.as('gm', attachPack, { campaignId: t.campaign.id, packId: await fenPack(ctx, { id: 'ebb-tide', name: 'Ebb', extends: 'tide', gmOnly: ['extends'], choices: [{ id: 'ebb', name: 'Ebb' }] }) });
      expect(await sent(ctx, t), `the fen brings it (${ctx.side})`).toEqual(['gt-path', 'gt-weir']);
    },
  },
  {
    says: 'a setting’s toolkit that starts on is on until it is switched off',
    mirrors,
    async run(ctx) {
      const parts = [{ id: 'cellars', name: 'The Drowned Cellars', kind: 'toolkit', startsOn: true }];
      const t = await inTheHall(ctx, [way('gt-path'), way('gt-drain', { part: 'cellars' })], { more: { meta: { id: 'gull-tower', name: 'The Gull Tower', version: '1.0.0', kind: 'setting' }, parts } });
      expect(await sent(ctx, t), `nothing stored (${ctx.side})`).toEqual(['gt-drain', 'gt-path']);
      await choose(ctx, t, { '$part:cellars': 'off' });
      expect(await sent(ctx, t), `switched off (${ctx.side})`).toEqual(['gt-path']);
    },
  },
  {
    says: 'an adventure pack’s toolkit is off until it is switched on, though it says it starts on',
    mirrors,
    async run(ctx) {
      const parts = [{ id: 'cellars', name: 'The Drowned Cellars', kind: 'toolkit', startsOn: true }];
      const t = await inTheHall(ctx, [way('gt-path'), way('gt-drain', { part: 'cellars' })], { more: { parts } });
      expect(await sent(ctx, t), `nothing stored (${ctx.side})`).toEqual(['gt-path']);
      await choose(ctx, t, { '$part:cellars': 'on' });
      expect(await sent(ctx, t), `switched on (${ctx.side})`).toEqual(['gt-drain', 'gt-path']);
    },
  },
];
