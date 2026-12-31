// Which ways of a pack are hidden (#2025; hard rule 5): one rule, `private.way_hidden`, for the players' ways on as for the
// doors of a level. Every name is invented ("The Gull Tower").
import { expect } from 'vitest';
import { stepParty } from '../../modules/expedition/dungeonMaps.ts';
import { revealWay } from '../../modules/expedition/dungeonTurn.ts';
import { loadMoveOn } from '../../modules/expedition/moveOnWays.ts';
import { moveOn, openWay } from '../../modules/expedition/placeMove.ts';
import { loadGroupPlaces, showPiece } from '../../modules/expedition/placePlay.ts';
import { endExpedition, endSession, loadScene, startSession } from '../../modules/expedition/play.ts';
import { loadWaysOn } from '../../modules/library/waysOn.ts';
import { CISTERN_DOOR, CISTERN_WAY, inTheHall, keepMap, level, linesOf, placeOf, reveal, ROAD, sendCopy, sendTies, sent, STORE_DOOR, STORE_WAY, tower, walkIn, type Entry, type Hall } from './gullTower.ts';
import { newestLine, type Scenario, type ScenarioContext } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021627_doors_1955_updates_and_own_states.sql';
const DOORS_MIGRATION = 'supabase/migrations/20261226021554_m11_1791_dungeon_doors.sql';
const mirrors = { rule: `public.campaign_ways_on in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' };

/** A way from the hall to the store. */
const way = (id: string, extra: Partial<Entry> = {}): Entry => ({ id, from: 'gt-hall', to: 'gt-store', type: 'path', travel: [{ by: 'walk', name: 'Walk', value: 1, unit: 'turn' }], ...extra });

/** Each way the pack hides, by what hides it. */
const HIDDEN: Entry[] = [
  way('gt-marked', { hidden: true }),
  way('gt-secret', { type: 'secret' }),
  way('gt-loose-type', { type: ' Secret ' }),
  way('gt-loose-mark', { hidden: 'yes' }),
  way('gt-kept-type', { type: 'door', gmOnly: ['type'] }),
  way('gt-kept-end', { gmOnly: ['to'] }),
  way('gt-kept-door', { type: 'door', door: { x: 3, y: 0.5 }, gmOnly: ['door'] }),
];
/** Ways that hide nothing: `null` is no mark, and a note kept for the GM tells players nothing of the way itself. */
const PLAIN: Entry[] = [way('gt-path'), way('gt-door', { type: 'door', hidden: false }), way('gt-null', { hidden: null }), way('gt-noted', { notes: 'Creaks.', gmOnly: ['notes'] })];
const idsOf = (ways: readonly Entry[]) => ways.map((w) => w.id).sort();

/** The GM moves the party on to a place of the tower, a turn away, and shows them something there: without that, players
 *  are sent no way on. */
async function goTo(ctx: ScenarioContext, t: Hall, placeId: string) {
  const campaignId = t.campaign.id;
  const { clock } = (await ctx.read('gm', (db) => loadScene(db, campaignId)))!;
  await ctx.as('gm', moveOn, { campaignId, placeId, turns: 1, seconds: 600, clock: clock!, way: { by: 'walk', name: 'Walk' } });
  const visit = (await ctx.read('gm', (db) => loadGroupPlaces(db, campaignId, t.expeditionId)))!.get(1)!;
  expect(visit.place?.id, ctx.side).toBe(placeId);
  await ctx.as('gm', showPiece, { campaignId, row: visit, piece: visit.pieces[0]! });
}

export const scenarios: Scenario[] = [
  {
    says: 'players are sent no way the pack hides, whatever hides it, until the GM shows it, and not once it is hidden again',
    mirrors,
    async run(ctx) {
      const t = await inTheHall(ctx, [...HIDDEN, ...PLAIN]);
      expect(await sent(ctx, t), `nothing shown (${ctx.side})`).toEqual(idsOf(PLAIN));
      for (const { id } of HIDDEN) await reveal(ctx, t, id, true);
      expect(await sent(ctx, t), `each shown (${ctx.side})`).toEqual(idsOf([...HIDDEN, ...PLAIN]));
      for (const { id } of HIDDEN) await reveal(ctx, t, id, false);
      expect(await sent(ctx, t), `each hidden again (${ctx.side})`).toEqual(idsOf(PLAIN));
    },
  },
  {
    says: 'how a way goes and how long it takes is not sent to players where the pack keeps it for the GM',
    mirrors,
    async run(ctx) {
      const t = await inTheHall(ctx, [way('gt-untold', { travel: [{ by: 'crawl', name: 'Under the seawall', value: 3, unit: 'turn' }], gmOnly: ['travel'] }), way('gt-path')]);
      const ways = await ctx.read('playerA', (db) => loadWaysOn(db, t.campaign.id));
      expect(ways?.map((w) => w.ways.map((one) => one.name)).sort((a, b) => a.length - b.length), ctx.side).toEqual([[], ['Walk']]);
    },
  },
  {
    says: 'a hidden way that the party goes along, there and back, is still no way the players are sent',
    mirrors,
    async run(ctx) {
      // The GM tells the players of such a way, and no screen shows it (#2364).
      const t = await inTheHall(ctx, [way('gt-marked', { hidden: true }), way('gt-path')]);
      const store = await placeOf(ctx, t, 'gt-store');
      await goTo(ctx, t, store.id);
      expect(await sent(ctx, t), `at its far end (${ctx.side})`).toEqual(['gt-path']);
      await goTo(ctx, t, t.hall.id);
      expect(await sent(ctx, t), `back again (${ctx.side})`).toEqual(['gt-path']);
      expect(await ctx.stored('way_reveals', { campaign_id: t.campaign.id }), ctx.side).toEqual([]);
    },
  },
  {
    // The one way back of a way shown by mistake, or shown before Hidden here went (#2364).
    says: 'the log’s Undo of a way shown hides it again after more moves, in a later session and after the expedition, and only that way',
    mirrors,
    async run(ctx) {
      const t = await inTheHall(ctx, [way('gt-marked', { hidden: true }), way('gt-secret', { type: 'secret' }), way('gt-third', { type: 'secret' }), way('gt-path')]);
      const campaignId = t.campaign.id;
      const undoOf = async (id: string) => ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'way_reveals', id }, 'way.reveal') });
      const first = await ctx.as('gm', startSession, { campaignId });
      const [marked, secret] = [await reveal(ctx, t, 'gt-marked', true), await reveal(ctx, t, 'gt-secret', true)];
      const store = await placeOf(ctx, t, 'gt-store');
      await goTo(ctx, t, store.id);
      await ctx.as('gm', endSession, { campaignId, session: first });
      await ctx.as('gm', startSession, { campaignId });
      await goTo(ctx, t, t.hall.id);
      await reveal(ctx, t, 'gt-third', true);
      expect(await sent(ctx, t), `all shown (${ctx.side})`).toEqual(['gt-marked', 'gt-path', 'gt-secret', 'gt-third']);
      await undoOf(marked.id);
      expect(await sent(ctx, t), `the first is hidden (${ctx.side})`).toEqual(['gt-path', 'gt-secret', 'gt-third']);
      const { expedition } = (await ctx.read('gm', (db) => loadScene(db, campaignId)))!;
      await ctx.as('gm', endExpedition, { campaignId, expedition: expedition! });
      await undoOf(secret.id);
      const standing = (await ctx.stored('way_reveals', { campaign_id: campaignId })).filter((r) => r.shown && !r.undone).map((r) => r.route_entry_id);
      expect(standing, `the second too (${ctx.side})`).toEqual(['gt-third']);
    },
  },
  {
    // The GM has no other way to hide a door again (Francis, 2026-12-29, on #2364).
    says: 'the log’s Undo of a way shown makes its door wall again on the players’ map, also after a step and in a later session, and holds back a painted copy made since',
    mirrors: { ...mirrors, rule: `private.hidden_doors and private.hide_copies_of_way in ${DOORS_MIGRATION}` },
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const campaignId = t.campaign.id;
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await sendTies(ctx, t);
      await walkIn(ctx, t, gridId, { doors: [0, 1], rooms: [] });
      const [store, cistern] = linesOf([STORE_DOOR, CISTERN_DOOR]);
      const map = async () => {
        const read = await level(ctx, gridId);
        return { doors: linesOf(read.doors), looks: linesOf(read.looks), wall: linesOf(read.walls).includes(cistern!), copy: read.viewAssetId };
      };
      const first = await ctx.as('gm', startSession, { campaignId });
      const sights = [{ group: 1, grid: gridId, doors: [0, 1] }];
      const { id } = await ctx.as('gm', revealWay, { campaignId, packId: t.packId, route: CISTERN_WAY.id, label: '3. Cistern', shown: true, sights });
      const copy = await sendCopy(ctx, campaignId, gridId, 'the ground floor, painted with the cistern’s door in it');
      await ctx.as('gm', stepParty, { campaignId, group: 1, gridId, path: [[4, 0]], sight: { doors: [0, 1], rooms: [] } });
      await ctx.as('gm', endSession, { campaignId, session: first });
      await ctx.as('gm', startSession, { campaignId });
      expect(await map(), `shown (${ctx.side})`).toEqual({ doors: [store, cistern], looks: [store, cistern], wall: false, copy });
      await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'way_reveals', id }, 'way.reveal') });
      expect(await map(), `undone (${ctx.side})`).toEqual({ doors: [store], looks: [store], wall: true, copy: null });
    },
  },
  {
    says: 'the GM’s Move on says of each way what the players are sent',
    mirrors,
    async run(ctx) {
      // One way more leads out of the tower: marked only `secret`, so Move on has it hidden until it is shown.
      const hatch = way('gt-hatch', { type: 'secret', to: 'gt-moor' });
      const t = await inTheHall(ctx, [...HIDDEN, hatch, ...PLAIN]);
      const campaignId = t.campaign.id;
      const screens = () =>
        ctx.read('gm', async (db) => {
          const move = await loadMoveOn(db, campaignId, t.expeditionId);
          if (!move) throw new Error(`The GM could not read the hall (${ctx.side})`);
          return {
            listed: move.ways.map((w) => w.route.id).sort(),
            open: move.ways.filter((w) => !w.route.hidden).map((w) => w.route.id).sort(),
            out: move.ways.filter((w) => w.farEnd === 'gt-moor').map((w) => w.route.hidden),
          };
        });
      const listed = idsOf([...HIDDEN, hatch, ...PLAIN]);
      expect(await screens(), `nothing shown (${ctx.side})`).toEqual({ listed, open: await sent(ctx, t), out: [true] });
      for (const { id } of [...HIDDEN, hatch]) await reveal(ctx, t, id, true);
      expect(await screens(), `each shown (${ctx.side})`).toEqual({ listed, open: await sent(ctx, t), out: [false] });
      expect(await sent(ctx, t)).toEqual(idsOf([...HIDDEN, hatch, ...PLAIN]));
    },
  },
  {
    says: 'a secret way that waits for the GM is sent once the GM opened it',
    mirrors,
    async run(ctx) {
      const t = await inTheHall(ctx, [way('gt-waits', { type: 'secret', onlyAfter: { note: 'when three lamps are lit' } }), way('gt-path')]);
      expect(await sent(ctx, t), `closed (${ctx.side})`).toEqual(['gt-path']);
      await ctx.as('gm', openWay, { campaignId: t.campaign.id, packId: t.packId, route: 'gt-waits', label: '2. Store' });
      expect(await sent(ctx, t), `opened (${ctx.side})`).toEqual(['gt-path', 'gt-waits']);
    },
  },
];
