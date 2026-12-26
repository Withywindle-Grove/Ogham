// The player moves skill points after approval (PLT11, #1826, migration PM3; ptb-26): in one change the owner lowers one
// skill and raises another, the database checks the sum and each limit by the campaign's own setting, and the GM reads it
// in the note on what a player added (#1825) and can take it back. Every name and number is invented.
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { describeEntry, groupEntries, loadLogNames } from '../../core/events.ts';
import { undoLatest } from '../../core/undo.ts';
import { editCharacter, toCharacterRef, type CharacterRef } from '../../modules/characters/commands.ts';
import type { Expertise } from '../../modules/characters/expertise.ts';
import { movePoints } from '../../modules/characters/movePoints.ts';
import { loadAddedNotes, putAddedAway, takeBackAdded } from '../../modules/inventory/addedNotes.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261230000050_ptb_1826_move_points.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/ptb-1826-move-points.test.ts' });

const registry = createAppRegistry();
const NONE = 'This class has no points to move.';
const TOO_MANY = 'That is more points than this character has.';
const PAST_BEST = 'That puts more points on a skill than it can take.';
const NOT_THEIRS = "Points go on the class's own skills.";
const LATEST = "That's changed since. Here's the latest.";

const names = { WL: 'Wick lore', SB: 'Soft boots', RC: 'Reed climbing' };
const POINTS = { atStart: 3, perLevel: 1, base: 1, best: 3, name: 'Knack' };

/** Five classes: points by the class's own option, by a patch, downward, none, and by an option that needs another one. */
function knackPack() {
  const read = readPackJson(JSON.stringify({
    format: 'tabletop-pack', formatVersion: 2,
    meta: { id: 'lamp-rules', name: 'Lamp rules', version: '1.0.0', kind: 'setting' },
    rulesSets: [{ id: 'lamp-rules', name: 'Lamp rules', skills: [{ id: 'HW', name: 'Hush walk', rollMode: 'equal-or-over' }] }],
    options: [
      { id: 'knacks', name: 'Knacks', default: 'on', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] },
      { id: 'odd-knacks', name: 'Odd knacks', default: 'on', requires: { knacks: 'on' }, choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] },
    ],
    classes: [
      { id: 'lamplighter', name: 'Lamplighter', skills: { die: 'd6', rollMode: 'x-in-6', names }, byOption: { 'knacks=on': { skills: { points: POINTS } } } },
      { id: 'ferrier', name: 'Ferrier', skills: { die: 'd6', rollMode: 'x-in-6', byLevel: [{ level: 1, WL: 1, SB: 1, RC: 1 }] } },
      { id: 'hush-warden', name: 'Hush warden', skills: { die: 'd6', rollMode: 'equal-or-over', names: { HW: 'Hush walk', WL: 'Wick lore' }, points: { ...POINTS, base: 6, best: 4 } } },
      { id: 'eel-catcher', name: 'Eel catcher', skills: { die: 'd6', rollMode: 'x-in-6', names }, byOption: { 'knacks=off': { skills: { points: POINTS } } } },
      { id: 'odd-one', name: 'Odd one', skills: { die: 'd6', rollMode: 'x-in-6', names }, byOption: { 'odd-knacks=on': { skills: { points: POINTS } } } },
    ],
    patches: [{ id: 'ferrier-knacks', name: 'Ferrier knacks', byOption: 'knacks=on', match: { kind: 'class', ids: ['ferrier'] }, change: { 'skills.points': POINTS } }],
  }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** A second pack with an option of the same id as the first's, off where that one is on. */
function otherKnacks() {
  const read = readPackJson(JSON.stringify({
    format: 'tabletop-pack', formatVersion: 2,
    meta: { id: 'wick-notes', name: 'Wick notes', version: '1.0.0', kind: 'setting' },
    options: [{ id: 'odd-knacks', name: 'Odd knacks', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] }],
  }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

interface Desk {
  campaignId: string;
  id: string;
  character: CharacterRef;
  now(): Promise<Expertise>;
  move(points: Expertise, seen?: Expertise, who?: Who): Promise<CharacterRef>;
  /** The words of a refused move; null when it goes through. */
  why(points: Expertise): Promise<string | null>;
  line(): Promise<string>;
}

/** Player A's Wren, level 1 unless said, with the points already on her. */
async function desk(ctx: ScenarioContext, classRef: string, expertise: Expertise, values: Record<string, unknown> = {}): Promise<Desk> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens', level: 1, classes: [{ classRef, level: 1, xp: 0 }], expertise, ...values });
  const packId = await ctx.as('gm', importPack, { pack: knackPack() });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const row = async () => (await ctx.stored('actors', { id: wren.id }))[0]!;
  const character = toCharacterRef((await row()) as unknown as Parameters<typeof toCharacterRef>[0]);
  const now = async () => (await row()).expertise as Expertise;
  return {
    campaignId: campaign.id, id: wren.id, character, now,
    move: async (points, seen, who = 'playerA') => ctx.as(who, movePoints, { character, seen: seen ?? (await now()), points }),
    why: async (points) => {
      const seen = await now();
      const result = await ctx.read('playerA', (db, user) => runCommand(registry, db, user, movePoints, { character, seen, points }));
      if (!result.ok) expect(await now(), `nothing written (${ctx.side})`).toEqual(seen);
      return result.ok ? null : result.message;
    },
    line: () => newestLine(ctx, { campaignId: campaign.id, table: 'actors', id: wren.id }, 'character.movePoints'),
  };
}

const notes = async (ctx: ScenarioContext, d: Desk, who: Who = 'gm') => (await ctx.read(who, (db) => loadAddedNotes(db, d.campaignId)))!;
const said = async (ctx: ScenarioContext, d: Desk) => (await notes(ctx, d)).map((n) => n.things.map((t) => [t.kind, t.what, t.qty, t.actorId === d.id]).sort());
const asked = async (ctx: ScenarioContext, d: Desk) => ({ campaignId: d.campaignId, playerUserId: ctx.who('playerA').userId, through: (await notes(ctx, d))[0]!.through });

export const scenarios: Scenario[] = [
  {
    // Purpose: the owner lowers one skill and raises another in one change, logged as one line by its own name, whichever
    // way the setting switches the class's points on (its own option, a patch).
    says: 'the owner of an approved character lowers one skill and raises another in one change',
    mirrors: mirrors('public.move_skill_points, private.guard_expertise'),
    async run(ctx) {
      for (const classRef of ['lamplighter', 'ferrier']) {
        const d = await desk(ctx, classRef, { WL: 2, SB: 1 });
        await d.move({ WL: 1, SB: 1, RC: 1 });
        expect(await d.now(), `${classRef} (${ctx.side})`).toEqual({ WL: 1, SB: 1, RC: 1 });
        const lines = (await ctx.stored('events', { campaign_id: d.campaignId, target_table: 'actors' })).filter((e) => e.type === 'character.movePoints');
        expect(lines, `one line (${ctx.side})`).toHaveLength(1);
        expect(lines[0]).toMatchObject({ before: { expertise: { WL: 2, SB: 1 } }, after: { expertise: { WL: 1, SB: 1, RC: 1 } } });
      }
    },
  },
  {
    // Purpose: the sum and each limit are the setting's, read by the database: atStart and a point a level in all, best less
    // base on one skill, up or down by the skill's own way. A class with no points in force and a skill not the class's are
    // refused. Each case breaks one rule alone.
    says: 'a move past the sum, past a limit, on a class with no points or on a skill not its own is refused',
    mirrors: mirrors('private.points_problem'),
    async run(ctx) {
      const d = await desk(ctx, 'lamplighter', { WL: 2, SB: 1 });
      expect(await d.why({ WL: 2, SB: 1, RC: 1 }), `4 of 3 points (${ctx.side})`).toBe(TOO_MANY);
      expect(await d.why({ WL: 3 }), `3 on a skill that takes 2 (${ctx.side})`).toBe(PAST_BEST);
      expect(await d.why({ WL: 2, HW: 1 }), `not the class's (${ctx.side})`).toBe(NOT_THEIRS);
      expect(await d.why({ WL: 1.5 }), `half a point (${ctx.side})`).toMatch(/whole number/);
      expect(await d.why({ WL: 2, RC: 1 }), `the edge (${ctx.side})`).toBeNull();
      expect(await d.why({ RC: 1 }), `points left unspent (${ctx.side})`).toBeNull();

      const third = await desk(ctx, 'lamplighter', { WL: 2, SB: 1 }, { level: 3, classes: [{ classRef: 'lamplighter', level: 3, xp: 0 }] });
      expect(await third.why({ WL: 2, SB: 2, RC: 2 }), `6 of 5 at level 3 (${ctx.side})`).toBe(TOO_MANY);
      expect(await third.why({ WL: 1, SB: 2, RC: 2 }), `5 of 5 at level 3 (${ctx.side})`).toBeNull();

      const down = await desk(ctx, 'hush-warden', { HW: 1, WL: 2 });
      expect(await down.why({ HW: 3 }), `downward, past its best (${ctx.side})`).toBe(PAST_BEST);
      expect(await down.why({ HW: 2, WL: 1 }), `downward (${ctx.side})`).toBeNull();

      for (const classRef of ['eel-catcher', 'no-such-class']) {
        const none = await desk(ctx, classRef, { WL: 1 });
        expect(await none.why({ SB: 1 }), `${classRef} (${ctx.side})`).toBe(NONE);
      }
    },
  },
  {
    // Purpose: what the GM set past a limit stays the player's to keep or lower, never to raise.
    says: 'points the GM set past a limit may be kept while others move, and not raised',
    mirrors: mirrors('private.points_problem'),
    async run(ctx) {
      const d = await desk(ctx, 'lamplighter', { WL: 4, SB: 1 });
      expect(await d.why({ WL: 4, RC: 1 }), `kept (${ctx.side})`).toBeNull();
      expect(await d.why({ WL: 5 }), `raised (${ctx.side})`).toBe(PAST_BEST);
      expect(await d.why({ WL: 4, RC: 2 }), `a sixth point (${ctx.side})`).toBe(TOO_MANY);
      expect(await d.why({ WL: 3, RC: 2 }), `lowered (${ctx.side})`).toBeNull();
    },
  },
  {
    // Purpose: an option that needs another one is read as the app reads it, so its class has the points it gives.
    says: 'a class whose points hang on an option that needs another one has those points, and no more',
    mirrors: mirrors('private.points_problem (private.entry_now, private.choice_key_on)'),
    async run(ctx) {
      const d = await desk(ctx, 'odd-one', { WL: 2 });
      expect(await d.why({ WL: 2, SB: 2 }), `a fourth point (${ctx.side})`).toBe(TOO_MANY);
      expect(await d.why({ WL: 2, SB: 1 }), `a third point (${ctx.side})`).toBeNull();
    },
  },
  {
    // Purpose: where the database can't tell whether an option is on (two attached packs have one of its id, and disagree),
    // a move is not refused for that doubt, and still makes no point.
    says: "a class whose points hang on an option the database can't be sure of moves points, and gains none",
    mirrors: mirrors('private.points_problem (private.entry_now, sure)'),
    async run(ctx) {
      const d = await desk(ctx, 'odd-one', { WL: 2 });
      const packId = await ctx.as('gm', importPack, { pack: otherKnacks() });
      await ctx.as('gm', attachPack, { campaignId: d.campaignId, packId });
      expect(await d.why({ WL: 1, SB: 1 }), `(${ctx.side})`).toBeNull();
      expect(await d.why({ WL: 2, SB: 1 }), `a third point (${ctx.side})`).toBe(TOO_MANY);
    },
  },
  {
    // Purpose: two devices. The second change, made from the points before the first, writes nothing and says so. The same
    // request sent again after a lost answer counts once, also after an Undo.
    says: 'a move from old points is refused with the latest, and the same request counts once',
    mirrors: mirrors('public.move_skill_points; private.repeated_request'),
    async run(ctx) {
      const d = await desk(ctx, 'lamplighter', { WL: 2 });
      await d.move({ WL: 1, SB: 1 });
      const old = await ctx.read('playerA', (db, user) => runCommand(registry, db, user, movePoints, { character: d.character, seen: { WL: 2 }, points: { WL: 1, RC: 1 } }));
      expect(old, `(${ctx.side})`).toMatchObject({ ok: false, reason: 'stale', message: LATEST });
      expect(await d.now()).toEqual({ WL: 1, SB: 1 });

      const requestId = crypto.randomUUID();
      const send = () => ctx.read('playerA', (db, user) => runCommand(registry, db, user, movePoints, { character: d.character, seen: { WL: 1, SB: 1 }, points: { RC: 2 } }, { requestId }));
      expect([(await send()).ok, (await send()).ok], `sent twice (${ctx.side})`).toEqual([true, true]);
      await ctx.undo('playerA', { campaignId: d.campaignId, eventId: await d.line() });
      expect((await send()).ok, `sent again after the Undo (${ctx.side})`).toBe(true);
      expect(await d.now()).toEqual({ WL: 1, SB: 1 });
    },
  },
  {
    // Purpose: both doors of Undo, for the owner and for the GM, put back the same points; once the points changed again,
    // Undo is refused; another player has none.
    says: "Undo of a move puts the points back, by the owner or the GM, from the toast or the log",
    mirrors: mirrors('private.guard_expertise, private.expertise_undo_after_approval'),
    async run(ctx) {
      const d = await desk(ctx, 'lamplighter', { WL: 2 });
      await d.move({ WL: 1, SB: 1 });
      const toast = await ctx.read('playerA', (db, user) => undoLatest(registry, db, user, d.campaignId, 'character.movePoints', { table: 'actors', id: d.id }));
      expect(toast, `the toast's (${ctx.side})`).toMatchObject({ kind: 'undone', result: { ok: true } });
      expect(await d.now()).toEqual({ WL: 2 });
      for (const who of ['playerA', 'gm'] as Who[]) {
        await d.move({ WL: 1, SB: 1 });
        await expect(ctx.undo('playerB', { campaignId: d.campaignId, eventId: await d.line() })).rejects.toThrow();
        await ctx.undo(who, { campaignId: d.campaignId, eventId: await d.line() });
        expect(await d.now(), `the log's, ${who} (${ctx.side})`).toEqual({ WL: 2 });
      }
      await d.move({ SB: 2 });
      const first = await d.line();
      await d.move({ RC: 2 });
      await expect(ctx.undo('playerA', { campaignId: d.campaignId, eventId: first }), `changed since (${ctx.side})`).rejects.toThrow();
      expect(await d.now()).toEqual({ RC: 2 });
    },
  },
  {
    // Purpose: every other way to write the points keeps its rule. After approval the owner's edit only adds; before it the
    // owner moves freely; the GM moves freely. A move is never made on a dead character.
    says: "the edit that creation and level-up use still only adds after approval, and a dead character's points stay",
    mirrors: mirrors('private.guard_expertise, public.move_skill_points'),
    async run(ctx) {
      const d = await desk(ctx, 'lamplighter', { WL: 1 });
      await ctx.as('playerA', editCharacter, { character: d.character, changes: { expertise: { WL: 1, SB: 1 } } });
      await expect(ctx.as('playerA', editCharacter, { character: d.character, changes: { expertise: { SB: 2 } } }), `lowered by an edit (${ctx.side})`).rejects.toThrow('not-allowed');
      await ctx.as('gm', editCharacter, { character: d.character, changes: { expertise: { SB: 2 } } });
      expect(await d.now(), `(${ctx.side})`).toEqual({ SB: 2 });
      expect(await notes(ctx, d), `no note for an edit (${ctx.side})`).toEqual([]);

      const draft = await desk(ctx, 'lamplighter', { WL: 1 }, { approval: 'pending' });
      await ctx.as('playerA', editCharacter, { character: draft.character, changes: { expertise: { SB: 1 } } });
      expect(await draft.now()).toEqual({ SB: 1 });

      const dead = await desk(ctx, 'lamplighter', { WL: 1 }, { status: 'dead' });
      await expect(dead.move({ SB: 1 }), `(${ctx.side})`).rejects.toThrow();
      expect(await dead.now()).toEqual({ WL: 1 });
    },
  },
  {
    // Purpose: the GM's note has the moved points in #1825's shape, each skill summed; a move the player undid or moved back
    // leaves no note; only the GM reads it; ✕ puts it away.
    says: 'moved points are in the GM’s note, a row for each skill, and nobody else reads it',
    mirrors: mirrors('private.player_adds; public.added_notes'),
    async run(ctx) {
      const d = await desk(ctx, 'lamplighter', { WL: 2 });
      await d.move({ WL: 1, SB: 1 });
      await d.move({ SB: 2 });
      expect(await said(ctx, d), `(${ctx.side})`).toEqual([[['points', 'SB', 2, true], ['points', 'WL', -2, true]]]);
      expect([await notes(ctx, d, 'playerA'), await notes(ctx, d, 'playerB')], `players (${ctx.side})`).toEqual([[], []]);
      await d.move({ WL: 2 });
      expect(await said(ctx, d), `moved back (${ctx.side})`).toEqual([]);
      await d.move({ WL: 1, RC: 1 });
      await ctx.as('gm', putAddedAway, await asked(ctx, d));
      expect(await said(ctx, d), `put away (${ctx.side})`).toEqual([]);
      await d.move({ WL: 2 });
      await ctx.undo('playerA', { campaignId: d.campaignId, eventId: await d.line() });
      expect(await said(ctx, d), `undone (${ctx.side})`).toEqual([]);
      expect(await d.now()).toEqual({ WL: 1, RC: 1 });
    },
  },
  {
    // Purpose: the note's Undo puts all the note's moves back in one step and keeps a point gained since; where a skill has
    // no room for them any more, none goes back, and it says so.
    says: "the note's Undo puts moved points back in one step, or none of them when there is no room",
    mirrors: mirrors('public.take_back_added'),
    async run(ctx) {
      const d = await desk(ctx, 'lamplighter', { WL: 2 });
      await d.move({ WL: 1, SB: 1 });
      await d.move({ SB: 2 });
      await ctx.as('playerA', editCharacter, { character: d.character, changes: { expertise: { SB: 2, RC: 1 } } });
      const back = await ctx.as('gm', takeBackAdded, await asked(ctx, d));
      expect([...back].sort((a, b) => a.what.localeCompare(b.what)), `(${ctx.side})`).toEqual([{ kind: 'points', what: 'SB', added: 2, back: 2 }, { kind: 'points', what: 'WL', added: -2, back: -2 }]);
      expect(await d.now(), `RC was gained since (${ctx.side})`).toEqual({ WL: 2, RC: 1 });
      expect(await said(ctx, d)).toEqual([]);
      const { events } = await logRead(ctx, 'playerA', d.campaignId);
      const logNames = await ctx.read('playerA', (db, user) => loadLogNames(db, d.campaignId, user.id));
      expect(describeEntry(groupEntries(events)[0]!, logNames!, registry), `the player's log (${ctx.side})`).toMatch(/ took back the moved skill points from Wren of the Lantern Wardens\.$/);

      const full = await desk(ctx, 'lamplighter', { WL: 2, RC: 1 });
      await full.move({ WL: 1, SB: 1, RC: 1 });
      await ctx.as('gm', editCharacter, { character: full.character, changes: { expertise: { WL: 2, SB: 1 } } });
      expect((await ctx.as('gm', takeBackAdded, await asked(ctx, full))).map((t) => t.back), `no room on Wick lore (${ctx.side})`).toEqual([0, 0]);
      expect(await full.now()).toEqual({ WL: 2, SB: 1 });
    },
  },
];
