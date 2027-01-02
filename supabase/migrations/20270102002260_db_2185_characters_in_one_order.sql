-- Two requests that change several characters never block each other for good (#2185, part 2). Each now locks all its
-- characters first, in the order of their ids, as private.settle_campaign_tiers does since #2183. Before, a gift and a
-- share-out of XP took them in the order in which the caller named them, and an Undo in the order in which it found its
-- log lines: two at once could each hold one character and wait for the other ("deadlock detected"), and one was refused.
-- It replaces three functions: same signatures, settings and rights, and one statement more in each. Who may do what, every
-- answer and every refusal stay. No table, policy or stored row changes.

-- builds on: public.give_xp from 20261226010240_db_2030_xp_and_spells_once.sql
create or replace function public.give_xp(campaign uuid, gives jsonb)
returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  give jsonb;
  actor uuid;
  raised uuid[] := '{}';
begin
  if (select auth.uid()) is null or not private.is_gm(give_xp.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if give_xp.gives is null or jsonb_typeof(give_xp.gives) <> 'array' or jsonb_array_length(give_xp.gives) = 0 then
    raise exception 'Choose who gets the XP.';
  end if;
  -- A repeat of this call changes nothing and answers as the first copy did: with every character it names.
  if cardinality(private.request_targets('actors')) > 0 then
    select array_agg((e.value ->> 'actor')::uuid order by e.ordinality) into raised
    from jsonb_array_elements(give_xp.gives) with ordinality e;
    return raised;
  end if;
  -- By text: an id that isn't one is refused below, in words.
  perform 1 from public.actors a
  where a.campaign_id = give_xp.campaign and a.id::text in (select lower(g.value ->> 'actor') from jsonb_array_elements(give_xp.gives) g)
  order by a.id for update;
  for give in select value from jsonb_array_elements(give_xp.gives) loop
    if jsonb_typeof(give) <> 'object' or coalesce(give ->> 'actor', '') !~ '^[0-9a-fA-F-]{36}$' then
      raise exception 'Each give names a character.';
    end if;
    actor := (give ->> 'actor')::uuid;
    perform private.add_class_xp(give_xp.campaign, actor, coalesce(give -> 'gains', '[]'::jsonb));
    raised := raised || actor;
  end loop;
  return raised;
end;
$$;

-- builds on: public.share_out_party_xp from 20261211050000_lu2_824_party_xp.sql
create or replace function public.share_out_party_xp(campaign uuid, lines uuid[], shares jsonb)
returns setof public.xp_shares
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('xp_shares');
  share_id uuid := gen_random_uuid();
  share jsonb;
  actor uuid;
  given integer;
  waiting integer;
begin
  if made is not null then
    return query select s.* from public.xp_shares s
      where s.share_out = (select m.share_out from public.xp_shares m where m.id = made) and private.is_gm(s.campaign_id)
      order by s.created_at, s.id;
    return;
  end if;
  if (select auth.uid()) is null or not private.is_gm(share_out_party_xp.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if share_out_party_xp.lines is null or cardinality(share_out_party_xp.lines) = 0 then
    raise exception 'There''s no party XP to share out.';
  end if;
  select count(*) into waiting from public.party_xp_lines l
  where l.id = any (share_out_party_xp.lines) and l.campaign_id = share_out_party_xp.campaign
    and l.shared_in is null and not l.removed and not l.undone;
  if waiting <> (select count(distinct x) from unnest(share_out_party_xp.lines) x) then
    raise exception 'That party XP has changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  if share_out_party_xp.shares is null or jsonb_typeof(share_out_party_xp.shares) <> 'array'
    or jsonb_array_length(share_out_party_xp.shares) = 0 then
    raise exception 'Choose who shares the party XP.';
  end if;
  perform 1 from public.actors a
  where a.campaign_id = share_out_party_xp.campaign and a.id::text in (select lower(g.value ->> 'actor') from jsonb_array_elements(share_out_party_xp.shares) g)
  order by a.id for update;
  update public.party_xp_lines l set shared_in = share_id
  where l.id = any (share_out_party_xp.lines) and l.campaign_id = share_out_party_xp.campaign;
  for share in select value from jsonb_array_elements(share_out_party_xp.shares) loop
    if jsonb_typeof(share) <> 'object' or coalesce(share ->> 'actor', '') !~ '^[0-9a-fA-F-]{36}$' then
      raise exception 'Each share names a character.';
    end if;
    actor := (share ->> 'actor')::uuid;
    given := private.add_class_xp(share_out_party_xp.campaign, actor, coalesce(share -> 'gains', '[]'::jsonb));
    insert into public.xp_shares (campaign_id, share_out, actor_id, given, parts)
    values (share_out_party_xp.campaign, share_id, actor, given,
      case when jsonb_typeof(share -> 'parts') = 'object' then share -> 'parts' else '{}'::jsonb end);
  end loop;
  return query select s.* from public.xp_shares s where s.share_out = share_id order by s.created_at, s.id;
end;
$$;

-- builds on: private.undo_body from 20270102001990_town_middle_repairs.sql
create or replace function private.undo_body(event_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  picked public.events;
  change public.events;
  as_gm boolean;
  is_drop boolean;
  dropped uuid[];
  passing uuid[];
  splits uuid[];
  made uuid[];
  joins uuid[];
  merged uuid[];
  garb uuid[];
  kept_trade text := coalesce(current_setting('grimoire.own_trade', true), '');
begin
  perform set_config('grimoire.came_back', '', true);
  perform set_config('grimoire.used', '', true);
  select * into picked from public.events e where e.id = event_id;
  if picked.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  as_gm := private.is_gm(picked.campaign_id);
  -- Players: only their own change, and only an entry they can see.
  if not as_gm and not (
    private.is_member(picked.campaign_id)
    and picked.actor_user_id = (select auth.uid())
    and picked.reveal_at = 'now'
    and (
      picked.audience = 'all'
      or (picked.audience = 'owner' and picked.owner_user_id = (select auth.uid()))
      or (picked.audience = 'group' and coalesce((select auth.uid()) = any (picked.group_user_ids), false))
    )
  ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if picked.type = 'shop.buy' then
    perform set_config('grimoire.own_trade', 'on', true);
  end if;
  -- The deletions that can be undone (ruled 2026-10-25), listed in public.undoable_deletions.
  is_drop := exists (select 1 from public.undoable_deletions d where d.name = picked.type);
  select coalesce(array_agg(e.target_id), '{}') into dropped from public.events e
  where is_drop and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines' and e.after is null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  -- Lines this action both made and removed: nothing to put back.
  select coalesce(array_agg(e.target_id), '{}') into passing from public.events e
  where is_drop and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines' and e.before is null
    and e.target_id = any (dropped)
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  dropped := array(select d from unnest(dropped) d where not (d = any (passing)));
  -- Part of a stack moved (given inside the party, or put somewhere): the lines the move made by splitting.
  -- Undo merges them back (ruled 2026-10-26, a named exception to hard rule 4) while they're untouched.
  select coalesce(array_agg(e.target_id), '{}') into splits from public.events e
  where picked.type = 'inventory.move' and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines'
    and e.before is null and e.after is not null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  -- A record the action made (a session, an expedition, a reminder, a check result, a status…): marked undone, never
  -- removed. Any undoable table whose rows can be marked undone counts (private.made_tables), so a later table
  -- needn't copy this function again.
  select coalesce(array_agg(e.target_id), '{}') into made from public.events e
  where exists (select 1 from public.undoable_makings m where m.name = picked.type)
    and e.campaign_id = picked.campaign_id and e.target_table = any (private.made_tables())
    and e.before is null and e.after is not null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  -- Q2: the stacks an add or a move joined (a count raised), and the whole line a move merged into one (removed).
  select coalesce(array_agg(e.target_id), '{}') into joins from public.events e
  where e.campaign_id = picked.campaign_id and private.is_join_event(e)
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  select coalesce(array_agg(e.target_id), '{}') into merged from public.events e
  where picked.type = 'inventory.move' and cardinality(joins) > 0
    and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines' and e.after is null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  -- LU12a (lu-27; deletion exception 5, Francis 17 Dec 2026): the garb lines a level made, removed while untouched. The
  -- line a purchase made (#2259) goes the same way.
  select coalesce(array_agg(e.target_id), '{}') into garb from public.events e
  where picked.type in ('level.confirm', 'shop.buy') and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines'
    and e.before is null and e.after is not null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));

  -- The characters it changed, before any other row that this function locks (#2185).
  perform 1 from public.actors a
  where a.id in (
    select e.target_id from public.events e
    where e.campaign_id = picked.campaign_id and e.target_table = 'actors'
      and (e.id = picked.id
        or (picked.request_id is not null and e.request_id = picked.request_id
            and e.actor_user_id is not distinct from picked.actor_user_id)))
  order by a.id for update;

  -- Check everything first: the action's changes are those sharing its request id AND its author.
  for change in
    select * from public.events e
    where e.campaign_id = picked.campaign_id
      and (
        e.id = picked.id
        or (picked.request_id is not null and e.request_id = picked.request_id
            and e.actor_user_id is not distinct from picked.actor_user_id)
      )
  loop
    if change.target_table in ('inventory_lines', 'inventory_line_secrets') and change.target_id = any (garb) then
      if change.target_table = 'inventory_lines' and change.before is null then
        if picked.type = 'shop.buy' then
          perform private.undo_check_bought(change);
        else
          perform private.undo_check_garb(change);
        end if;
      end if;
      continue;
    end if;
    if change.target_table in ('inventory_lines', 'inventory_line_secrets') and change.target_id = any (passing) then
      continue;
    end if;
    if change.target_table = 'inventory_lines' and change.target_id = any (splits) then
      if change.before is null then
        perform private.undo_check_split_part(picked, change);
      end if;
      continue;
    end if;
    if change.target_table = 'inventory_lines' and change.target_id = any (joins) and private.is_join_event(change) then
      perform private.undo_check_join(change);
      continue;
    end if;
    if change.target_table = 'inventory_lines' and change.target_id = any (merged) and change.after is null then
      if exists (select 1 from public.events r where r.reverts_event_id = change.id) then
        raise exception 'That was already undone.';
      end if;
      -- Back only where it was, and only if nothing has taken its place (as a drop).
      perform private.undo_check_drop(change, '{}',
        (select to_jsonb(t) from public.inventory_lines t where t.id = change.target_id));
      continue;
    end if;
    if change.target_id = any (made) and change.before is null then
      perform private.undo_check_made(change);
      continue;
    end if;
    perform private.undo_check_change(picked, change, as_gm, is_drop, dropped);
  end loop;
  -- A forced march whose points were spent since comes after what spent them.
  perform private.undo_check_march(picked);

  -- Then write: dropped lines back, split-off parts merged back, joined stacks' added part off and merged lines made
  -- again, made records marked undone, changed values put back.
  if is_drop then
    perform private.undo_restore_drops(picked, dropped);
  end if;
  perform private.undo_unsplit(picked, splits);
  perform private.undo_unjoin(picked, joins, merged);
  perform private.undo_mark_made(picked, made);
  -- The place rows a split or a Join up made: the GM's lines, so a player's undo must mark them with the owner's rights.
  perform private.undo_follow_places(picked);
  -- A level's garb lines out (LU12a): each delete keeps a full copy, linked to the event that made the line.
  perform private.undo_remove_garb(picked, garb);
  -- The joined stacks and a level's garb lines are left out of the put-back (written above).
  perform private.undo_put_back(picked, passing || joins || garb, splits);
  perform set_config('grimoire.reverting', '', true);
  if picked.type = 'shop.buy' then
    perform private.end_own_trade(picked.campaign_id, picked.owner_user_id);
  end if;
  perform private.close_own_trade(kept_trade);
end;
$$;
