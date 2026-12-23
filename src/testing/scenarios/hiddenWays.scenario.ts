// Which ways of a pack are hidden (#2025; hard rule 5): one rule, `private.way_hidden`, for the players' ways on as for the
// doors of a level. Every name is invented ("The Gull Tower").
import { expect } from 'vitest';
import { loadWayOut } from '../../modules/expedition/dungeonWayOut.ts';
import { loadHiddenHere } from '../../modules/expedition/hiddenHere.ts';
import { loadMoveOn } from '../../modules/expedition/moveOnWays.ts';
import { openWay } from '../../modules/expedition/placeMove.ts';
import { loadWaysOn } from '../../modules/library/waysOn.ts';
import { inTheHall, reveal, sent, type Entry } from './gullTower.ts';
import type { Scenario } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226000150_ways_2025_one_hidden_rule.sql';
const mirrors = { rule: `public.campaign_ways_on in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' };

/** A way from the hall to the store. */
const way = (id: string, extra: Partial<Entry> = {}): Entry => ({ id, from: 'gt-hall', to: 'gt-store', type: 'path', travel: [{ by: 'walk', name: 'Walk', value: 1, unit: 'turn' }], ...extra });

/** Each way the pack hides, by what hides it. */
const HIDDEN: Entry[] = [
  way('gt-marked', { hidden: true }),
  way('gt-secret', { type: 'secret' }),
  way('gt-kept-type', { type: 'door', gmOnly: ['type'] }),
  way('gt-kept-end', { gmOnly: ['to'] }),
  way('gt-kept-door', { type: 'door', door: { x: 3, y: 0.5 }, gmOnly: ['door'] }),
];
/** Ways that hide nothing; the last keeps a note for the GM, which tells players nothing of the way itself. */
const PLAIN: Entry[] = [way('gt-path'), way('gt-door', { type: 'door', hidden: false }), way('gt-noted', { notes: 'Creaks.', gmOnly: ['notes'] })];
const idsOf = (ways: readonly Entry[]) => ways.map((w) => w.id).sort();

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
    says: 'the GM’s Hidden here, Move on and the way out say of each way what the players are sent',
    mirrors,
    async run(ctx) {
      // One way more leads out of the tower: marked only `secret`, so the party is at no way out until it is shown. And
      // one whose hidden mark is no yes or no: players are not sent it, so Move on does not call it open.
      const hatch = way('gt-hatch', { type: 'secret', to: 'gt-moor' });
      const t = await inTheHall(ctx, [...HIDDEN, hatch, ...PLAIN, way('gt-odd', { hidden: 'yes' })]);
      const campaignId = t.campaign.id;
      const screens = () =>
        ctx.read('gm', async (db) => {
          const here = await loadHiddenHere(db, campaignId, { id: t.hall.id, packId: t.packId, entryId: 'gt-hall' });
          const move = await loadMoveOn(db, campaignId, t.expeditionId);
          if (!here || !move) throw new Error(`The GM could not read the hall (${ctx.side})`);
          return {
            listed: here.routes.map((r) => r.routeId).sort(),
            shown: here.routes.filter((r) => r.shown).map((r) => r.routeId).sort(),
            open: move.ways.filter((w) => !w.route.hidden).map((w) => w.route.id).sort(),
            out: (await loadWayOut(db, campaignId, t.expeditionId))?.kind,
          };
        });
      const all = idsOf([...HIDDEN, hatch]);
      expect(await screens(), `nothing shown (${ctx.side})`).toEqual({ listed: all, shown: [], open: await sent(ctx, t), out: 'not' });
      for (const id of all) await reveal(ctx, t, id, true);
      expect(await screens(), `each shown (${ctx.side})`).toEqual({ listed: all, shown: all, open: await sent(ctx, t), out: 'at' });
      expect(await sent(ctx, t)).toEqual(idsOf([...HIDDEN, hatch, ...PLAIN]));
    },
  },
  {
    says: 'a secret way that waits for the GM is sent once the GM opened it, and a way whose hidden mark is no yes or no is never sent',
    mirrors,
    async run(ctx) {
      const t = await inTheHall(ctx, [way('gt-waits', { type: 'secret', onlyAfter: { note: 'when three lamps are lit' } }), way('gt-odd', { hidden: 'yes' }), way('gt-path')]);
      expect(await sent(ctx, t), `closed (${ctx.side})`).toEqual(['gt-path']);
      await ctx.as('gm', openWay, { campaignId: t.campaign.id, packId: t.packId, route: 'gt-waits', label: '2. Store' });
      expect(await sent(ctx, t), `opened (${ctx.side})`).toEqual(['gt-path', 'gt-waits']);
    },
  },
];
