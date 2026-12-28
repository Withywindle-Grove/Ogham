// Where the groups stand, from the GM's Scene's one read (#2300, parent #2298): the parts place_notes, place_pieces,
// piece_shows and groups_meeting of public.scene_for_gm make the same places as the page's own reads (loadGroupPlaces,
// loadLastPlaces, loadMeeting), and nobody but the campaign's GM gets one of them (hard rule 5). Invented names.
import { expect } from 'vitest';
import { addPlacePicture, setPlacePicture } from '../../modules/expedition/placePicture.ts';
import { addPiece, editPlace, hidePiece, loadGroupPlaces, loadMeeting, loadReadablePlaceEntry, removePiece, setPlace, showPiece, type GroupPlace } from '../../modules/expedition/placePlay.ts';
import { endExpedition, loadScene, startExpedition } from '../../modules/expedition/play.ts';
import { readSceneForGm } from '../../modules/expedition/sceneForGm.ts';
import { loadLastPlaces } from '../../modules/expedition/townPlaces.ts';
import { apart, atTheHeron, type Heron } from './heron.ts';
import { leaksIn, readText, type Scenario, type ScenarioContext } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20270102000010_scene_2300_gm_place_parts.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/st3a-1200-scene-for-gm.test.ts' });

const FERRY = 'The Moth Ferry';
const TRAPS = 'The third plank drops into the eel pit.';
const LAMP = 'A green lamp swings over the water.';
const OAR = 'An oar is cut with nine notches.';
const ROPE = 'A rope that nobody tied.';

/** The places as the one read has them, once they are proved the same as the page's own reads. */
async function placesNow(ctx: ScenarioContext, h: Heron, when: string): Promise<Map<number, GroupPlace>> {
  const { scene, own, meeting } = await ctx.read('gm', async (db) => {
    const trip = (await loadScene(db, h.campaign.id))!.expedition;
    return {
      scene: await readSceneForGm(db, h.campaign.id),
      own: trip ? await loadGroupPlaces(db, h.campaign.id, trip.id) : await loadLastPlaces(db, h.campaign.id),
      meeting: await loadMeeting(db, h.campaign.id),
    };
  });
  if (!scene || scene === 'refused') throw new Error("The GM's Scene can't be read.");
  expect(own, `the page's own read, ${when} (${ctx.side})`).not.toBeNull();
  // As lists: a different order is a difference too.
  expect([...(scene.value.place.groupPlaces ?? [])], `${when} (${ctx.side})`).toEqual([...own!]);
  expect([...(scene.value.place.meeting ?? [])], `who meets, ${when} (${ctx.side})`).toEqual([...meeting!]);
  return own!;
}

/** The party at a ferry made by hand, with notes, a picture, a lamp the players see and an oar they do not. */
async function atTheFerry(ctx: ScenarioContext) {
  const h = await atTheHeron(ctx);
  const campaignId = h.campaign.id;
  await ctx.as('gm', startExpedition, { campaignId, mode: 'dungeon' });
  await ctx.as('gm', setPlace, { campaignId, group: 1, name: FERRY });
  const here = async (group = 1) => (await placesNow(ctx, h, 'on the way')).get(group)!;
  const place = (await here()).place!;
  await ctx.as('gm', editPlace, { campaignId, place, description: 'Moths circle the mast.', notes: { traps: TRAPS } });
  for (const [kind, text] of [['description', LAMP], ['clue', OAR], ['other', ROPE]] as const) await ctx.as('gm', addPiece, { campaignId, placeId: place.id, kind, text });
  const assetId = await ctx.as('gm', addPlacePicture, { campaignId, place, image: new Blob(['invented picture'], { type: 'image/jpeg' }) });
  await ctx.as('gm', setPlacePicture, { campaignId, place, assetId });
  const pieceOf = async (text: string) => (await here()).pieces.find((p) => p.text === text)!;
  await ctx.as('gm', removePiece, { campaignId, piece: await pieceOf(ROPE) });
  await ctx.as('gm', showPiece, { campaignId, row: await here(), piece: await pieceOf(LAMP) });
  return { h, campaignId, place, assetId, here, pieceOf };
}

export const scenarios: Scenario[] = [
  {
    says: "nobody but the campaign's GM gets the words, the notes or the eyes of a place from the GM's Scene",
    mirrors: mirrors('public.scene_for_gm'),
    async run(ctx) {
      const { h, assetId, place, here } = await atTheFerry(ctx);
      // The GM has them all, so the refusal below hides something.
      const sent = readText(await ctx.read('gm', async (db) => (await db.rpc('scene_for_gm' as never, { campaign: h.campaign.id } as never)).data));
      const visit = await here();
      const secrets = [TRAPS, LAMP, OAR, assetId, place.id, visit.id];
      expect(leaksIn(sent, secrets), `what the GM gets (${ctx.side})`).toEqual(secrets);
      for (const who of ['playerA', 'playerB', 'outsider'] as const) {
        expect(await ctx.read(who, async (db) => (await db.rpc('scene_for_gm' as never, { campaign: h.campaign.id } as never)).data), `${who} (${ctx.side})`).toEqual({ refused: true });
      }
    },
  },
  {
    says: "the GM's one read gives each group's place as the page's own reads do: by hand and from a pack, split, with a picture, shown before, and between expeditions",
    mirrors: mirrors('private.gm_scene_part_place_notes, private.gm_scene_part_place_pieces, private.gm_scene_part_piece_shows, private.gm_scene_part_groups_meeting'),
    async run(ctx) {
      const { h, campaignId, assetId, here, pieceOf } = await atTheFerry(ctx);
      const ferry = await here();
      expect(ferry.place!.notes!.traps, `the notes (${ctx.side})`).toBe(TRAPS);
      expect(ferry.pieces.map((p) => [p.text, p.shown]), `the pieces, without the one taken off (${ctx.side})`).toEqual([[LAMP, true], [OAR, false]]);
      expect([ferry.picture?.assetId, ferry.picture?.shown], `the picture, hidden (${ctx.side})`).toEqual([assetId, false]);
      await ctx.as('gm', showPiece, { campaignId, row: ferry, piece: ferry.picture! });
      expect((await here()).picture?.shown, `the picture, shown (${ctx.side})`).toBe(true);

      // Split: Ash's group goes to a place of the pack.
      const two = await apart(ctx, h);
      const packEntry = await ctx.read('gm', (db) => loadReadablePlaceEntry(db, h.packId, 'gate'));
      await ctx.as('gm', setPlace, { campaignId, group: two, name: '', packEntry });
      const split = await placesNow(ctx, h, 'split');
      expect([split.get(1)?.place?.name, split.get(two)?.place?.name, split.get(two)?.place?.pack?.entryId], `split (${ctx.side})`).toEqual([FERRY, 'The Reed Gate', 'gate']);

      // Both at the ferry: the lamp's eye on the party's first visit says nothing of the next one.
      await ctx.as('gm', setPlace, { campaignId, group: 1, name: 'The Eel Stair' });
      await ctx.as('gm', setPlace, { campaignId, group: 1, name: FERRY });
      const again = await here();
      expect(again.id, `a new visit (${ctx.side})`).not.toBe(ferry.id);
      const lamp = await pieceOf(LAMP);
      if (lamp.shown) await ctx.as('gm', hidePiece, { campaignId, row: again, piece: lamp });
      expect((await pieceOf(LAMP)).shown, `shown on the earlier visit only (${ctx.side})`).toBe(false);
      expect((await ctx.stored('piece_shows', { group_place_id: ferry.id, piece_id: lamp.id })).map((s) => s.shown), `the earlier visit keeps its eye (${ctx.side})`).toEqual([true]);
      await ctx.as('gm', setPlace, { campaignId, group: two, name: FERRY });
      const both = await placesNow(ctx, h, 'both at one place');
      expect([both.get(1)!.placeId, both.get(two)!.placeId], `one place (${ctx.side})`).toEqual([ferry.placeId, ferry.placeId]);

      // No expedition open: where the groups stayed.
      const expedition = (await ctx.read('gm', (db) => loadScene(db, campaignId)))!.expedition!;
      await ctx.as('gm', endExpedition, { campaignId, expedition });
      expect((await placesNow(ctx, h, 'no expedition open')).get(1)?.place?.name, `where they stayed (${ctx.side})`).toBe(FERRY);
    },
  },
  {
    says: "a campaign with no expedition yet has no group's place in the GM's one read",
    mirrors: mirrors('private.gm_scene_part_place_pieces'),
    async run(ctx) {
      expect((await placesNow(ctx, await atTheHeron(ctx), 'before any expedition')).size).toBe(0);
    },
  },
];
