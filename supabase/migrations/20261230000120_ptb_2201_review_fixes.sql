-- The fix round of the Player tab's review (PR 2201): three rules that the review found open.
--   1. private.player_adds: a one-off made on a character the GM has not approved gets into the GM's note when its player
--      moves it into play, to an approved character or the stash (ptb-26: it counts at once, with a note; PT-1). What
--      comes in with the character's approval still makes none.
--   2. public.purse_add: a player adds no coin to the purse of a character that is dead (PT-2). The GM still may.
--   3. private.guard_expertise: a move of skill points after approval comes from public.move_skill_points alone, which
--      checks the owner, the status and the points the screen read (PT-3). A write that only carries its name is refused.
-- builds on: private.player_adds from 20261230000050_ptb_1826_move_points.sql
-- builds on: public.purse_add from 20261229000060_plt10_1825_players_add_coin_and_items.sql
-- builds on: private.guard_expertise from 20261230000050_ptb_1826_move_points.sql
-- builds on: public.move_skill_points from 20261230000050_ptb_1826_move_points.sql
-- Adds, drops, renames and deletes nothing; changes no row of play and no read rule.

-- 1. The GM's note ----------------------------------------------------------------------------------------------------------

-- As before (20261230000050), and: a one-off that its player moves off a character that is not approved yet, at that
-- move. `actor_id` and `location_id` are then where it landed.
create or replace function private.player_adds(campaign uuid, player uuid, since bigint, through bigint)
returns table (seq bigint, kind text, what text, qty bigint, row_id uuid, actor_id uuid, location_id uuid)
language sql stable security definer set search_path = '' as $$
  with added as materialized (
    select e.* from public.events e
    where e.campaign_id = player_adds.campaign and e.type in ('purse.add', 'inventory.add', 'character.movePoints')
      and e.actor_user_id = player_adds.player and e.seq > player_adds.since
      and (player_adds.through is null or e.seq <= player_adds.through)
      and e.reverts_event_id is null and not private.event_undone(e.id)
  ), left_unapproved as materialized (
    -- Their own moves of a line off a character that was not approved then, read from the log: it may be approved, or
    -- deleted, since. A line that waited for the GM after its move (before #1825) is not one.
    select m.* from public.events m
    where m.campaign_id = player_adds.campaign and m.target_table = 'inventory_lines'
      and m.actor_user_id = player_adds.player and m.seq > player_adds.since
      and (player_adds.through is null or m.seq <= player_adds.through)
      and m.before ->> 'actor_id' is not null and m.after ? 'actor_id'
      and m.after ->> 'approval' is distinct from 'pending'
      and m.reverts_event_id is null and not private.event_undone(m.id)
      and coalesce(
        (select a.after ->> 'approval' from public.events a
         where a.campaign_id = m.campaign_id and a.target_table = 'actors' and a.target_id = (m.before ->> 'actor_id')::uuid
           and a.seq < m.seq and a.after ? 'approval'
         order by a.seq desc limit 1),
        (select a.before ->> 'approval' from public.events a
         where a.campaign_id = m.campaign_id and a.target_table = 'actors' and a.target_id = (m.before ->> 'actor_id')::uuid
           and a.seq > m.seq and a.before ? 'approval'
         order by a.seq limit 1),
        (select a.approval from public.actors a where a.id = (m.before ->> 'actor_id')::uuid),
        'approved'
      ) <> 'approved'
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
    ))
  union all
  -- A one-off they made there, whole or a part split off it, by the move that brought it into play: as many as moved,
  -- and where it landed.
  select m.seq, 'item', line.whole ->> 'name', held.qty, m.target_id, (m.after ->> 'actor_id')::uuid,
    case when m.after ->> 'actor_id' is null then coalesce(m.after ->> 'location_id', line.whole ->> 'location_id')::uuid end
  from left_unapproved m
  cross join lateral (
    select coalesce(
      (select to_jsonb(l) from public.inventory_lines l where l.id = m.target_id),
      (select g.before from public.events g
       where g.campaign_id = m.campaign_id and g.target_table = 'inventory_lines' and g.target_id = m.target_id and g.after is null
       order by g.seq desc limit 1)
    ) as whole
  ) line
  cross join lateral (
    select (q.after ->> 'qty')::bigint as qty from public.events q
    where q.campaign_id = m.campaign_id and q.target_table = 'inventory_lines' and q.target_id = m.target_id
      and q.seq < m.seq and q.after ? 'qty'
    order by q.seq desc limit 1
  ) held
  where exists (
    select 1 from public.events e
    where e.campaign_id = m.campaign_id and e.type = 'inventory.add' and e.target_table = 'inventory_lines'
      and e.actor_user_id = player_adds.player and e.seq < m.seq and e.before is null
      and e.after ->> 'how_got' = 'found' and e.after ->> 'library_entry_id' is null and e.after ->> 'source_pack_id' is null
      and (e.target_id = m.target_id or m.target_id = any (private.line_and_its_parts(m.campaign_id, e.target_id)))
  );
$$;

-- 2. A player's coin ----------------------------------------------------------------------------------------------------------

-- As before (20261229000060), but a dead character's purse takes no coin from its player.
create or replace function public.purse_add(campaign uuid, actor uuid, location uuid, coins jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.purses := private.purse_of(campaign, actor, location);
begin
  if p.id is null or not (
    (private.is_gm(p.campaign_id) and not (p.actor_id is not null and private.is_others_draft(p.actor_id)))
    or (private.owns_purse(p) and exists (select 1 from public.actors a where a.id = p.actor_id and a.kind = 'pc' and a.status <> 'dead'))
  ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.begin_coin_action('purse.add');
  -- Locked before the repeat check, so a retry arriving while its original is still at work waits and then reads as a
  -- repeat, even one whose own transaction began first (private.repeated_request counts the lines any other
  -- transaction wrote, #732): the same request changes the purse once.
  perform private.lock_purses(array[p.id]);
  if not private.repeated_request('purses', p.id) then
    perform private.change_purse(private.purse_now(p.id), coins, 1);
  end if;
  perform private.end_coin_action();
end;
$$;

-- 3. Moving skill points --------------------------------------------------------------------------------------------------------

-- As before (20261230000050), and: only through public.move_skill_points.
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
  -- character.movePoints: held to the setting's points, which are read here and never taken from the device. An Undo is
  -- not a move: its own rule is below.
  if private.request_tag() ->> 'type' = 'character.movePoints' and nullif(current_setting('grimoire.reverting', true), '') is null then
    -- Only through the command's function, which checks who moves them, the character's status and the points they saw.
    if nullif(current_setting('grimoire.moving_points', true), '') is distinct from old.id::text then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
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

-- As before (20261230000050), and: it tells the guard that the write is its own.
create or replace function public.move_skill_points(actor uuid, seen jsonb, points jsonb) returns void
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
  -- The guard lets this one write through, held to the setting's points.
  perform set_config('grimoire.moving_points', who.id::text, true);
  update public.actors a set expertise = move_skill_points.points where a.id = who.id;
  perform set_config('grimoire.moving_points', '', true);
end;
$$;
