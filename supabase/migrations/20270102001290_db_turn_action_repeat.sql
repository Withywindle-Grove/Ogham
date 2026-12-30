-- A repeated request gets the same access check as the first, for a character's action of the turn too (after #2487).
-- Only the repeated answer changes. The first answer, what is saved, the signature and the grants stay as they were.
-- Drops, renames and deletes nothing; changes no row of play and no read rule.
-- builds on: public.set_turn_action from 20261211130000_dt_a_944_dungeon_turn.sql

create or replace function public.set_turn_action(actor uuid, action_id text, action_name text, words text default null)
returns public.turn_actions
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('turn_actions');
  who public.actors;
  acting integer;
  visit public.group_places;
  now_seconds bigint;
  -- btrim-ok: copied as it stands; this migration changes the repeated answer only
  action_said text := btrim(coalesce(set_turn_action.action_id, ''));
  -- btrim-ok: copied as it stands
  name_said text := btrim(coalesce(set_turn_action.action_name, ''));
  -- btrim-ok: copied as it stands
  words_said text := nullif(btrim(coalesce(set_turn_action.words, '')), '');
  live public.turn_actions;
  found public.turn_actions;
begin
  if made is not null then
    select * into found from public.turn_actions t where t.id = made;
    if found.id is null
      or not (private.is_gm(found.campaign_id) or (private.is_member(found.campaign_id) and private.plays_character(found.actor_id))) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  select * into who from public.actors a where a.id = set_turn_action.actor;
  if (select auth.uid()) is null or who.id is null
    or not (private.is_gm(who.campaign_id) or (private.is_member(who.campaign_id) and private.plays_character(who.id))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if who.kind <> 'pc' or who.approval <> 'approved' or who.status <> 'active' then
    raise exception 'Only a character in play chooses an action.';
  end if;
  if action_said = '' or length(action_said) > 200 then
    raise exception 'Pick an action first.';
  end if;
  if name_said = '' or length(name_said) > 200 then
    raise exception 'Pick an action first.';
  end if;
  if words_said is not null and length(words_said) > 1000 then
    raise exception 'That''s more than 1000 characters.';
  end if;
  if action_said = 'other' and words_said is null then
    raise exception 'Say what they do first.';
  end if;
  select coalesce((select m.group_number from public.party_group_members m where m.actor_id = who.id), 1) into acting;
  visit := private.current_group_place(who.campaign_id, acting);
  if visit.id is null then
    raise exception 'There''s no expedition under way.';
  end if;
  select c.seconds into now_seconds from public.campaign_clocks c where c.campaign_id = who.campaign_id;
  select * into live from public.turn_actions t where t.actor_id = who.id and t.closed is null and not t.undone for update;
  if live.id is not null and live.action_id = action_said and live.action_name = name_said
    and live.words is not distinct from words_said and live.group_number = acting
    and live.clock_seconds = coalesce(now_seconds, 0) and live.place_id is not distinct from visit.place_id then
    return live;
  end if;
  if live.id is not null then
    update public.turn_actions t set closed = 'replaced' where t.id = live.id;
  end if;
  insert into public.turn_actions (campaign_id, actor_id, group_number, clock_seconds, place_id, action_id, action_name, words)
  values (who.campaign_id, who.id, acting, coalesce(now_seconds, 0), visit.place_id, action_said, name_said, words_said)
  returning * into found;
  return found;
end;
$$;
