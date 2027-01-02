// What players still see of a pack that the pack no longer has (#2083; "The list", Francis, 23 Dec 2026): an Update
// dropped the place, the row, the table's row or the picture, or the pack was taken off the campaign. The GM is told each,
// in the words as they were shown, for each group (one that split off later too), and hides it by the command its eye had.
// What the pack still has is not told: its card has the eye. The one exception is an old look of a hazard, which no card
// draws any more (#2364): it is told where the group is. The list is the GM's alone (hard rule 5). Every name is invented.
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { stillShownBook } from '../../app/stillShownBook.ts';
import { runCommand } from '../../core/commands.ts';
import { hideBookRow, loadShownBookRows, showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { hidePicture, type PictureInput } from '../../modules/expedition/pictureShows.ts';
import { addPiece, showPiece } from '../../modules/expedition/placePlay.ts';
import { hideStillShown, loadStillShown, type LiveShow } from '../../modules/expedition/stillShown.ts';
import { attachPack, detachPack, loadCampaignEntries, loadCampaignPacks } from '../../modules/library/campaignPacks.ts';
import { updatePack } from '../../modules/library/library.ts';
import { alts, fenPack, inTheFen, keepPicture, refusal, show, type Fen } from './pictureFen.ts';
import type { PlaceHandle, Row } from './sceneBuilder.ts';
import { arrive, atTheHeron, heron, moveOn } from './heron.ts';
import { logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'the hides of public.show_place_row (20261226021613_fix_1956_split_shows.sql) and public.hide_picture (20261226021551_m3_1664_shown_picture.sql), and the policies of their stores',
  test: 'supabase/tests/scenarios.test.ts (this scenario)',
};
const registry = createAppRegistry();

const IMAGES: Row[] = [
  { id: 'lamps', file: 'art/lamps.webp', type: 'art', alt: 'Two lit lamps under low beams.', visibility: 'revealable' },
  { id: 'door', file: 'art/door.webp', type: 'art', alt: 'An oak door.', visibility: 'revealable' },
  { id: 'eel', file: 'art/eel.webp', type: 'art', alt: 'An eel as long as a boat.', visibility: 'revealable' },
];
const FINDS = { die: 'd4', columns: ['d4', 'Find'], rows: [['1', 'A drowned bell'], ['2', 'A tin whistle']] };
const STORE: Row = {
  id: 'store',
  name: 'The Long Store',
  type: 'location',
  gm: {
    text: {
      blocks: [
        { id: 'bins', p: 'Four bins of black oak, lids nailed down.' },
        { id: 'dust', p: 'Dust lies thick.' },
        { id: 'finds', table: { title: 'Under the lids', ...FINDS } },
        { id: 'more-finds', tableRef: 'loft-finds' },
        { picture: 'lamps' },
        { picture: 'door' },
        // Their stat lines open the sheets of the two eels.
        { box: [{ statLine: 'Long eel: bites once.', statBlockId: 'long-eel' }, { statLine: 'Mud eel: hides.', statBlockId: 'mud-eel' }], title: 'In the water' },
      ],
    },
  },
};
const SHED: Row = {
  id: 'shed',
  name: 'Net shed',
  type: 'location',
  gm: { text: { blocks: [{ id: 'nets', lead: 'Nets', text: 'Torn, and hung up wet.' }, { box: [{ statLine: 'Pale eel: sleeps.', statBlockId: 'pale-eel' }], title: 'Under the nets' }, { box: [{ p: 'Mends the nets.' }], title: 'Odo', tap: { npc: 'odo' } }] } },
};
const LOFT_FINDS: Row = { id: 'loft-finds', name: 'In the loft', die: 'd4', rows: [{ min: 1, max: 2, result: 'A grey feather' }, { min: 3, max: 4, result: 'A lead weight' }] };
const LONG_EEL: Row = { id: 'long-eel', name: 'Long eel', imageId: 'eel' };
const PALE_EEL: Row = { id: 'pale-eel', name: 'Pale eel', imageId: 'eel' };
const ODO: Row = { id: 'odo', name: 'Odo the Mender', imageId: 'door' };
/** The first version, in which every eye below stands. */
const FIRST: Row = { locations: [STORE, SHED], tables: [LOFT_FINDS], statBlocks: [LONG_EEL, { id: 'mud-eel', name: 'Mud eel', imageId: 'eel' }, PALE_EEL], npcs: [ODO] };
/**
 * The next: the Net shed is gone; the store is renamed by its id, and has lost a row, the second row of its own table, the
 * other table, and a picture; the long eel has no picture any more, and the mud eel has its own still. The pale eel and Odo
 * have theirs too, but no place names them now.
 */
const NEXT: Row = {
  ...FIRST,
  locations: [{ ...STORE, id: 'salt-store', replaces: ['store'], gm: { text: { blocks: [{ id: 'dust', p: 'Dust, swept into one corner.' }, { id: 'finds', table: { title: 'Under the lids', ...FINDS, rows: FINDS.rows.slice(0, 1) } }, { id: 'more-finds', tableRef: 'loft-finds' }, { picture: 'door' }, (STORE.gm as { text: { blocks: Row[] } }).text.blocks.at(-1)!] } } }],
  tables: [],
  statBlocks: [{ id: 'long-eel', name: 'Long eel' }, { id: 'mud-eel', name: 'Mud eel', imageId: 'eel' }, PALE_EEL],
};
const version = (number: string, more: Row, images = IMAGES) => fenPack({ version: number, images, more });

interface Store extends Fen {
  store: PlaceHandle;
  shed: PlaceHandle;
  image: (id: string, group?: number) => PictureInput;
}

/** The party in the store, and later in the shed. */
async function atTheStore(ctx: ScenarioContext): Promise<Store> {
  const f = await inTheFen(ctx, version('1.0.0', FIRST));
  for (const { id } of IMAGES) await keepPicture(ctx, f.packId, String(id), String(id));
  const [store, shed] = [await ctx.build.place(f.campaign, { name: 'The Long Store', pack_id: f.packId, pack_entry_id: 'store' }), await ctx.build.place(f.campaign, { name: 'Net shed', pack_id: f.packId, pack_entry_id: 'shed' })];
  await ctx.build.visit(store);
  await ctx.build.visit(shed);
  return { ...f, store, shed, image: (id, group = 1) => ({ campaignId: f.campaign.id, group, entry: { packId: f.packId, kind: 'image', entryId: id } }) };
}
const row = (f: Store, place: PlaceHandle, rowId: string, tableRow?: number, group = 1) => ({ campaignId: f.campaign.id, placeId: place.id, group, rowId, ...(tableRow === undefined ? {} : { tableRow }) });

/** What the GM's list holds, as that person reads it. */
const listOf = (ctx: ScenarioContext, who: Who, f: Pick<Store, 'campaign'>, fromPack?: string) =>
  ctx.read(who, (db) =>
    loadStillShown(
      db,
      f.campaign.id,
      async () => {
        const [packs, entries] = await Promise.all([loadCampaignPacks(db, f.campaign.id), loadCampaignEntries(db, f.campaign.id, undefined, async () => {}, who !== 'gm')]);
        return packs && entries && stillShownBook({ packs, entries });
      },
      fromPack,
    ),
  );
const told = (shows: LiveShow[] | null) => shows?.map((s) => [s.group, s.words, s.of]);
const hide = async (ctx: ScenarioContext, who: Who, s: LiveShow) => ctx.read(who, (db, user) => hideStillShown((command, input) => runCommand(registry, db, user, command, input), s));
/** How many rows of places that person reads. */
const rowsRead = async (ctx: ScenarioContext, who: Who, f: Store) => ((await ctx.read(who, (db) => loadShownBookRows(db, f.campaign.id))) ?? []).flatMap((p) => p.rows).length;

export const scenarios: Scenario[] = [
  {
    says: 'a row, a row of a table, a picture of a place and one of a creature that an Update dropped, and one of a creature or a person that no place names any more, are told to the GM as they were shown, for each group, and each is hidden from its own group alone',
    mirrors,
    async run(ctx) {
      const f = await atTheStore(ctx);
      await ctx.as('gm', showBookRow, row(f, f.store, 'bins'));
      await ctx.as('gm', showBookRow, row(f, f.store, 'dust'));
      await ctx.as('gm', showBookRow, row(f, f.store, 'finds', 0));
      await ctx.as('gm', showBookRow, row(f, f.store, 'finds', 1));
      await ctx.as('gm', showBookRow, row(f, f.store, 'more-finds', 1));
      await ctx.as('gm', showBookRow, row(f, f.shed, 'nets'));
      await show(ctx, f.image('lamps'));
      await show(ctx, f.image('door'));
      for (const eel of ['long-eel', 'mud-eel', 'pale-eel']) await show(ctx, { ...f.image('eel'), entry: { packId: f.packId, kind: 'statBlock', entryId: eel } });
      await show(ctx, { ...f.image('door'), entry: { packId: f.packId, kind: 'npc', entryId: 'odo' } });
      expect(await listOf(ctx, 'gm', f), `every eye stands on its card (${ctx.side})`).toEqual([]);

      await ctx.as('gm', updatePack, { packId: f.packId, ownerUserId: ctx.who('gm').userId, pack: version('1.1.0', NEXT, IMAGES.slice(1)) });
      const gone = [
        ['Nets: Torn, and hung up wet.', 'Net shed'],
        ['Four bins of black oak, lids nailed down.', 'The Long Store'],
        ['In the loft: A lead weight', 'The Long Store'],
        ['Under the lids: A tin whistle', 'The Long Store'],
        ['Two lit lamps under low beams.', 'The Long Store'],
        ['Long eel', null],
        ['Odo the Mender', null],
        ['Pale eel', null],
      ];
      const party = gone.map((one) => [1, ...one]);
      expect(told(await listOf(ctx, 'gm', f)), `what the Update dropped, and nothing it kept (${ctx.side})`).toEqual(party);

      // Ash's group splits off after the Update: it starts with what the party sees.
      const two = await ctx.as('playerB', chooseGroup, { character: { id: f.ash.id, campaignId: f.campaign.id, ownerUserId: f.ash.ownerId }, group: null });
      const both = await listOf(ctx, 'gm', f);
      expect(told(both), `the later group's too (${ctx.side})`).toEqual([...party, ...gone.map((one) => [two, ...one])]);
      expect([await rowsRead(ctx, 'playerA', f), await rowsRead(ctx, 'playerB', f), (await alts(ctx, 'playerA', f)).length, (await alts(ctx, 'playerB', f)).length], `each group reads six rows and six pictures (${ctx.side})`).toEqual([6, 6, 6, 6]);

      for (const one of both!.filter((s) => s.group === two)) expect(refusal(await hide(ctx, 'gm', one)), `${one.words} (${ctx.side})`).toBe('');
      expect(told(await listOf(ctx, 'gm', f)), `the party's stay (${ctx.side})`).toEqual(party);
      expect([await rowsRead(ctx, 'playerA', f), await rowsRead(ctx, 'playerB', f)], `only what the cards still draw is left to Ash's group (${ctx.side})`).toEqual([6, 2]);
      const kept = ['An eel as long as a boat.', 'An oak door.'];
      expect([(await alts(ctx, 'playerA', f)).length, (await alts(ctx, 'playerB', f)).sort()], `the pictures (${ctx.side})`).toEqual([6, kept]);
      for (const one of both!.filter((s) => s.group === 1)) expect(refusal(await hide(ctx, 'gm', one)), `${one.words} (${ctx.side})`).toBe('');
      expect(await listOf(ctx, 'gm', f), `nothing is left to hide (${ctx.side})`).toEqual([]);
      expect([await rowsRead(ctx, 'playerA', f), (await alts(ctx, 'playerA', f)).sort()], `what the cards draw stays shown (${ctx.side})`).toEqual([2, kept]);
    },
  },
  {
    says: 'the old look of a hazard that players still read where their group is, is told to the GM alone, hidden from there and brought back by its Undo; not once the group has moved on, nor one that the pack has no hazard for',
    mirrors: { rule: 'private.piece_has_eye and public.show_place_piece in the migration of #2019 (…_scene_2019_return_visits.sql)', test: mirrors.test },
    async run(ctx) {
      // The pack gives the gate a hazard with a look. The place has it as an old piece, and one the GM wrote by hand.
      const LOOK = 'One post leans more than the other.';
      const h = await atTheHeron(ctx, heron().map((l) => (l.id === 'gate' ? { ...l, hazards: [{ name: 'Loose post', appearance: LOOK, trigger: 'Leaned on' }] } : l)));
      const campaignId = h.campaign.id;
      const [gate, hut] = [await h.place('gate'), await h.place('hut')];
      const here = await arrive(ctx, gate);
      const [look, own] = [await ctx.as('gm', addPiece, { campaignId, placeId: gate.id, kind: 'hazard', text: LOOK }), await ctx.as('gm', addPiece, { campaignId, placeId: gate.id, kind: 'hazard', text: 'A wasp nest hums.' })];
      for (const id of [look, own]) await ctx.as('gm', showPiece, { campaignId, row: { id: here.id }, piece: { id } });
      const playerHas = () => ctx.read('playerA', async (db) => ((await db.rpc('scene_pieces', { campaign: campaignId })).data ?? []).map((p) => (p as Row).body));
      const listed = [[1, LOOK, gate.name]];
      expect(await playerHas(), ctx.side).toEqual([LOOK]);
      expect(told(await listOf(ctx, 'gm', h)), ctx.side).toEqual(listed);
      expect(await listOf(ctx, 'gm', h, h.packId), `the pack did not lose it (${ctx.side})`).toEqual([]);
      const [one] = (await listOf(ctx, 'gm', h))!;
      expect(await listOf(ctx, 'playerA', h), ctx.side).toEqual([]);
      expect((await hide(ctx, 'playerA', one!)).ok, `a player hides it (${ctx.side})`).toBe(false);

      // Where the group is no more the database hides no piece, and players read none there; back at the gate, both again.
      await moveOn(ctx, h, hut, 1);
      expect([await playerHas(), await listOf(ctx, 'gm', h)], `moved on (${ctx.side})`).toEqual([[], []]);
      await moveOn(ctx, h, gate, 1);
      expect([await playerHas(), told(await listOf(ctx, 'gm', h))], `back at the gate (${ctx.side})`).toEqual([[LOOK], listed]);

      const [again] = (await listOf(ctx, 'gm', h))!;
      const hidden = await hide(ctx, 'gm', again!);
      expect(refusal(hidden), ctx.side).toBe('');
      expect([await playerHas(), await listOf(ctx, 'gm', h)], `hidden (${ctx.side})`).toEqual([[], []]);
      const [show] = await ctx.stored('piece_shows', { campaign_id: campaignId, piece_id: look, shown: false });
      await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'piece_shows', id: String(show!.id) }, 'place.hidePiece') });
      expect([await playerHas(), told(await listOf(ctx, 'gm', h))], `its Undo (${ctx.side})`).toEqual([[LOOK], listed]);
    },
  },
  {
    says: "a pack taken off the campaign: all that was shown of it is told until it is hidden or the pack is back, and a pack's own list leaves out another's",
    mirrors,
    async run(ctx) {
      const f = await atTheStore(ctx);
      await ctx.as('gm', showBookRow, row(f, f.store, 'dust'));
      await show(ctx, f.image('door'));
      const link = (await ctx.stored('campaign_packs', { campaign_id: f.campaign.id, pack_id: f.packId }))[0]!;
      await ctx.as('gm', detachPack, { campaignId: f.campaign.id, campaignPackId: String(link.id) });
      const all = [[1, 'Dust lies thick.', 'The Long Store'], [1, 'An oak door.', 'The Long Store']];
      expect(told(await listOf(ctx, 'gm', f)), `the pack is off (${ctx.side})`).toEqual(all);
      expect(told(await listOf(ctx, 'gm', f, f.packId)), `its own (${ctx.side})`).toEqual(all);
      expect(await listOf(ctx, 'gm', f, crypto.randomUUID()), `another pack's (${ctx.side})`).toEqual([]);

      const [dust] = (await listOf(ctx, 'gm', f))!;
      expect(refusal(await hide(ctx, 'gm', dust!)), `hidden with the pack off (${ctx.side})`).toBe('');
      expect(told(await listOf(ctx, 'gm', f)), `the picture is left (${ctx.side})`).toEqual(all.slice(1));
      await ctx.as('gm', attachPack, { campaignId: f.campaign.id, packId: f.packId });
      expect(await listOf(ctx, 'gm', f), `the pack is back, and its card draws the eye (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "the list is the GM's alone: a player and an outsider are told nothing by it, may hide nothing, and their logs say nothing of a hide",
    mirrors,
    async run(ctx) {
      const f = await atTheStore(ctx);
      await ctx.as('gm', showBookRow, row(f, f.shed, 'nets'));
      await show(ctx, f.image('lamps'));
      await ctx.as('gm', updatePack, { packId: f.packId, ownerUserId: ctx.who('gm').userId, pack: version('1.1.0', NEXT, IMAGES.slice(1, 2)) });
      const [nets, lamps] = (await listOf(ctx, 'gm', f))!;
      for (const who of ['playerA', 'outsider'] as const) {
        expect(await listOf(ctx, who, f), `${who} (${ctx.side})`).toEqual([]);
        for (const one of [nets!, lamps!]) expect((await hide(ctx, who, one)).ok, `${who} hides ${one.words} (${ctx.side})`).toBe(false);
      }
      // Straight to the commands, as a device of theirs could send them.
      await ctx.refused('playerA', hideBookRow, row(f, f.shed, 'nets'));
      await ctx.refused('playerA', hidePicture, f.image('lamps'));
      expect(told(await listOf(ctx, 'gm', f)), `nothing was hidden (${ctx.side})`).toHaveLength(2);
      const before = (await logRead(ctx, 'playerA', f.campaign.id)).all;
      for (const one of [nets!, lamps!]) expect(refusal(await hide(ctx, 'gm', one))).toBe('');
      expect((await logRead(ctx, 'playerA', f.campaign.id)).all, `neither hide has a line a player reads (${ctx.side})`).toBe(before);
    },
  },
];
