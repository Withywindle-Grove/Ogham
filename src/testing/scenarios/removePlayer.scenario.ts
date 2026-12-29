// The GM removes a player from a campaign, and Undo brings them back (#2453). What the person can read and do after it is
// the database's to prove (supabase/tests/remove-player-2453.test.ts); here are the rows it leaves, on both sides.
// Every name is invented.
import { expect } from 'vitest';
import { createInvite, redeemInvite, removePlayer, setActiveCharacter } from '../../core/campaignCommands.ts';
import { describeEntry, groupEntries, loadLogNames } from '../../core/events.ts';
import { loadNoteAuthors } from '../../core/notes.ts';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { archiveCharacter, reassignCharacter } from '../../modules/characters/commands.ts';
import type { CampaignHandle,CharacterHandle } from './sceneBuilder.ts';
import { logRead, newestLine, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = {
  rule: 'public.remove_player and private.bring_player_back (…_player_2453_remove_player.sql)',
  test: 'supabase/tests/remove-player-2453.test.ts',
};

interface Table {
  campaign: CampaignHandle;
  /** Player A's: the one in play, an archived one and a draft. */
  wren: CharacterHandle;
  moss: CharacterHandle;
  fern: CharacterHandle;
  /** Player B's. */
  ash: CharacterHandle;
  link: { id: string; code: string };
}

async function table(ctx: ScenarioContext): Promise<Table> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const moss = await ctx.build.character(campaign, { owner: 'playerA', name: 'Moss the Ferrier', status: 'archived' });
  const fern = await ctx.build.character(campaign, { owner: 'playerA', name: 'Fern Underhill', approval: 'draft' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  await ctx.as('playerA', setActiveCharacter, { campaignId: campaign.id, character: { id: wren.id, ownerUserId: wren.ownerId, approval: 'approved', archived: false } });
  const { id, code } = await ctx.as('gm', createInvite, { campaignId: campaign.id });
  return { campaign, wren, moss, fern, ash, link: { id, code } };
}

const remove = (ctx: ScenarioContext, t: Table, closeLinks = true) =>
  ctx.as('gm', removePlayer, { campaignId: t.campaign.id, userId: ctx.who('playerA').userId, closeLinks });
const undoRemoval = async (ctx: ScenarioContext, t: Table, record: string) =>
  ctx.undo('gm', { campaignId: t.campaign.id, eventId: await newestLine(ctx, { campaignId: t.campaign.id, table: 'removed_players', id: record }, 'member.remove') });
const member = async (ctx: ScenarioContext, t: Table) => (await ctx.stored('members', { campaign_id: t.campaign.id, user_id: ctx.who('playerA').userId }))[0] ?? null;
const owner = async (ctx: ScenarioContext, c: CharacterHandle) => {
  const row = (await ctx.stored('actors', { id: c.id }))[0]!;
  return [row.owner_type, row.owner_user_id ?? null, row.status];
};
const linkStatus = async (ctx: ScenarioContext, t: Table) => (await ctx.stored('invites', { id: t.link.id }))[0]!.status;
const registry = createAppRegistry();

export const scenarios: Scenario[] = [
  {
    says: "a removal ends the membership, makes the player's approved characters the GM's, archived ones too, leaves a draft theirs and closes the link",
    mirrors,
    async run(ctx) {
      const t = await table(ctx);
      const them = ctx.who('playerA').userId;
      const was = (await member(ctx, t))!;
      const record = await remove(ctx, t);
      expect(await member(ctx, t), ctx.side).toBeNull();
      expect(await owner(ctx, t.wren), ctx.side).toEqual(['gm', null, 'active']);
      expect(await owner(ctx, t.moss), ctx.side).toEqual(['gm', null, 'archived']);
      expect(await owner(ctx, t.fern), ctx.side).toEqual(['user', them, 'active']);
      expect(await owner(ctx, t.ash), ctx.side).toEqual(['user', ctx.who('playerB').userId, 'active']);
      expect(await linkStatus(ctx, t), ctx.side).toBe('revoked');
      expect((await ctx.stored('removed_players', { id: record }))[0], ctx.side).toMatchObject({
        campaign_id: t.campaign.id, user_id: them, member_id: was.id, base_role: 'player', joined_at: was.joined_at, active_actor_id: t.wren.id, removed_by: ctx.who('gm').userId, undone: false,
      });
      await expect(ctx.as('playerA', redeemInvite, { code: t.link.code })).rejects.toThrow("This invite code isn't valid");
      await expect(remove(ctx, t)).rejects.toThrow('That player was already removed.');
    },
  },
  {
    says: 'an Undo brings back the same membership, the characters, who was in play and the link',
    mirrors,
    async run(ctx) {
      const t = await table(ctx);
      const them = ctx.who('playerA').userId;
      const was = (await member(ctx, t))!;
      const record = await remove(ctx, t);
      await undoRemoval(ctx, t, record);
      expect(await member(ctx, t), ctx.side).toMatchObject({ id: was.id, base_role: 'player', joined_at: was.joined_at, active_actor_id: t.wren.id });
      expect(await owner(ctx, t.wren), ctx.side).toEqual(['user', them, 'active']);
      expect(await owner(ctx, t.moss), ctx.side).toEqual(['user', them, 'archived']);
      expect(await linkStatus(ctx, t), ctx.side).toBe('pending');
      expect((await ctx.stored('removed_players', { id: record }))[0], ctx.side).toMatchObject({ undone: true });
      await expect(undoRemoval(ctx, t, record)).rejects.toThrow('That was already undone.');
    },
  },
  {
    says: 'with the link left open the person joins again, and then the removal is not undone',
    mirrors,
    async run(ctx) {
      const t = await table(ctx);
      const record = await remove(ctx, t, false);
      expect(await linkStatus(ctx, t), ctx.side).toBe('pending');
      expect(await ctx.as('playerA', redeemInvite, { code: t.link.code }), ctx.side).toBe(t.campaign.id);
      await expect(undoRemoval(ctx, t, record)).rejects.toThrow("has joined again since, so this can't be undone.");
      expect(await member(ctx, t), ctx.side).toMatchObject({ base_role: 'player', active_actor_id: null });
      expect(await owner(ctx, t.wren), ctx.side).toEqual(['gm', null, 'active']);
    },
  },
  {
    says: 'a character that the GM has given to another player since keeps the removal from being undone, and nothing changes',
    mirrors,
    async run(ctx) {
      const t = await table(ctx);
      const record = await remove(ctx, t);
      await ctx.as('gm', reassignCharacter, { character: { id: t.wren.id, campaignId: t.campaign.id, ownerType: 'gm', ownerUserId: null, approval: 'approved', archived: false }, to: { userId: ctx.who('playerB').userId, role: 'player' } });
      await expect(undoRemoval(ctx, t, record)).rejects.toThrow("That's changed since. Undo the later change first.");
      expect(await member(ctx, t), ctx.side).toBeNull();
      expect(await linkStatus(ctx, t), ctx.side).toBe('revoked');
    },
  },
  {
    says: 'a removal is not undone once the person joined and was removed again, and the later one is',
    mirrors,
    async run(ctx) {
      const t = await table(ctx);
      const first = await remove(ctx, t, false);
      await ctx.as('playerA', redeemInvite, { code: t.link.code });
      const second = await remove(ctx, t);
      await expect(undoRemoval(ctx, t, first)).rejects.toThrow("has joined again since, so this can't be undone.");
      expect(await member(ctx, t), ctx.side).toBeNull();
      await undoRemoval(ctx, t, second);
      expect(await member(ctx, t), ctx.side).toMatchObject({ base_role: 'player', active_actor_id: null });
      expect(await owner(ctx, t.wren), ctx.side).toEqual(['gm', null, 'active']);
    },
  },
  {
    says: 'the link stays closed at an Undo while a later removal that closed the links stands',
    mirrors,
    async run(ctx) {
      const t = await table(ctx);
      const first = await remove(ctx, t);
      await ctx.as('gm', removePlayer, { campaignId: t.campaign.id, userId: ctx.who('playerB').userId, closeLinks: true });
      await undoRemoval(ctx, t, first);
      expect(await member(ctx, t), ctx.side).toMatchObject({ active_actor_id: t.wren.id });
      expect(await linkStatus(ctx, t), ctx.side).toBe('revoked');
    },
  },
  {
    says: 'an Undo brings the person back with nobody in play when the one they played is archived since',
    mirrors,
    async run(ctx) {
      const t = await table(ctx);
      const record = await remove(ctx, t);
      await ctx.as('gm', archiveCharacter, { character: { id: t.wren.id, campaignId: t.campaign.id, ownerType: 'gm', ownerUserId: null, approval: 'approved', archived: false } });
      await undoRemoval(ctx, t, record);
      expect(await member(ctx, t), ctx.side).toMatchObject({ active_actor_id: null });
      expect(await owner(ctx, t.wren), ctx.side).toEqual(['user', ctx.who('playerA').userId, 'archived']);
    },
  },
  {
    says: 'the log and the notes keep the name of a removed player, and the log says who came back',
    mirrors,
    async run(ctx) {
      const t = await table(ctx);
      const them = ctx.who('playerA').userId;
      const name = (await ctx.read('playerB', (db, user) => loadLogNames(db, t.campaign.id, user.id))).people.get(them);
      expect(name, ctx.side).toBeTruthy();
      const record = await remove(ctx, t);
      const names = await ctx.read('playerB', (db, user) => loadLogNames(db, t.campaign.id, user.id));
      expect(names.people.get(them), ctx.side).toBe(name);
      expect((await ctx.read('playerB', (db) => loadNoteAuthors(db, t.campaign.id))).names.get(them), ctx.side).toBe(name);
      const lines = async () => {
        const gm = await ctx.read('gm', (db, user) => loadLogNames(db, t.campaign.id, user.id));
        return groupEntries((await logRead(ctx, 'gm', t.campaign.id)).events).map((entry) => describeEntry(entry, gm, registry));
      };
      expect(await lines(), ctx.side).toContain(`You removed ${name}.`);
      await undoRemoval(ctx, t, record);
      expect(await lines(), ctx.side).toContain(`You undid a removal: ${name} is in the campaign again.`);
    },
  },
];
