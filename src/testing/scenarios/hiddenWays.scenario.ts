// Which ways of a pack are hidden (#2025; hard rule 5): one rule, `private.way_hidden`, for the players' ways on as for the
// doors of a level. Every name is invented ("The Gull Tower").
import { expect } from 'vitest';
import { openWay } from '../../modules/expedition/placeMove.ts';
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
  way('gt-kept-type', { type: 'secret', gmOnly: ['type'] }),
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
