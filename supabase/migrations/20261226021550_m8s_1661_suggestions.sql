-- M8 of the Scene build, part 2 (#1661; docs/specs/scene-build.md, SB16): a player's suggestion of a Rest, a Wait or a
-- way on, to the caller, and from the caller to the GM. Data and logic only: no screen.
--   * It never changes the game: nobody accepts one, and none becomes a move or a plan by itself.
--   * It goes to the caller. The caller's own, and any player's while their group has no caller, goes to the GM. The
--     caller may pass one on to the GM; nothing passes it on by itself.
--   * READERS (hard rule 5): its writer, the caller of the writer's group and the GM; no other player. The group is the
--     one the writer's character is in now: group numbers are used again after a split.
--   * A player has one at a time: a new one ends their last, and one Undo puts the last back.
--   * It ends when the party moves by any way, rests or waits; one with a path at any move of the clock; and when its
--     writer takes it back. The GM's one Undo of that move gives it back.
--   * The GM (or the caller) may put one away: it leaves their own view, and nobody else is told.
--   * A path is walked in a player's own hand over a map with secrets on it, so nothing here says where a hidden wall,
--     door or way is: no wall and no door is ever read; a map not shown, a missing one and another campaign's get one
--     answer; and so do a way not shown, a missing one and a word that is no way's id.
--
-- What it adds:
--   1. public.scene_suggestions, and public.scene_suggestions_put_away: who put one away from their own view.
--   2. public.send_scene_suggestion (sceneSuggestion.send), public.pass_on_scene_suggestion (sceneSuggestion.passOn),
--      public.put_away_scene_suggestion (sceneSuggestion.putAway), and public.scene_suggestions_now, the read.
--   3. The endings, on the tables a move, a rest and the clock write.
--   4. Who reads their lines in the log. Rows in logged_commands, undoable_tables and undoable_makings.
-- What it replaces (nothing is dropped, renamed or deleted):
--   5. private.route_ways: a way also says which mode of travel its time is for, so players' ways on carry it.
--   6. private.undo_own_march: a forced march that arrives ends suggestions too, and its own Undo gives them back.

-- 1. The suggestions ------------------------------------------------------------------------------------------------------

create table public.scene_suggestions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- Who suggests it, and the character they do it as. The player is empty once that account is deleted.
  player_user_id uuid references public.profiles (id) on delete set null,
  actor_id uuid not null references public.actors (id) on delete cascade,
  kind text not null check (kind in ('rest', 'wait', 'travel')),
  -- A rest's length: the rest that is due (one turn), or until morning.
  rest_length text check (rest_length in ('due', 'morning')),
  wait_for text check (wait_for in ('turn', 'hour', 'dusk', 'dawn')),
  -- The way: the route's row id, as the ways on send it, and which of its ways of moving ('' for none named).
  route_id uuid,
  way_by text check (char_length(way_by) <= 200),
  -- The path walked with a finger: the level, the squares moved into, those that hold a door, and the feet.
  grid_id uuid references public.level_grids (id) on delete cascade,
  path jsonb,
  doors jsonb,
  feet integer check (feet >= 0),
  -- With the GM: sent straight to them, or passed on by the caller named here at this time.
  to_gm boolean not null default false,
  passed_by uuid references public.profiles (id) on delete set null,
  passed_at timestamptz,
  ended_at timestamptz,
  ended_by text check (ended_by in ('replaced', 'takenBack', 'moved', 'rested', 'waited', 'turn', 'tripEnded')),
  undone boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((ended_at is null) = (ended_by is null)),
  check (num_nonnulls(grid_id, path, doors, feet) in (0, 4)),
  check ((route_id is null) = (way_by is null)),
  check (case kind
    when 'rest' then rest_length is not null and num_nonnulls(wait_for, route_id, grid_id) = 0
    when 'wait' then wait_for is not null and num_nonnulls(rest_length, route_id, grid_id) = 0
    else num_nonnulls(rest_length, wait_for) = 0 and num_nonnulls(route_id, grid_id) > 0
  end)
);
create index scene_suggestions_campaign on public.scene_suggestions (campaign_id);
create index scene_suggestions_player on public.scene_suggestions (player_user_id);
create index scene_suggestions_passed_by on public.scene_suggestions (passed_by);
create index scene_suggestions_actor on public.scene_suggestions (actor_id);
create index scene_suggestions_grid on public.scene_suggestions (grid_id);

-- One put away from somebody's own view. Its own table, so that neither its writer nor the caller can see that the GM
-- cleared it, nor its writer that the caller did (the spec's reading 12).
create table public.scene_suggestions_put_away (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  suggestion_id uuid not null references public.scene_suggestions (id) on delete cascade,
  by_user_id uuid references public.profiles (id) on delete set null,
  by_gm boolean not null,
  undone boolean not null default false,
  created_at timestamptz not null default now()
);
create index scene_suggestions_put_away_campaign on public.scene_suggestions_put_away (campaign_id);
create index scene_suggestions_put_away_suggestion on public.scene_suggestions_put_away (suggestion_id);
create index scene_suggestions_put_away_by on public.scene_suggestions_put_away (by_user_id);

-- The group a player's character is in now: an approved, active character of a player of the campaign; null for any other.
create function private.scene_player_group(actor uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(m.group_number, 1)
  from public.actors a
  join public.members b on b.campaign_id = a.campaign_id and b.user_id = a.owner_user_id and b.base_role = 'player'
  left join public.party_group_members m on m.campaign_id = a.campaign_id and m.actor_id = a.id
  where a.id = scene_player_group.actor and a.kind = 'pc' and a.owner_type = 'user' and a.approval = 'approved' and a.status = 'active';
$$;
revoke execute on function private.scene_player_group(uuid) from public, anon;
grant execute on function private.scene_player_group(uuid) to authenticated, service_role;

-- The player who is the caller of a group now (campaigns.settings.caller, mc-76), as private.scene_player_group reads the
-- caller's character; null while the group has none.
create function private.scene_caller(campaign uuid, group_no integer) returns uuid
language sql stable security definer set search_path = '' as $$
  select a.owner_user_id
  from public.campaigns c
  join public.actors a on a.campaign_id = c.id and a.id::text = c.settings ->> 'caller'
  where c.id = scene_caller.campaign and private.scene_player_group(a.id) = scene_caller.group_no;
$$;
revoke execute on function private.scene_caller(uuid, integer) from public, anon;
grant execute on function private.scene_caller(uuid, integer) to authenticated, service_role;

alter table public.scene_suggestions enable row level security;
alter table public.scene_suggestions_put_away enable row level security;
revoke all on public.scene_suggestions, public.scene_suggestions_put_away from anon, authenticated;
-- Update for Undo alone, which runs as the player undoing (private.scene_suggestion_rules).
grant select, update on public.scene_suggestions, public.scene_suggestions_put_away to authenticated;
grant select, insert, update, delete on public.scene_suggestions, public.scene_suggestions_put_away to service_role;

create policy "scene suggestions: their writer, the caller and the GM read" on public.scene_suggestions
  for select to authenticated using (
    private.is_gm(campaign_id)
    or (private.is_member(campaign_id) and (
      player_user_id = (select auth.uid())
      or (ended_at is null and not undone and private.scene_caller(campaign_id, private.scene_player_group(actor_id)) = (select auth.uid()))
    ))
  );
create policy "scene suggestions: an undo by their writer or the caller" on public.scene_suggestions
  for update to authenticated
  using (private.is_member(campaign_id) and (
    player_user_id = (select auth.uid())
    or (ended_at is null and not undone and private.scene_caller(campaign_id, private.scene_player_group(actor_id)) = (select auth.uid()))
  ))
  with check (private.is_member(campaign_id) and (
    player_user_id = (select auth.uid())
    or (ended_at is null and not undone and private.scene_caller(campaign_id, private.scene_player_group(actor_id)) = (select auth.uid()))
  ));
create policy "scene suggestions put away: who did and the GM read" on public.scene_suggestions_put_away
  for select to authenticated using (
    private.is_gm(campaign_id) or (private.is_member(campaign_id) and by_user_id = (select auth.uid()))
  );
create policy "scene suggestions put away: an undo by who did" on public.scene_suggestions_put_away
  for update to authenticated
  using (private.is_member(campaign_id) and by_user_id = (select auth.uid()))
  with check (private.is_member(campaign_id) and by_user_id = (select auth.uid()));

-- What a move, a rest, a wait or the clock writes in `ended_by`; the other two words are a player's own doing.
create function private.scene_suggestion_endings() returns text[]
language sql immutable set search_path = '' as $$ select array['moved', 'rested', 'waited', 'turn', 'tripEnded']; $$;
revoke execute on function private.scene_suggestion_endings() from public, anon;
grant execute on function private.scene_suggestion_endings() to authenticated, service_role;

-- Whether the line being undone is the undoer's to undo: what a person did to a suggestion is theirs alone (the GM's
-- Undo runs as the database, past the policies above); an ending goes back with the move, the rest or the wait it was in.
create function private.undoes_own_suggestion() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e
    where e.id = nullif(current_setting('grimoire.reverting', true), '')::uuid
      and (e.actor_user_id = (select auth.uid()) or coalesce(e.after ->> 'ended_by' = any (private.scene_suggestion_endings()), false))
  );
$$;
revoke execute on function private.undoes_own_suggestion() from public, anon;
grant execute on function private.undoes_own_suggestion() to authenticated, service_role;

-- Security invoker on purpose (as private.player_note_rules): a direct write through the API is refused.
create function private.scene_suggestion_rules() returns trigger
language plpgsql set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  own_columns text[] := array['to_gm', 'passed_by', 'passed_at', 'ended_at', 'ended_by', 'undone', 'updated_at'];
begin
  if (current_user = 'authenticated' and not reverting) or (reverting and not private.undoes_own_suggestion()) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - own_columns) is distinct from (to_jsonb(old) - own_columns) or old.undone or (new.undone and not reverting) then
    raise exception 'That can''t be changed.';
  end if;
  -- An Undo gives back one its writer has sent another after: a player has one at a time, so it stays ended.
  if reverting and old.ended_at is not null and new.ended_at is null and exists (
    select 1 from public.scene_suggestions s
    where s.campaign_id = old.campaign_id and s.player_user_id = old.player_user_id and s.id <> old.id and s.ended_at is null and not s.undone
  ) then
    new.ended_at := old.ended_at;
    new.ended_by := 'replaced';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.scene_suggestion_rules() from public, anon, authenticated;

create function private.scene_suggestion_put_away_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if nullif(current_setting('grimoire.reverting', true), '') is null or not private.undoes_own_suggestion() then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'undone') is distinct from (to_jsonb(old) - 'undone') or old.undone then
    raise exception 'That can''t be changed.';
  end if;
  return new;
end;
$$;
revoke execute on function private.scene_suggestion_put_away_rules() from public, anon, authenticated;

create trigger scene_suggestion_rules before update on public.scene_suggestions for each row
  when (not private.gone_account_cleared('public.scene_suggestions', to_jsonb(old), to_jsonb(new))) execute function private.scene_suggestion_rules();
create trigger scene_suggestion_put_away_rules before update on public.scene_suggestions_put_away for each row
  when (not private.gone_account_cleared('public.scene_suggestions_put_away', to_jsonb(old), to_jsonb(new)))
  execute function private.scene_suggestion_put_away_rules();
create trigger refuse_when_retired before insert or update or delete on public.scene_suggestions
  for each row execute function private.refuse_when_retired();
create trigger refuse_when_retired before insert or update or delete on public.scene_suggestions_put_away
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.scene_suggestions
  for each row execute function private.log_change();
create trigger log_change after insert or update on public.scene_suggestions_put_away
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.scene_suggestions
  deferrable initially deferred for each row execute function private.tick_campaign_row();
create constraint trigger tick_campaign after insert or update or delete on public.scene_suggestions_put_away
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- 2. Suggesting, passing on and putting away --------------------------------------------------------------------------------

-- One at a time in a campaign: two devices of one player leave them one suggestion, not two.
create function private.lock_scene_suggestions(campaign uuid) returns void
language sql security definer set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('scene-suggestion:' || campaign::text, 0));
$$;
revoke execute on function private.lock_scene_suggestions(uuid) from public, anon, authenticated;

-- The way and the path of a suggestion to travel, checked for the writer's group and read back clean: only a way the
-- writer's own ways on hold, and only a map their group knows. One answer each for all that is not (see the top).
create function private.suggested_travel(campaign uuid, group_no integer, what jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  way uuid;
  way_by text;
  level public.level_grids;
  walked jsonb := '{}'::jsonb;
begin
  if what ? 'way' then
    way_by := coalesce(what ->> 'by', '');
    select w.route_id into way from public.campaign_ways_on(suggested_travel.campaign, null) w
    where w.group_number = group_no and w.route_id::text = what ->> 'way'
      and (way_by = '' or exists (select 1 from jsonb_array_elements(w.ways) x where x ->> 'by' = way_by));
    if way is null then
      raise exception 'That way isn''t open to your group.';
    end if;
  end if;
  if what ? 'grid' or what ? 'path' then
    select * into level from public.level_grids g where g.campaign_id = suggested_travel.campaign and g.id::text = what ->> 'grid';
    if level.id is null or not private.grid_known(level, group_no) then
      raise exception 'That path isn''t on a map.';
    end if;
    walked := private.move_on_path(campaign, what);
  end if;
  if way is null and level.id is null then
    raise exception 'Suggest a rest, a wait or a way on.';
  end if;
  return walked || jsonb_build_object('route', way, 'by', way_by);
end;
$$;
revoke execute on function private.suggested_travel(uuid, integer, jsonb) from public, anon, authenticated;

-- sceneSuggestion.send: a player's, as their own character in play. `what`: kind; a rest's `rest`; a wait's `wait`; to
-- travel, `way` (with `by`) or `grid`, `path` and `doors`, or both. The database works out who it goes to and the feet.
create function public.send_scene_suggestion(actor uuid, what jsonb) returns public.scene_suggestions
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  campaign uuid;
  group_no integer := private.scene_player_group(actor);
  calls uuid;
  kind text := what ->> 'kind';
  travel jsonb := '{}'::jsonb;
  made uuid;
  sent public.scene_suggestions;
begin
  select a.campaign_id into campaign from public.actors a where a.id = send_scene_suggestion.actor and a.owner_user_id = who;
  if who is null or campaign is null or group_no is null or not private.is_member(campaign) or private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.lock_scene_suggestions(campaign);
  made := private.made_by_request('scene_suggestions');
  if made is not null then
    select * into sent from public.scene_suggestions s where s.id = made;
    return sent;
  end if;
  if kind is null or kind not in ('rest', 'wait', 'travel')
    or (kind = 'rest' and coalesce(what ->> 'rest', '') not in ('due', 'morning'))
    or (kind = 'wait' and coalesce(what ->> 'wait', '') not in ('turn', 'hour', 'dusk', 'dawn')) then
    raise exception 'Suggest a rest, a wait or a way on.';
  end if;
  if kind = 'rest' and not exists (select 1 from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone) then
    raise exception 'You can suggest a rest only on an expedition.';
  end if;
  if kind = 'travel' then
    travel := private.suggested_travel(campaign, group_no, what);
  end if;
  update public.scene_suggestions s set ended_at = now(), ended_by = 'replaced'
  where s.campaign_id = campaign and s.player_user_id = who and s.ended_at is null and not s.undone;
  calls := private.scene_caller(campaign, group_no);
  insert into public.scene_suggestions (campaign_id, player_user_id, actor_id, kind, rest_length, wait_for, route_id, way_by, grid_id, path, doors, feet, to_gm)
  values (campaign, who, send_scene_suggestion.actor, kind, case when kind = 'rest' then what ->> 'rest' end, case when kind = 'wait' then what ->> 'wait' end,
    (travel ->> 'route')::uuid, travel ->> 'by', (travel ->> 'grid')::uuid, travel -> 'path', travel -> 'doors', (travel ->> 'feet')::integer,
    calls is null or calls = who)
  returning * into sent;
  return sent;
end;
$$;
revoke execute on function public.send_scene_suggestion(uuid, jsonb) from public, anon;
grant execute on function public.send_scene_suggestion(uuid, jsonb) to authenticated, service_role;

-- A suggestion the signed-in person may act on now, locked; refused with one answer for one they may not read and one
-- that isn't there.
create function private.scene_suggestion_for_me(suggestion uuid) returns public.scene_suggestions
language plpgsql security definer set search_path = '' as $$
declare
  found public.scene_suggestions;
begin
  select * into found from public.scene_suggestions s where s.id = suggestion;
  if found.id is not null then
    perform private.lock_scene_suggestions(found.campaign_id);
    select * into found from public.scene_suggestions s where s.id = suggestion;
  end if;
  if found.id is null or not (private.is_gm(found.campaign_id) or (private.is_member(found.campaign_id) and (
      found.player_user_id is not distinct from (select auth.uid())
      or (found.ended_at is null and not found.undone
        and private.scene_caller(found.campaign_id, private.scene_player_group(found.actor_id)) is not distinct from (select auth.uid()))
    ))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return found;
end;
$$;
revoke execute on function private.scene_suggestion_for_me(uuid) from public, anon, authenticated;

-- sceneSuggestion.passOn: the caller's alone. One that is with the GM already stays as it is.
create function public.pass_on_scene_suggestion(suggestion uuid) returns public.scene_suggestions
language plpgsql security definer set search_path = '' as $$
declare
  found public.scene_suggestions := private.scene_suggestion_for_me(suggestion);
begin
  if private.scene_caller(found.campaign_id, private.scene_player_group(found.actor_id)) is distinct from (select auth.uid()) then
    raise exception 'Only the caller can pass a suggestion on.' using errcode = '42501';
  end if;
  if found.ended_at is not null or found.undone or exists (
    select 1 from public.scene_suggestions_put_away p where p.suggestion_id = found.id and p.by_user_id = (select auth.uid()) and not p.undone
  ) then
    raise exception 'That suggestion is over.';
  end if;
  if not found.to_gm then
    update public.scene_suggestions s set to_gm = true, passed_by = (select auth.uid()), passed_at = now() where s.id = found.id returning * into found;
  end if;
  return found;
end;
$$;
revoke execute on function public.pass_on_scene_suggestion(uuid) from public, anon;
grant execute on function public.pass_on_scene_suggestion(uuid) to authenticated, service_role;

-- sceneSuggestion.putAway: its writer's ends it for everyone. The caller's and the GM's take it out of their own view
-- (the caller's, out of the GM's too when the caller had passed it on), and nobody is told.
create function public.put_away_scene_suggestion(suggestion uuid) returns public.scene_suggestions
language plpgsql security definer set search_path = '' as $$
declare
  found public.scene_suggestions := private.scene_suggestion_for_me(suggestion);
  who uuid := (select auth.uid());
begin
  if found.player_user_id is not distinct from who and found.ended_by = 'takenBack' then
    return found;
  end if;
  if found.ended_at is not null or found.undone then
    raise exception 'That suggestion is over.';
  end if;
  if found.player_user_id is not distinct from who then
    update public.scene_suggestions s set ended_at = now(), ended_by = 'takenBack' where s.id = found.id returning * into found;
  elsif private.made_by_request('scene_suggestions_put_away') is null and not exists (
    select 1 from public.scene_suggestions_put_away p
    where p.suggestion_id = found.id and p.by_user_id = who and not p.undone and p.created_at >= coalesce(found.passed_at, found.created_at)
  ) then
    insert into public.scene_suggestions_put_away (campaign_id, suggestion_id, by_user_id, by_gm)
    values (found.campaign_id, found.id, who, private.is_gm(found.campaign_id));
  end if;
  return found;
end;
$$;
revoke execute on function public.put_away_scene_suggestion(uuid) from public, anon;
grant execute on function public.put_away_scene_suggestion(uuid) to authenticated, service_role;

-- The suggestions that stand, newest first, as the reader has them. Runs as the reader, so the read rules above decide;
-- on top of them it leaves out what the reader put away. The GM: also what the caller took back, and all but the last
-- word of whoever sent it (their own, or passed on). `to_gm`: with the GM, or with the caller.
create function public.scene_suggestions_now(campaign uuid)
returns table (suggestion_id uuid, group_number integer, actor_id uuid, mine boolean, to_gm boolean, passed boolean, kind text, rest_length text,
  wait_for text, route_id uuid, way_by text, grid_id uuid, path jsonb, doors jsonb, feet integer, said_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select s.id, g.number, s.actor_id, coalesce(s.player_user_id = me.id, false), w.to_gm, s.to_gm and s.passed_at is not null, s.kind, s.rest_length,
    s.wait_for, s.route_id, s.way_by, s.grid_id, s.path, s.doors, s.feet, w.said_at
  from public.scene_suggestions s
  cross join lateral (select (select auth.uid()) as id, private.is_gm(s.campaign_id) as is_gm) me
  cross join lateral (select private.scene_player_group(s.actor_id) as number) g
  cross join lateral (
    select s.to_gm or private.scene_caller(s.campaign_id, g.number) is null as to_gm, coalesce(s.passed_at, s.created_at) as said_at,
      coalesce(s.passed_by, s.player_user_id) as said_by
  ) w
  where s.campaign_id = scene_suggestions_now.campaign and s.ended_at is null and not s.undone and g.number is not null
    and (s.player_user_id = me.id or not exists (
      select 1 from public.scene_suggestions_put_away p
      where p.suggestion_id = s.id and not p.undone
        and (p.by_user_id = me.id or (me.is_gm and (p.by_gm or p.by_user_id = s.passed_by)))
        and (not me.is_gm or p.created_at >= w.said_at)
    ))
    and not (me.is_gm and s.to_gm and exists (
      select 1 from public.scene_suggestions o
      where o.campaign_id = s.campaign_id and o.id <> s.id and o.to_gm and not o.undone
        and coalesce(o.passed_by, o.player_user_id) = w.said_by and coalesce(o.passed_at, o.created_at) > w.said_at
    ))
  order by w.said_at desc, s.id;
$$;
revoke execute on function public.scene_suggestions_now(uuid) from public, anon;
grant execute on function public.scene_suggestions_now(uuid) to authenticated, service_role;

-- 3. The endings ------------------------------------------------------------------------------------------------------------

-- Ends a group's suggestions (every group's for a null number), or only those with a path. One its writer took back is
-- marked too, so that their Undo can't give it back after the party has moved.
create function private.end_scene_suggestions(campaign uuid, group_no integer, why text, only_paths boolean default false) returns void
language sql security definer set search_path = '' as $$
  update public.scene_suggestions s set ended_at = coalesce(s.ended_at, now()), ended_by = why
  where s.campaign_id = end_scene_suggestions.campaign and not s.undone and (s.ended_at is null or s.ended_by = 'takenBack')
    and (not only_paths or s.path is not null)
    and (group_no is null or coalesce((select m.group_number from public.party_group_members m where m.actor_id = s.actor_id), 1) = group_no);
$$;
revoke execute on function private.end_scene_suggestions(uuid, integer, text, boolean) from public, anon, authenticated;

-- An Undo ends nothing: it gives back what the action it undoes had ended, with the rest of that action.
create function private.end_scene_suggestions_at() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  command text := coalesce(nullif(current_setting('grimoire.event_type', true), ''), private.request_tag() ->> 'type');
begin
  if nullif(current_setting('grimoire.reverting', true), '') is not null then
    return null;
  end if;
  case tg_table_name
    when 'group_places' then
      -- A group that splits off is put where it already stands (private.follow_into_group, itself a trigger): no move.
      if pg_trigger_depth() = 1 then
        perform private.end_scene_suggestions(new.campaign_id, new.group_number, 'moved');
      end if;
    when 'grid_moves' then
      perform private.end_scene_suggestions(new.campaign_id, new.group_number, 'moved');
    when 'travel_groups' then
      -- Setting out counts, though the place is entered on a later day: that writes no place row yet.
      if command = 'travel.move' then
        perform private.end_scene_suggestions(new.campaign_id, new.group_number, 'moved');
      end if;
    when 'character_rests' then
      perform private.end_scene_suggestions(new.campaign_id,
        coalesce((select m.group_number from public.party_group_members m where m.actor_id = new.actor_id), 1), 'rested');
    when 'campaigns' then
      perform private.end_scene_suggestions(new.id, null, 'rested');
    when 'expeditions' then
      perform private.end_scene_suggestions(new.campaign_id, null, 'tripEnded');
    else
      -- The clock. Next turn alone is no wait: it ends a suggested path, and leaves a rest, a wait and a way standing.
      if command in ('time.advanceBy', 'time.partOfDay') then
        perform private.end_scene_suggestions(new.campaign_id, null, 'waited');
      else
        perform private.end_scene_suggestions(new.campaign_id, null, 'turn', true);
      end if;
  end case;
  return null;
end;
$$;
revoke execute on function private.end_scene_suggestions_at() from public, anon, authenticated;

create trigger scene_suggestions_end after insert on public.group_places
  for each row execute function private.end_scene_suggestions_at();
create trigger scene_suggestions_end after insert on public.grid_moves
  for each row execute function private.end_scene_suggestions_at();
create trigger scene_suggestions_end after update on public.travel_groups
  for each row execute function private.end_scene_suggestions_at();
create trigger scene_suggestions_end after update of rested_at on public.character_rests
  for each row when (new.rested_at is distinct from old.rested_at) execute function private.end_scene_suggestions_at();
-- Start downtime is a full rest for everyone, and moves no clock.
create trigger scene_suggestions_end after update of mode on public.campaigns
  for each row when (new.mode = 'downtime' and old.mode is distinct from new.mode) execute function private.end_scene_suggestions_at();
create trigger scene_suggestions_end after update of ended_at on public.expeditions
  for each row when (old.ended_at is null and new.ended_at is not null) execute function private.end_scene_suggestions_at();
create trigger scene_suggestions_end after update of seconds on public.campaign_clocks
  for each row when (new.seconds is distinct from old.seconds) execute function private.end_scene_suggestions_at();

-- 4. The log ----------------------------------------------------------------------------------------------------------------

-- Its writer, the caller of that group and the GM. An ending is part of the GM's own move, rest or wait, so its line (and
-- its Undo's) is the GM's alone: a player's log would else hold a line of a move they are told of elsewhere, or not at all.
create function private.log_audience_scene_suggestions(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid, out group_no integer, out readers uuid[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if array[old_row ->> 'ended_by', new_row ->> 'ended_by'] && private.scene_suggestion_endings() then
    who_sees := 'gm';
    return;
  end if;
  who_sees := 'group';
  group_no := coalesce(private.scene_player_group((new_row ->> 'actor_id')::uuid), 1);
  select array_agg(distinct r.reader) into readers
  from unnest(array[(new_row ->> 'player_user_id')::uuid, private.scene_caller((new_row ->> 'campaign_id')::uuid, group_no)]) r(reader)
  where r.reader is not null;
end;
$$;
revoke execute on function private.log_audience_scene_suggestions(jsonb, jsonb) from public, anon, authenticated;

-- The GM's is the GM's alone; the caller's is the caller's.
create function private.log_audience_scene_suggestions_put_away(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  owner := case when not (new_row ->> 'by_gm')::boolean then (new_row ->> 'by_user_id')::uuid end;
  who_sees := case when owner is null then 'gm' else 'owner' end;
end;
$$;
revoke execute on function private.log_audience_scene_suggestions_put_away(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('scene_suggestions'), ('scene_suggestions_put_away');
insert into public.undoable_makings (name) values ('sceneSuggestion.send'), ('sceneSuggestion.putAway');
insert into public.logged_commands (name, level, gm_only) values
  ('sceneSuggestion.send', 'verbose', false),
  ('sceneSuggestion.passOn', 'verbose', false),
  ('sceneSuggestion.putAway', 'verbose', false);

-- 5. A way's mode -------------------------------------------------------------------------------------------------------------

-- As before, and: a way in a list keeps the `mode` its time is for, one of the three the app knows, written exactly so
-- (routes.ts, routeWays; one case table holds the copies: src/testing/wayModeCases.ts). Any other word is left out. It is
-- sent only with a way that is sent already, so it says nothing of a way the GM has not opened.
-- builds on: private.route_ways from 20261111190000_dec_hd2_ways_on_read.sql
create or replace function private.route_ways(travel jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case jsonb_typeof(travel)
    when 'array' then coalesce((
      select jsonb_agg(
        jsonb_build_object('by', k.way_id, 'name', k.way_name, 'value', k.amount -> 'value', 'unit', k.amount -> 'unit')
          || case when k.mode in ('"dungeon"'::jsonb, '"wilderness"'::jsonb, '"waterborne"'::jsonb) then jsonb_build_object('mode', k.mode) else '{}'::jsonb end
        order by k.pos)
      from (
        select distinct on (x.way_id) x.way_id, coalesce(nullif(x.way_name, ''), x.way_id) as way_name, x.amount, x.mode, x.pos
        from (
          select
            case when jsonb_typeof(t.el -> 'by') = 'string' then btrim(t.el ->> 'by', E' \t\n\r') else '' end as way_id,
            case when jsonb_typeof(t.el -> 'name') = 'string' then btrim(t.el ->> 'name', E' \t\n\r') else '' end as way_name,
            private.route_amount(t.el) as amount,
            t.el -> 'mode' as mode,
            t.pos
          from jsonb_array_elements(travel) with ordinality t(el, pos)
        ) x
        where x.amount is not null and x.way_id <> ''
        order by x.way_id, x.pos
      ) k
    ), '[]'::jsonb)
    when 'object' then
      case when private.route_amount(travel) is null then '[]'::jsonb
        else jsonb_build_array(jsonb_build_object('by', '', 'name', '', 'value', private.route_amount(travel) -> 'value', 'unit', private.route_amount(travel) -> 'unit'))
      end
    else '[]'::jsonb
  end;
$$;

-- 6. A player's Undo of their own forced march ---------------------------------------------------------------------------------

-- As before, and: the suggestions the arrival ended are among what the march wrote.
-- builds on: private.undo_own_march from 20261111100000_fm1_group_log_audience.sql
create or replace function private.undo_own_march(event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  picked public.events;
begin
  select * into picked from public.events e where e.id = event_id;
  if picked.id is null
    or picked.type <> 'travel.forceMarch' or picked.target_table <> 'travel_groups' or picked.audience <> 'group'
    or picked.actor_user_id is distinct from (select auth.uid())
    or not coalesce((select auth.uid()) = any (picked.group_user_ids), false)
    or not coalesce(private.in_my_group(picked.campaign_id, picked.group_number), false) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.events e
    where e.campaign_id = picked.campaign_id
      and picked.request_id is not null and e.request_id = picked.request_id
      and e.actor_user_id is not distinct from picked.actor_user_id
      and e.target_table not in ('travel_groups', 'travel_group_secrets', 'group_places', 'places', 'place_notes', 'scene_suggestions')
  ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.undo_body(event_id);
end;
$$;
