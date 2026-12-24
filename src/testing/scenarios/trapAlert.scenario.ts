// Who learns what of a trap that sprang (M12 of the Scene build, #1796; docs/specs/scene-build.md, SB24; hard rule 5). The
// first scenario is the leak: a caught player's alert, and all a player's device can get, before the trap's row is shown
// and after it. Then: a secret condition on an alert, and the alert's put-away mark. The read rule for the log's line is
// also in supabase/tests/m12-1796-trap-state.test.ts. Invented names.
import { expect } from 'vitest';
import { groupEntries } from '../../core/events.ts';
import { addNote } from '../../core/notes.ts';
import { loadPlayerMarks, putNoticeAway } from '../../modules/expedition/playerMarks.ts';
import { disarmTrap, rearmTrap } from '../../modules/expedition/trapState.ts';
import { hideStatusPart, loadStatuses, removeStatus, showStatusPart, type StatusPart } from '../../modules/expedition/statusPlay.ts';
import { leaksIn, logRead, type Scenario, type Who } from './scenario.ts';
import { FEVER, GRIP, HIDDEN_SECONDS, NET, PIT, SOAKED, alertsOf, at, atTheChapel, everything, mirrors, newest, plainEffect, refOf, said, sceneAlertsOf, showRow, spring, undoEvent, type Caught } from './reedChapel.ts';

export const scenarios: Scenario[] = [
  {
    says: "a caught player's alert holds the damage, the effects as they see them and the typed words, and no player finds the trap by any read; once a group was shown its row its players read that it sprang and the notes on that, and never its state, its row, a disarming or an arming",
    mirrors: mirrors('the policy "events: a sprung trap waits for its row", private.trap_line_told, private.tell_caught and the policies of the three tables'),
    async run(ctx) {
      const c = await atTheChapel(ctx);
      const line = async () => (await newest(ctx, 'gm', c)).entry.main.id;
      const note = async (text: string) => ctx.as('gm', addNote, { campaignId: c.campaign.id, text, annotatesEventId: await line() });
      const sprung = await spring(ctx, c, [
        [c.wren, 2, { conditions: [{ id: FEVER.id, timer: { seconds: HIDDEN_SECONDS, unit: 'turn' }, hidden: true }, { id: SOAKED.id, timer: { seconds: 1800, unit: 'turn' } }], words: ['Save vs the cold'] }],
        [c.moss, 1],
      ]);
      const springLine = await line();
      expect((await newest(ctx, 'gm', c)).says, ctx.side).toBe(
        `The mud pit 7q caught ${c.moss.name} and ${c.wren.name}. ${c.moss.name} lost 1 HP. ${c.wren.name} lost 2 HP, has Heron fever and has Soaked. ${c.wren.name}'s alert said: “Save vs the cold”.`,
      );
      await ctx.as('gm', addNote, { campaignId: c.campaign.id, text: 'Nobody looked down.', annotatesEventId: springLine });
      const disarmed = await ctx.as('gm', disarmTrap, at(c));
      await note('A wedge under the slab.');
      const armed = await ctx.as('gm', rearmTrap, at(c));
      await note('The wedge is out.');
      const again = await spring(ctx, c);
      const againLine = await line();
      const FOR_GOOD = [
        String(PIT.row), 'trap.disarm', 'trap.rearm', 'disarmed', '"armed"', 'A wedge under the slab', 'The wedge is out', 'trap_changes', 'trap_states', disarmed.id, armed.id,
        FEVER.name, 'herons call', String(HIDDEN_SECONDS),
      ];
      // The last two: the ids of the two springs, on their own lines.
      const TOLD = ['mud pit', 'Nobody looked down', 'trap.spring', 'trap_spring_lines', sprung.id, again.id];
      const gms = await everything(ctx, 'gm', c);
      expect(leaksIn(gms, [...TOLD, String(PIT.row), 'trap.disarm', 'trap.rearm', 'A wedge under the slab']), `the GM reads it all (${ctx.side})`).toHaveLength(TOLD.length + 4);
      for (const who of ['playerA', 'playerB', 'outsider'] as const) expect(leaksIn(await everything(ctx, who, c), [...TOLD, ...FOR_GOOD]), `${who}, nothing shown (${ctx.side})`).toEqual([]);

      // The alert, as its player reads it, and as the GM's view of that player does. Nobody else has one.
      const alert = { characterId: c.wren.id, damage: 2, effects: [plainEffect(FEVER.appearsAs), { name: 'Soaked', stacks: 1, time: { seconds: 1800, unit: 'turn' } }, { words: 'Save vs the cold' }] };
      expect((await alertsOf(ctx, 'playerA', c)).map(said), ctx.side).toEqual([alert]);
      expect((await alertsOf(ctx, 'gm', c, ctx.who('playerA').userId)).map(said), `the GM's view (${ctx.side})`).toEqual([alert]);
      expect((await alertsOf(ctx, 'gm', c)).map(said), `the GM's own (${ctx.side})`).toEqual([alert]);
      for (const who of ['playerB', 'outsider'] as const) expect(await alertsOf(ctx, who, c), `${who} (${ctx.side})`).toEqual([]);
      // The players' Scene brings it in its one read (#1697), and nobody else's.
      expect((await sceneAlertsOf(ctx, 'playerA', c))?.map(said), `in the Scene (${ctx.side})`).toEqual([alert]);
      expect(await sceneAlertsOf(ctx, 'playerB', c), `in Player B's Scene (${ctx.side})`).toEqual([]);
      expect(await sceneAlertsOf(ctx, 'outsider', c), `the Scene refused (${ctx.side})`).toBeNull();
      expect(await alertsOf(ctx, 'playerB', c, ctx.who('playerA').userId), `Player B naming Player A (${ctx.side})`).toEqual([]);
      expect(await alertsOf(ctx, 'gm', c, ctx.who('outsider').userId), `the GM naming somebody who is not in the campaign (${ctx.side})`).toEqual([]);
      // The players' lines of what happened name no trap.
      const harm = groupEntries((await logRead(ctx, 'playerB', c.campaign.id)).events).find((e) => e.main.type === 'character.harmed');
      expect(harm, `everyone reads the harm (${ctx.side})`).toBeDefined();

      // Another row, then the trap's own, shown to the party alone.
      await showRow(ctx, c, NET);
      expect(leaksIn(await everything(ctx, 'playerA', c), TOLD), `another row shown (${ctx.side})`).toEqual([]);
      await showRow(ctx, c, PIT);
      expect(leaksIn(await everything(ctx, 'playerA', c), [...TOLD, ...FOR_GOOD]), `shown to Player A (${ctx.side})`).toEqual(TOLD);
      expect(leaksIn(await everything(ctx, 'playerB', c), [...TOLD, ...FOR_GOOD]), `not to Player B (${ctx.side})`).toEqual([]);
      // Undone after the show: the Undo's line follows the same rule.
      await undoEvent(ctx, c, againLine);
      expect((await newest(ctx, 'playerA', c)).says, ctx.side).toBe('Priya undid the springing of a trap.');
      expect(leaksIn(await everything(ctx, 'playerB', c), [...TOLD, ...FOR_GOOD]), `nor its Undo (${ctx.side})`).toEqual([]);
      // Player B's group is shown the row too: somebody it did not catch reads as much, and has no alert.
      await showRow(ctx, c, PIT, c.two);
      expect(leaksIn(await everything(ctx, 'playerB', c), [...TOLD, ...FOR_GOOD]), `shown to Player B (${ctx.side})`).toEqual(TOLD);
      expect(await alertsOf(ctx, 'playerB', c), ctx.side).toEqual([]);
    },
  },
  {
    says: "an alert calls a secret condition what the party reads now: its own name, or its level's, while the GM shows it, and never after it is hidden again",
    mirrors: mirrors('public.trap_alerts_for_me, private.tell_caught'),
    async run(ctx) {
      const c = await atTheChapel(ctx);
      const SECRET = [GRIP.name, ...GRIP.levels.map((l) => l.name)];
      const names = async () => {
        const alerts = await alertsOf(ctx, 'playerA', c);
        expect(await sceneAlertsOf(ctx, 'playerA', c), `in the Scene (${ctx.side})`).toEqual(alerts);
        return alerts.map((a) => a.effects.map((e) => ('name' in e ? e.name : e.words)));
      };
      const part = async (which: StatusPart, show: boolean) => {
        const [status] = (await ctx.read('gm', (db) => loadStatuses(db, c.campaign.id)))!;
        await ctx.as('gm', show ? showStatusPart : hideStatusPart, { character: refOf(c.wren), status: status!, part: which });
      };
      const caught: Caught[] = [[c.wren, 0, { conditions: [{ id: GRIP.id }] }]];
      await spring(ctx, c, caught);
      expect(await names(), ctx.side).toEqual([['Held']]);
      // Shown, it steps up on the next trap: that alert is at the second level, the first one's still at the first.
      await part('name', true);
      await part('level:1', true);
      await spring(ctx, c, caught, NET);
      expect(await names(), `shown (${ctx.side})`).toEqual([[GRIP.levels[1]!.name], [GRIP.name]]);
      await part('name', false);
      await part('level:1', false);
      expect(await names(), `hidden again (${ctx.side})`).toEqual([['Held'], ['Held']]);
      const [status] = (await ctx.read('gm', (db) => loadStatuses(db, c.campaign.id)))!;
      await ctx.as('gm', removeStatus, { character: refOf(c.wren), status: status! });
      expect(await names(), `once it has ended (${ctx.side})`).toEqual([['Held'], ['Held']]);
      for (const who of ['playerA', 'playerB'] as const) expect(leaksIn(await everything(ctx, who, c), SECRET), `${who} (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a player puts away an alert of their own and still finds it; nobody puts away another player's, one of a spring undone, or one that is not there",
    mirrors: mirrors('private.mark_for_me'),
    async run(ctx) {
      const c = await atTheChapel(ctx);
      await spring(ctx, c, [[c.wren, 1], [c.ash, 1]]);
      const [mine] = await alertsOf(ctx, 'playerA', c);
      const notice = { campaignId: c.campaign.id, kind: 'trap' as const, about: mine!.id };
      const denied = async (who: Who, about: string, why: string) => {
        const { error } = await ctx.read(who, async (db) => db.rpc('put_notice_away', { campaign: c.campaign.id, notice_kind: 'trap', notice_about: about }));
        expect(error?.code, `${who}, ${why} (${ctx.side})`).toBe('42501');
      };
      for (const who of ['playerB', 'gm', 'outsider'] as const) await denied(who, mine!.id, "Player A's");
      await denied('playerA', 'no-such-alert', 'none');
      await ctx.as('playerA', putNoticeAway, notice);
      const marks = await ctx.read('playerA', (db, user) => loadPlayerMarks(db, c.campaign.id, user.id));
      expect([...marks!.putAway], ctx.side).toEqual([`trap|${mine!.id}`]);
      expect((await alertsOf(ctx, 'playerA', c)).map((a) => a.id), `found again (${ctx.side})`).toEqual([mine!.id]);

      const [ashs] = await alertsOf(ctx, 'playerB', c);
      await undoEvent(ctx, c, (await logRead(ctx, 'gm', c.campaign.id)).events.find((e) => e.type === 'trap.spring')!.id);
      await denied('playerB', ashs!.id, 'its spring undone');
    },
  },
];
