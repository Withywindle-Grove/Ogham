-- The level-up loop, LU12a (ticket #1329; lu-27, lu-26, lu-31, lu-32): a level's garb goes into the pack in the same
-- request as the level, and the level's one Undo takes it back out.
--   1. public.confirm_level (from LU7b part 4's body, 20261212030000_lu7b_834_creation_guard.sql; every refusal kept)
--      reads the picks' `garb`: the library entries of the garb tiers the level reaches (the preview's own list, lu-27),
--      each an item of this campaign's setting rules that a patron's holy garb names (private.item_in_patron_garb, the
--      read rule the Gear step's garb already rests on). Each goes on the character as a line of its own, one of it,
--      found (no cost), in the level's request. Same signature: the garb rides in `picks`, so the record keeps it too.
--   2. private.undo_body (from Q2's, 20261121120000_q2_stacks_join.sql; everything else unchanged): Undo of a
--      level.confirm removes the garb lines it made while untouched (Francis, 17 Dec 2026: deletion exception 5, an
--      action that made an item; the delete event keeps a full copy, linked to the event it reverses). A garb line
--      touched since (bu-2b's test: its version moved, any later logged change to it or its hidden-charges row, a light
--      pointing at it, something inside it) refuses the whole Undo with a plain reason, and nothing is undone.
--      Two new helpers: private.undo_check_garb (the check) and private.undo_remove_garb (the write), both as the
--      person undoing (security invoker: the line's delete rule applies, may_change_carrier).
-- What it changes, plainly. Replaces two functions (same signatures and grants), adds two. Adds, drops, renames and
-- deletes nothing; changes no row and no read rule.

-- builds on: public.confirm_level from 20261212030000_lu7b_834_creation_guard.sql
create or replace function public.confirm_level(campaign uuid, actor uuid, class_at integer, to_level integer, hp_gain integer,
  hp_roll integer default null, figures jsonb default '{}'::jsonb, picks jsonb default '{}'::jsonb, training uuid default null)
returns public.level_ups
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('level_ups');
  found public.level_ups;
  hero public.actors;
  trained public.trainings;
  was integer;
  scores text[];
  line uuid;
  learned jsonb := '[]'::jsonb;
  list text;
  garb_ids uuid[] := '{}';
begin
  if made is not null then
    select * into found from public.level_ups l where l.id = made;
    if found.id is null or not (private.is_gm(found.campaign_id) or private.owns_actor_of(found.campaign_id, found.actor_id)) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null
    or not (private.is_gm(confirm_level.campaign) or private.owns_actor_of(confirm_level.campaign, confirm_level.actor)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into hero from public.actors a where a.id = confirm_level.actor and a.campaign_id = confirm_level.campaign for update;
  if hero.id is null or hero.approval <> 'approved' or hero.status <> 'active' then
    raise exception 'That character isn''t in play in this campaign.';
  end if;
  was := private.class_level_of(hero, confirm_level.class_at);
  if was is null then
    raise exception 'That character has no such class.';
  end if;
  if confirm_level.to_level is distinct from was + 1 or confirm_level.to_level > 100 then
    raise exception 'A level is taken one at a time: the next is level %.', was + 1;
  end if;
  if confirm_level.hp_gain is null or confirm_level.hp_gain not between 0 and 999
    or (confirm_level.hp_roll is not null and confirm_level.hp_roll not between 0 and 999) then
    raise exception 'Hit points are a whole number from 0 to 999.';
  end if;
  if confirm_level.figures is null or jsonb_typeof(confirm_level.figures) <> 'object' or length(confirm_level.figures::text) > 8000 then
    raise exception 'The level''s figures don''t fit.';
  end if;
  scores := private.score_keys(confirm_level.campaign);
  if exists (select 1 from jsonb_object_keys(confirm_level.figures) k where k = any (scores) or left(k, 1) = '_') then
    raise exception 'A level-up doesn''t change a score: your GM does, from Edit.';
  end if;
  if confirm_level.picks is null or jsonb_typeof(confirm_level.picks) <> 'object' or length(confirm_level.picks::text) > 8000 then
    raise exception 'The level''s picks don''t fit.';
  end if;
  -- The spells and the cantrips the level learned, from the picks: each a list of spell ids.
  foreach list in array array['spells', 'cantrips'] loop
    if jsonb_typeof(confirm_level.picks -> list) = 'array' then
      learned := learned || (confirm_level.picks -> list);
    elsif coalesce(jsonb_typeof(confirm_level.picks -> list), 'null') <> 'null' then
      raise exception 'The level''s picks don''t fit.';
    end if;
  end loop;
  if jsonb_path_exists(learned, '$[*] ? (@.type() != "string")') then
    raise exception 'The level''s picks don''t fit.';
  end if;
  -- A trait's rolled spell (the creation record's traitSpells, by list id) and the expertise points, all of them (the
  -- saved ones with the new: an owner only adds them, private.guard_expertise).
  if coalesce(jsonb_typeof(confirm_level.picks -> 'traitSpells'), 'object') <> 'object'
    or coalesce(jsonb_typeof(confirm_level.picks -> 'expertise'), 'object') not in ('object', 'null') then
    raise exception 'The level''s picks don''t fit.';
  end if;
  -- The garb the level reaches (lu-27; LU12a): library entry ids, each an item of this campaign's setting rules that a
  -- patron's holy garb names (as the Gear step's garb may be read, private.item_in_patron_garb).
  if coalesce(jsonb_typeof(confirm_level.picks -> 'garb'), 'null') not in ('array', 'null') then
    raise exception 'The level''s picks don''t fit.';
  end if;
  if jsonb_typeof(confirm_level.picks -> 'garb') = 'array' then
    if jsonb_array_length(confirm_level.picks -> 'garb') > 20
      or jsonb_path_exists(confirm_level.picks -> 'garb', '$[*] ? (@.type() != "string")')
      or exists (
        select 1 from jsonb_array_elements_text(confirm_level.picks -> 'garb') g
        where g !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      ) then
      raise exception 'The level''s picks don''t fit.';
    end if;
    select coalesce(array_agg(g::uuid order by n), '{}') into garb_ids
    from jsonb_array_elements_text(confirm_level.picks -> 'garb') with ordinality as t(g, n);
    if exists (
      select 1 from unnest(garb_ids) as g(id)
      where not exists (
        select 1 from public.library_entries e
        join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = confirm_level.campaign
        where e.id = g.id and e.kind = 'item' and private.item_in_patron_garb(confirm_level.campaign, e.pack_entry_id)
      )
    ) then
      raise exception 'That item isn''t in this campaign''s setting rules.';
    end if;
  end if;
  if confirm_level.training is not null then
    select * into trained from public.trainings t where t.id = confirm_level.training for update;
    if trained.id is null or trained.actor_id <> confirm_level.actor or trained.undone or trained.level <> confirm_level.to_level
      or trained.state <> 'allowed' then
      raise exception 'That training isn''t for this level.';
    end if;
  end if;

  perform set_config('grimoire.levelling', confirm_level.actor::text, true);
  update public.actors a
  set level = a.level + 1,
    classes = jsonb_set(a.classes, array[confirm_level.class_at::text, 'level'], to_jsonb(confirm_level.to_level)),
    hp_max = case when a.hp_max is null then null else a.hp_max + confirm_level.hp_gain end,
    hp_current = case when a.hp_current is null then null else a.hp_current + confirm_level.hp_gain end,
    fields = case when confirm_level.figures = '{}'::jsonb then a.fields else coalesce(a.fields, '{}'::jsonb) || confirm_level.figures end,
    spell_book = a.spell_book || learned,
    creation = case when jsonb_typeof(confirm_level.picks -> 'traitSpells') = 'object' and confirm_level.picks -> 'traitSpells' <> '{}'::jsonb
      then jsonb_set(coalesce(a.creation, '{}'::jsonb), '{traitSpells}',
        coalesce(case when jsonb_typeof(a.creation -> 'traitSpells') = 'object' then a.creation -> 'traitSpells' end, '{}'::jsonb)
          || (confirm_level.picks -> 'traitSpells'))
      else a.creation end,
    expertise = case when jsonb_typeof(confirm_level.picks -> 'expertise') = 'object' then confirm_level.picks -> 'expertise' else a.expertise end
  where a.id = confirm_level.actor;
  -- The character's line the update just wrote (private.log_change, after the row; written in this transaction, and the
  -- character is locked): the proof its Undo rests on.
  select e.id into line from public.events e
  where e.target_table = 'actors' and e.target_id = confirm_level.actor and e.created_at >= now()
    and e.actor_user_id is not distinct from (select auth.uid()) and e.reverts_event_id is null
  order by e.seq desc limit 1;
  insert into public.level_ups (campaign_id, actor_id, class_index, level, hp_roll, hp_gain, picks, mentor_id, mentor_name, training_id, actor_event_id)
  values (confirm_level.campaign, confirm_level.actor, confirm_level.class_at, confirm_level.to_level, confirm_level.hp_roll,
    confirm_level.hp_gain, confirm_level.picks, trained.mentor_id, trained.mentor_name, trained.id, line)
  returning * into found;
  -- The garb: each a line of its own on the character, one of it, found (no cost), in the level's request, so the
  -- level's Undo takes it back (private.undo_body, below). private.copy_item_details fills in the rest from the entry.
  insert into public.inventory_lines (campaign_id, actor_id, library_entry_id, name, how_got, qty)
  select confirm_level.campaign, confirm_level.actor, e.id, e.name, 'found', 1
  from unnest(garb_ids) with ordinality as g(id, n)
  join public.library_entries e on e.id = g.id
  order by g.n;
  if trained.id is not null then
    update public.trainings t set state = 'done' where t.id = trained.id;
  end if;
  perform set_config('grimoire.levelling', '', true);
  return found;
end;
$$;

-- A level's garb line (LU12a), checked before anything is undone: not undone already, and untouched since the level
-- made it (bu-2b's test, as public.undo_buy reads it): its version unmoved, no later logged change to it or to its
-- hidden-charges row by anyone (outside the level's own request), no light pointing at it, nothing inside it. One plain
-- refusal for every reason; it never says which.
create function private.undo_check_garb(change public.events) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  line public.inventory_lines;
begin
  if exists (select 1 from public.events r where r.reverts_event_id = change.id) then
    raise exception 'That was already undone.';
  end if;
  select * into line from public.inventory_lines l where l.id = change.target_id for update;
  if line.id is null or line.version <> 1
    or exists (select 1 from public.character_lights c where c.line_id = line.id)
    or exists (select 1 from public.inventory_lines o where o.container_line_id = line.id)
    or exists (
      select 1 from public.events e
      where e.campaign_id = change.campaign_id and e.seq > change.seq
        and e.target_table in ('inventory_lines', 'inventory_line_secrets') and e.target_id = line.id
        and e.request_id is distinct from change.request_id
    )
    or exists (
      select 1 from public.events e
      where e.campaign_id = change.campaign_id and e.target_table = 'character_lights'
        and (e.before ->> 'line_id' = line.id::text or e.after ->> 'line_id' = line.id::text)
    ) then
    raise exception 'The garb has been used since. Put it back first.';
  end if;
end;
$$;
revoke execute on function private.undo_check_garb(public.events) from public, anon;
grant execute on function private.undo_check_garb(public.events) to authenticated, service_role;

-- A level's garb lines out (LU12a; deletion exception 5): each deleted as the person undoing (the line's delete rule),
-- its delete event keeping a full copy, linked to the event that made it (grimoire.reverting, private.log_change).
create function private.undo_remove_garb(picked public.events, garb uuid[]) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  change public.events;
  gone integer;
begin
  for change in
    select * from public.events e
    where e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines' and e.before is null
      and e.target_id = any (garb)
      and (e.id = picked.id
        or (picked.request_id is not null and e.request_id = picked.request_id
            and e.actor_user_id is not distinct from picked.actor_user_id))
    order by e.seq desc
  loop
    perform set_config('grimoire.reverting', change.id::text, true);
    delete from public.inventory_lines l where l.id = change.target_id;
    get diagnostics gone = row_count;
    if gone <> 1 then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
  end loop;
end;
$$;
revoke execute on function private.undo_remove_garb(public.events, uuid[]) from public, anon;
grant execute on function private.undo_remove_garb(public.events, uuid[]) to authenticated, service_role;

-- builds on: private.undo_body from 20261121120000_q2_stacks_join.sql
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
  -- LU12a (lu-27; deletion exception 5, Francis 17 Dec 2026): the garb lines a level made, removed while untouched.
  select coalesce(array_agg(e.target_id), '{}') into garb from public.events e
  where picked.type = 'level.confirm' and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines'
    and e.before is null and e.after is not null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));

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
        perform private.undo_check_garb(change);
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
end;
$$;
