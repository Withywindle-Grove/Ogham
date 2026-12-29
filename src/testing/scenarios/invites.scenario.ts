// An invite code and its failed tries (#1608): who a code lets in, and the lock-out after ten codes that match nothing.
// Made, looked up and joined with through the app's own commands and read, by an outsider to the campaign.
import { expect } from 'vitest';
import { createInvite, redeemInvite, revokeInvite } from '../../core/campaignCommands.ts';
import { peekInvite } from '../../core/invites.ts';
import type { Scenario, ScenarioContext } from './scenario.ts';

const mirrors = {
  rule: 'private.find_invite (supabase/migrations/20261225090000_hardening_1608_invites.sql)',
  test: 'supabase/tests/hardening-1608-invites.test.ts, "4. failed tries"',
};

/** A campaign and a fresh invite to it, made by its GM. */
async function invited(ctx: ScenarioContext) {
  const campaign = await ctx.build.campaign();
  const { id, code } = await ctx.as('gm', createInvite, { campaignId: campaign.id });
  return { campaign, id, code };
}

const members = async (ctx: ScenarioContext, campaignId: string) =>
  (await ctx.stored('members', { campaign_id: campaignId, user_id: ctx.who('outsider').userId })).length;

export const scenarios: Scenario[] = [
  {
    says: 'an invite code shows its campaign to someone outside it and lets them join; it stays open for the next player until the GM closes it, then reads as not found to everyone',
    mirrors: {
      rule: 'public.redeem_invite (supabase/migrations/20270102000120_scene_2378_one_invite_link.sql)',
      test: 'supabase/tests/invite-many-2378.test.ts',
    },
    async run(ctx) {
      const { campaign, id, code } = await invited(ctx);
      expect(await ctx.read('outsider', (db) => peekInvite(db, code)), ctx.side).toMatchObject({ campaignId: campaign.id, alreadyMember: false });
      expect(await ctx.as('outsider', redeemInvite, { code }), ctx.side).toBe(campaign.id);
      expect(await members(ctx, campaign.id), ctx.side).toBe(1);
      expect(await ctx.read('outsider', (db) => peekInvite(db, code)), ctx.side).toMatchObject({ campaignId: campaign.id, alreadyMember: true });
      await ctx.as('gm', revokeInvite, { campaignId: campaign.id, inviteId: id });
      expect(await ctx.read('outsider', (db) => peekInvite(db, code)), ctx.side).toBeNull();
      expect(await ctx.read('gm', (db) => peekInvite(db, code)), ctx.side).toBeNull();
    },
  },
  {
    says: 'after ten codes that match nothing, a good code reads as not found to that person and lets them join nothing, while another person still reads it',
    mirrors,
    async run(ctx) {
      const { campaign, code } = await invited(ctx);
      for (let i = 0; i < 10; i += 1) expect(await ctx.read('outsider', (db) => peekInvite(db, `NOPE000${i}`)), ctx.side).toBeNull();
      expect(await ctx.read('outsider', (db) => peekInvite(db, code)), ctx.side).toBeNull();
      await expect(ctx.as('outsider', redeemInvite, { code })).rejects.toThrow("This invite code isn't valid, was deactivated or has expired. Ask your GM for a new one.");
      expect(await members(ctx, campaign.id), ctx.side).toBe(0);
      expect(await ctx.read('playerA', (db) => peekInvite(db, code)), ctx.side).toMatchObject({ campaignId: campaign.id });
    },
  },
];
