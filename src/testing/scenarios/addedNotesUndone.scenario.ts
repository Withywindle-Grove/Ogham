// The GM's note on what a player added, when an add or a take-back is undone from the log (#2690). The note itself:
// addedNotes.scenario.ts, whose camp this uses. Every name is invented.
import { expect } from 'vitest';
import { putAddedAway, takeBackAdded } from '../../modules/inventory/addedNotes.ts';
import { removeItem } from '../../modules/inventory/inventory.ts';
import { add, at, atCamp, holds, less, notes, on, said, TAKE_BACK, undoLine } from './addedNotes.scenario.ts';
import { newestLine, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = { rule: `private.player_adds in ${TAKE_BACK}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' };

const walked = { rule: 'private.adds_left and private.player_adds in supabase/migrations/20270102002140_fix_2708_small_saved_faults.sql', test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/fix-2708-adds-left.test.ts' };

/** Wren holds five arrows of the GM's. `addThen`: her player adds some, and the line of the log that says so. */
async function fiveArrows(ctx: ScenarioContext) {
  const m = await atCamp(ctx);
  const arrows = await add(ctx, 'gm', on(m.wren), 'Reed arrow', { qty: 5, arrow: m.arrow });
  const addThen = async (qty: number) => {
    await add(ctx, 'playerA', on(m.wren), 'Reed arrow', { qty, arrow: m.arrow });
    return newestLine(ctx, { campaignId: m.campaign.id, table: 'inventory_lines', id: arrows.id }, 'inventory.add');
  };
  return { m, arrows, addThen, undoAdd: (eventId: string) => ctx.undo('playerA', { campaignId: m.campaign.id, eventId }) };
}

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
    // Purpose (#2708): the Undo of an older add takes its whole count, so what was taken back of it before comes off the
    // newer add: nothing the player added is left, and there is no note. What is added next counts whole.
    says: 'an older add undone after a take-back and a newer add takes the rest from the newer add',
    mirrors: walked,
    async run(ctx) {
      const { m, arrows, addThen, undoAdd } = await fiveArrows(ctx);
      const first = await addThen(3);
      await less(ctx, 'playerA', arrows, on(m.wren), 2, 8);
      await addThen(2);
      expect(said(await notes(ctx, m)), `before (${ctx.side})`).toEqual([[['item', 'Reed arrow', 3]]]);
      await undoAdd(first);
      expect([said(await notes(ctx, m)), await holds(ctx, m.wren)], `the older add undone (${ctx.side})`).toEqual([[], [['Reed arrow', 5]]]);
      await addThen(4);
      expect([said(await notes(ctx, m)), await holds(ctx, m.wren)], `added next (${ctx.side})`).toEqual([[[['item', 'Reed arrow', 4]]], [['Reed arrow', 9]]]);
    },
  },
  {
    // Purpose (#2708): the same when the GM put the note on the older add away before its Undo.
    says: 'an older add the GM put away, undone after a newer add, takes the rest from the newer add too',
    mirrors: walked,
    async run(ctx) {
      const { m, arrows, addThen, undoAdd } = await fiveArrows(ctx);
      const first = await addThen(3);
      await ctx.as('gm', putAddedAway, await at(ctx, m));
      await less(ctx, 'playerA', arrows, on(m.wren), 2, 8);
      await addThen(4);
      expect(said(await notes(ctx, m)), `before (${ctx.side})`).toEqual([[['item', 'Reed arrow', 4]]]);
      await undoAdd(first);
      expect([said(await notes(ctx, m)), await holds(ctx, m.wren)], `(${ctx.side})`).toEqual([[[['item', 'Reed arrow', 2]]], [['Reed arrow', 7]]]);
    },
  },
  {
    // Purpose (#2708): what an Undo of a newer add takes beyond that add comes off an older one, also when the stack grew
    // by the GM's hand in between.
    says: 'a newer add undone after a take-back takes the rest from the older add',
    mirrors: walked,
    async run(ctx) {
      const { m, arrows, addThen, undoAdd } = await fiveArrows(ctx);
      await addThen(3);
      const second = await addThen(2);
      await less(ctx, 'playerA', arrows, on(m.wren), 2, 10);
      await add(ctx, 'gm', on(m.wren), 'Reed arrow', { qty: 2, arrow: m.arrow });
      await undoAdd(second);
      expect([said(await notes(ctx, m)), await holds(ctx, m.wren)], `(${ctx.side})`).toEqual([[[['item', 'Reed arrow', 1]]], [['Reed arrow', 8]]]);
    },
  },
  {
    // Purpose (#2708): the same when the GM took the older add back with the note's own Undo: none of it is left for the
    // player's Undo, which takes the newer add.
    says: "an older add the GM took back with the note's Undo, undone after a newer add, takes the newer add",
    mirrors: walked,
    async run(ctx) {
      const { m, addThen, undoAdd } = await fiveArrows(ctx);
      const first = await addThen(3);
      await ctx.as('gm', takeBackAdded, await at(ctx, m));
      await addThen(2);
      expect([said(await notes(ctx, m)), await holds(ctx, m.wren)], `before (${ctx.side})`).toEqual([[[['item', 'Reed arrow', 2]]], [['Reed arrow', 7]]]);
      await undoAdd(first);
      expect([said(await notes(ctx, m)), await holds(ctx, m.wren)], `(${ctx.side})`).toEqual([[], [['Reed arrow', 5]]]);
    },
  },
  {
    // Purpose (#2708): of an add that was undone nothing is left, also when some of it was used before, so a take-back
    // after the Undo comes off the add that still stands.
    says: 'a take-back after an add was undone comes off the add that stands',
    mirrors: walked,
    async run(ctx) {
      const { m, arrows, addThen, undoAdd } = await fiveArrows(ctx);
      await addThen(2);
      const second = await addThen(3);
      await ctx.as('playerA', removeItem, { line: { id: arrows.id, carrier: on(m.wren) }, qty: 2, of: 10 });
      await undoAdd(second);
      expect([said(await notes(ctx, m)), await holds(ctx, m.wren)], `undone (${ctx.side})`).toEqual([[[['item', 'Reed arrow', 2]]], [['Reed arrow', 7]]]);
      await less(ctx, 'playerA', arrows, on(m.wren), 1, 7);
      expect([said(await notes(ctx, m)), await holds(ctx, m.wren)], `one back (${ctx.side})`).toEqual([[[['item', 'Reed arrow', 1]]], [['Reed arrow', 6]]]);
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
