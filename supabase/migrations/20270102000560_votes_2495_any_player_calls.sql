-- Any player calls a vote at the table (#2495; Francis, 29 Dec 2026: "Any player may call a vote"). It replaces
-- "Only the caller calls a vote" (docs/specs/scene-build.md, SB15; #1660). Nothing else of a vote changes: the ballots
-- are as secret, the player who called has Yay from the start and alone takes the call back, one is open at a time for a
-- group, and the GM neither calls, votes nor ends one.
--
-- Replaces public.call_scene_vote, newest in 20261226021600_m9_1666_timers.sql: made again, for it gains an argument,
-- with the same grants. Drops, renames and rewrites no stored data.
--   * `actor`: the character whose player calls, their own, approved and in play. The vote is that character's group's, so
--     a player with characters in two groups calls it for the one whose Scene they look at.
--   * An open vote refuses a second one of its own group, and any by a player who has a ballot in it. Before, it refused
--     each group that shared a voter with it (a player with characters in two groups): with every player calling, that
--     answer would tell one of them of a vote that they may not read (hard rule 5).
--   * With no `actor`, as a page opened before this still asks: the caller's character, as it was, with the same refusal.
-- builds on: public.call_scene_vote from 20261226021600_m9_1666_timers.sql
drop function public.call_scene_vote(uuid);
create function public.call_scene_vote(campaign uuid, actor uuid default null) returns public.scene_votes
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  group_no integer;
  voters uuid[];
  made uuid;
  other public.scene_votes;
  called public.scene_votes;
  seconds integer := private.scene_vote_seconds(campaign);
begin
  select coalesce(m.group_number, 1) into group_no
  from public.campaigns c
  join public.actors a on a.campaign_id = c.id and a.id::text = coalesce(call_scene_vote.actor::text, c.settings ->> 'caller')
  left join public.party_group_members m on m.campaign_id = c.id and m.actor_id = a.id
  where c.id = campaign and a.owner_user_id = who
    and a.kind = 'pc' and a.owner_type = 'user' and a.approval = 'approved' and a.status = 'active';
  if who is null or group_no is null or not private.is_member(campaign) or private.is_gm(campaign) then
    raise exception '%', case when call_scene_vote.actor is null then 'Only the caller can call a vote.' else 'You don''t have permission to do that.' end
      using errcode = '42501';
  end if;
  perform private.lock_scene_votes(campaign);
  made := private.made_by_request('scene_votes');
  if made is not null then
    select * into called from public.scene_votes v where v.id = made;
    return called;
  end if;
  voters := private.scene_voters(campaign, group_no);
  for other in
    select * from public.scene_votes v
    where v.campaign_id = campaign and v.state = 'open' and not v.undone
      and (v.group_number = group_no or exists (select 1 from public.scene_ballots b where b.vote_id = v.id and b.player_user_id = who))
    order by v.created_at
  loop
    if other.paused_seconds is not null or clock_timestamp() < other.ends_at then
      raise exception 'A vote is open already.';
    end if;
    perform private.finish_scene_vote(other.id);
  end loop;
  insert into public.scene_votes (campaign_id, group_number, called_by, ends_at, length_seconds)
  values (campaign, group_no, who, clock_timestamp() + make_interval(secs => seconds), seconds)
  returning * into called;
  insert into public.scene_ballots (vote_id, campaign_id, player_user_id, choice)
  select called.id, campaign, v.voter, case when v.voter = who then 'yay' end from unnest(voters) v(voter);
  -- A player with nobody else to ask has voted already.
  if private.all_voted(called.id) then
    perform private.finish_scene_vote(called.id);
    select * into called from public.scene_votes v where v.id = called.id;
  end if;
  return called;
end;
$$;
revoke execute on function public.call_scene_vote(uuid, uuid) from public, anon;
grant execute on function public.call_scene_vote(uuid, uuid) to authenticated, service_role;
