-- The encounter loop, EN2 (#639), a fix forward on 20261205100000_en2_encounter_answers.sql (applied on TEST).
-- Why it exists: public.meet_encounter (encounter.meet) runs as the GM who calls it (security invoker, as
-- queue_encounter), and it asks private.party_split whether the party is split; that migration revoked the function
-- from signed-in people, so every encounter.meet was refused ("You don't have permission to do that.").
-- This migration replaces private.party_split (its only definition is in 20261205100000) with the same count, now
-- answering only for a member of the campaign (anyone else reads "not split"), and lets signed-in people run it, as
-- private.current_group_place (20261031172000_m5_places_grants_more.sql). Replaces one function and grants it;
-- adds, drops, renames and deletes nothing; changes no row and no access rule.

-- As in 20261205100000_en2_encounter_answers.sql, plus: only a member of the campaign learns whether it is split.
create or replace function private.party_split(campaign uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_member(campaign) and count(distinct m.group_number) > 1
  from public.party_group_members m join public.actors a on a.id = m.actor_id
  where m.campaign_id = campaign and a.approval = 'approved' and a.status = 'active';
$$;
revoke execute on function private.party_split(uuid) from public, anon;
grant execute on function private.party_split(uuid) to authenticated, service_role;
