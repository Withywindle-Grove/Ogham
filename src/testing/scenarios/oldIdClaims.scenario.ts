// Which copy of an entry claims an old id, where two attached packs have an entry of one kind and id (#2129): the copy on
// top of the stack, for the GM (`resolveStack`, then `replacedBy`) and for the players (private.claimant_of) alike. Asked
// through a patch that takes a place out by its old id: the way to that place goes with it. Every name is invented ("The
// Gull Tower", its fens).
import { expect } from 'vitest';
import { attachPack, loadCampaignPacks, moveSettingRules, preferEntry, setPackOptions } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { loadMoveOn } from '../../modules/expedition/moveOnWays.ts';
import { inTheHall, PLACES_WITH_LOOKS, sent, type Entry, type Hall } from './gullTower.ts';
import type { Scenario, ScenarioContext } from './scenario.ts';

const mirrors = { rule: 'private.entry_in_play and private.claimant_of in supabase/migrations/20270102001390_batch3_old_ids_and_camps.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' };

const way = (id: string, to: string): Entry => ({ id, from: 'gt-hall', to, type: 'path', travel: { value: 1, unit: 'turn' } });
const WAYS = [way('to-cellar', 'gt-cellar'), way('to-store', 'gt-store')];
/** Always on: it takes out the place that had the id "old-store". */
const FLOOD = { id: 'floods', name: 'Floods', default: 'on', choices: [{ id: 'off', name: 'No' }, { id: 'on', name: 'Yes' }] };
const PATCH = { id: 'no-old-store', byOption: 'floods=on', match: { kind: 'location', ids: ['old-store'] }, option: null };

/** The tower with the party in its hall; `store`: what the tower's own store says beside its name. */
const theTower = (ctx: ScenarioContext, store: Partial<Entry>) =>
  inTheHall(ctx, WAYS, { places: PLACES_WITH_LOOKS.map((p) => (p.id === 'gt-store' ? { ...p, option: 'floods=on', ...store } : p)), more: { options: [FLOOD], patches: [PATCH] } });

/** Another pack of the GM's with these places, moved to the top of the campaign's packs; its link to the campaign. */
async function onTop(ctx: ScenarioContext, t: Hall, id: string, locations: Entry[], parts?: unknown[]): Promise<string> {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id, name: id, version: '1.0.0', kind: 'adventure' }, locations, ...(parts ? { parts } : {}) }));
  if (!read.ok) throw new Error(read.message);
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  const campaignId = t.campaign.id;
  await ctx.as('gm', attachPack, { campaignId, packId });
  const packs = async () => (await ctx.read('gm', (db) => loadCampaignPacks(db, campaignId)))!;
  const link = (await packs()).find((p) => p.packId === packId)!.id;
  while ((await packs())[0]!.id !== link) await ctx.as('gm', moveSettingRules, { campaignId, campaignPackId: link, direction: 'up' });
  return link;
}


/** Both answers at once: the ways players are sent, and the ways of the GM's Move on. */
async function both(ctx: ScenarioContext, t: Hall): Promise<{ players: string[]; gm: string[] }> {
  const read = await ctx.read('gm', (db) => loadMoveOn(db, t.campaign.id, t.expeditionId));
  if (!read) throw new Error(`Move on could not be read (${ctx.side})`);
  return { players: await sent(ctx, t), gm: read.ways.map((w) => w.route.id).sort() };
}
const same = (ids: string[]) => ({ players: ids, gm: ids });
const STAYS = same(['to-cellar', 'to-store']);
const GOES = same(['to-cellar']);

export const scenarios: Scenario[] = [
  {
    says: 'an old id is the entry’s whose copy on top claims it: a claim that only a copy below makes does not count',
    mirrors,
    async run(ctx) {
      const t = await theTower(ctx, { replaces: ['old-store'] });
      expect(await both(ctx, t), `the store alone (${ctx.side})`).toEqual(GOES);
      // The moor's gate claims the id too: it is nobody's.
      const moor = await onTop(ctx, t, 'moor-tales', [{ id: 'gate', name: 'The gate', type: 'area', replaces: ['old-store'] }]);
      expect(await both(ctx, t), `two claim it (${ctx.side})`).toEqual(STAYS);
      // A gate with no old id on top of the moor's: the store is alone again.
      await onTop(ctx, t, 'fen-tales', [{ id: 'gate', name: 'The fen gate', type: 'area' }]);
      expect(await both(ctx, t), `the gate on top claims nothing (${ctx.side})`).toEqual(GOES);
      // The GM's exception puts the moor's gate on top, whatever the order.
      await ctx.as('gm', preferEntry, { campaignId: t.campaign.id, key: 'location:gate', name: 'The gate', campaignPackId: moor });
      expect(await both(ctx, t), `the GM picks the gate that claims it (${ctx.side})`).toEqual(STAYS);
    },
  },
  {
    says: 'an entry goes by the claim of its copy on top, though the copy in hand claims nothing, and stays when only the copy below claims',
    mirrors,
    async run(ctx) {
      const below = await theTower(ctx, { replaces: ['old-store'] });
      await onTop(ctx, below, 'store-anew', [{ id: 'gt-store', name: 'Another store', type: 'room' }]);
      expect(await both(ctx, below), `only the copy below claims it (${ctx.side})`).toEqual(STAYS);
      const above = await theTower(ctx, {});
      await onTop(ctx, above, 'store-again', [{ id: 'gt-store', name: 'Another store', type: 'room', replaces: ['old-store'] }]);
      expect(await both(ctx, above), `only the copy on top claims it (${ctx.side})`).toEqual(GOES);
    },
  },
  {
    says: 'a copy in a part that is off speaks for its entry only where no other copy is in a part that is on',
    mirrors,
    async run(ctx) {
      const t = await theTower(ctx, { replaces: ['old-store'] });
      await onTop(ctx, t, 'low-tales', [{ id: 'gate', name: 'The low gate', type: 'area' }]);
      const parts = [{ id: 'cellars', name: 'The Drowned Cellars', kind: 'adventure' }];
      const high = await onTop(ctx, t, 'high-tales', [{ id: 'gate', name: 'The high gate', type: 'area', part: 'cellars', replaces: ['old-store'] }], parts);
      expect(await both(ctx, t), `its part off (${ctx.side})`).toEqual(GOES);
      await ctx.as('gm', setPackOptions, { campaignId: t.campaign.id, campaignPackId: high, optionChoices: { '$part:cellars': 'on' } });
      expect(await both(ctx, t), `its part on (${ctx.side})`).toEqual(STAYS);
    },
  },
  {
    says: 'an old id with a blank beside it is that id, and one that is no id at all is no claim',
    mirrors,
    async run(ctx) {
      expect(await both(ctx, await theTower(ctx, { replaces: [' old-store '] })), `a blank (${ctx.side})`).toEqual(GOES);
      const t = await theTower(ctx, { replaces: ['old-store'] });
      await onTop(ctx, t, 'odd-tales', [{ id: 'gate', name: 'The gate', type: 'area', replaces: ['Old Store', 7] }]);
      expect(await both(ctx, t), `no ids (${ctx.side})`).toEqual(GOES);
    },
  },
];
