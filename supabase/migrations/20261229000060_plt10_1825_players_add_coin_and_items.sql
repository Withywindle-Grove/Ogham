-- #1825 (PM2 of the Player tab; docs/specs/player-tab.md, PLT10; ptb-26; Francis, 21 and 22 Dec 2026): coin and items a
-- player adds count at once, and the GM reads one note for each player, which Undo takes back. Data and rules only: the
-- note's tile is #1843.
--   1. public.purse_add also takes a player's coin into the purse of their own approved character (a `pc`, still in
--      play): never the stash, a hireling or another's. The GM's use of it does not change.
--   2. private.guard_lines_from_players: a player's one-off counts at once. What waited before this change still waits
--      (an Undo never makes it count), and a one-off on a character that isn't approved yet still comes in with the
--      character. The campaign's `oneOffApproval` stays stored and is read by nothing.
--   3. The note, worked out from the log: private.player_adds reads what one player added; public.added_notes gives the
--      GM the open notes. #1826 (moved points) adds its kind to private.player_adds.
--   4. public.added_note_marks: up to which line of the log a player's note was put away. Only that is stored. The GM
--      alone reads it; public.put_added_away writes it (added.putAway, with its Undo).
--   5. public.take_back_added (added.takeBack): the note's Undo. What is left of what was added goes, in one step, and
--      it answers what was added and what came back. An item that goes is deleted with its copy in the log, as a drop is.
-- builds on: public.purse_add from 20261207030000_fix_732_repeat_overlap.sql
-- builds on: private.guard_lines_from_players from 20261121170000_fix_one_off_undo_approval.sql
-- Drops, renames and deletes nothing; no row of play changes (one row of the list of logged commands does), and no read
-- rule of an existing table changes.

-- 1. A player's coin ----------------------------------------------------------------------------------------------------

-- As before, and: a player adds coin to their own approved character's purse (not a hireling's, nor the stash's).
create or replace function public.purse_add(campaign uuid, actor uuid, location uuid, coins jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.purses := private.purse_of(campaign, actor, location);
begin
  if p.id is null or not (
    (private.is_gm(p.campaign_id) and not (p.actor_id is not null and private.is_others_draft(p.actor_id)))
    or (private.owns_purse(p) and exists (select 1 from public.actors a where a.id = p.actor_id and a.kind = 'pc'))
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
revoke execute on function public.purse_add(uuid, uuid, uuid, jsonb) from public, anon;
grant execute on function public.purse_add(uuid, uuid, uuid, jsonb) to authenticated, service_role;

-- 2. A player's one-off --------------------------------------------------------------------------------------------------

-- As before, but a one-off no longer waits for the GM: not when it is added, when it leaves a character of the player's
-- own that isn't approved yet, or when a player's Undo brings it back there. A line that waits keeps waiting: only the
-- GM approves it, and an Undo that would put back "approved" on it doesn't, unless it lands on a character of the
-- player's own that isn't approved yet.
create or replace function private.guard_lines_from_players() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  splitting text := nullif(current_setting('grimoire.splitting', true), '');
  reverting text := nullif(current_setting('grimoire.reverting', true), '');
begin
  if (select auth.uid()) is null or private.is_gm(new.campaign_id) then
    return new;
  end if;
  if reverting is not null then
    if tg_op = 'UPDATE' and new.library_entry_id is null and new.source_pack_id is null
      and new.approval = 'approved' and old.approval = 'pending'
      and not private.is_own_unapproved_character(new.actor_id) then
      new.approval := 'pending';
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.how_got = 'given' then
      raise exception 'Only the GM gives items.' using errcode = '42501';
    end if;
    if new.library_entry_id is null and new.source_pack_id is not null and splitting is null then
      raise exception 'That item isn''t in this campaign''s setting rules.' using errcode = '42501';
    end if;
    -- Part of a stack split off (public.split_inventory_line): it is what the stack was, approved or waiting.
    if splitting is not null then
      new.approval := coalesce((select l.approval from public.inventory_lines l where l.id::text = splitting), 'pending');
      return new;
    end if;
    -- A one-off (from no setting rules) counts at once; the GM's note names it (private.player_adds).
    if new.library_entry_id is null and new.source_pack_id is null then
      new.approval := 'approved';
    end if;
    return new;
  end if;
  if new.approval is distinct from old.approval or new.how_got is distinct from old.how_got then
    raise exception 'Only the GM approves items.' using errcode = '42501';
  end if;
  if new.name is distinct from old.name or new.category is distinct from old.category
    or new.weight_coin is distinct from old.weight_coin or new.slots is distinct from old.slots
    or new.stack is distinct from old.stack or new.per_units is distinct from old.per_units
    or new.library_entry_id is distinct from old.library_entry_id
    or new.source_pack_id is distinct from old.source_pack_id or new.source_entry_id is distinct from old.source_entry_id then
    raise exception 'Only the GM changes what an item is.' using errcode = '42501';
  end if;
  -- Magic armour's base is picked once; after that only the GM changes it.
  if new.base_armour_id is distinct from old.base_armour_id and old.base_armour_id is not null then
    raise exception 'Only the GM changes the base armour once it''s chosen.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- 3. What a player added, from the log ---------------------------------------------------------------------------------------

-- What one player added between two lines of the log (`through` null: up to now), a row for each thing in each line:
--   coin  their own purse.add; `what` is the coin's key, `row_id` the purse.
--   item  their own inventory.add (Add item, Make an item), a new line or a count joined to a stack; `what` is the
--         line's name now (or as it was when it went), `row_id` the line.
-- Left out: what was bought or given, a one-off that waited for the GM, an add undone since, and what went on a
-- character before the GM approved it (it came in with the character). `actor_id` and `location_id` are whose it was at
-- the add, wherever it is now. The callers check who asks.
create function private.player_adds(campaign uuid, player uuid, since bigint, through bigint)
returns table (seq bigint, kind text, what text, qty bigint, row_id uuid, actor_id uuid, location_id uuid)
language sql stable security definer set search_path = '' as $$
  with added as materialized (
    select e.* from public.events e
    where e.campaign_id = player_adds.campaign and e.type in ('purse.add', 'inventory.add')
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
revoke execute on function private.player_adds(uuid, uuid, bigint, bigint) from public, anon, authenticated;

-- 4. Put away ----------------------------------------------------------------------------------------------------------------

create table public.added_note_marks (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- Whose note it was; empty once that account is deleted.
  player_user_id uuid references public.profiles (id) on delete set null,
  -- The last line of the log (events.seq) that the note put away held.
  through_seq bigint not null check (through_seq >= 0),
  undone boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index added_note_marks_player on public.added_note_marks (campaign_id, player_user_id, through_seq desc);
create index added_note_marks_account on public.added_note_marks (player_user_id);

-- What players added before today makes no note: the GM is not asked about old play. (Before the table's triggers, so
-- the log gets no line for it.)
insert into public.added_note_marks (campaign_id, player_user_id, through_seq)
select e.campaign_id, e.actor_user_id, max(e.seq)
from public.events e
join public.profiles p on p.id = e.actor_user_id
where e.type = 'inventory.add'
group by e.campaign_id, e.actor_user_id;

alter table public.added_note_marks enable row level security;
revoke all on public.added_note_marks from anon, authenticated;
grant select on public.added_note_marks to authenticated;
grant select, insert, update, delete on public.added_note_marks to service_role;
create policy "added note marks: the GM reads" on public.added_note_marks
  for select to authenticated using (private.is_gm(campaign_id));

-- A mark is never changed, but for Undo's own mark (the GM's Undo runs as the database).
create function private.added_note_mark_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if nullif(current_setting('grimoire.reverting', true), '') is null
    or (to_jsonb(new) - array['undone', 'updated_at']) is distinct from (to_jsonb(old) - array['undone', 'updated_at']) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.added_note_mark_rules() from public, anon, authenticated;

create trigger added_note_mark_rules before update on public.added_note_marks for each row
  when (not private.gone_account_cleared('public.added_note_marks', to_jsonb(old), to_jsonb(new))) execute function private.added_note_mark_rules();
create trigger refuse_when_retired before insert or update or delete on public.added_note_marks
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.added_note_marks
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.added_note_marks
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- The GM's alone: a player is never told that there was a note.
create function private.log_audience_added_note_marks(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql immutable set search_path = '' as $$
  select 'gm', null::uuid;
$$;
revoke execute on function private.log_audience_added_note_marks(jsonb, jsonb) from public, anon, authenticated;

-- The line up to which a player's note is put away; 0 when it never was.
create function private.added_note_put_away(campaign uuid, player uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(max(m.through_seq), 0) from public.added_note_marks m
  where m.campaign_id = added_note_put_away.campaign and m.player_user_id = player and not m.undone;
$$;
revoke execute on function private.added_note_put_away(uuid, uuid) from public, anon, authenticated;

-- The GM's open notes: for each player, what they added since their note was last put away. One row for each thing on
-- each character (or in the stash), its adds summed, so twenty quick adds are one row; `through` is the newest line it
-- holds, which ✕ and Undo name, so an add the GM has not seen yet stays open. Nothing for anyone but the GM.
create function public.added_notes(campaign uuid)
returns table (player_user_id uuid, kind text, what text, qty bigint, actor_id uuid, location_id uuid, first_seq bigint, through bigint)
language sql stable security definer set search_path = '' as $$
  select m.user_id, a.kind, a.what, sum(a.qty)::bigint, a.actor_id, a.location_id, min(a.seq), max(a.seq)
  from public.members m
  cross join lateral private.player_adds(added_notes.campaign, m.user_id, private.added_note_put_away(added_notes.campaign, m.user_id), null) a
  where m.campaign_id = added_notes.campaign and m.base_role <> 'gm' and private.is_gm(added_notes.campaign)
  group by m.user_id, a.kind, a.what, a.actor_id, a.location_id
  order by min(a.seq), a.what;
$$;
revoke execute on function public.added_notes(uuid) from public, anon;
grant execute on function public.added_notes(uuid) to authenticated, service_role;

-- Closes a player's note up to `through`: held for this note first, so the ✕ and the Undo of two devices take turns.
-- Null when nothing in the note is that old: another tap closed it already.
create function private.close_added_note(campaign uuid, player uuid, through bigint) returns public.added_note_marks
language plpgsql security definer set search_path = '' as $$
declare
  newest bigint;
  kept public.added_note_marks;
begin
  select max(a.seq) into newest
  from private.player_adds(campaign, player, private.added_note_put_away(campaign, player), coalesce(through, 0)) a;
  if newest is not null then
    insert into public.added_note_marks (campaign_id, player_user_id, through_seq) values (campaign, player, newest) returning * into kept;
  end if;
  return kept;
end;
$$;
revoke execute on function private.close_added_note(uuid, uuid, bigint) from public, anon, authenticated;

create function private.hold_added_note(campaign uuid, player uuid) returns void
language sql volatile security definer set search_path = '' as $$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('added note:' || campaign::text || ':' || player::text, 0));
$$;
revoke execute on function private.hold_added_note(uuid, uuid) from public, anon, authenticated;

-- added.putAway: ✕ on a player's note. A note already put away answers its mark as it is.
create function public.put_added_away(campaign uuid, player uuid, through bigint) returns public.added_note_marks
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('added_note_marks');
  kept public.added_note_marks;
begin
  if player is null or not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if made is null then
    perform private.hold_added_note(campaign, player);
    kept := private.close_added_note(campaign, player, through);
  end if;
  if kept.id is null then
    select * into kept from public.added_note_marks m
    where m.campaign_id = put_added_away.campaign and m.player_user_id = player and (m.id = made or (made is null and not m.undone))
    order by m.through_seq desc limit 1;
  end if;
  if kept.id is null then
    raise exception 'There is no note to put away.';
  end if;
  return kept;
end;
$$;
revoke execute on function public.put_added_away(uuid, uuid, bigint) from public, anon;
grant execute on function public.put_added_away(uuid, uuid, bigint) to authenticated, service_role;

-- 5. Taken back ----------------------------------------------------------------------------------------------------------------

-- A line and every part split off it since, however many times (public.split_inventory_line writes the stack's lower
-- count and then the part, in one request).
create function private.line_and_its_parts(campaign uuid, line uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  with recursive piece as (
    select line_and_its_parts.line as id
    union
    select part.target_id
    from piece
    join public.events cut on cut.campaign_id = line_and_its_parts.campaign and cut.target_table = 'inventory_lines'
      and cut.target_id = piece.id and cut.request_id is not null and cut.before ? 'qty' and cut.after ? 'qty'
    cross join lateral (
      select e.target_id, e.before, e.after from public.events e
      where e.request_id = cut.request_id and e.campaign_id = cut.campaign_id and e.target_table = 'inventory_lines'
        and e.actor_user_id is not distinct from cut.actor_user_id and e.seq > cut.seq
      order by e.seq limit 1
    ) part
    where part.before is null
      and (part.after ->> 'qty')::bigint = (cut.before ->> 'qty')::bigint - (cut.after ->> 'qty')::bigint
  )
  select array_agg(id) from piece;
$$;
revoke execute on function private.line_and_its_parts(uuid, uuid) from public, anon, authenticated;

-- added.takeBack: the note's Undo, by the GM. Of each thing in the note, what is left where the player put it goes, up
-- to what they added: coin still in that purse; of an item, that line and the parts split off it, still with that
-- character (or in the stash). What was spent, used or passed on stays as it is. The note is put away with it. Each
-- change keeps how much was added in its reason, so its reader's line and toast can say "20 of 30"; a purse's line is
-- read by its player and the GM alone, as ever. Answers, for each thing in the note, `added` and `back`; a request
-- sent again changes nothing and answers the same.
create function public.take_back_added(campaign uuid, player uuid, through bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('added_note_marks');
  since bigint;
  mark public.added_note_marks;
  part record;
  line public.inventory_lines;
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
revoke execute on function public.take_back_added(uuid, uuid, bigint) from public, anon;
grant execute on function public.take_back_added(uuid, uuid, bigint) to authenticated, service_role;

-- 6. A player's own Undo of their coin --------------------------------------------------------------------------------------------

-- The player's Undo of their own purse.add, run as the database (as private.undo_coin_as_author does for the other
-- coin commands): refused once the coin has moved on, or the purse is no longer theirs and in play. public.undo_request
-- does not call it yet: that function is another ticket's now, and the join adds its one branch (#1825's hand-off).
create function private.undo_own_coin_add(event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  picked public.events;
begin
  select * into picked from public.events e where e.id = event_id;
  if picked.id is null or picked.type <> 'purse.add' or not private.is_member(picked.campaign_id)
    or picked.actor_user_id is distinct from (select auth.uid()) or picked.reveal_at <> 'now'
    or picked.audience <> 'owner' or picked.owner_user_id is distinct from (select auth.uid())
    or not exists (select 1 from public.purses p where p.id = picked.target_id and private.owns_purse(p)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.undo_coin_checked(event_id, private.coin_action_lines(picked, false));
end;
$$;
revoke execute on function private.undo_own_coin_add(uuid) from public, anon;
grant execute on function private.undo_own_coin_add(uuid) to authenticated, service_role;

-- 7. The lists -------------------------------------------------------------------------------------------------------------------

insert into public.undoable_tables (name) values ('added_note_marks');
insert into public.undoable_makings (name) values ('added.putAway');
insert into public.logged_commands (name, level, gm_only) values
  ('added.putAway', 'verbose', true),
  ('added.takeBack', 'simple', true);
-- A player's purse.add is logged under its own name now, as the GM's is, not as a plain change to a purse.
update public.logged_commands set gm_only = false where name = 'purse.add';
