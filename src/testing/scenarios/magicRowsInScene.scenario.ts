// What a player was shown of a magic item, in the one read of the players' Scene (#1953): the same rows, for the same
// readers, as public.magic_rows_shown gives by itself, so a device needs no read of its own. Every name is invented.
import { expect } from 'vitest';
import { hideMagicRow, showMagicRow } from '../../modules/expedition/magicItemRows.ts';
import { readSceneForPlayers } from '../../modules/expedition/sceneForPlayers.ts';
import { atTheLoft, FACE, hand, KEEN, linesOf, SLIVER, undoLast, type Loft } from './magicLoft.ts';
import { type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = { rule: 'public.scene_for_players in supabase/migrations/20261226020316_scene_1953_shown_rows_in_scene.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' };

type Answer = { refused?: boolean; tick?: number; parts?: Record<string, unknown> } | null;
const sceneOf = (ctx: ScenarioContext, who: Who, m: Loft, args: { as_player?: string } = {}) =>
  ctx.read(who, async (db) => (await db.rpc('scene_for_players', { campaign: m.campaign.id, ...args })).data as Answer);
const alone = (ctx: ScenarioContext, who: Who, m: Loft) => ctx.read(who, async (db) => (await db.rpc('magic_rows_shown', { campaign: m.campaign.id })).data);

export const scenarios: Scenario[] = [
  {
    // Purpose: each eye the GM taps is in the next answer of the one read, with a new tick, and gone with the next tap;
    // the answer holds what the read by itself holds, and nothing of a row that is not shown.
    says: 'the players’ one read holds what is shown of their magic items, and changes with each tap',
    mirrors,
    async run(ctx) {
      const m = await atTheLoft(ctx);
      await hand(ctx, m, m.wren, 0);
      const [line] = await linesOf(ctx, m, FACE);
      const before = await sceneOf(ctx, 'playerA', m);
      expect(before?.parts?.magic_rows_shown, `nothing shown (${ctx.side})`).toEqual([]);
      const named = async () => (await ctx.read('playerA', (db) => readSceneForPlayers(db, m.campaign.id))) as Exclude<Awaited<ReturnType<typeof readSceneForPlayers>>, 'refused' | null>;
      const nameNow = async () => (await named()).value.shared!.inventory!.lines.find((l) => l.id === line)!.name;
      expect(await nameNow(), `its plain name (${ctx.side})`).toBe(FACE);

      await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: KEEN.id });
      const keen = await sceneOf(ctx, 'playerA', m);
      expect(keen?.parts?.magic_rows_shown, `one property (${ctx.side})`).toEqual([{ line_id: line, name: null, properties: [{ lead: KEEN.lead, text: KEEN.text }] }]);
      expect(keen!.tick, `a new tick (${ctx.side})`).toBeGreaterThan(before!.tick!);
      expect(JSON.stringify(keen), `never the name (${ctx.side})`).not.toContain(SLIVER);

      await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: '' });
      expect(await nameNow(), `named (${ctx.side})`).toBe(SLIVER);
      for (const who of ['playerA', 'playerB'] as const) {
        expect((await sceneOf(ctx, who, m))?.parts?.magic_rows_shown, `${who}, as the read by itself (${ctx.side})`).toEqual(await alone(ctx, who, m));
      }
      // An open screen asks again only on a new tick, so the hide and its Undo must each make one.
      const tick = async () => (await sceneOf(ctx, 'playerA', m))!.tick!;
      const shownAt = await tick();
      const show = await ctx.as('gm', hideMagicRow, { ...m.dagger, rowId: '' });
      expect(await nameNow(), `hidden again (${ctx.side})`).toBe(FACE);
      const hiddenAt = await tick();
      expect(hiddenAt, `a new tick for the hide (${ctx.side})`).toBeGreaterThan(shownAt);
      await undoLast(ctx, m, show, 'item.hideRow');
      expect(await nameNow(), `the hide undone (${ctx.side})`).toBe(SLIVER);
      expect(await tick(), `a new tick for the Undo (${ctx.side})`).toBeGreaterThan(hiddenAt);
    },
  },
  {
    // Purpose: the part is the reader's own, as the lines are: the GM reading as a player gets none, and someone outside
    // the campaign is refused whole.
    says: 'the shown rows are in a player’s own read alone',
    mirrors,
    async run(ctx) {
      const m = await atTheLoft(ctx);
      await hand(ctx, m, m.wren, 0);
      await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: '' });
      const asA = await sceneOf(ctx, 'gm', m, { as_player: m.wren.ownerId! });
      expect(asA?.parts, `the GM as a player (${ctx.side})`).toBeTruthy();
      expect(asA?.parts, `the GM as a player (${ctx.side})`).not.toHaveProperty('magic_rows_shown');
      expect(await sceneOf(ctx, 'outsider', m), `outside (${ctx.side})`).toEqual({ refused: true });
    },
  },
];
