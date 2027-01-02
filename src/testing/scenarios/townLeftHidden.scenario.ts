// What an item left at a service tells, and whom (#2265; docs/specs/town.md, L7 and L8; twn-40, twn-64): before the ready day
// nothing says to a player that the GM wrote an answer; the name of a thing is its face until its name is told; and no
// other player learns that an item was left. The world: leftItems.ts. Every name is invented.
import { expect } from 'vitest';
import { carrierOf, refusal, sentences } from './buying.ts';
import { allOf, answers, atTheMender, collect, gmWaiting, leave, left, lineOf, morning, notAvailable, now, set, time, undo, waiting } from './leftItems.ts';
import { go } from './inTown.ts';
import { leaksIn, partsOf, type Scenario } from './scenario.ts';
import { moveItem, tellItem, untellItem } from '../../modules/inventory/inventory.ts';
import { askFor, boughtThing, INN, QUILL, TRUE_NAME } from './services.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2265 (…_town_2265_left_items.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2265-left-items.test.ts' });
const ANSWER = 'It shows the drowned road.';

export const scenarios: Scenario[] = [
  ...([null, 3] as const).map((days): Scenario => ({
    says: `before the ready day an answer that the GM wrote, changed or took away leaves every read of its owner, and of another player, as it was, letter by letter, with ${days === null ? 'no days' : 'days'} set; and what is refused to them is refused in the same words (twn-40)`,
    mirrors: mirrors('public.set_left_item, private.write_left_answer'),
    async run(ctx) {
      const m = await atTheMender(ctx);
      const map = await ctx.build.item(m.h.wren, { name: 'Torn map' });
      const id = await left(ctx, 'playerA', m, map.id);
      const both = async () => [await allOf(ctx, 'playerA', m), await allOf(ctx, 'playerB', m), await refusal(collect(ctx, 'playerA', m, id)), await refusal(leave(ctx, 'playerA', m, map.id))];
      await set(ctx, m, id, days);
      const none = await both();
      for (const answer of [ANSWER, 'Another road.', ANSWER]) {
        await set(ctx, m, id, days, answer);
        expect(await both(), `${days} days, ${answer} (${ctx.side})`).toEqual(none);
      }
      expect(await undo(ctx, 'gm', m, id, 'service.setReady', 'town_left_answers'), ctx.side).toBeNull();
      expect((await gmWaiting(ctx, m))![0]!.answer, ctx.side).toBe('Another road.');
      expect(await both(), `an answer undone, ${days} days (${ctx.side})`).toEqual(none);
    },
  })),
  {
    says: "the answer is nowhere a second before its day, is read by the owner alone on the day, and is hidden again when the clock goes back, with the item collected too (twn-40)",
    mirrors: mirrors('public.left_items_for_players, public.left_item_answers, private.left_ready_at'),
    async run(ctx) {
      const m = await atTheMender(ctx);
      const map = await ctx.build.item(m.h.wren, { name: 'Torn map' });
      const id = await left(ctx, 'playerA', m, map.id);
      await set(ctx, m, id, null, 'Another road.');
      await set(ctx, m, id, 3, ANSWER);
      await time(ctx, m, morning(3) - 1);
      const early = [...(await allOf(ctx, 'playerA', m)), ...(await allOf(ctx, 'playerB', m)), await refusal(collect(ctx, 'playerA', m, id))].join('');
      expect(leaksIn(early, [ANSWER, 'drowned', 'Another road', 'town_left_answers']), ctx.side).toEqual([]);
      // The answer is there on the day, and is hidden again when the clock goes back.
      await time(ctx, m, morning(3));
      expect([(await waiting(ctx, m))![0]!.answer, leaksIn((await allOf(ctx, 'playerB', m)).join(''), [ANSWER])], ctx.side).toEqual([ANSWER, []]);
      await time(ctx, m, morning(3) - 1);
      expect(leaksIn((await allOf(ctx, 'playerA', m)).join(''), [ANSWER]), ctx.side).toEqual([]);
      // Collected, and the clock back: the same.
      await time(ctx, m, morning(3));
      await collect(ctx, 'playerA', m, id);
      expect((await answers(ctx, m)).map((a) => a.answer), ctx.side).toEqual([ANSWER]);
      await time(ctx, m, morning(3) - 1);
      expect(leaksIn((await allOf(ctx, 'playerA', m)).join(''), [ANSWER]), ctx.side).toEqual([]);
    },
  },
  {
    says: "the owner takes the item back before the ready day in the same way with an answer written and with none: a refusal would tell that there is one",
    mirrors: mirrors('private.undo_left_item'),
    async run(ctx) {
      const m = await atTheMender(ctx);
      const map = await ctx.build.item(m.h.wren, { name: 'Torn map' });
      for (const answer of ['', ANSWER]) {
        const id = await left(ctx, 'playerA', m, map.id);
        await set(ctx, m, id, null, answer);
        expect(await undo(ctx, 'playerA', m, id, 'service.leaveItem'), `${answer} (${ctx.side})`).toBeNull();
        expect([await now(ctx, m), await answers(ctx, m), await answers(ctx, m, 'gm')], ctx.side).toEqual([[{ crown: 2, heron: 5 }, ['Torn map ×1']], [], []]);
        expect(leaksIn((await allOf(ctx, 'playerA', m)).join(''), [ANSWER]), ctx.side).toEqual([]);
      }
    },
  },
  {
    says: 'an unidentified thing is told by its face alone: among the things left, in the log and in what is refused; the GM alone reads what it is (L7)',
    mirrors: mirrors('private.left_item_said, public.left_items_for_gm'),
    async run(ctx) {
      const m = await atTheMender(ctx, { crown: 3 });
      const glass = await boughtThing(ctx, 'playerA', await askFor(ctx, m, 'An odd glass'));
      const id = await left(ctx, 'playerA', m, glass);
      expect((await waiting(ctx, m))![0]!.item, ctx.side).toBe('Cloudy lens');
      const whole = (await gmWaiting(ctx, m))![0]!;
      expect([whole.item, whole.trueName, whole.entry?.id], ctx.side).toEqual(['Cloudy lens', 'Lens of far fens', 'far-lens']);
      const read = async (when: string) => {
        const said = [when === 'ready' ? '' : await refusal(collect(ctx, 'playerA', m, id)), when === 'collected' ? '' : await refusal(leave(ctx, 'playerA', m, glass)), ...(await sentences(ctx, 'playerA', m))];
        for (const who of ['playerA', 'playerB'] as const) expect(leaksIn((await allOf(ctx, who, m)).join('') + said.join(''), [...TRUE_NAME, 'Lens of']), `${when}, ${who} (${ctx.side})`).toEqual([]);
        expect(said.some((s) => s?.includes('Cloudy lens')), `${when} (${ctx.side})`).toBe(true);
      };
      await read('left');
      await set(ctx, m, id, 0, 'It is old.');
      await read('ready');
      await collect(ctx, 'playerA', m, id);
      await read('collected');
    },
  },
  {
    says: 'a thing that was told, left at a service and collected, and is then hidden again: no line of the log of its leaving or its return says the name to a player; the GM reads them',
    mirrors: { rule: 'private.town_names_follow and private.name_line_hidden in supabase/migrations/20270102002110_town_last_repairs.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const m = await atTheMender(ctx, { crown: 3 });
      const glass = await boughtThing(ctx, 'playerA', await askFor(ctx, m, 'An odd glass'));
      const line = lineOf(m.h.wren, glass);
      await ctx.as('gm', tellItem, { line, fact: 'everything' });
      const id = await left(ctx, 'playerA', m, glass);
      await set(ctx, m, id, 0, 'It is old.');
      const said = async (who: 'playerA' | 'gm') => (await sentences(ctx, who, m)).filter((s) => s.includes('Lens of far fens') && !/told|tell/i.test(s)).length;
      await collect(ctx, 'playerA', m, id);
      expect(await said('playerA'), `told (${ctx.side})`).toBeGreaterThan(1);
      await ctx.as('gm', untellItem, { line, fact: 'everything' });
      for (const who of ['playerA', 'playerB'] as const) expect(leaksIn((await allOf(ctx, who, m)).join('') + (await sentences(ctx, who, m)).join(''), ['Lens of far fens']), `${who} (${ctx.side})`).toEqual([]);
      expect(await said('gm'), ctx.side).toBeGreaterThan(1);
    },
  },
  ...([['playerA', 'its player'], ['gm', 'the GM']] as const).map(([who, name]): Scenario => ({
    says: `no other player learns that an item was left by ${name}, when it is ready, that it came back or why, nor of any Undo of it: only the pack that every player may open lacks it meanwhile (L8)`,
    mirrors: mirrors('private.log_audience_inventory_lines, private.log_audience_town_left_items'),
    async run(ctx) {
      const m = await atTheMender(ctx);
      const { wren, ash } = m.h;
      await go(ctx, 'playerB', m, [ash], QUILL);
      const map = await ctx.build.item(wren, { name: 'Torn map' });
      const pages = await ctx.build.item(wren, { name: 'Loose page', qty: 3, stack: 10 });
      // Without the lines of Wren's pack, which every player at the table may open.
      const noPack = (text: string): string => JSON.stringify(JSON.parse(text, (_key, value: unknown) => (Array.isArray(value) ? value.filter((v) => !(v?.actor_id === wren.id && 'how_got' in v)) : value)));
      const read = async () => (await allOf(ctx, 'playerB', m)).map(noPack).flatMap(partsOf);
      const before = await read();
      const same = async (when: string) => {
        const had = new Set(before);
        expect((await read()).filter((part) => !had.has(part)), `${when} (${ctx.side})`).toEqual([]);
        expect(await waiting(ctx, m, { who: 'playerB' }), ctx.side).toBeNull();
        expect(await gmWaiting(ctx, m, 'playerB'), ctx.side).toBeNull();
      };
      for (const line of [map.id, pages.id]) {
        const id = await left(ctx, who, m, line);
        await same(`left, ${who}`);
        await set(ctx, m, id, 0, ANSWER);
        await same(`ready, ${who}`);
        await collect(ctx, who, m, id);
        await same(`collected, ${who}`);
        expect(await undo(ctx, who, m, id, 'service.collect'), ctx.side).toBeNull();
        await same(`collecting undone, ${who}`);
        await notAvailable(ctx, m, id);
        await same(`not available, ${who}`);
        expect(await undo(ctx, 'gm', m, id, 'service.notAvailable'), ctx.side).toBeNull();
        await same(`not available, undone, ${who}`);
        expect(await undo(ctx, 'gm', m, id, 'service.setReady'), ctx.side).toBeNull();
        expect(await undo(ctx, who, m, id, 'service.leaveItem'), ctx.side).toBeNull();
        await same(`leaving undone, ${who}`);
      }
      expect((await sentences(ctx, 'playerB', m)).filter((s) => /service|Torn map|Loose page/.test(s)), ctx.side).toEqual([]);
      // Ash's player asks for Wren's, and the answer that came to Ash with the item is theirs to read; nothing says who left it.
      const id = await left(ctx, 'playerA', m, map.id);
      await set(ctx, m, id, 0, ANSWER);
      const line = await collect(ctx, 'playerA', m, id);
      await ctx.as('playerA', moveItem, { line: { id: line, carrier: carrierOf(wren) }, to: carrierOf(ash), qty: 1, of: 1 });
      expect((await answers(ctx, m, 'playerB')).map((a) => Object.keys(a).sort()), ctx.side).toEqual([['answer', 'lineId', 'service']]);
      await go(ctx, 'playerB', m, [ash], INN);
    },
  })),
];
