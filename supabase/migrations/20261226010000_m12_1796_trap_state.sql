-- M12 of the Scene build (#1796; docs/specs/scene-build.md, SB24 and "Migration M12"): a trap is armed, sprung or
-- disarmed; the GM springs it on the people it catches; each caught player gets an alert. Data and logic only: the
-- screens are #1697.
--   * A TRAP is a hazard of a place that names its row of the book's text (`hazards[].row`, docs/07 §2). It is known by
--     the campaign's place and that row, so a pack update that moves the hazards changes nothing. Its state is the
--     campaign's, for every group. With no record it is armed, also where an old answer ("sprung", check.record) stands.
--   * WHO READS WHAT (hard rule 5). The state, the trap, its place and its row are the GM's alone. The line that it
--     sprang, and a note on it, reach the players of a group that was shown the trap's row, never before. What happened
--     to people is their own lines (character.harmed, #1911), which name no trap. A caught character's player reads one
--     alert: the damage and what they got, as they see it, and nothing of the trap.
--
-- What it adds:
--   1. public.trap_changes: each spring, disarm and re-arm, a row never changed but by an Undo. The newest that stands is
--      the trap's state.
--   2. public.trap_spring_lines: what players may read of a spring once their group was shown the row; its log line is
--      the one they read. private.trap_line_told decides it, asked by a second read policy on public.events.
--   3. public.trap_alerts, and public.trap_alerts_for_me, the players' one way to read their own.
--   4. public.spring_trap (trap.spring) and public.change_trap (trap.disarm, trap.rearm).
-- What it changes:
--   5. public.scene_for_gm carries one part more, the traps that are not armed.
--   6. private.mark_for_me, and the check on public.player_marks.kind: a player puts away an alert of their own.
-- The policy on public.events is `restrictive`, a rule of its own beside "events: read what you may see": a line must pass
-- both, so a later migration that writes that policy whole can't drop this rule. It only narrows.
-- Drops one check constraint and makes it again with one word more. Deletes and renames nothing; no stored row changes.
--
-- builds on: public.scene_for_gm from 20261223113000_m4_1663_region_switches_and_way.sql
-- builds on: private.mark_for_me from 20261223020000_m7_1658_put_away_archive_notes.sql

-- 1. A trap's changes -----------------------------------------------------------------------------------------------------

create table public.trap_changes (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  place_id uuid not null references public.places (id) on delete cascade,
  -- The row's id in the pack's book text, as public.place_row_shows keeps it.
  row_id text not null check (row_id ~ '^[a-z0-9-]+$'),
  -- What the trap is from this change on.
  state text not null check (state in ('armed', 'disarmed', 'sprung')),
  -- The trap's name then, as the GM reads it in the pack.
  trap_name text not null,
  -- For a spring, who was caught: [{actor, name, damage, words}]; `words` went on the alert alone. Empty: no one.
  caught jsonb check (jsonb_typeof(caught) = 'array'),
  undone boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  -- The moment itself: the order of a trap's changes.
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  check (caught is null or state = 'sprung')
);
create index trap_changes_trap on public.trap_changes (place_id, row_id, created_at desc);
create index trap_changes_campaign on public.trap_changes (campaign_id, place_id, row_id, created_at desc, id desc) where not undone;
create index trap_changes_created_by on public.trap_changes (created_by);

alter table public.trap_changes enable row level security;
revoke all on public.trap_changes from anon, authenticated;
-- The GM's update is an Undo's alone (the guards below).
grant select, update on public.trap_changes to authenticated;
grant select, insert, update, delete on public.trap_changes to service_role;
create policy "trap changes: the GM reads" on public.trap_changes
  for select to authenticated using (private.is_gm(campaign_id));
create policy "trap changes: an undo by the GM" on public.trap_changes
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- A trap's state now: its newest change that stands; armed with none.
create function private.trap_state_now(place uuid, book_row text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select c.state from public.trap_changes c
    where c.place_id = place and c.row_id = book_row and not c.undone
    order by c.created_at desc, c.id desc limit 1
  ), 'armed');
$$;
revoke execute on function private.trap_state_now(uuid, text) from public, anon, authenticated;

-- Spring needs an armed trap; Disarm takes an armed or a sprung one; Re-arm a disarmed or a sprung one.
create function private.trap_step_ok(from_state text, to_state text) returns boolean
language sql immutable set search_path = '' as $$
  select case to_state
    when 'sprung' then from_state = 'armed'
    when 'disarmed' then from_state in ('armed', 'sprung')
    when 'armed' then from_state in ('disarmed', 'sprung')
    else false end;
$$;
revoke execute on function private.trap_step_ok(text, text) from public, anon, authenticated;

-- A row is written once; after that only an Undo marks it undone, or takes that back. Neither while a later change of the
-- same trap stands, nor back onto a state it couldn't have been made from.
create function private.trap_change_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if to_jsonb(new) - array['undone', 'updated_at'] is distinct from to_jsonb(old) - array['undone', 'updated_at']
    or nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'That can''t be changed.';
  end if;
  -- One at a time with a spring, a disarming and an arming, so that none of them is missed below. An Undo holds the people's
  -- rows by now, and a spring takes this lock before them: so the Undo doesn't wait for it, or each could wait for the other.
  if new.undone <> old.undone and not pg_try_advisory_xact_lock(hashtextextended('traps:' || old.campaign_id::text, 0)) then
    raise exception 'A trap is being changed right now. Try again.';
  end if;
  if new.undone <> old.undone and (
    exists (
      select 1 from public.trap_changes c
      where c.place_id = old.place_id and c.row_id = old.row_id and not c.undone and (c.created_at, c.id) > (old.created_at, old.id)
    )
    or (not new.undone and not private.trap_step_ok(private.trap_state_now(old.place_id, old.row_id), old.state))
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.trap_change_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.rule_hits_by_functions): a direct write through the API is refused unless it is
-- an undo putting things back; the functions below write as the database. Both tables with an Undo here use it.
create function private.trap_rows_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function private.trap_rows_by_functions() from public, anon, authenticated;

-- The guard skips a deleted account's link being emptied (20261124160000_account_deletion_keeps_rows.sql).
create trigger trap_change_rules before update on public.trap_changes for each row
  when (not private.gone_account_cleared('public.trap_changes', to_jsonb(old), to_jsonb(new))) execute function private.trap_change_rules();
create trigger trap_rows_by_functions before insert or update on public.trap_changes
  for each row execute function private.trap_rows_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.trap_changes
  for each row execute function private.refuse_when_retired();
-- No audience function: the lines are the GM's alone (private.log_audience's default), those of Disarm and Re-arm for good.
create trigger log_change after insert or update on public.trap_changes
  for each row execute function private.log_change();
-- The campaign's tick (perf_723), so the GM's other device reads again. It says nothing of what changed.
create constraint trigger tick_campaign after insert or update or delete on public.trap_changes
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- 2. What players may read of a spring --------------------------------------------------------------------------------------

create table public.trap_spring_lines (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  change_id uuid not null unique references public.trap_changes (id) on delete cascade,
  -- The trap's name; null where the pack keeps it for the GM, or gives none (its trigger or effect is not told as one).
  trap_name text,
  -- The names of who was caught.
  caught jsonb not null check (jsonb_typeof(caught) = 'array'),
  undone boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now()
);
create index trap_spring_lines_campaign on public.trap_spring_lines (campaign_id);

alter table public.trap_spring_lines enable row level security;
revoke all on public.trap_spring_lines from anon, authenticated;
grant select, update on public.trap_spring_lines to authenticated;
grant select, insert, update, delete on public.trap_spring_lines to service_role;
-- The table is the GM's; a player reads its log line, by the policy on public.events below.
create policy "trap spring lines: the GM reads" on public.trap_spring_lines
  for select to authenticated using (private.is_gm(campaign_id));
create policy "trap spring lines: an undo by the GM" on public.trap_spring_lines
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

create function private.trap_spring_line_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if to_jsonb(new) - array['undone', 'updated_at'] is distinct from to_jsonb(old) - array['undone', 'updated_at']
    or nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.trap_spring_line_rules() from public, anon, authenticated;
create trigger trap_spring_line_rules before update on public.trap_spring_lines
  for each row execute function private.trap_spring_line_rules();
create trigger trap_rows_by_functions before insert or update on public.trap_spring_lines
  for each row execute function private.trap_rows_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.trap_spring_lines
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.trap_spring_lines
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.trap_spring_lines
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- Everyone's, once told: the policy below keeps it from whoever was not shown the trap's row.
create function private.log_audience_trap_spring_lines(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql immutable set search_path = '' as $$
  select 'all', null::uuid;
$$;
revoke execute on function private.log_audience_trap_spring_lines(jsonb, jsonb) from public, anon, authenticated;

-- Whether the reader may read a spring's line: the GM, and the players of a group that was shown the trap's row (SB3's
-- rule: private.trap_row_shown, #1668). Nobody signed in (the sandbox copy): whether any group was.
-- plpgsql, so that it is planned once for all the lines of a read (#1726).
create function private.trap_line_told(campaign uuid, line uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return private.is_gm(campaign) or exists (
    select 1 from public.trap_spring_lines l
    join public.trap_changes c on c.id = l.change_id
    where l.id = line and l.campaign_id = campaign and private.trap_row_shown(campaign, c.place_id, c.row_id)
  );
end;
$$;
revoke execute on function private.trap_line_told(uuid, uuid) from public, anon;
grant execute on function private.trap_line_told(uuid, uuid) to authenticated, service_role;

-- `restrictive`: beside "events: read what you may see", never in place of it. `case` keeps every other line from paying
-- for it. A note on such a line follows it with no change of its own (private.note_line_readable reads as the reader).
create policy "events: a sprung trap waits for its row" on public.events
  as restrictive for select to authenticated
  using (case when target_table = 'trap_spring_lines' then private.trap_line_told(campaign_id, target_id) else true end);

-- 3. The alert ------------------------------------------------------------------------------------------------------------------

create table public.trap_alerts (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  change_id uuid not null references public.trap_changes (id) on delete cascade,
  -- Who was caught, and whose character it was then; the player is empty once that account is deleted.
  actor_id uuid not null references public.actors (id) on delete cascade,
  player_user_id uuid references public.profiles (id) on delete set null,
  damage integer not null check (damage between 0 and 9999),
  -- What they got: {status, level?, stacks?, seconds?, unit?} for a status, {words} for the GM's typed words. No status's
  -- name is copied here: one that was shown to the party may be hidden from it again (review of #1796).
  effects jsonb not null check (jsonb_typeof(effects) = 'array'),
  created_at timestamptz not null default clock_timestamp()
);
create index trap_alerts_player on public.trap_alerts (campaign_id, player_user_id);
create index trap_alerts_change on public.trap_alerts (change_id);
create index trap_alerts_actor on public.trap_alerts (actor_id);
create index trap_alerts_player_user on public.trap_alerts (player_user_id);

alter table public.trap_alerts enable row level security;
revoke all on public.trap_alerts from anon, authenticated;
grant select on public.trap_alerts to authenticated;
grant select, insert, update, delete on public.trap_alerts to service_role;
-- The GM alone reads the table: a row points at the trap's change. A player reads their own through the function below.
-- Not logged and no Undo of its own: it is part of its spring, and stands while the spring does.
create policy "trap alerts: the GM reads" on public.trap_alerts
  for select to authenticated using (private.is_gm(campaign_id));
create trigger refuse_when_retired before insert or update or delete on public.trap_alerts
  for each row execute function private.refuse_when_retired();
create constraint trigger tick_campaign after insert or update or delete on public.trap_alerts
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- The reader's own alerts whose spring stands, the newest first: whose character, the damage, and what they got. The GM
-- naming nobody reads each one; `as_player`: the GM's view as that player; anyone else naming one reads nothing.
-- A status is {name, stacks?, seconds?, unit?}: its name, or its level's name then, as its row says it now, which is what
-- the party reads: a secret name is there only while the GM shows it (as private.status_line_hidden rules the log).
create function public.trap_alerts_for_me(campaign uuid, as_player uuid default null)
returns table (alert_id uuid, character_id uuid, damage integer, effects jsonb)
language sql stable security definer set search_path = '' as $$
  with reader as (
    select nullif(as_player, (select auth.uid())) as named, private.is_gm(campaign) as gm
  )
  select a.id, a.actor_id, a.damage, (
    select coalesce(jsonb_agg(case when e ? 'words' then e else jsonb_strip_nulls(jsonb_build_object(
      'name', coalesce(nullif(s.levels -> (e ->> 'level')::integer ->> 'name', ''), s.name),
      'stacks', e -> 'stacks', 'seconds', e -> 'seconds', 'unit', e -> 'unit'
    )) end order by o), '[]'::jsonb)
    from jsonb_array_elements(a.effects) with ordinality as t(e, o)
    left join public.character_statuses s on s.id = (e ->> 'status')::uuid and s.actor_id = a.actor_id
    where e ? 'words' or s.id is not null
  )
  from reader r
  join public.trap_alerts a on a.campaign_id = campaign
  join public.trap_changes c on c.id = a.change_id and not c.undone
  where private.is_member(campaign)
    and case
      when r.named is null then r.gm or a.player_user_id = (select auth.uid())
      else r.gm and a.player_user_id = r.named
        and exists (select 1 from public.members m where m.campaign_id = campaign and m.user_id = r.named)
    end
  order by a.created_at desc, a.id;
$$;
revoke execute on function public.trap_alerts_for_me(uuid, uuid) from public, anon;
grant execute on function public.trap_alerts_for_me(uuid, uuid) to authenticated, service_role;

-- 4. The commands ----------------------------------------------------------------------------------------------------------------

-- A pack's words in a line of their own; null for none.
create function private.trap_words(value jsonb) returns text
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(value) = 'string' then nullif(private.stock_trim(private.plain_link_text(value #>> '{}')), '') end;
$$;
revoke execute on function private.trap_words(jsonb) from public, anon, authenticated;

-- A trap of a place now, by its row: its name as the GM reads it, and as players may once the row is shown. The hazard is
-- read in the whole entry, its GM-only part too. No row for a hazard the pack no longer has, or that names no row.
create function private.trap_in_place(campaign uuid, place uuid, book_row text) returns table (gm_name text, players_name text)
language sql stable security definer set search_path = '' as $$
  select left(coalesce(t.named, private.trap_words(t.h -> 'trigger'), private.trap_words(t.h -> 'effect'), 'A trap'), 200),
    case when t.open then left(t.named, 200) end
  from (
    select x.h, x.o, private.trap_words(x.h -> 'name') as named,
      -- What the pack keeps for the GM, whole or in part, gives players no name.
      not whole.kept and coalesce(x.h -> 'gmOnly', 'false'::jsonb) = 'false'::jsonb
        and (coalesce(whole.mark, 'false'::jsonb) = 'false'::jsonb or jsonb_typeof(whole.mark) = 'array') as open
    from public.places p
    join public.campaign_packs cp on cp.campaign_id = p.campaign_id and cp.pack_id = p.pack_id
    cross join lateral private.location_now(p.pack_id, p.pack_entry_id) e
    left join public.library_entry_secrets s on s.id = e.id
    cross join lateral (
      select (e.data || coalesce(s.data, '{}'::jsonb)) -> 'hazards' as hazards, coalesce(s.data ? 'hazards', false) as kept, e.data -> 'gmOnly' as mark
    ) whole
    cross join lateral jsonb_array_elements(case when jsonb_typeof(whole.hazards) = 'array' then whole.hazards else '[]'::jsonb end) with ordinality as x(h, o)
    where p.id = trap_in_place.place and p.campaign_id = trap_in_place.campaign and not p.undone
      and jsonb_typeof(x.h) = 'object' and jsonb_typeof(x.h -> 'row') = 'string'
      and private.stock_trim(x.h ->> 'row') = trap_in_place.book_row
  ) t
  order by t.o
  limit 1;
$$;

revoke execute on function private.trap_in_place(uuid, uuid, text) from public, anon, authenticated;

-- Writes a trap's change, and a spring's line for players. The caller holds the campaign's lock and has looked for a
-- repeat. `people`: null, or for a spring [{actor, damage, words}], read already. Security definer: the tables are written
-- here alone.
create function private.keep_trap_change(campaign uuid, place uuid, book_row text, to_state text, people jsonb default null)
returns public.trap_changes
language plpgsql security definer set search_path = '' as $$
declare
  the_trap record;
  asked text := private.stock_trim(keep_trap_change.book_row);
  was text;
  kept public.trap_changes;
begin
  if (select auth.uid()) is null or not private.is_gm(keep_trap_change.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into the_trap from private.trap_in_place(keep_trap_change.campaign, keep_trap_change.place, asked);
  if not found or asked !~ '^[a-z0-9-]+$' then
    raise exception 'That trap isn''t in that place any more.';
  end if;
  was := private.trap_state_now(keep_trap_change.place, asked);
  if not private.trap_step_ok(was, keep_trap_change.to_state) then
    raise exception '%', case
      when was = keep_trap_change.to_state then 'That trap is ' || was || ' already.'
      else 'That trap is ' || was || '. Arm it first.' end;
  end if;
  insert into public.trap_changes (campaign_id, place_id, row_id, state, trap_name, caught)
  select keep_trap_change.campaign, keep_trap_change.place, asked, keep_trap_change.to_state, the_trap.gm_name,
    case when keep_trap_change.to_state = 'sprung' then (
      select coalesce(jsonb_agg(jsonb_build_object('actor', a.id, 'name', a.name, 'damage', part -> 'damage', 'words', part -> 'words') order by o), '[]'::jsonb)
      from jsonb_array_elements(keep_trap_change.people) with ordinality as t(part, o)
      join public.actors a on a.id = (part ->> 'actor')::uuid and a.campaign_id = keep_trap_change.campaign
    ) end
  returning * into kept;
  if kept.state = 'sprung' then
    insert into public.trap_spring_lines (campaign_id, change_id, trap_name, caught)
    values (kept.campaign_id, kept.id, the_trap.players_name, (select coalesce(jsonb_agg(c -> 'name' order by o), '[]'::jsonb) from jsonb_array_elements(kept.caught) with ordinality as t(c, o)));
  end if;
  return kept;
end;
$$;
revoke execute on function private.keep_trap_change(uuid, uuid, text, text, jsonb) from public, anon;
grant execute on function private.keep_trap_change(uuid, uuid, text, text, jsonb) to authenticated, service_role;

-- The alerts of a spring: one for each caught character that has a player. A hireling, an animal and a character of the
-- GM's have none. `put_on`: {<actor>: [the statuses private.harm_people put on or stepped up]}. Each status is kept by its
-- id, with its level, its stacks and its time as its row has them, so a hidden time is not there. One stepped up tells no
-- time: it runs on the time it had.
create function private.tell_caught(change uuid, put_on jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  sprung public.trap_changes;
begin
  select * into sprung from public.trap_changes c where c.id = tell_caught.change;
  if (select auth.uid()) is null or sprung.id is null or not private.is_gm(sprung.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  insert into public.trap_alerts (campaign_id, change_id, actor_id, player_user_id, damage, effects)
  select sprung.campaign_id, sprung.id, a.id, a.owner_user_id, (one ->> 'damage')::integer,
    coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'status', s.id,
        'level', case when jsonb_typeof(s.levels) = 'array' then least(greatest(coalesce(s.level, 0), 0), jsonb_array_length(s.levels) - 1) end,
        'stacks', case when s.stacks > 1 then s.stacks end,
        'seconds', case when s.version = 1 then s.total_seconds end,
        'unit', case when s.version = 1 and s.total_seconds is not null then s.unit end
      )) order by i.o)
      from jsonb_array_elements_text(tell_caught.put_on -> a.id::text) with ordinality as i(id, o)
      join public.character_statuses s on s.id = i.id::uuid and s.actor_id = a.id
    ), '[]'::jsonb)
    || coalesce((select jsonb_agg(jsonb_build_object('words', w) order by o) from jsonb_array_elements(one -> 'words') with ordinality as t(w, o)), '[]'::jsonb)
  from jsonb_array_elements(sprung.caught) with ordinality as t(one, o)
  join public.actors a on a.id = (one ->> 'actor')::uuid and a.kind = 'pc' and a.owner_type = 'user'
  join public.members m on m.campaign_id = sprung.campaign_id and m.user_id = a.owner_user_id and m.base_role <> 'gm'
  order by o;
end;
$$;
revoke execute on function private.tell_caught(uuid, jsonb) from public, anon;
grant execute on function private.tell_caught(uuid, jsonb) to authenticated, service_role;

-- trap.spring: an armed trap springs on these people, all of it or none: the state, the hit points, the statuses and the
-- alerts, with one Undo.
--   `place`, `book_row`  the campaign's place, and the trap's row in its book text
--   `people`             a list, empty for no one: {actor, damage, conditions?, words?}. `damage`: a whole number, 0 too.
--                        `conditions`: the campaign's own, {id, seconds?, unit?, hidden?} (private.condition_to_put_on).
--                        `words`: typed, for the alert alone; up to 10, each up to 200 characters
-- A repeat of the request changes nothing and answers the same row; two at once wait for each other, and the second is
-- refused. Security invoker, as public.hit_by_rule: each built function checks what it checks today.
create function public.spring_trap(campaign uuid, place uuid, book_row text, people jsonb default '[]'::jsonb)
returns public.trap_changes
language plpgsql security invoker set search_path = '' as $$
declare
  kept public.trap_changes;
  part jsonb;
  caught jsonb := '[]'::jsonb;
  harm jsonb := '[]'::jsonb;
  put_on jsonb := '{}'::jsonb;
  words jsonb;
begin
  if (select auth.uid()) is null or not private.is_gm(spring_trap.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('traps:' || spring_trap.campaign::text, 0));
  select * into kept from public.trap_changes c
  where c.id = private.made_by_request('trap_changes') and c.campaign_id = spring_trap.campaign;
  if kept.id is not null then
    return kept;
  end if;
  if jsonb_typeof(spring_trap.people) is distinct from 'array' then
    raise exception 'That harm can''t be read.';
  end if;
  for part in select p from jsonb_array_elements(spring_trap.people) p loop
    if jsonb_typeof(part) <> 'object' then
      raise exception 'That harm can''t be read.';
    end if;
    if part ? 'statuses' or not private.harm_part_ok(part - array['conditions', 'words'])
      or coalesce(jsonb_typeof(part -> 'conditions'), 'array') <> 'array' or coalesce(jsonb_typeof(part -> 'words'), 'array') <> 'array' then
      raise exception 'That harm can''t be read.';
    end if;
    words := '[]'::jsonb;
    if part ? 'words' then
      if exists (select 1 from jsonb_array_elements(part -> 'words') w where jsonb_typeof(w) <> 'string') then
        raise exception 'That harm can''t be read.';
      end if;
      select coalesce(jsonb_agg(private.stock_trim(w) order by o), '[]'::jsonb) into words
      from jsonb_array_elements_text(part -> 'words') with ordinality as t(w, o) where private.stock_trim(w) <> '';
      if jsonb_array_length(words) > 10 or exists (select 1 from jsonb_array_elements_text(words) w where char_length(w) > 200) then
        raise exception 'An alert holds up to 10 lines of your own, each up to 200 characters.';
      end if;
    end if;
    caught := caught || jsonb_build_array(jsonb_build_object('actor', part -> 'actor', 'damage', part -> 'damage', 'words', words));
    harm := harm || jsonb_build_array((part - array['conditions', 'words']) || jsonb_build_object('statuses', (
      select coalesce(jsonb_agg(private.condition_to_put_on(spring_trap.campaign, c) order by o), '[]'::jsonb)
      from jsonb_array_elements(coalesce(part -> 'conditions', '[]'::jsonb)) with ordinality as t(c, o)
    )));
  end loop;
  -- The trap first, so that one sprung already says so before anybody is touched. A refusal below takes it back.
  kept := private.keep_trap_change(spring_trap.campaign, spring_trap.place, spring_trap.book_row, 'sprung', caught);
  if jsonb_array_length(harm) > 0 then
    select coalesce(jsonb_object_agg(h.actor, to_jsonb(h.put_on)), '{}'::jsonb) into put_on from private.harm_people(spring_trap.campaign, harm) h;
    perform private.tell_caught(kept.id, put_on);
  end if;
  return kept;
end;
$$;
revoke execute on function public.spring_trap(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.spring_trap(uuid, uuid, text, jsonb) to authenticated, service_role;

-- trap.disarm and trap.rearm: `to_state` disarmed, from armed or sprung; armed, from disarmed or sprung.
create function public.change_trap(campaign uuid, place uuid, book_row text, to_state text) returns public.trap_changes
language plpgsql security invoker set search_path = '' as $$
declare
  kept public.trap_changes;
begin
  if (select auth.uid()) is null or not private.is_gm(change_trap.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if change_trap.to_state is null or change_trap.to_state not in ('armed', 'disarmed') then
    raise exception 'That isn''t a state to put a trap in.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('traps:' || change_trap.campaign::text, 0));
  select * into kept from public.trap_changes c
  where c.id = private.made_by_request('trap_changes') and c.campaign_id = change_trap.campaign;
  if kept.id is not null then
    return kept;
  end if;
  return private.keep_trap_change(change_trap.campaign, change_trap.place, change_trap.book_row, change_trap.to_state);
end;
$$;
revoke execute on function public.change_trap(uuid, uuid, text, text) from public, anon;
grant execute on function public.change_trap(uuid, uuid, text, text) to authenticated, service_role;

insert into public.undoable_tables (name) values ('trap_changes'), ('trap_spring_lines');
-- Each makes rows: Undo marks them undone, with the statuses a spring put on.
insert into public.undoable_makings (name) values ('trap.spring'), ('trap.disarm'), ('trap.rearm');
insert into public.logged_commands (name, level, gm_only) values
  ('trap.spring', 'simple', true), ('trap.disarm', 'simple', true), ('trap.rearm', 'simple', true);

-- 5. The GM's Scene -----------------------------------------------------------------------------------------------------------------

-- The campaign's traps that are not armed; one that is not here is armed.
create function private.gm_scene_part_trap_states(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('place_id', t.place_id, 'row_id', t.row_id, 'state', t.state) order by t.place_id, t.row_id), '[]'::jsonb)
  from (
    select distinct on (c.place_id, c.row_id) c.place_id, c.row_id, c.state
    from public.trap_changes c
    where c.campaign_id = campaign and not c.undone
    order by c.place_id, c.row_id, c.created_at desc, c.id desc
  ) t
  where t.state <> 'armed';
$$;
revoke execute on function private.gm_scene_part_trap_states(uuid) from public, anon;
grant execute on function private.gm_scene_part_trap_states(uuid) to authenticated, service_role;

-- As before, and: trap_states.
create or replace function public.scene_for_gm(campaign uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  -- Refused: anyone but the campaign's GM (a player, someone outside it).
  if not exists (select 1 from public.members m where m.campaign_id = campaign and m.user_id = me and m.base_role = 'gm') then
    return jsonb_build_object('refused', true);
  end if;
  return jsonb_build_object(
    'role', 'gm',
    'tick', coalesce((select t.tick from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'campaign', (
      select jsonb_build_object('mode', c.mode, 'adventure_mode', c.adventure_mode, 'active_night', c.active_night, 'out_day', c.out_day, 'season_not_now_at', c.season_not_now_at)
      from public.campaigns c where c.id = campaign
    ),
    'parts', jsonb_build_object(
      -- The reads the players' Scene shares (its own part functions).
      'scene_time', private.scene_part_time(campaign),
      'reminders', private.scene_part_reminders(campaign),
      'character_lights', private.scene_part_lights(campaign),
      'actor_names', private.scene_part_actor_names(campaign),
      'party_group_members', private.scene_part_group_members(campaign),
      'marchers', private.scene_part_marchers(campaign),
      'character_rests', private.scene_part_rests(campaign),
      'camps', private.scene_part_camps(campaign),
      'camp_entries', private.scene_part_camp_entries(campaign),
      'travel_groups', private.scene_part_travel_groups(campaign),
      'group_lost', private.scene_part_group_lost(campaign),
      'weather_rolls', private.scene_part_weather_rolls(campaign),
      'carrier_loads', private.scene_part_carrier_loads(campaign),
      'character_statuses', private.scene_part_statuses(campaign),
      'requests', private.scene_part_requests(campaign),
      'party', private.scene_part_party(campaign)
    ) || jsonb_build_object(
      -- The GM's own.
      'status_secrets', private.gm_scene_part_status_secrets(campaign),
      'clock_moves', private.gm_scene_part_clock_moves(campaign),
      'group_places', private.gm_scene_part_group_places(campaign),
      'places_here', private.gm_scene_part_places_here(campaign),
      'recent_places', private.gm_scene_part_recent_places(campaign),
      'expedition_places', private.gm_scene_part_expedition_places(campaign),
      'start_place', private.gm_scene_part_start_place(campaign),
      'rule_switches', private.gm_scene_part_rule_switches(campaign),
      'group_exploration', coalesce((select jsonb_agg(to_jsonb(g) order by g.group_number) from public.group_exploration(campaign) g), '[]'::jsonb),
      'way_states', private.gm_scene_part_way_states(campaign),
      'trap_states', private.gm_scene_part_trap_states(campaign),
      'recharging', private.gm_scene_part_recharging(campaign),
      'table_pins', coalesce((select jsonb_agg(to_jsonb(p) order by p.pinned_at, p.id) from public.table_pins_now(campaign) p), '[]'::jsonb),
      'waiting_encounters', private.gm_scene_part_waiting_encounters(campaign),
      'encounter_hits', private.gm_scene_part_encounter_hits(campaign),
      'met_places', private.gm_scene_part_met_places(campaign),
      'check_reveals', private.gm_scene_part_check_reveals(campaign),
      'undone_dismissals', private.gm_scene_part_undone_dismissals(campaign),
      'weather_people', private.gm_scene_part_weather_people(campaign),
      'actor_classes', private.gm_scene_part_actor_classes(campaign),
      'who_went', private.gm_scene_part_who_went(campaign)
    )
  );
end;
$$;

-- 6. An alert put away ----------------------------------------------------------------------------------------------------------------

-- `about`: the alert's id, as a hook's is its send's. The kind says that it is a trap's alert, the same for every trap.
alter table public.player_marks drop constraint player_marks_kind_check;
alter table public.player_marks add constraint player_marks_kind_check
  check (kind in ('level', 'hook', 'rumour', 'vote', 'ask', 'rest', 'trap'));

-- As before, and: a trap's alert is the player's own, of a spring that stands.
create or replace function private.mark_for_me(campaign uuid, the_mark text, the_kind text, the_about text) returns public.player_marks
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  made uuid := private.made_by_request('player_marks');
  kept public.player_marks;
begin
  if who is null or not private.is_member(campaign) or private.is_gm(campaign)
    or (the_kind in ('hook', 'rumour') and not exists (
      select 1 from public.hook_sends s
      where s.id::text = the_about and s.campaign_id = campaign and s.kind = the_kind and not s.undone
        and (s.actor_id is null or s.player_user_id = who)
    ))
    or (the_kind = 'trap' and not exists (
      select 1 from public.trap_alerts a
      join public.trap_changes c on c.id = a.change_id and not c.undone
      where a.id::text = the_about and a.campaign_id = campaign and a.player_user_id = who
    )) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if made is not null then
    select * into kept from public.player_marks m where m.id = made;
    return kept;
  end if;
  insert into public.player_marks (campaign_id, player_user_id, mark, kind, about)
  values (campaign, who, the_mark, the_kind, the_about)
  on conflict (campaign_id, player_user_id, mark, kind, about) where not undone do nothing
  returning * into kept;
  if kept.id is null then
    select * into kept from public.player_marks m
    where m.campaign_id = campaign and m.player_user_id = who and m.mark = the_mark and m.kind = the_kind and m.about = the_about and not m.undone;
  end if;
  return kept;
end;
$$;
