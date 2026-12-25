// Treasure given from a place to someone outside the party (#1732; docs/specs/scene-build.md, SB9, "Someone else"; ruled by
// Francis, 2026-12-22; hard rule 5). The first scenario is the leak: no player reads who has it, what it was, how many, or
// that anything was given. The rest: part of a stack and of coin, what is left counted with sends and destroys, one change
// with one Undo by either door, and the name's rules. The place and its hoard are partOfAStack's. Every name is invented.
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames } from '../../core/events.ts';
import { undoLatest } from '../../core/undo.ts';
import { giveOutside, loadDestroyed, type RowUnits } from '../../modules/expedition/hoardUnits.ts';
import { ARROWS, arrows, atTheMill, COIN, destroy, left, letters, send, type Mill } from './partOfAStack.scenario.ts';
import { leaksIn, logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021546_give_1732_outside_the_party.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/give-1732-outside-the-party.test.ts' });

const MARROW = 'Old Marrow the ferryman';
const herons = (qty: number): RowUnits => ({ key: '2:coin', coin: 'heron', qty, of: 34 });
const gulls = (qty: number): RowUnits => ({ key: '2:coin', coin: 'gull', qty, of: 6 });

const gift = (m: Mill, units: RowUnits[], name: string, to = MARROW) => ({ campaignId: m.campaign.id, placeId: m.mill.id, to, units, name });
const give = (ctx: ScenarioContext, m: Mill, units: RowUnits[], name: string, to?: string) => ctx.as('gm', giveOutside, gift(m, units, name, to));
const goneRows = async (ctx: ScenarioContext, m: Mill) => (await ctx.stored('place_units_gone', { campaign_id: m.campaign.id })).map((r) => [r.row_key, r.coin, r.qty, r.given_to, r.undone]).sort();
/** The newest line of a person's log, in words. */
const newestWords = (ctx: ScenarioContext, who: Who, m: Mill) =>
  ctx.read(who, async (db, user) => {
    const { events } = (await loadLog(db, m.campaign.id, { verbose: true }))!;
    const [newest] = groupEntries(events).sort((a, b) => b.main.seq - a.main.seq);
    return describeEntry(newest!, (await loadLogNames(db, m.campaign.id, user.id))!, createAppRegistry());
  });
/** The toast's Undo of a gift, by the row it answered. */
const undoByToast = (ctx: ScenarioContext, m: Mill, id: string) =>
  ctx.read('gm', (db, user) => undoLatest(createAppRegistry(), db, user, m.campaign.id, 'find.giveOutside', { table: 'place_units_gone', id }));

export const scenarios: Scenario[] = [
  {
    // Purpose: the leak. After a gift of things and one of coin, and after an Undo of one of them, each player's whole log
    // and its names are exactly what they were before; no player reads the table, or gives, or undoes; and nothing they
    // read holds the person, the thing or the command. The GM's log holds all of it.
    says: 'keeps who has it, what it was and that it was given to the GM',
    mirrors: mirrors('policy "place units gone: the GM reads" in supabase/migrations/20261226021544_m5_1659_part_of_a_stack.sql; public.give_treasure_outside'),
    run: async (ctx) => {
      const m = await atTheMill(ctx);
      const before = { playerA: await logRead(ctx, 'playerA', m.campaign.id), playerB: await logRead(ctx, 'playerB', m.campaign.id) };
      await give(ctx, m, [arrows(5)], 'Reed arrows');
      const coin = await give(ctx, m, [herons(10)], '34 herons');
      const line = await newestLine(ctx, { campaignId: m.campaign.id, table: 'place_units_gone', id: coin.id }, 'find.giveOutside');
      const secrets = [MARROW, 'Reed arrows', '34 herons', 'find.giveOutside', 'place_units_gone', m.mill.id];
      const check = async (when: string) => {
        for (const who of ['playerA', 'playerB'] as const) {
          const log = await logRead(ctx, who, m.campaign.id);
          expect([when, who, leaksIn(log.all, secrets)]).toEqual([when, who, []]);
          expect(log.all, `${who} reads no new line ${when} (${ctx.side})`).toBe(before[who].all);
          expect(await ctx.read(who, (db) => loadDestroyed(db, m.campaign.id))).toEqual([]);
        }
      };
      await check('after the gifts');
      await ctx.refused('playerA', giveOutside, gift(m, [arrows(1)], 'Reed arrows'));
      const refusal = await ctx.undo('playerA', { campaignId: m.campaign.id, eventId: line }).then(() => 'undone', (e: Error) => e.message);
      expect(refusal).not.toBe('undone');
      expect(leaksIn(refusal, secrets)).toEqual([]);
      await ctx.undo('gm', { campaignId: m.campaign.id, eventId: line });
      await check('after the Undo');
      expect(leaksIn((await logRead(ctx, 'gm', m.campaign.id)).all, secrets)).toEqual(secrets);
    },
  },
  {
    // Purpose: a stack goes in part, and coin too, two kinds at once; what is not given stays at the place. The GM's log
    // names the person, the thing and the place.
    says: 'gives part of a stack, and part of the coin, and keeps the rest at the place',
    mirrors: mirrors('public.give_treasure_outside'),
    run: async (ctx) => {
      const m = await atTheMill(ctx);
      await give(ctx, m, [arrows(5)], 'Reed arrows');
      expect(await left(ctx, 'gm', m)).toEqual([7, 3, 34]);
      expect(await newestWords(ctx, 'gm', m)).toBe('You gave Reed arrows ×5 to Old Marrow the ferryman, at The Drowned Mill.');
      await give(ctx, m, [herons(10), gulls(2)], 'A purse of coin');
      expect(await left(ctx, 'gm', m)).toEqual([7, 3, 24]);
      expect(await goneRows(ctx, m)).toEqual([['0:thing', null, 5, MARROW, false], ['2:coin', 'gull', 2, MARROW, false], ['2:coin', 'heron', 10, MARROW, false]]);
      // Nobody the app tracks has any of it.
      expect(await ctx.stored('inventory_lines', { campaign_id: m.campaign.id })).toEqual([]);
    },
  },
  {
    // Purpose: units given away, sent to the party and destroyed count together: each of the three is refused more than
    // the other two left, things and coin, and a row sent whole by an older device has nothing left to give.
    says: 'counts what was given away with what was sent and destroyed',
    mirrors: mirrors('private.check_units_left'),
    run: async (ctx) => {
      const m = await atTheMill(ctx);
      await send(ctx, m, m.wren, [ARROWS, COIN], (units) => (units.coin ? 20 : 4));
      await destroy(ctx, m, arrows(3), 'Reed arrows');
      await expect(give(ctx, m, [arrows(6)], 'Reed arrows')).rejects.toThrow('Only 5 left.');
      await expect(give(ctx, m, [herons(15)], '34 herons')).rejects.toThrow('Only 14 left.');
      await give(ctx, m, [arrows(4)], 'Reed arrows');
      await give(ctx, m, [herons(12)], '34 herons');
      await expect(send(ctx, m, m.ash, [ARROWS], () => 2)).rejects.toThrow('Only 1 left.');
      await expect(send(ctx, m, m.ash, [COIN], () => 3)).rejects.toThrow('Only 2 left.');
      await expect(destroy(ctx, m, arrows(2), 'Reed arrows')).rejects.toThrow('Only 1 left.');
      expect(await left(ctx, 'gm', m)).toEqual([1, 3, 2]);
      // One refused row, and nothing of the gift is written.
      const rows = await goneRows(ctx, m);
      await expect(give(ctx, m, [letters(1), arrows(2)], 'Odds and ends')).rejects.toThrow('Only 1 left.');
      expect(await goneRows(ctx, m)).toEqual(rows);
    },
  },
  {
    // Purpose: one gift is one logged change with one Undo, however many rows it took. The toast's Undo and the log's leave
    // the same state, every unit back at the place to give again; an undone gift stays undone.
    says: 'is one change with one Undo, by the toast or by the log',
    mirrors: mirrors('public.give_treasure_outside; public.undoable_makings'),
    run: async (ctx) => {
      const m = await atTheMill(ctx);
      const units = [arrows(12), herons(34), gulls(6)];
      const lineOf = (id: string) => newestLine(ctx, { campaignId: m.campaign.id, table: 'place_units_gone', id }, 'find.giveOutside');
      const undone = [['0:thing', null, 12, MARROW, true], ['2:coin', 'gull', 6, MARROW, true], ['2:coin', 'heron', 34, MARROW, true]];

      const first = await give(ctx, m, units, 'The whole hoard');
      const lines = await ctx.stored('events', { campaign_id: m.campaign.id, type: 'find.giveOutside' });
      expect([lines.length, new Set(lines.map((e) => e.request_id)).size, new Set(lines.map((e) => e.audience))]).toEqual([3, 1, new Set(['gm'])]);
      expect(await left(ctx, 'gm', m)).toEqual([0, 3, 0]);
      expect(await undoByToast(ctx, m, first.id)).toMatchObject({ kind: 'undone', result: { ok: true } });
      expect([await left(ctx, 'gm', m), await goneRows(ctx, m)]).toEqual([[12, 3, 34], undone]);

      const second = await give(ctx, m, units, 'The whole hoard');
      const line = await lineOf(second.id);
      await ctx.undo('gm', { campaignId: m.campaign.id, eventId: line });
      expect([await left(ctx, 'gm', m), await goneRows(ctx, m)]).toEqual([[12, 3, 34], [...undone, ...undone].sort()]);
      await send(ctx, m, m.ash, [ARROWS, COIN]);
      const back = (await ctx.stored('events', { campaign_id: m.campaign.id, target_table: 'place_units_gone' })).find((e) => e.reverts_event_id === line)!;
      await expect(ctx.undo('gm', { campaignId: m.campaign.id, eventId: String(back.id) })).rejects.toThrow();
      expect(await left(ctx, 'gm', m)).toEqual([0, 3, 0]);
    },
  },
  {
    // Purpose: the person's name is trimmed, never empty, and at most 100 characters: one of 100 is kept whole, and one of
    // 101 is refused, not cut. A gift of nothing is refused, and nothing is written by any refusal.
    says: 'asks for a name, and keeps a long one whole up to its limit',
    mirrors: mirrors('public.give_treasure_outside'),
    run: async (ctx) => {
      const m = await atTheMill(ctx);
      const long = 'Marrow '.repeat(15).slice(0, 99) + 'w';
      await expect(give(ctx, m, [arrows(1)], 'Reed arrows', '   ')).rejects.toThrow('Say who or what it goes to.');
      await expect(give(ctx, m, [arrows(1)], 'Reed arrows', `${long}s`)).rejects.toThrow('A name is at most 100 characters.');
      await expect(give(ctx, m, [], 'Reed arrows')).rejects.toThrow('Choose something to send.');
      await expect(give(ctx, m, [arrows(1), arrows(2)], 'Reed arrows')).rejects.toThrow('How many must be a whole number, 1 or more.');
      expect(await goneRows(ctx, m)).toEqual([]);
      await give(ctx, m, [arrows(1)], 'Reed arrows', `  ${long}  `);
      expect(await goneRows(ctx, m)).toEqual([['0:thing', null, 1, long, false]]);
      expect(await newestWords(ctx, 'gm', m)).toBe(`You gave Reed arrows to ${long}, at The Drowned Mill.`);
    },
  },
];
