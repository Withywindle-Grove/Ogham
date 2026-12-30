-- #1826 (PM3 of the Player tab; docs/specs/player-tab.md, PLT11; ptb-26): after approval a player moves the skill points
-- of their own character. Data and rules only: the screen is #1844, the note's tile #1843.
--   1. private.points_problem: what is wrong with a set of points, by the campaign's own setting: the class's
--      `skills.points` with the options and patches made (private.entry_now), the level and each skill's direction.
--   2. private.guard_expertise lets a change named character.movePoints lower a skill, held to points_problem. Every
--      other write keeps its rule: after approval the owner only adds (character.edit, level.confirm), the GM moves.
--   3. public.move_skill_points, the command: the owner of an approved character in play. It names the points the screen
--      read, so of two devices the second is told (GR409), and the same request sent again counts once.
--   4. The GM's note (#1825) also holds moved points: private.player_adds reads them from the log, a row for each skill
--      with how many went on it (below 0: came off), and public.take_back_added puts them back.
-- Where the database can't be sure what the options make of the class (private.entry_now's `sure`), it knows no limit: the
-- points may then change places, and their sum may not rise.
-- The owner's Undo and the GM's stay the built ones (private.undo_body; private.expertise_undo_after_approval).
-- builds on: private.guard_expertise from 20261120100000_g208_expertise.sql
-- builds on: private.player_adds from 20261229000060_plt10_1825_players_add_coin_and_items.sql
-- builds on: public.take_back_added from 20261229000060_plt10_1825_players_add_coin_and_items.sql
-- Adds two functions and one logged command. Drops, renames and deletes nothing; changes no row of play and no read rule.

-- 1. The limits ------------------------------------------------------------------------------------------------------------

-- What is wrong with `points` as this character's points, in words; null when nothing is. The app reads the same rule in
-- src/modules/characters/expertise.ts. A skill or a sum the GM set past its limit may stay as high as it is, not higher;
-- points left on a skill the class no longer has count for nothing, and none are added there.
create function private.points_problem(hero public.actors, points jsonb) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  was jsonb := hero.expertise;
  skills jsonb;
  sure boolean;
  rule jsonb;
  codes text[];
  most numeric;
begin
  if jsonb_typeof(points) is distinct from 'object' then
    return 'Each skill takes a whole number of points, from 1 to 99.';
  end if;
  if exists (select 1 from jsonb_each(points) p where jsonb_typeof(p.value) <> 'number') then
    return 'Each skill takes a whole number of points, from 1 to 99.';
  end if;
  -- A class no attached pack has gives no points.
  select n.data -> 'skills', n.sure or n.data is null into skills, sure
  from private.entry_now(hero.campaign_id, 'class', hero.classes -> 0 ->> 'classRef', array['skills']) n;
  if not sure then
    if (select coalesce(sum(p.value::numeric), 0) from jsonb_each_text(points) p)
      > (select coalesce(sum(p.value::numeric), 0) from jsonb_each_text(was) p) then
      return 'That is more points than this character has.';
    end if;
    return null;
  end if;

  rule := skills -> 'points';
  -- The class's own skills: the codes it names, else those of its `byLevel` rows.
  select array_agg(n.code) into codes
  from jsonb_object_keys(case when jsonb_typeof(skills -> 'names') = 'object' then skills -> 'names' else '{}'::jsonb end) n(code)
  where private.stock_trim(n.code) <> '';
  if codes is null then
    select array_agg(distinct k.code) into codes
    from jsonb_array_elements(case when jsonb_typeof(skills -> 'byLevel') = 'array' then skills -> 'byLevel' else '[]'::jsonb end) r(value)
    cross join lateral jsonb_object_keys(case when jsonb_typeof(r.value) = 'object' then r.value else '{}'::jsonb end) k(code)
    where k.code <> 'level';
  end if;
  if codes is null or exists (
    select 1 from unnest(array['atStart', 'perLevel', 'base', 'best']) f(name)
    where case when jsonb_typeof(rule -> f.name) = 'number'
      then (rule ->> f.name)::numeric % 1 <> 0 or (f.name in ('atStart', 'perLevel') and (rule ->> f.name)::numeric < 0)
      else true end
  ) then
    return 'This class has no points to move.';
  end if;

  if exists (
    select 1 from jsonb_each_text(points) p
    where p.key <> all (codes) and p.value::numeric > coalesce((was ->> p.key)::numeric, 0)
  ) then
    return 'Points go on the class''s own skills.';
  end if;

  -- Each skill's direction: its own `rollMode` in the highest rules set that gives one, else the class's.
  if exists (
    select 1
    from jsonb_each_text(points) p
    left join lateral (
      select s.value ->> 'rollMode' as mode
      from jsonb_array_elements(private.campaign_rules_sets(hero.campaign_id)) with ordinality r(value, at)
      cross join lateral jsonb_array_elements(case when jsonb_typeof(r.value -> 'skills') = 'array' then r.value -> 'skills' else '[]'::jsonb end) s(value)
      where s.value ->> 'id' = p.key and s.value ->> 'rollMode' is not null
      order by r.at desc
      limit 1
    ) own on true
    where p.key = any (codes)
      and p.value::numeric > greatest(
        0,
        coalesce((was ->> p.key)::numeric, 0),
        case when coalesce(own.mode, skills ->> 'rollMode') = 'equal-or-over' then (rule ->> 'base')::numeric - (rule ->> 'best')::numeric
          else (rule ->> 'best')::numeric - (rule ->> 'base')::numeric end
      )
  ) then
    return 'That puts more points on a skill than it can take.';
  end if;

  most := greatest(
    (rule ->> 'atStart')::numeric + (rule ->> 'perLevel')::numeric * (greatest(hero.level, 1) - 1),
    (select coalesce(sum(p.value::numeric), 0) from jsonb_each_text(was) p where p.key = any (codes))
  );
  if (select coalesce(sum(p.value::numeric), 0) from jsonb_each_text(points) p where p.key = any (codes)) > most then
    return 'That is more points than this character has.';
  end if;
  return null;
end;
$$;
-- The guard runs as whoever writes the row, so they may run it; the app can't reach it.
revoke execute on function private.points_problem(public.actors, jsonb) from public, anon;
grant execute on function private.points_problem(public.actors, jsonb) to authenticated, service_role;

-- 2. The guard ---------------------------------------------------------------------------------------------------------------

-- As before (20261120100000), and: the player's own move.
create or replace function private.guard_expertise() returns trigger
language plpgsql set search_path = '' as $$
declare
  problem text;
begin
  if new.expertise is not distinct from old.expertise then
    return new;
  end if;
  -- A short code for each skill, and not too many skills.
  if exists (
    select 1 from jsonb_object_keys(new.expertise) as code
    where length(code) not between 1 and 40
  ) or (
    select count(*) from jsonb_object_keys(new.expertise)
  ) > 40 then
    raise exception 'Each skill''s points are kept under a short skill code.' using errcode = '23514';
  end if;
  -- character.movePoints, whoever sends that name and by whichever door: held to the setting's points, which are read
  -- here and never taken from the device. An Undo is not a move: its own rule is below.
  if private.request_tag() ->> 'type' = 'character.movePoints' and nullif(current_setting('grimoire.reverting', true), '') is null then
    problem := private.points_problem(old, new.expertise);
    if problem is not null then
      raise exception '%', problem;
    end if;
    return new;
  end if;
  if (select auth.uid()) is null
    or private.is_gm(old.campaign_id)
    or old.approval <> 'approved' then
    return new;
  end if;
  -- The Undo of a logged change puts back what it replaced (undo_request checks the person made it or is the GM, and
  -- that nothing changed since), so a player's Undo of the points they added after approval goes through (ex-5: Done
  -- saves the visit with Undo). undo_check_change compares only the columns the line changed, and approval changes
  -- approval, not expertise: so the Undo of a line from before the approval is held to the add-only rule below
  -- (ex-2: lowering a skill once approved is the GM's).
  if nullif(current_setting('grimoire.reverting', true), '') is not null
    and private.expertise_undo_after_approval(old.id, nullif(current_setting('grimoire.reverting', true), '')::uuid) then
    return new;
  end if;
  -- After approval the owner only adds: every skill keeps at least the points it had, as a number.
  if exists (
    select 1 from jsonb_each(old.expertise) as was
    where not (new.expertise ? was.key)
      or jsonb_typeof(new.expertise -> was.key) <> 'number'
      or (new.expertise -> was.key) < was.value
  ) then
    raise exception 'Only the GM can move expertise points once the character is approved.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- 3. The command ---------------------------------------------------------------------------------------------------------------

insert into public.logged_commands (name, level, gm_only) values ('character.movePoints', 'simple', false);

-- Security invoker: the access rules and the guards of public.actors hold here as for any other change of the owner's.
create function public.move_skill_points(actor uuid, seen jsonb, points jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  who public.actors;
begin
  -- Locked, and read after the wait: of two devices the second finds the first's points below.
  select * into who from public.actors a where a.id = move_skill_points.actor for update;
  if who.id is null or who.owner_type <> 'user' or who.owner_user_id is distinct from (select auth.uid()) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- Sent again after a lost answer: it counts once, whatever was done since.
  if private.repeated_request('actors', who.id) then
    return;
  end if;
  if who.approval <> 'approved' or who.status in ('archived', 'dead') then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- The guard and the log know this change by its command's name.
  if private.request_tag() ->> 'type' is distinct from 'character.movePoints' then
    raise exception 'That change needs its command''s name. Try again from the app.' using errcode = '22023';
  end if;
  if who.expertise is distinct from move_skill_points.seen then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  update public.actors a set expertise = move_skill_points.points where a.id = who.id;
end;
$$;
revoke execute on function public.move_skill_points(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.move_skill_points(uuid, jsonb, jsonb) to authenticated, service_role;

-- 4. The GM's note -------------------------------------------------------------------------------------------------------------

-- As before (20261229000060), and:
--   points  their own character.movePoints; `what` is the skill's code, `qty` how many went on it (below 0: came off),
--           `row_id` and `actor_id` the character.
create or replace function private.player_adds(campaign uuid, player uuid, since bigint, through bigint)
returns table (seq bigint, kind text, what text, qty bigint, row_id uuid, actor_id uuid, location_id uuid)
language sql stable security definer set search_path = '' as $$
  with added as materialized (
    select e.* from public.events e
    where e.campaign_id = player_adds.campaign and e.type in ('purse.add', 'inventory.add', 'character.movePoints')
      and e.actor_user_id = player_adds.player and e.seq > player_adds.since
      and (player_adds.through is null or e.seq <= player_adds.through)
      and e.reverts_event_id is null and not private.event_undone(e.id)
  )
  select e.seq, 'coin', c.key, c.value::bigint - coalesce((e.before -> 'coins' ->> c.key)::bigint, 0), p.id, p.actor_id, p.location_id
  from added e
  join public.purses p on p.id = e.target_id
  cross join lateral jsonb_each_text(e.after -> 'coins') c
  where e.type = 'purse.add' and e.target_table = 'purses'
    and c.value::bigint > coalesce((e.before -> 'coins' ->> c.key)::bigint, 0)
  union all
  select e.seq, 'points', k.code, n.points, e.target_id, e.target_id, null::uuid
  from added e
  cross join lateral jsonb_object_keys((e.before -> 'expertise') || (e.after -> 'expertise')) k(code)
  cross join lateral (
    select coalesce((e.after -> 'expertise' ->> k.code)::bigint, 0) - coalesce((e.before -> 'expertise' ->> k.code)::bigint, 0) as points
  ) n
  where e.type = 'character.movePoints' and e.target_table = 'actors' and n.points <> 0
  union all
  select e.seq, 'item', line.whole ->> 'name',
    (e.after ->> 'qty')::bigint - coalesce((e.before ->> 'qty')::bigint, 0), e.target_id, held.actor_id,
    case when held.actor_id is null then coalesce(moved.was ->> 'location_id', line.whole ->> 'location_id')::uuid end
  from added e
  -- The line as it is, or as its last removal kept it.
  cross join lateral (
    select coalesce(
      (select to_jsonb(l) from public.inventory_lines l where l.id = e.target_id),
      (select g.before from public.events g
       where g.campaign_id = e.campaign_id and g.target_table = 'inventory_lines' and g.target_id = e.target_id and g.after is null
       order by g.seq desc limit 1)
    ) as whole
  ) line
  -- Whose it was before it first changed hands after the add.
  left join lateral (
    select m.before as was from public.events m
    where m.campaign_id = e.campaign_id and m.target_table = 'inventory_lines' and m.target_id = e.target_id
      and m.seq > e.seq and m.before ? 'actor_id'
    order by m.seq limit 1
  ) moved on true
  cross join lateral (
    select (case when moved.was is null then line.whole ->> 'actor_id' else moved.was ->> 'actor_id' end)::uuid as actor_id
  ) held
  where e.type = 'inventory.add' and e.target_table = 'inventory_lines'
    and (
      (e.before is null and e.after ->> 'how_got' = 'found' and e.after ->> 'approval' = 'approved')
      -- A joined count keeps how it was got in its reason (public.join_added_line).
      or (private.is_join_event(e) and coalesce(e.reason, '') not like '%"howGot": "bought"%')
    )
    and (held.actor_id is null or (
      exists (select 1 from public.actors a where a.id = held.actor_id and a.approval = 'approved')
      and not exists (
        select 1 from public.events a
        where a.campaign_id = e.campaign_id and a.target_table = 'actors' and a.target_id = held.actor_id
          and a.after ->> 'approval' = 'approved' and a.seq > e.seq
      )
    ));
$$;

-- As before (20261229000060), and: moved points go back, a character's all or none.
create or replace function public.take_back_added(campaign uuid, player uuid, through bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('added_note_marks');
  since bigint;
  mark public.added_note_marks;
  part record;
  line public.inventory_lines;
  hero public.actors;
  put_back jsonb;
  back jsonb;
  still bigint;
  n bigint;
begin
  if player is null or not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if made is null then
    perform private.begin_coin_action('added.takeBack');
    perform private.hold_added_note(campaign, player);
    since := private.added_note_put_away(campaign, player);
    mark := private.close_added_note(campaign, player, through);
    if mark.id is null then
      raise exception 'That note is already put away.';
    end if;
    -- Moved points: only while that leaves no skill below nothing or past its best, and no more points than the character
    -- has. The characters' rows are locked before the purses and the lines (#2183).
    for part in
      select m.row_id, jsonb_object_agg(m.what, m.qty) as moved
      from (
        select a.row_id, a.what, sum(a.qty)::bigint as qty
        from private.player_adds(campaign, player, since, mark.through_seq) a where a.kind = 'points' group by a.row_id, a.what
      ) m
      where m.qty <> 0
      group by m.row_id order by m.row_id
    loop
      select * into hero from public.actors a where a.id = part.row_id for update;
      continue when hero.id is null;
      select coalesce(jsonb_object_agg(k.code, p.points) filter (where p.points <> 0), '{}'::jsonb) into put_back
      from jsonb_object_keys(hero.expertise || part.moved) k(code)
      cross join lateral (
        select coalesce((hero.expertise ->> k.code)::bigint, 0) - coalesce((part.moved ->> k.code)::bigint, 0) as points
      ) p;
      continue when exists (select 1 from jsonb_each_text(put_back) p where p.value::bigint < 0);
      if private.points_problem(hero, put_back) is null then
        update public.actors a set expertise = put_back where a.id = hero.id;
      end if;
    end loop;
    perform private.lock_purses(array(
      select a.row_id from private.player_adds(campaign, player, since, mark.through_seq) a where a.kind = 'coin'
    ));
    for part in
      select c.row_id, jsonb_object_agg(c.what, c.qty) as added
      from (
        select a.row_id, a.what, sum(a.qty)::bigint as qty
        from private.player_adds(campaign, player, since, mark.through_seq) a where a.kind = 'coin' group by a.row_id, a.what
      ) c
      group by c.row_id order by c.row_id
    loop
      select jsonb_object_agg(c.key, least(c.value::bigint, (p.coins ->> c.key)::bigint)) into back
      from public.purses p cross join lateral jsonb_each_text(part.added) c
      where p.id = part.row_id and p.coins ? c.key;
      if back is not null then
        perform set_config('grimoire.event_reason', jsonb_build_object('added', part.added)::text, true);
        perform private.change_purse(private.purse_now(part.row_id), back, -1);
      end if;
    end loop;
    for part in
      select a.row_id, a.actor_id, a.location_id, sum(a.qty)::bigint as added
      from private.player_adds(campaign, player, since, mark.through_seq) a where a.kind = 'item'
      group by a.row_id, a.actor_id, a.location_id order by min(a.seq)
    loop
      still := part.added;
      for line in
        select l.* from public.inventory_lines l
        where l.id = any (private.line_and_its_parts(campaign, part.row_id))
          and l.actor_id is not distinct from part.actor_id and l.location_id is not distinct from part.location_id
        order by (l.id = part.row_id) desc, l.created_at desc, l.id
        for update
      loop
        exit when still = 0;
        n := least(still, line.qty);
        still := still - n;
        perform set_config('grimoire.event_reason', jsonb_build_object('added', part.added, 'of', part.row_id)::text, true);
        if n = line.qty then
          delete from public.inventory_lines l where l.id = line.id;
        else
          update public.inventory_lines l set qty = line.qty - n where l.id = line.id;
        end if;
      end loop;
    end loop;
    perform private.end_coin_action();
  else
    select * into mark from public.added_note_marks m where m.id = made;
    select coalesce(max(m.through_seq), 0) into since from public.added_note_marks m
    where m.campaign_id = mark.campaign_id and m.player_user_id = mark.player_user_id and not m.undone and m.through_seq < mark.through_seq;
  end if;
  -- Read from the log's lines of this request, so a request sent again answers as its first did.
  return (
    with adds as (
      select * from private.player_adds(mark.campaign_id, mark.player_user_id, since, mark.through_seq)
    ), mine as (
      select e.* from public.events e
      where e.campaign_id = mark.campaign_id and e.type = 'added.takeBack' and e.actor_user_id = (select auth.uid())
        and e.request_id = (select m.request_id from public.events m where m.target_table = 'added_note_marks' and m.target_id = mark.id and m.before is null)
    ), went as (
      select 'coin' as kind, c.key as what, c.value::bigint - coalesce((e.after -> 'coins' ->> c.key)::bigint, 0) as n
      from mine e cross join lateral jsonb_each_text(e.before -> 'coins') c
      where e.target_table = 'purses'
      union all
      select 'points', k.code, coalesce((e.before -> 'expertise' ->> k.code)::bigint, 0) - coalesce((e.after -> 'expertise' ->> k.code)::bigint, 0)
      from mine e cross join lateral jsonb_object_keys((e.before -> 'expertise') || (e.after -> 'expertise')) k(code)
      where e.target_table = 'actors'
      union all
      select 'item', (select a.what from adds a where a.kind = 'item' and a.row_id::text = e.reason::jsonb ->> 'of' limit 1),
        (e.before ->> 'qty')::bigint - coalesce((e.after ->> 'qty')::bigint, 0)
      from mine e where e.target_table = 'inventory_lines' and e.before ? 'qty'
    )
    select coalesce(jsonb_agg(jsonb_build_object('kind', t.kind, 'what', t.what, 'added', t.added,
      'back', coalesce((select sum(w.n) from went w where w.kind = t.kind and w.what = t.what), 0)) order by t.first_seq, t.what), '[]'::jsonb)
    from (
      select a.kind, a.what, sum(a.qty)::bigint as added, min(a.seq) as first_seq from adds a group by a.kind, a.what
    ) t
  );
end;
$$;
