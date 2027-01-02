// A town whose pack gave it a new id (#1138; #569, points 1 and 5): a place the campaign made before that Update names the
// town by its old id, and one made after it by the new one. Each is in the town all the same. The world: stiltMarket.ts.
// Every name is invented.
import { expect } from 'vitest';
import { addPiece, loadGroupPlaces } from '../../modules/expedition/placePlay.ts';
import { showTownPiece } from '../../modules/expedition/townParts.ts';
import { showTownPlace } from '../../modules/expedition/townPlaces.ts';
import { setStock } from '../../modules/requests/shopStock.ts';
import { askFor } from '../../modules/requests/townRequests.ts';
import { eye, HEALER, inMarket, inTheMarket, type Market, SMITHY, townNow } from './stiltMarket.ts';
import type { PlaceHandle, Row } from './sceneBuilder.ts';
import type { Scenario, ScenarioContext, Who } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #1138 (…_town_1138_renamed_town.sql)`, test: 'supabase/tests/town-scenarios.test.ts and town-scenarios-half-two.test.ts (this scenario)' });

const TONGS: Row = { id: 'fen-tongs', name: 'Fen tongs', category: 'gear', value: { herons: 2 }, availability: { chance: 'always' } };
/** The market was made as `old-market`, and each place in it after the Update, under the id the town has now. */
const renamed = (ctx: ScenarioContext, locations = inMarket()) =>
  inTheMarket(ctx, { entry: { replaces: ['old-market'] }, row: { pack_entry_id: 'old-market' }, locations, more: { items: [TONGS] } });

/** Wren's player asks at the smithy for a thing the GM has in stock: what becomes of the ask. */
async function asks(ctx: ScenarioContext, m: Market): Promise<string> {
  const { id, campaignId, ownerId } = m.h.wren;
  const made = await ctx.as('playerA', askFor, {
    character: { id, campaignId, ownerUserId: ownerId! },
    text: 'Fen tongs, The Reed Smithy',
    day: 1,
    prompt: { serviceId: SMITHY.key, shop: SMITHY.name, itemId: 'fen-tongs', item: 'Fen tongs', price: '' },
  });
  return made.status;
}
/** A piece of the smithy, not shown yet, and the party's visit to the town: what its eye sends. */
async function showsPiece(ctx: ScenarioContext, m: Market, place: PlaceHandle) {
  const pieceId = await ctx.as('gm', addPiece, { campaignId: m.h.campaign.id, placeId: place.id, kind: 'description', text: 'Tongs hang by the door.' });
  const [visit] = await ctx.stored('group_places', { campaign_id: m.h.campaign.id, place_id: m.market.id });
  const here = await ctx.read('gm', (db) => loadGroupPlaces(db, m.h.campaign.id, String(visit!.expedition_id)));
  return { campaignId: m.h.campaign.id, visitId: here!.get(1)!.id, pieceId };
}
const pieces = (ctx: ScenarioContext, who: Who, m: Market) =>
  ctx.read(who, async (db) => ((await db.rpc('scene_town_pieces', { campaign: m.h.campaign.id })).data ?? []).map((p) => p.body));
const stocked = (ctx: ScenarioContext, m: Market) => ctx.as('gm', setStock, { campaignId: m.h.campaign.id, serviceId: SMITHY.key, itemId: 'fen-tongs', day: 1, answer: 'in' });

export const scenarios: Scenario[] = [
  {
    says: 'a shop made after its town got a new id answers an ask at once, as any shop of the town; with its eye shut it does not',
    mirrors: mirrors('private.shop_offered_to'),
    async run(ctx) {
      const m = await renamed(ctx);
      await m.h.place('reed-smithy');
      await stocked(ctx, m);
      expect(await asks(ctx, m), `its eye shut (${ctx.side})`).toBe('waiting');
      await eye(ctx, m, SMITHY, true);
      expect(await asks(ctx, m), `its eye open (${ctx.side})`).toBe('answered');
    },
  },
  {
    says: 'a piece of a place made after its town got a new id can be shown in the town: the players there read it, and an outsider nothing',
    mirrors: mirrors('private.town_part_of'),
    async run(ctx) {
      const m = await renamed(ctx);
      const smithy = await m.h.place('reed-smithy');
      const piece = await showsPiece(ctx, m, smithy);
      // With the visit: the town itself opens for the party with its first shown place (#2098).
      await ctx.as('gm', showTownPlace, { campaignId: m.h.campaign.id, place: await townNow(ctx, m), entry: SMITHY, shown: true, visitId: piece.visitId });
      await ctx.as('gm', showTownPiece, piece);
      expect(await pieces(ctx, 'playerA', m), `Player A (${ctx.side})`).toEqual(['Tongs hang by the door.']);
      expect(await pieces(ctx, 'outsider', m), `an outsider (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'an old id of a town that two places of the pack claim is no new id: a place made under one of them is not in the town made under the old one',
    mirrors: mirrors('private.shop_offered_to, private.town_part_of'),
    async run(ctx) {
      const m = await renamed(ctx, [...inMarket(), { id: 'other-market', name: 'Other Market', type: 'location', settlement: { size: 'Village' }, replaces: ['old-market'] }]);
      const smithy = await m.h.place('reed-smithy');
      await stocked(ctx, m);
      await eye(ctx, m, SMITHY, true);
      expect(await asks(ctx, m), `the ask (${ctx.side})`).toBe('waiting');
      await expect(ctx.as('gm', showTownPiece, await showsPiece(ctx, m, smithy)), `the piece (${ctx.side})`).rejects.toThrow("isn't in a place in this town");
    },
  },
  {
    says: "a place made under an old id of its own, after its town got a new id, is shown under the id it was made with, once in the town's list",
    mirrors: mirrors('private.town_part_of (read by town.showPlace, townPlaces.ts)'),
    async run(ctx) {
      const m = await renamed(ctx, inMarket().map((l) => (l.id === 'leech-house' ? { ...l, replaces: ['old-leech-house'] } : l)));
      await m.h.place('leech-house', { pack_entry_id: 'old-leech-house' });
      await eye(ctx, m, { ...HEALER, oldKeys: ['place:old-leech-house'] }, true);
      const [town] = await ctx.stored('places', { id: m.market.id });
      expect(Object.keys(town!.town as Row), ctx.side).toEqual(['place:old-leech-house']);
    },
  },
];
