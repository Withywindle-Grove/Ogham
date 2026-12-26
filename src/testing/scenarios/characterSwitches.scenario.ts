// Switching characters during an adventure (#1827, #1737; docs/specs/player-tab.md, PLT12; ptb-26). The first scenario is
// the leak: a request is read by the player who asked and the GM, and by nobody else. Then the rows of the spec's table,
// one scenario each, and the answers with their Undos. Every name is invented.
import { expect } from 'vitest';
import { setActiveCharacter } from '../../core/campaignCommands.ts';
import type { Command } from '../../core/commands.ts';
import { archiveCharacter, reassignCharacter, reviewCharacter, type CharacterRef } from '../../modules/characters/commands.ts';
import {
  approveCharacterSwitch, loadCharacterSwitches, refuseCharacterSwitch, takeBackCharacterSwitch, type CharacterSwitch, type CharacterSwitchStatus,
} from '../../modules/characters/characterSwitch.ts';
import { endExpedition, loadScene } from '../../modules/expedition/play.ts';
import type { CampaignHandle, CharacterHandle } from './sceneBuilder.ts';
import { leaksIn, logRead, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

type Row = Record<string, unknown>;

const MIGRATION = 'supabase/migrations/20261229000050_player_1827_switch_request.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/player-1827-switch-request.test.ts' });

interface Table {
  campaign: CampaignHandle;
  /** Player A's three: the one they play, and two more. */
  wren: CharacterHandle;
  moss: CharacterHandle;
  fern: CharacterHandle;
  /** Player B's. */
  ash: CharacterHandle;
}

const refOf = (c: CharacterHandle, more: Partial<CharacterRef> = {}): CharacterRef => ({ id: c.id, campaignId: c.campaignId, ownerType: 'user', ownerUserId: c.ownerId, approval: 'approved', archived: false, ...more });
const pick = (ctx: ScenarioContext, who: Who, character: CharacterHandle) => ctx.as(who, setActiveCharacter, { campaignId: character.campaignId, character: refOf(character) });

/** Four characters, with no expedition under way; Player A plays Wren. */
async function atHome(ctx: ScenarioContext): Promise<Table> {
  const campaign = await ctx.build.campaign({ mode: 'adventure' });
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const moss = await ctx.build.character(campaign, { owner: 'playerA', name: 'Moss the Ferrier' });
  const fern = await ctx.build.character(campaign, { owner: 'playerA', name: 'Fern Underhill' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  await pick(ctx, 'playerA', wren);
  await pick(ctx, 'playerB', ash);
  return { campaign, wren, moss, fern, ash };
}
const setOut = async (ctx: ScenarioContext, t: Table) => ctx.build.visit(await ctx.build.place(t.campaign, { name: 'The Eel Weir' }));
/** The same, on an expedition. */
async function onTheRoad(ctx: ScenarioContext): Promise<Table> {
  const t = await atHome(ctx);
  await setOut(ctx, t);
  return t;
}

const playing = async (ctx: ScenarioContext, t: Table, who: Who = 'playerA') => (await ctx.stored('members', { campaign_id: t.campaign.id, user_id: ctx.who(who).userId }))[0]?.active_actor_id ?? null;
const requests = async (ctx: ScenarioContext, who: Who, t: Table, waiting = false): Promise<CharacterSwitch[]> => (await ctx.read(who, (db) => loadCharacterSwitches(db, t.campaign.id, { waiting }))) ?? [];
const waiting = async (ctx: ScenarioContext, t: Table) => (await requests(ctx, 'gm', t, true)).map((r) => r.actorId);
/** Where the request for this character stands, as its player reads it. */
const standing = async (ctx: ScenarioContext, t: Table, character: CharacterHandle) => (await requests(ctx, 'playerA', t)).filter((r) => r.actorId === character.id).map((r) => [r.status, r.endReason] satisfies [CharacterSwitchStatus, unknown]);
/** Player A asks for a character, and the request as it is read. */
async function ask(ctx: ScenarioContext, t: Table, character: CharacterHandle): Promise<CharacterSwitch> {
  expect(await pick(ctx, 'playerA', character), `asking for ${character.name} (${ctx.side})`).toEqual({ waiting: true });
  const request = (await requests(ctx, 'playerA', t, true)).find((r) => r.actorId === character.id);
  if (!request) throw new Error(`No request for ${character.name} (${ctx.side})`);
  return request;
}
/** The words a command is refused with, or 'taken'. */
const answer = async <I, T, O>(ctx: ScenarioContext, who: Who, command: Command<I, T, O>, input: I): Promise<string> => ctx.as(who, command, input).then(() => 'taken', (e: unknown) => String(e));
const lineOf = async (ctx: ScenarioContext, t: Table, match: Row, made = false) => {
  const lines = (await ctx.stored('events', { campaign_id: t.campaign.id, ...match })).filter((e) => !made || e.before === null);
  return { campaignId: t.campaign.id, eventId: String([...lines].sort((a, b) => Number(b.seq) - Number(a.seq))[0]?.id) };
};
const askLine = (ctx: ScenarioContext, t: Table, request: CharacterSwitch) => lineOf(ctx, t, { target_id: request.id, type: 'member.setActiveCharacter' }, true);
const endTrip = async (ctx: ScenarioContext, t: Table) => {
  const { expedition } = (await ctx.read('gm', (db) => loadScene(db, t.campaign.id)))!;
  await ctx.as('gm', endExpedition, { campaignId: t.campaign.id, expedition: expedition! });
};
/** The GM sets a character dead by the character's own row: no command does it before #1828. */
const dies = (ctx: ScenarioContext, character: CharacterHandle) =>
  ctx.read('gm', async (db) => {
    const { error } = await db.from('actors').update({ status: 'dead' }).eq('id', character.id).select('id');
    if (error) throw new Error(error.message);
  });

/** Everything a person's device can get of the requests: the table asked directly, the read, the events and the log. */
async function everything(ctx: ScenarioContext, who: Who, t: Table): Promise<string> {
  const raw = await ctx.read(who, async (db) => ({
    switches: (await db.from('character_switches').select('*').eq('campaign_id', t.campaign.id)).data ?? [],
    now: await loadCharacterSwitches(db, t.campaign.id),
    events: ((await db.from('events').select('*').eq('campaign_id', t.campaign.id)).data ?? []) as Row[],
  }));
  return readText(raw) + (await logRead(ctx, who, t.campaign.id)).all;
}

export const scenarios: Scenario[] = [
  {
    says: "a request to switch characters is read by the player who asked and the GM, and by no other player, in the table, the read, the events or the log, whether it waits, is refused or ended by itself",
    mirrors: mirrors('the policies of public.character_switches and private.log_audience_character_switches'),
    async run(ctx) {
      const t = await onTheRoad(ctx);
      const request = await ask(ctx, t, t.moss);
      expect(request, ctx.side).toMatchObject({ actorId: t.moss.id, playerUserId: ctx.who('playerA').userId, status: 'waiting', endReason: null });
      expect((await requests(ctx, 'gm', t)).map((r) => r.id), `the GM (${ctx.side})`).toEqual([request.id]);
      const hidden = async (when: string) => {
        for (const who of ['playerB', 'outsider'] as const) expect(leaksIn(await everything(ctx, who, t), [request.id, 'character_switches']), `${who}, ${when} (${ctx.side})`).toEqual([]);
      };
      await hidden('while it waits');
      for (const act of [takeBackCharacterSwitch, approveCharacterSwitch, refuseCharacterSwitch]) {
        await ctx.refused('playerB', act, { request });
        await ctx.refused('outsider', act, { request });
      }
      for (const who of ['playerA', 'playerB', 'gm'] as const) {
        await ctx.read(who, async (db) => await db.from('character_switches').update({ actor_id: t.fern.id }).eq('id', request.id));
      }
      expect((await ctx.stored('character_switches', { id: request.id }))[0], `no direct write (${ctx.side})`).toMatchObject({ actor_id: t.moss.id, status: 'waiting' });

      await ctx.as('gm', refuseCharacterSwitch, { request });
      await hidden('refused');
      expect((await logRead(ctx, 'playerA', t.campaign.id)).events.some((e) => e.type === 'characterSwitch.refuse'), `its player reads the No (${ctx.side})`).toBe(true);
    },
  },
  {
    says: 'with no expedition under way a player switches at once, and so does the GM at any time',
    mirrors: mirrors('public.switch_character'),
    async run(ctx) {
      const t = await atHome(ctx);
      expect(await pick(ctx, 'playerA', t.moss), ctx.side).toEqual({ waiting: false });
      expect(await playing(ctx, t), ctx.side).toBe(t.moss.id);
      expect(await requests(ctx, 'gm', t), `no request (${ctx.side})`).toEqual([]);
      await setOut(ctx, t);
      expect(await pick(ctx, 'playerA', t.moss), `the one they play already (${ctx.side})`).toEqual({ waiting: false });
      expect(await requests(ctx, 'gm', t), ctx.side).toEqual([]);
    },
  },
  {
    says: "on an expedition a switch is a request and the present character stays, a direct write is refused too, and the GM's Yes makes it, with one Undo each",
    mirrors: mirrors('public.switch_character, private.guard_member_update and public.answer_character_switch'),
    async run(ctx) {
      const t = await onTheRoad(ctx);
      const request = await ask(ctx, t, t.moss);
      expect(await playing(ctx, t), `the present one stays (${ctx.side})`).toBe(t.wren.id);
      expect((await ask(ctx, t, t.moss)).id, `asked again, the same one (${ctx.side})`).toBe(request.id);

      const direct = await ctx.read('playerA', async (db) => (await db.from('members').update({ active_actor_id: t.moss.id }).eq('campaign_id', t.campaign.id).eq('user_id', ctx.who('playerA').userId).select('id')).error?.message);
      expect(direct, `a direct write (${ctx.side})`).toBe('On an expedition your GM must agree to a switch.');
      expect(await answer(ctx, 'playerA', setActiveCharacter, { campaignId: t.campaign.id, character: null }), ctx.side).toContain('You keep your character until the expedition ends.');
      expect(await playing(ctx, t), ctx.side).toBe(t.wren.id);

      await ctx.as('gm', approveCharacterSwitch, { request });
      expect([await playing(ctx, t), await standing(ctx, t, t.moss)], `the Yes (${ctx.side})`).toEqual([t.moss.id, [['approved', null]]]);
      expect(await answer(ctx, 'gm', refuseCharacterSwitch, { request }), ctx.side).toContain('You have answered that already.');
      const yes = await lineOf(ctx, t, { target_table: 'character_switches', target_id: request.id, type: 'characterSwitch.approve' });
      await expect(ctx.undo('playerA', yes), `its player can't undo the Yes (${ctx.side})`).rejects.toThrow();
      await ctx.undo('gm', yes);
      expect([await playing(ctx, t), await waiting(ctx, t)], `the GM's Undo (${ctx.side})`).toEqual([t.wren.id, [t.moss.id]]);
    },
  },
  {
    says: 'with a dead character, or with none, a player on an expedition asks too, and a character who is dead is never asked for',
    mirrors: mirrors('public.switch_character'),
    async run(ctx) {
      const t = await onTheRoad(ctx);
      await dies(ctx, t.wren);
      await ask(ctx, t, t.moss);
      expect(await playing(ctx, t), `the dead one stays (${ctx.side})`).toBe(t.wren.id);
      expect(await answer(ctx, 'playerB', setActiveCharacter, { campaignId: t.campaign.id, character: refOf(t.moss) }), `another's (${ctx.side})`).not.toBe('taken');
      await ctx.as('gm', archiveCharacter, { character: refOf(t.wren) });
      expect(await playing(ctx, t), `none (${ctx.side})`).toBe(null);
      await ask(ctx, t, t.fern);
      expect(await playing(ctx, t), `still none (${ctx.side})`).toBe(null);
      await dies(ctx, t.moss);
      expect(await answer(ctx, 'playerA', setActiveCharacter, { campaignId: t.campaign.id, character: refOf(t.moss) }), ctx.side).toContain('That character is dead.');
    },
  },
  {
    says: 'a player with no present character plays at once the one the GM approved during this expedition',
    mirrors: mirrors('public.switch_character (and private.activate_first_approved, unchanged)'),
    async run(ctx) {
      const t = await onTheRoad(ctx);
      const sage = await ctx.build.character(t.campaign, { owner: 'playerA', name: 'Sage of the Mill', approval: 'pending' });
      await ctx.as('gm', reviewCharacter, { character: refOf(sage, { approval: 'pending' }), decision: 'approved'});
      expect(await playing(ctx, t), `the present one stays (${ctx.side})`).toBe(t.wren.id);
      await ctx.as('gm', archiveCharacter, { character: refOf(t.wren) });
      expect(await pick(ctx, 'playerA', sage), ctx.side).toEqual({ waiting: false });
      expect([await playing(ctx, t), await waiting(ctx, t)], ctx.side).toEqual([sage.id, []]);

      // With none at all, the approval itself makes it the active one, as before.
      await ctx.as('gm', archiveCharacter, { character: refOf(sage) });
      const reed = await ctx.build.character(t.campaign, { owner: 'playerA', name: 'Reed of the Mill', approval: 'pending' });
      await ctx.as('gm', reviewCharacter, { character: refOf(reed, { approval: 'pending' }), decision: 'approved'});
      expect(await playing(ctx, t), ctx.side).toBe(reed.id);
    },
  },
  {
    says: "a second request takes the place of the first, one Undo of the player's gives the first back, and nobody else undoes it",
    mirrors: mirrors('public.switch_character, private.undoes_own_switch and private.character_switch_rules'),
    async run(ctx) {
      const t = await onTheRoad(ctx);
      const first = await ask(ctx, t, t.moss);
      const second = await ask(ctx, t, t.fern);
      expect([await waiting(ctx, t), await standing(ctx, t, t.moss)], ctx.side).toEqual([[t.fern.id], [['replaced', null]]]);
      expect(await answer(ctx, 'gm', approveCharacterSwitch, { request: first }), ctx.side).toContain('Its player has asked for another character since.');
      await expect(ctx.undo('gm', await askLine(ctx, t, second)), `the GM can't undo an ask (${ctx.side})`).rejects.toThrow();
      await ctx.undo('playerA', await askLine(ctx, t, second));
      expect(await waiting(ctx, t), `the first again (${ctx.side})`).toEqual([t.moss.id]);
    },
  },
  {
    says: 'the player can take a waiting request back, with their own Undo, and not one that is answered',
    mirrors: mirrors('public.take_back_character_switch and private.undoes_own_switch'),
    async run(ctx) {
      const t = await onTheRoad(ctx);
      const request = await ask(ctx, t, t.moss);
      await ctx.refused('gm', takeBackCharacterSwitch, { request });
      await ctx.as('playerA', takeBackCharacterSwitch, { request });
      expect(await waiting(ctx, t), ctx.side).toEqual([]);
      expect(await answer(ctx, 'gm', approveCharacterSwitch, { request }), ctx.side).toContain('Its player took it back.');
      const back = await lineOf(ctx, t, { target_id: request.id, type: 'characterSwitch.takeBack' });
      await expect(ctx.undo('gm', back), `not the GM's (${ctx.side})`).rejects.toThrow();
      await ctx.undo('playerA', back);
      const [again] = await requests(ctx, 'playerA', t, true);
      expect(again?.id, `waiting again (${ctx.side})`).toBe(request.id);

      await ctx.as('gm', refuseCharacterSwitch, { request: again! });
      expect([await playing(ctx, t), await standing(ctx, t, t.moss)], `the No (${ctx.side})`).toEqual([t.wren.id, [['refused', null]]]);
      expect(await answer(ctx, 'playerA', takeBackCharacterSwitch, { request: again! }), ctx.side).toContain('Your GM has answered it already.');

      // The No's Undo: refused once the player has asked again, for a player has one request at a time.
      const no = await lineOf(ctx, t, { target_id: request.id, type: 'characterSwitch.refuse' });
      const later = await ask(ctx, t, t.fern);
      await expect(ctx.undo('gm', no), `asked again since (${ctx.side})`).rejects.toThrow("That's changed since.");
      await ctx.as('playerA', takeBackCharacterSwitch, { request: later });
      await ctx.undo('gm', no);
      expect(await waiting(ctx, t), `the No undone (${ctx.side})`).toEqual([t.moss.id]);
    },
  },
  {
    says: "an expedition that ends makes the switch that waits, once, and the GM's Undo of the end takes both back",
    mirrors: mirrors('private.switch_at_trip_end and public.answer_character_switch'),
    async run(ctx) {
      const t = await onTheRoad(ctx);
      const request = await ask(ctx, t, t.moss);
      await endTrip(ctx, t);
      expect([await playing(ctx, t), await standing(ctx, t, t.moss), await waiting(ctx, t)], ctx.side).toEqual([t.moss.id, [['switched', null]], []]);

      // The GM's Yes that comes after: the switch is made already, and nothing changes. A No is told so.
      await ctx.as('gm', approveCharacterSwitch, { request });
      expect(await standing(ctx, t, t.moss), `switched once (${ctx.side})`).toEqual([['switched', null]]);
      expect(await answer(ctx, 'gm', refuseCharacterSwitch, { request }), ctx.side).toContain('The expedition ended, so its player switched already.');

      await ctx.undo('gm', await lineOf(ctx, t, { type: 'expedition.end', target_table: 'expeditions' }));
      expect([await playing(ctx, t), await waiting(ctx, t)], `the end undone (${ctx.side})`).toEqual([t.wren.id, [t.moss.id]]);
    },
  },
  {
    says: 'a request ends, and its player reads why, when the character asked for is archived, dies or is given to another player; the Undo of an archiving gives it back',
    mirrors: mirrors('private.end_switch_of_character'),
    async run(ctx) {
      const t = await onTheRoad(ctx);
      const request = await ask(ctx, t, t.moss);
      await ctx.as('gm', archiveCharacter, { character: refOf(t.moss) });
      expect([await standing(ctx, t, t.moss), await waiting(ctx, t)], `archived (${ctx.side})`).toEqual([[['ended', 'archived']], []]);
      expect(await answer(ctx, 'gm', approveCharacterSwitch, { request }), ctx.side).toContain("That character can't be played now.");
      await ctx.undo('gm', await lineOf(ctx, t, { type: 'character.archive', target_table: 'actors' }));
      expect(await waiting(ctx, t), `the archiving undone (${ctx.side})`).toEqual([t.moss.id]);

      await dies(ctx, t.moss);
      expect([await standing(ctx, t, t.moss), await playing(ctx, t)], `died (${ctx.side})`).toEqual([[['ended', 'died']], t.wren.id]);

      await ask(ctx, t, t.fern);
      await ctx.as('gm', reassignCharacter, { character: refOf(t.fern), to: { userId: ctx.who('playerB').userId, role: 'player' } });
      expect([await standing(ctx, t, t.fern), await waiting(ctx, t)], `given to another (${ctx.side})`).toEqual([[['ended', 'gone']], []]);
    },
  },
];
