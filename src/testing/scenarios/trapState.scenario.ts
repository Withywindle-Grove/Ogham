// A trap armed, sprung and disarmed (M12 of the Scene build, #1796; docs/specs/scene-build.md, SB24): each state with each
// command; who may be caught, and what each alert says; all of it or none, with one Undo; a repeat and two devices; a pack
// update, a name the pack keeps, and a hazard with no row; the GM's alone. Who learns what of it is trapAlert.scenario.ts's.
// Invented names.
import { expect } from 'vitest';
import { runCommand } from '../../core/commands.ts';
import { describeEntry, groupEntries, loadLogNames } from '../../core/events.ts';
import { latestChange } from '../../core/undo.ts';
import { setHp } from '../../modules/characters/hp.ts';
import { recordCheck } from '../../modules/expedition/reminderPlay.ts';
import { trapKey } from '../../modules/expedition/traps.ts';
import { disarmTrap, rearmTrap, springTrap, type TrapChange, type TrapState } from '../../modules/expedition/trapState.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, logRead, type Scenario } from './scenario.ts';
import { CHANGED, DAMP, DARTS, GONE, NET, PIT, SINGED, SOAKED, alertsOf, at, atTheChapel, chapelPack, everything, kept, mirrors, newest, plainEffect, refOf, refusal, registry, said, showRow, spring, springOf, stateOf, undoEvent, type Caught } from './reedChapel.ts';

export const scenarios: Scenario[] = [
  {
    says: "a trap with no record is armed, an old answer sets no state, and each command takes only the states it may: Spring an armed trap, Disarm an armed or a sprung one, Re-arm a disarmed or a sprung one, for every group alike",
    mirrors: mirrors('private.trap_state_now, private.trap_step_ok, private.keep_trap_change'),
    async run(ctx) {
      const c = await atTheChapel(ctx);
      await ctx.as('gm', recordCheck, { campaignId: c.campaign.id, record: { checkKey: trapKey(c.visit.id, 'hazard-0'), name: String(PIT.name), source: 'location', outcome: 'hit', modifiers: [], secret: true } });
      expect(await stateOf(ctx, c), `an old "sprung" (${ctx.side})`).toBe('armed');
      const commands = { sprung: () => spring(ctx, c), disarmed: () => ctx.as('gm', disarmTrap, at(c)), armed: () => ctx.as('gm', rearmTrap, at(c)) };
      const reach: Record<TrapState, (() => Promise<TrapChange>)[]> = { armed: [], disarmed: [commands.disarmed], sprung: [commands.sprung] };
      const refused: Partial<Record<TrapState, Partial<Record<TrapState, string>>>> = {
        armed: { armed: 'That trap is armed already.' },
        disarmed: { disarmed: 'That trap is disarmed already.', sprung: 'That trap is disarmed. Arm it first.' },
        sprung: { sprung: 'That trap is sprung already.' },
      };
      for (const from of ['armed', 'disarmed', 'sprung'] as const) {
        for (const to of ['armed', 'disarmed', 'sprung'] as const) {
          const says = `${from} to ${to} (${ctx.side})`;
          for (const step of reach[from]) await step();
          expect(await stateOf(ctx, c), says).toBe(from);
          const words = refused[from]?.[to];
          if (words) {
            const before = await kept(ctx, c);
            await expect(commands[to](), says).rejects.toThrow(words);
            expect(await kept(ctx, c), says).toEqual(before);
          } else {
            expect(await commands[to](), says).toMatchObject({ state: to, placeId: c.chapel.id, rowId: PIT.row, trapName: PIT.name });
            expect(await stateOf(ctx, c), says).toBe(to);
          }
          // Back to armed for the next pair.
          if ((await stateOf(ctx, c)) !== 'armed') await commands.armed();
        }
      }
      expect(await stateOf(ctx, c, NET), `another trap of the place (${ctx.side})`).toBe('armed');
      // The party's pit, sprung, is sprung for group 2 as well.
      await spring(ctx, c, [[c.wren, 0]]);
      expect(await refusal(ctx, springOf(c, [[c.ash, 1]])), ctx.side).toBe('That trap is sprung already.');
      expect((await newest(ctx, 'gm', c)).says, ctx.side).toBe(`The mud pit 7q caught ${c.wren.name}.`);
      await commands.disarmed();
      expect((await newest(ctx, 'gm', c)).says, ctx.side).toBe('You disarmed a trap: The mud pit 7q.');
      await commands.armed();
      const { entry, says } = await newest(ctx, 'gm', c);
      expect(says, ctx.side).toBe('You armed a trap again: The mud pit 7q.');
      await undoEvent(ctx, c, entry.main.id);
      expect([await stateOf(ctx, c), (await newest(ctx, 'gm', c)).says], ctx.side).toEqual(['disarmed', "You undid a change of a trap's state."]);
    },
  },
  {
    says: "a trap may catch nobody, or do no damage, or give an effect or typed words alone; each caught character of a player has an alert of their own, and a hireling, an animal and somebody not caught have none",
    mirrors: mirrors('public.spring_trap, private.tell_caught'),
    async run(ctx) {
      const c = await atTheChapel(ctx);
      const round = async (people: Caught[]) => {
        await spring(ctx, c, people);
        const { says } = await newest(ctx, 'gm', c);
        await ctx.as('gm', rearmTrap, at(c));
        return says;
      };
      expect(await round([]), ctx.side).toBe('The mud pit 7q was sprung. It caught no one.');
      expect(await round([[c.moss, 2], [c.heron, 1, { words: ['It flaps off'] }]]), ctx.side).toBe(
        `The mud pit 7q caught ${c.heron.name} and ${c.moss.name}. ${c.heron.name} lost 1 HP. ${c.moss.name} lost 2 HP. ${c.heron.name}'s alert said: “It flaps off”.`,
      );
      // A hireling that a player hired is no character of theirs, and nor is an animal of theirs.
      const hired = await ctx.build.character(c.campaign, { owner: 'playerA', name: 'Osier, hired by Wren', kind: 'hireling' });
      const tame = await ctx.build.character(c.campaign, { owner: 'playerA', name: 'Tuft, a tame otter', kind: 'animal' });
      await round([[hired, 1], [tame, 1]]);
      expect(await alertsOf(ctx, 'gm', c), `no player's character, no alert (${ctx.side})`).toEqual([]);

      const wrens: [Caught, ReturnType<typeof said>][] = [
        [[c.wren, 0], { characterId: c.wren.id, damage: 0, effects: [] }],
        [[c.wren, 3], { characterId: c.wren.id, damage: 3, effects: [] }],
        [[c.wren, 0, { conditions: [{ id: SOAKED.id }] }], { characterId: c.wren.id, damage: 0, effects: [plainEffect('Soaked')] }],
        [[c.wren, 0, { words: ['  Save vs the cold ', ' '] }], { characterId: c.wren.id, damage: 0, effects: [{ words: 'Save vs the cold' }] }],
        [[c.wren, 0, { conditions: [{ id: SINGED.id, timer: { seconds: 600, unit: 'turn' } }] }], { characterId: c.wren.id, damage: 0, effects: [{ name: 'Singed', stacks: 1, time: { seconds: 600, unit: 'turn' } }] }],
        // One more stack, on the time it had; and Soaked, had already, is not put on again.
        [[c.wren, 0, { conditions: [{ id: SINGED.id, timer: { seconds: 900, unit: 'turn' } }, { id: SOAKED.id }] }], { characterId: c.wren.id, damage: 0, effects: [plainEffect('Singed', 2)] }],
      ];
      for (const [who, alert] of wrens) {
        await round([who]);
        expect(said((await alertsOf(ctx, 'playerA', c))[0]!), ctx.side).toEqual(alert);
      }
      expect(await alertsOf(ctx, 'playerA', c), ctx.side).toHaveLength(wrens.length);
      // One that lasts until a rest (#1954): its row says so, as a rule's does, but not for a length the GM keeps; the
      // alert names no time for either.
      await round([[c.teasel, 0, { conditions: [{ id: SOAKED.id, untilRest: true }, { id: SINGED.id, untilRest: true, hidden: true }] }]]);
      expect(said((await alertsOf(ctx, 'playerA', c))[0]!), ctx.side).toEqual({ characterId: c.teasel.id, damage: 0, effects: [plainEffect('Soaked'), plainEffect('Singed')] });
      expect((await ctx.stored('character_statuses', { actor_id: c.teasel.id })).map((s) => [s.name, s.until_rest, s.ends_at]).sort(), ctx.side).toEqual([['Singed', false, null], ['Soaked', true, null]]);

      await round([[c.wren, 1], [c.teasel, 2], [c.ash, 1]]);
      const both = (await alertsOf(ctx, 'playerA', c)).slice(0, 2).map(said);
      expect(both.sort((a, b) => a.damage - b.damage), `two characters, two alerts (${ctx.side})`).toEqual([{ characterId: c.wren.id, damage: 1, effects: [] }, { characterId: c.teasel.id, damage: 2, effects: [] }]);
      expect((await alertsOf(ctx, 'playerB', c)).map(said), `their own alone (${ctx.side})`).toEqual([{ characterId: c.ash.id, damage: 1, effects: [] }]);
    },
  },
  {
    says: 'a spring is all of it or none, one Undo by the toast or by any line takes back the state, the harm, the statuses and the alerts, and neither an Undo nor its own Undo passes a later change',
    mirrors: mirrors('public.spring_trap, private.trap_change_rules'),
    async run(ctx) {
      const c = await atTheChapel(ctx);
      const before = await kept(ctx, c);
      const people: Caught[] = [[c.wren, 2, { conditions: [{ id: SOAKED.id }], words: ['Cold!'] }], [c.moss, 1]];
      const refusals: [string, Caught[], string][] = [
        ['somebody who is not there', [...people, [{ ...c.ash, id: crypto.randomUUID() }, 1]], "Somebody there isn't in play in this campaign. Look at the Scene and try again."],
        ['somebody twice', [...people, [c.wren, 1]], 'Somebody is named twice there. Name each person once.'],
        ['half a hit point', [...people, [c.ash, 1.5]], "That harm can't be read."],
        ['healing', [...people, [c.ash, -1]], "That harm can't be read."],
        ['a condition the setting lacks', [...people, [c.ash, 0, { conditions: [{ id: 'marsh-lung' }] }]], "That condition isn't in this campaign's setting rules. Read the setting again and pick it there."],
        ['one condition twice', [...people, [c.ash, 0, { conditions: [{ id: SOAKED.id }, { id: SOAKED.id }] }]], 'One condition is there twice for the same person. Put it on once.'],
        ['too many words', [...people, [c.ash, 0, { words: ['x'.repeat(201)] }]], 'An alert holds up to 10 lines of your own, each up to 200 characters.'],
      ];
      for (const [what, caught, words] of refusals) {
        expect(await refusal(ctx, springOf(c, caught)), `${what} (${ctx.side})`).toBe(words);
        expect(await kept(ctx, c), `${what} (${ctx.side})`).toEqual(before);
      }
      // A key no device of ours sends.
      for (const more of [{ note: 'by the pit' }, { statuses: [{ name: 'Cursed' }] }, { words: [{ trap: 'pit' }] }, { conditions: null }]) {
        const { error } = await ctx.read('gm', async (db) => db.rpc('spring_trap', { campaign: c.campaign.id, place: c.chapel.id, book_row: String(PIT.row), people: [{ actor: c.wren.id, damage: 1, ...more }] }));
        expect(error?.message, `${JSON.stringify(more)} (${ctx.side})`).toBe("That harm can't be read.");
      }
      expect(await kept(ctx, c), ctx.side).toEqual(before);

      const doors: ((done: TrapChange) => Promise<string>)[] = [
        async (done) => String(await ctx.read('gm', (db, user) => latestChange(db, c.campaign.id, 'trap.spring', user.id, { table: 'trap_changes', id: done.id }))),
        async () => (await newest(ctx, 'gm', c)).entry.main.id,
        // A line of the harm, which a player reads too.
        async () => (await newest(ctx, 'playerB', c)).entry.main.id,
      ];
      for (const [n, door] of doors.entries()) {
        const says = `door ${n + 1} (${ctx.side})`;
        const done = await spring(ctx, c, people);
        const now = await kept(ctx, c);
        expect([now.changes.length, now.lines.length, now.alerts.length, now.statuses.length], says).toEqual([1, 1, 1, 1]);
        await expect(undoEvent(ctx, c, await door(done), 'playerA'), `a player's Undo, ${says}`).rejects.toThrow();
        expect(await kept(ctx, c), says).toEqual(now);
        await undoEvent(ctx, c, await door(done));
        expect(await kept(ctx, c), says).toEqual(before);
        expect([await stateOf(ctx, c), await alertsOf(ctx, 'playerA', c)], says).toEqual(['armed', []]);
      }
      expect((await newest(ctx, 'gm', c)).says, ctx.side).toBe(`You undid what a trap did to ${c.moss.name} and ${c.wren.name}.`);
      expect((await newest(ctx, 'playerA', c)).says, ctx.side).toBe(`Priya undid the harm to ${c.moss.name} and ${c.wren.name}.`);

      // The Undo undone puts it all back; and is refused once the trap has another state that stands.
      const undoLine = (await newest(ctx, 'gm', c)).entry.main.id;
      await undoEvent(ctx, c, undoLine);
      const back = await kept(ctx, c);
      expect([await stateOf(ctx, c), back.alerts.length, back.statuses.length], `put back (${ctx.side})`).toEqual(['sprung', 1, 1]);
      const springLine = (await logRead(ctx, 'gm', c.campaign.id)).events.filter((e) => e.type === 'trap.spring' && e.targetTable === 'trap_changes').sort((a, b) => Number(b.seq) - Number(a.seq))[0]!.id;
      await ctx.as('gm', disarmTrap, at(c));
      const later = await kept(ctx, c);
      await expect(undoEvent(ctx, c, springLine), `disarmed since (${ctx.side})`).rejects.toThrow(/changed since|already undone/);
      expect(await kept(ctx, c), ctx.side).toEqual(later);

      // Somebody hurt again since: nothing of it is undone.
      const net = await spring(ctx, c, [[c.wren, 1]], NET);
      const netLine = (await newest(ctx, 'gm', c)).entry.main.id;
      await ctx.as('gm', setHp, { character: refOf(c.wren), hpCurrent: 1 });
      await expect(undoEvent(ctx, c, netLine), `hurt since (${ctx.side})`).rejects.toThrow(CHANGED);
      expect([await stateOf(ctx, c, NET), (await kept(ctx, c)).changes.map((t) => t.id).includes(net.id)], ctx.side).toEqual(['sprung', true]);
    },
  },
  {
    says: 'a repeat of the request changes nothing and answers the same change, and of two devices that spring at once one does',
    mirrors: mirrors('public.spring_trap'),
    async run(ctx) {
      const c = await atTheChapel(ctx);
      const send = (requestId: string, trap: Row = PIT) => ctx.read('gm', (db, user) => runCommand(registry, db, user, springTrap, springOf(c, [[c.wren, 1]], trap), { requestId }));
      const one = crypto.randomUUID();
      const [first, again] = await Promise.all([send(one), send(one)]);
      expect(first, ctx.side).toMatchObject({ ok: true });
      expect(again, `the same change (${ctx.side})`).toEqual(first);
      expect(await send(one), ctx.side).toEqual(first);
      expect((await alertsOf(ctx, 'playerA', c)).length, ctx.side).toBe(1);
      const two = await Promise.all([send(crypto.randomUUID(), NET), send(crypto.randomUUID(), NET)]);
      expect(two.map((r) => (r.ok ? 'sprung' : r.message)).sort(), ctx.side).toEqual(['That trap is sprung already.', 'sprung']);
      expect((await ctx.stored('actors', { id: c.wren.id }))[0]!.hp_current, `hurt once by each trap (${ctx.side})`).toBe(4);
      const same = crypto.randomUUID();
      const arm = () => ctx.read('gm', (db, user) => runCommand(registry, db, user, rearmTrap, at(c), { requestId: same }));
      expect(await arm(), ctx.side).toEqual(await arm());
    },
  },
  {
    says: "a trap keeps its state when a pack update moves its hazard, a hazard with no row or no longer there is no trap, and a name the pack keeps for the GM is told to no player",
    mirrors: mirrors('private.trap_in_place'),
    async run(ctx) {
      const c = await atTheChapel(ctx);
      await spring(ctx, c, [[c.wren, 0]], DARTS);
      expect((await newest(ctx, 'gm', c)).says, ctx.side).toBe(`The reed darts 7z caught ${c.wren.name}.`);
      await showRow(ctx, c, DARTS);
      const told = groupEntries((await logRead(ctx, 'playerA', c.campaign.id)).events).find((e) => e.main.type === 'trap.spring')!;
      const says = await ctx.read('playerA', async (db, user) => describeEntry(told, await loadLogNames(db, c.campaign.id, user.id), registry));
      expect(says, ctx.side).toBe(`A trap caught ${c.wren.name}.`);
      expect(leaksIn(await everything(ctx, 'playerA', c), [String(DARTS.name)]), ctx.side).toEqual([]);

      for (const rowId of ['', 'no-such-row', 'arrive ']) {
        const { error } = await ctx.read('gm', async (db) => db.rpc('change_trap', { campaign: c.campaign.id, place: c.chapel.id, book_row: rowId, to_state: 'disarmed' }));
        expect(error?.message ?? 'done', `${rowId} (${ctx.side})`).toBe(rowId === 'arrive ' ? 'done' : GONE);
      }
      const odd = await ctx.read('gm', async (db) => db.rpc('change_trap', { campaign: c.campaign.id, place: c.chapel.id, book_row: String(PIT.row), to_state: 'sprung' }));
      expect(odd.error?.message, `Spring by the other call (${ctx.side})`).toBe("That isn't a state to put a trap in.");

      // A place that keeps its hazards, or all of itself, for the GM names no trap to players either.
      const line = async (done: TrapChange) => (await ctx.stored('trap_spring_lines', { change_id: done.id })).map((l) => l.trap_name);
      await spring(ctx, c, [], NET);
      const vaults: Row[] = [['crypt', ['hazards']], ['loft', true], ['porch', ['summary']]].map(([id, gmOnly]) => ({ id, name: `The ${String(id)}`, type: 'location', summary: 'Dry.', hazards: [NET], gmOnly, gm: { text: { blocks: [{ id: NET.row, p: 'A cord.' }] } } }));
      const vaultPack = await ctx.as('gm', importPack, { pack: chapelPack([], '1.0.0', vaults) });
      await ctx.as('gm', attachPack, { campaignId: c.campaign.id, packId: vaultPack });
      const named: Record<string, unknown> = {};
      for (const { id, name } of vaults) {
        const place = await ctx.build.place(c.campaign, { name: String(name), pack_id: vaultPack, pack_entry_id: String(id) });
        const done = await ctx.as('gm', springTrap, { campaignId: c.campaign.id, placeId: place.id, rowId: String(NET.row), people: [] });
        named[String(id)] = [done.trapName, ...(await line(done))];
      }
      expect(named, ctx.side).toEqual({ crypt: [NET.name, null], loft: [NET.name, null], porch: [NET.name, NET.name] });

      await ctx.as('gm', updatePack, { packId: c.packId, ownerUserId: ctx.who('gm').userId, pack: chapelPack([DARTS, DAMP, NET], '1.1.0') });
      expect([await stateOf(ctx, c, NET), await stateOf(ctx, c, DARTS)], `after the update (${ctx.side})`).toEqual(['sprung', 'disarmed']);
      await expect(ctx.as('gm', disarmTrap, at(c)), `the pit is gone from the pack (${ctx.side})`).rejects.toThrow(GONE);
      await ctx.as('gm', rearmTrap, at(c, NET));
    },
  },
  {
    says: 'the three commands are the GM\'s: a player, their own character caught or not, and an outsider are refused',
    mirrors: mirrors('public.spring_trap, public.change_trap'),
    async run(ctx) {
      const c = await atTheChapel(ctx);
      const before = await kept(ctx, c);
      for (const who of ['playerA', 'playerB', 'outsider'] as const) {
        await ctx.refused(who, springTrap, springOf(c, [[c.wren, 1]]));
        await ctx.refused(who, disarmTrap, at(c));
        await ctx.refused(who, rearmTrap, at(c));
        const answers = await ctx.read(who, async (db) => [
          (await db.rpc('spring_trap', { campaign: c.campaign.id, place: c.chapel.id, book_row: String(PIT.row), people: [] })).error,
          (await db.rpc('change_trap', { campaign: c.campaign.id, place: c.chapel.id, book_row: 'no-such-row', to_state: 'disarmed' })).error,
        ]);
        expect(answers.map((e) => e?.code), `${who} (${ctx.side})`).toEqual(['42501', '42501']);
      }
      expect(await kept(ctx, c), ctx.side).toEqual(before);
    },
  },
];
