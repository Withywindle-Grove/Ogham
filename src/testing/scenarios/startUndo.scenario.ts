// Undo of an expedition's start at a place that the start itself made from its pack (#2841). The GM's device ties the pack's
// map to the new place by itself a moment later: that is nobody's change, and the start still goes back whole. A change that
// a person made to the place comes first, as before. The world: heron.ts. Every name is invented.
import { expect } from 'vitest';
import { addPlaceMap, setPlaceMap, shareMap } from '../../modules/expedition/placeMap.ts';
import { placeFromPack } from '../../modules/expedition/placeFromPack.ts';
import { startExpedition } from '../../modules/expedition/play.ts';
import { heron, atTheHeron, type Heron } from './heron.ts';
import type { Row } from './sceneBuilder.ts';
import { newestLine, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = { rule: 'private.undo_check_made in supabase/migrations/20270102002310_town_2841_start_undo.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' };
const LATER = /Undo the later change first/;
const MAP = { id: 'hut-map', type: 'map', file: 'maps/hut.webp', title: 'The hut, drawn', alt: 'A hut by a weir', locationIds: ['hut'] };
const entryOf = (h: Heron, id: string) => {
  const data = heron().find((l) => l.id === id)!;
  return { packId: h.packId, packEntryId: id, name: String(data.name), data };
};
const rowNow = async (ctx: ScenarioContext, h: Heron, id: string): Promise<Row> => (await ctx.stored('places', { campaign_id: h.campaign.id, pack_entry_id: id }))[0]!;

/** The party starts at a place that the campaign did not have. Its row, and the Undo of the start. */
async function startAt(ctx: ScenarioContext, h: Heron, id: string) {
  const trip = await ctx.as('gm', startExpedition, { campaignId: h.campaign.id, mode: 'wilderness', packEntry: entryOf(h, id) });
  const line = await newestLine(ctx, { campaignId: h.campaign.id, table: 'expeditions', id: trip.id }, 'expedition.start');
  return { trip, undo: () => ctx.undo('gm', { campaignId: h.campaign.id, eventId: line }) };
}

/** Ties a map to the place as it is now: the pack's (`packMap`), as the GM's device does, or a picture of the GM's own. */
async function tie(ctx: ScenarioContext, h: Heron, id: string, packMap: boolean) {
  const place = await rowNow(ctx, h, id);
  const image = new Blob(['invented map'], { type: 'image/png' });
  const assetId = await ctx.as('gm', addPlaceMap, { campaignId: h.campaign.id, place: { id: String(place.id) }, title: MAP.title, image, ...(packMap ? { packMap: { packId: h.packId, mapId: MAP.id } } : {}) });
  expect(!!(await ctx.stored('assets', { id: assetId }))[0]!.map_entry_id, `the copy holds the pack's map (${ctx.side})`).toBe(packMap);
  await ctx.as('gm', setPlaceMap, { campaignId: h.campaign.id, place: { id: String(place.id), version: Number(place.version) }, assetId });
  return assetId;
}

export const scenarios: Scenario[] = [
  {
    says: "the start of an expedition at a place made from its pack goes back whole after the device tied the pack's map to it, and the party can start there again",
    mirrors,
    async run(ctx) {
      const h = await atTheHeron(ctx, heron(), { images: [MAP] });
      const { trip, undo } = await startAt(ctx, h, 'hut');
      await tie(ctx, h, 'hut', true);
      await undo();
      const [expedition] = await ctx.stored('expeditions', { id: trip.id });
      expect([expedition!.undone, (await rowNow(ctx, h, 'hut')).undone], ctx.side).toEqual([true, true]);

      await ctx.as('gm', startExpedition, { campaignId: h.campaign.id, mode: 'wilderness', packEntry: entryOf(h, 'hut') });
      expect(await ctx.stored('places', { campaign_id: h.campaign.id, pack_entry_id: 'hut', undone: false }), `again (${ctx.side})`).toHaveLength(1);
    },
  },
  {
    says: 'a map that the GM added by hand to the place that the start made comes first: the start is not undone',
    mirrors,
    async run(ctx) {
      const h = await atTheHeron(ctx, heron(), { images: [MAP] });
      const { trip, undo } = await startAt(ctx, h, 'hut');
      await tie(ctx, h, 'hut', false);
      await expect(undo(), ctx.side).rejects.toThrow(LATER);
      expect((await ctx.stored('expeditions', { id: trip.id }))[0]!.undone, ctx.side).toBe(false);
    },
  },
  {
    says: "a pack's map that the players see comes first, since they would keep it: the start goes back once its eye is closed again",
    mirrors,
    async run(ctx) {
      const h = await atTheHeron(ctx, heron(), { images: [MAP] });
      const { trip, undo } = await startAt(ctx, h, 'hut');
      const assetId = await tie(ctx, h, 'hut', true);
      const eye = (shown: boolean) => ctx.as('gm', shareMap, { campaignId: h.campaign.id, assetId, shown });
      await eye(true);
      await expect(undo(), ctx.side).rejects.toThrow(LATER);
      await eye(false);
      await undo();
      expect((await ctx.stored('expeditions', { id: trip.id }))[0]!.undone, ctx.side).toBe(true);
    },
  },
  {
    says: "a pack's map tied to the place, and then taken off by the GM, is a person's change: the start is not undone",
    mirrors,
    async run(ctx) {
      const h = await atTheHeron(ctx, heron(), { images: [MAP] });
      const { undo } = await startAt(ctx, h, 'hut');
      await tie(ctx, h, 'hut', true);
      const place = await rowNow(ctx, h, 'hut');
      await ctx.as('gm', setPlaceMap, { campaignId: h.campaign.id, place: { id: String(place.id), version: Number(place.version) }, assetId: null });
      await expect(undo(), ctx.side).rejects.toThrow(LATER);
    },
  },
  {
    says: "the Undo of a place made from its pack by itself goes back too after the pack's map was tied",
    mirrors,
    async run(ctx) {
      const h = await atTheHeron(ctx, heron(), { images: [MAP] });
      const made = await ctx.as('gm', placeFromPack, { campaignId: h.campaign.id, entry: entryOf(h, 'hut') });
      await tie(ctx, h, 'hut', true);
      await ctx.undo('gm', { campaignId: h.campaign.id, eventId: await newestLine(ctx, { campaignId: h.campaign.id, table: 'places', id: made.id }, 'place.fromPack') });
      expect((await rowNow(ctx, h, 'hut')).undone, ctx.side).toBe(true);
    },
  },
];
