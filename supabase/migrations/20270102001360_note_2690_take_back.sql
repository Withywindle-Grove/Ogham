-- The GM's note on what a player added follows when the player takes a thing back (#2690; Francis, 2026-12-30).
--   1. inventory.takeBack, a command of its own: the minus of Add item and the toast's Undo of a new thing. It removes as
--      inventory.remove does; the name alone tells the two apart in the log. An app that still sends inventory.remove
--      works as before, and its removals leave the note as it is.
--   2. private.player_adds takes off what the same player took back that way, from the same line in the same pack, after the add.
--      An Undo of a take-back counts as an add at its own line of the log, so the GM hears of it also after the ✕.
--      A thing used, sold, dropped or given away stays counted.
-- builds on: private.player_adds from 20261230000120_ptb_2201_review_fixes.sql
-- Drops, renames and deletes nothing; changes no row of play and no read rule.

insert into public.logged_commands (name, level, gm_only) values ('inventory.takeBack', 'simple', false);
-- Undo puts a line back that was taken back whole, as it does for inventory.remove.
insert into public.undoable_deletions (name) values ('inventory.takeBack');

-- As before (20261230000120), and: what was taken back. Who may read the note is unchanged (public.added_notes: the GM).
create or replace function private.player_adds(campaign uuid, player uuid, since bigint, through bigint)
returns table (seq bigint, kind text, what text, qty bigint, row_id uuid, actor_id uuid, location_id uuid)
language sql stable security definer set search_path = '' as $$
  with added as materialized (
    select e.* from public.events e
    where e.campaign_id = player_adds.campaign and e.type in ('purse.add', 'character.movePoints')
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
  ), line_adds as materialized (
    -- Their adds to lines, up to now: also one after `through`, and one that was undone, as a take-back may be of those.
    select e.*, private.event_undone(e.id) as undone from public.events e
    where e.campaign_id = player_adds.campaign and e.type = 'inventory.add' and e.target_table = 'inventory_lines'
      and e.actor_user_id = player_adds.player and e.seq > player_adds.since and e.reverts_event_id is null
      and (
        (e.before is null and e.after ->> 'how_got' = 'found' and e.after ->> 'approval' = 'approved')
        -- A joined count keeps how it was got in its reason (public.join_added_line).
        or (private.is_join_event(e) and coalesce(e.reason, '') not like '%"howGot": "bought"%')
      )
  ), taken as materialized (
    -- What they took back (inventory.takeBack), with the Undo of it that stands. `reopens`: taken back before the GM put
    -- the last note away, and undone after what that note held, so the GM saw the lower count.
    select t.seq, t.campaign_id, t.target_id, (t.before ->> 'qty')::bigint - coalesce((t.after ->> 'qty')::bigint, 0) as n, u.seq as undo_seq,
      coalesce(u.seq > player_adds.since and t.seq < (
        select max(made.seq) from public.added_note_marks k
        join public.events made on made.campaign_id = k.campaign_id and made.target_table = 'added_note_marks' and made.target_id = k.id and made.before is null
        where k.campaign_id = player_adds.campaign and k.player_user_id = player_adds.player and k.through_seq = player_adds.since and not k.undone
      ), false) as reopens
    from public.events t
    left join lateral (
      select r.seq from public.events r
      where r.reverts_event_id = t.id and r.target_id = t.target_id and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id)
      order by r.seq limit 1
    ) u on true
    where t.campaign_id = player_adds.campaign and t.type = 'inventory.takeBack' and t.target_table = 'inventory_lines'
      and t.actor_user_id = player_adds.player and t.reverts_event_id is null and t.before ? 'qty'
      and (t.seq > player_adds.since or u.seq > player_adds.since)
  ), steps as (
    -- Each change of a line's count. `seen`: the same, with a take-back counted also when it was undone since.
    -- An add that was undone counts what its own Undo left of it: someone may have taken from it before.
    select e.seq, e.campaign_id, e.target_id, not e.undone as is_add, n.change, n.change as seen, null::bigint as undo_seq
    from line_adds e
    cross join lateral (
      select (e.after ->> 'qty')::bigint - coalesce((e.before ->> 'qty')::bigint, 0) - case when e.undone then coalesce((
        select sum((r.before ->> 'qty')::bigint - coalesce((r.after ->> 'qty')::bigint, 0)) from public.events r
        where r.reverts_event_id = e.id and r.target_id = e.target_id and r.before ? 'qty'
          and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id)
      ), 0) else 0 end as change
    ) n
    union all
    select t.seq, t.campaign_id, t.target_id, false, case when t.undo_seq is null or t.reopens then -t.n else 0 end, -t.n,
      case when not t.reopens then t.undo_seq end
    from taken t where t.seq > player_adds.since
    union all
    select t.undo_seq, t.campaign_id, t.target_id, true, t.n, t.n, null from taken t where t.reopens
  ), placed as (
    select s.seq, s.campaign_id, s.target_id as line_id, line.whole ->> 'name' as name, s.is_add, s.change, s.seen, s.undo_seq, held.actor_id,
      case when held.actor_id is null then coalesce(moved.was ->> 'location_id', line.whole ->> 'location_id')::uuid end as location_id
    from steps s
    -- The line as it is, or as its last removal kept it.
    cross join lateral (
      select coalesce(
        (select to_jsonb(l) from public.inventory_lines l where l.id = s.target_id),
        (select g.before from public.events g
         where g.campaign_id = s.campaign_id and g.target_table = 'inventory_lines' and g.target_id = s.target_id and g.after is null
         order by g.seq desc limit 1)
      ) as whole
    ) line
    -- Whose it was before it first changed hands after this step.
    left join lateral (
      select m.before as was from public.events m
      where m.campaign_id = s.campaign_id and m.target_table = 'inventory_lines' and m.target_id = s.target_id
        and m.seq > s.seq and m.before ? 'actor_id'
      order by m.seq limit 1
    ) moved on true
    cross join lateral (
      select (case when moved.was is null then line.whole ->> 'actor_id' else moved.was ->> 'actor_id' end)::uuid as actor_id
    ) held
  ), summed as (
    select p.*, sum(p.change) over carried as so_far, sum(p.seen) over carried as seen_so_far
    from placed p window carried as (partition by p.line_id, p.actor_id, p.location_id order by p.seq)
  ), kept as (
    -- What is left of each add: a take-back takes from the newest add before it, as the minus of Add item does.
    select s.seq, s.line_id, s.name, s.actor_id, s.location_id,
      s.is_add and (s.actor_id is null or (
        exists (select 1 from public.actors a where a.id = s.actor_id and a.approval = 'approved')
        and not exists (
          select 1 from public.events a
          where a.campaign_id = s.campaign_id and a.target_table = 'actors' and a.target_id = s.actor_id
            and a.after ->> 'approval' = 'approved' and a.seq > s.seq
        )
      )) as noted,
      greatest(0, min(s.so_far) over since_then - (s.so_far - s.change))::bigint as left_of_it,
      greatest(0, min(s.seen_so_far) over since_then - (s.seen_so_far - s.seen))::bigint as seen_of_it,
      max(s.undo_seq) over since_then as undo_seq
    from summed s
    window since_then as (partition by s.line_id, s.actor_id, s.location_id order by s.seq rows between current row and unbounded following)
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
  -- What an Undo of a take-back brought back stands at the Undo's line: a GM who read before it closes only what they saw.
  select part.seq, 'item', k.name, part.qty, k.line_id, k.actor_id, k.location_id
  from kept k
  cross join lateral (values (k.seq, k.seen_of_it), (k.undo_seq, k.left_of_it - k.seen_of_it)) part(seq, qty)
  where k.noted and part.qty > 0 and (player_adds.through is null or part.seq <= player_adds.through)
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
