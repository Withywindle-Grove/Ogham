// The GM's note on what a player added, when an add or a take-back is undone from the log (#2690). The note itself:
// addedNotes.scenario.ts, whose camp this uses. Every name is invented.
import { expect } from 'vitest';
import { putAddedAway, takeBackAdded } from '../../modules/inventory/addedNotes.ts';
import { add, at, atCamp, holds, less, notes, on, said, TAKE_BACK, undoLine } from './addedNotes.scenario.ts';
import { newestLine, type Scenario } from './scenario.ts';

const mirrors = { rule: `private.player_adds in ${TAKE_BACK}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' };

export const scenarios: Scenario[] = [
  {
    // Purpose: an older add undone from the log takes nothing off a newer one (#2690), with a take-back between them or not.
    says: 'an older add undone leaves the newer add in the note',
    mirrors,
    async run(ctx) {
      const m = await atCamp(ctx);
      const arrows = await add(ctx, 'gm', on(m.wren), 'Reed arrow', { qty: 2, arrow: m.arrow });
      const addThen = async (qty: number) => {
        await add(ctx, 'playerA', on(m.wren), 'Reed arrow', { qty, arrow: m.arrow });
        return newestLine(ctx, { campaignId: m.campaign.id, table: 'inventory_lines', id: arrows.id }, 'inventory.add');
      };
      const first = await addThen(3);
      await addThen(2);
      await ctx.undo('playerA', { campaignId: m.campaign.id, eventId: first });
      expect([said(await notes(ctx, m)), await holds(ctx, m.wren)], `(${ctx.side})`).toEqual([[[['item', 'Reed arrow', 2]]], [['Reed arrow', 4]]]);

      const third = await addThen(3);
      await addThen(3);
      await less(ctx, 'playerA', arrows, on(m.wren), 1, 10);
      await ctx.undo('playerA', { campaignId: m.campaign.id, eventId: third });
      expect([said(await notes(ctx, m)), await holds(ctx, m.wren)], `one back between (${ctx.side})`).toEqual([[[['item', 'Reed arrow', 4]]], [['Reed arrow', 6]]]);
    },
  },
  {
    // Purpose: what an Undo of a take-back brings back is told to the GM (#2690): after the ✕ on the lower count it opens a
    // new note, and a ✕ or an Undo from a screen that still showed the lower count closes and takes only that. Taken back
    // and undone after the ✕, it opens nothing: the GM read it all.
    says: 'a take-back undone after the GM read the lower count is in a note again',
    mirrors,
    async run(ctx) {
      const m = await atCamp(ctx);
      const candles = await add(ctx, 'playerA', on(m.wren), 'Tallow candle', { qty: 10 });
      const back = (qty: number, of: number) => less(ctx, 'playerA', candles, on(m.wren), qty, of);
      const undoBack = () => undoLine(ctx, m, 'playerA', 'inventory_lines', candles.id, 'inventory.takeBack');
      await back(9, 10);
      await ctx.as('gm', putAddedAway, await at(ctx, m));
      await undoBack();
      expect(said(await notes(ctx, m)), `after the ✕ (${ctx.side})`).toEqual([[['item', 'Tallow candle', 9]]]);
      await back(2, 10);
      const stale = await at(ctx, m);
      expect(said(await notes(ctx, m)), `two of them back (${ctx.side})`).toEqual([[['item', 'Tallow candle', 7]]]);
      await undoBack();
      expect(said(await notes(ctx, m)), `undone (${ctx.side})`).toEqual([[['item', 'Tallow candle', 9]]]);
      await ctx.as('gm', putAddedAway, stale);
      expect(said(await notes(ctx, m)), `✕ from the old screen (${ctx.side})`).toEqual([[['item', 'Tallow candle', 2]]]);
      await ctx.as('gm', putAddedAway, await at(ctx, m));
      await back(4, 10);
      await undoBack();
      expect(await notes(ctx, m), `all of it read before (${ctx.side})`).toEqual([]);

      const lamps = await add(ctx, 'playerA', on(m.wren), 'Moth lamp', { qty: 5 });
      await less(ctx, 'playerA', lamps, on(m.wren), 4, 5);
      const old = await at(ctx, m);
      await undoLine(ctx, m, 'playerA', 'inventory_lines', lamps.id, 'inventory.takeBack');
      expect(await ctx.as('gm', takeBackAdded, old), `Undo from the old screen (${ctx.side})`).toEqual([{ kind: 'item', what: 'Moth lamp', added: 1, back: 1 }]);
      expect([said(await notes(ctx, m)), await holds(ctx, m.wren)], `(${ctx.side})`).toEqual([[[['item', 'Moth lamp', 4]]], [['Moth lamp', 4], ['Tallow candle', 10]]]);
    },
  },
];
