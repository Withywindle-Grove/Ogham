-- #2378 (F66 of the big test, Francis 2026-12-28): one invite link lets many players join, until the GM closes it or its
-- 14 days pass.
--   Replaces public.redeem_invite (same signature and grants): a join no longer marks the invitation "accepted", so its
--   code stays open for the next player. The GM closes it with today's revoke, whose Undo in the log opens it again.
--   Kept as they were:
--     private.find_invite: the lock on the invitation's row, so two joins at once go one after the other and a join that
--       waits behind a revoke finds the code closed; the count of wrong codes; the expiry.
--     private.guard_invite: the code, the expiry and the campaign never change; a used invitation never opens again.
--     One row a person and campaign in public.members; joining again answers the campaign and adds nothing.
-- What it changes, plainly. Drops, renames and deletes no data; changes no row already there and no read rule. An
-- invitation that waits now (sent as "works once") lets many players join too, until it is closed or runs out. One
-- already used stays used.

-- builds on: public.redeem_invite from 20261225090000_hardening_1608_invites.sql
create or replace function public.redeem_invite(invite_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  found_invite public.invites;
begin
  if me is null then
    raise exception 'Sign in before using an invite code.' using errcode = '42501';
  end if;

  found_invite := private.find_invite(invite_code, me);
  -- Not raised: a raise would undo the count of this failed try.
  if found_invite.id is null then
    return null;
  end if;

  -- Already a member: nothing to do.
  if exists (select 1 from public.members where campaign_id = found_invite.campaign_id and user_id = me) then
    return found_invite.campaign_id;
  end if;

  insert into public.members (campaign_id, user_id, base_role) values (found_invite.campaign_id, me, 'player');
  return found_invite.campaign_id;
end;
$$;
