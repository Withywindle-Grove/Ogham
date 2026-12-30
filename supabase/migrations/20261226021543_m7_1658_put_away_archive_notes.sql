-- M7 of the Scene build (#1658; docs/specs/scene-build.md, SB13 "Migration M7", SB14 "Notes" and "Notifications",
-- SB17 "Quest"). Data and logic only: no screen.
--   * Where a hook or a rumour was given: the place the party (or the character's group) stood at when the GM sent it.
--     The day is already on every send (hook_sends.clock_seconds, the campaign clock at the send), so it is not kept twice.
--   * Each player puts away a notice and archives a hook, for themselves only, on all their devices.
--   * Each player has one page of Notes in each campaign: they write it, they and the GM read it (scn-3).
--
-- What it adds (all new; add-only):
--   1. public.hook_send_places (the store): a send's place. The GM alone reads it: a player reads a send's own row and its
--      log line whole (hook_sends, ca-1), and a place's id or name there would tell of a place not shown to them. Filled
--      by a trigger on hook_sends, so public.send_hook and public.give_rumour are untouched; not logged, as it is part of
--      the send its line tells. An older send has no row and reads as before.
--   2. public.send_places: each send a reader may read, its day's clock and its place's name as that reader may have it.
--   3. public.player_marks: a player's own marks: a notice put away, a hook archived. Written by public.put_notice_away
--      (notice.putAway) and public.archive_hook (hook.archive).
--   4. public.player_notes: a player's Notes. Written by public.write_player_notes (playerNotes.write).
--   5. Who reads a log line of a mark or of the Notes: that player and the GM, never another player.
-- A deleted account's marks and Notes stay, their link emptied (Francis, 2026-11-24; hard rule 4): the GM alone then
-- reads them. The older character notes, which everyone reads, are untouched.
-- Replaces, drops, renames and deletes nothing; no existing row changes; no read rule of an existing table changes.

-- 1. Where a send was given --------------------------------------------------------------------------------------------

create table public.hook_send_places (
  send_id uuid primary key references public.hook_sends (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  place_id uuid not null references public.places (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index hook_send_places_campaign on public.hook_send_places (campaign_id);
create index hook_send_places_place on public.hook_send_places (place_id);

alter table public.hook_send_places enable row level security;
revoke all on public.hook_send_places from anon, authenticated;
grant select on public.hook_send_places to authenticated;
grant select, insert, update, delete on public.hook_send_places to service_role;
create policy "hook send places: the GM reads" on public.hook_send_places
  for select to authenticated using (private.is_gm(campaign_id));

create trigger refuse_when_retired before insert or update or delete on public.hook_send_places
  for each row execute function private.refuse_when_retired();
create constraint trigger tick_campaign after insert or update or delete on public.hook_send_places
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- The place at the moment of the send: a character's, their group's; the party's, the one place every group in play is
-- at. A party split between places has no one place, so none is kept; nor is one with no expedition under way.
create function private.keep_send_place() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  stood_at uuid[];
begin
  select array_agg(distinct coalesce(here.place_id, '00000000-0000-0000-0000-000000000000'::uuid)) into stood_at
  from (
    select distinct m.group_number from public.party_group_members m
    join public.actors a on a.id = m.actor_id and a.approval = 'approved' and a.status = 'active'
    where m.campaign_id = new.campaign_id and (new.actor_id is null or m.actor_id = new.actor_id)
  ) g
  left join lateral private.current_group_place(new.campaign_id, g.group_number) here on true;
  insert into public.hook_send_places (send_id, campaign_id, place_id)
  select new.id, new.campaign_id, p.id from public.places p
  where cardinality(stood_at) = 1 and p.id = stood_at[1] and not p.undone;
  return null;
end;
$$;
revoke execute on function private.keep_send_place() from public, anon, authenticated;
create trigger keep_send_place after insert on public.hook_sends
  for each row execute function private.keep_send_place();

-- 2. What a reader has of it ---------------------------------------------------------------------------------------------

-- The live sends the reader may read (hook_sends' own rule, ca-1), each with the campaign clock it was sent at and its
-- place's name. The GM: every send, the place's own name. A player: the players' name, once something of the place has
-- been shown to one of their groups (today's rule for a place's name, private.place_name_for_me, and a row of its book
-- text, M1), else null, as for an older send. `as_player`: the GM's view as that player; anyone else naming one reads
-- nothing.
create function public.send_places(campaign uuid, as_player uuid default null)
returns table (send_id uuid, place_name text, clock_seconds bigint)
language sql stable security definer set search_path = '' as $$
  with reader as (
    select nullif(as_player, (select auth.uid())) as named, private.is_gm(campaign) as gm
  )
  select s.id,
    case
      when r.gm and r.named is null then p.name
      when exists (
        select 1 from public.group_places v
        join public.expeditions x on x.id = v.expedition_id and not x.undone
        where v.campaign_id = campaign and v.place_id = p.id and not v.undone
          and private.group_read_as(campaign, v.group_number, r.named) and private.visit_shown(v.id)
      ) or exists (
        select 1 from public.place_row_shows w
        where w.campaign_id = campaign and w.place_id = p.id and w.shown and not w.undone and not w.replaced
          and private.group_read_as(campaign, w.group_number, r.named)
      ) then private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name))
    end,
    s.clock_seconds
  from reader r
  join public.hook_sends s on s.campaign_id = campaign and not s.undone
  left join public.hook_send_places k on k.send_id = s.id
  left join public.places p on p.id = k.place_id and not p.undone
  where private.is_member(campaign)
    and case
      when r.named is null then r.gm or s.actor_id is null or s.player_user_id = (select auth.uid())
      else r.gm and exists (select 1 from public.members m where m.campaign_id = campaign and m.user_id = r.named)
        and (s.actor_id is null or s.player_user_id = r.named)
    end
  order by s.created_at, s.id;
$$;
revoke execute on function public.send_places(uuid, uuid) from public, anon;
grant execute on function public.send_places(uuid, uuid) to authenticated, service_role;

-- 3. A player's own marks --------------------------------------------------------------------------------------------------

create table public.player_marks (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- Whose mark it is; empty once that account is deleted.
  player_user_id uuid references public.profiles (id) on delete set null,
  mark text not null check (mark in ('putAway', 'archived')),
  -- What the notice is of, and which one: a send's id for a hook or a rumour; for the others the key the Scene gives it.
  kind text not null check (kind in ('level', 'hook', 'rumour', 'vote', 'ask', 'rest')),
  about text not null check (about ~ '^[A-Za-z0-9:_-]{1,200}$'),
  undone boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (mark <> 'archived' or kind = 'hook')
);
create unique index player_marks_one on public.player_marks (campaign_id, player_user_id, mark, kind, about) where not undone;

alter table public.player_marks enable row level security;
revoke all on public.player_marks from anon, authenticated;
-- Update for Undo alone, which runs as the person undoing (private.player_mark_rules).
grant select, update on public.player_marks to authenticated;
grant select, insert, update, delete on public.player_marks to service_role;
create policy "player marks: the player and the GM read" on public.player_marks
  for select to authenticated using (
    private.is_gm(campaign_id) or (player_user_id = (select auth.uid()) and private.is_member(campaign_id))
  );
create policy "player marks: an undo by the player" on public.player_marks
  for update to authenticated
  using (player_user_id = (select auth.uid()) and private.is_member(campaign_id))
  with check (player_user_id = (select auth.uid()) and private.is_member(campaign_id));

-- A mark is never changed, but for Undo's own mark, by its player alone: the GM's Undo runs as the database
-- (private.undo_as_gm), past the policy above, so it is refused here.
create function private.player_mark_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if nullif(current_setting('grimoire.reverting', true), '') is null or old.player_user_id is distinct from (select auth.uid()) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - array['undone', 'updated_at']) is distinct from (to_jsonb(old) - array['undone', 'updated_at']) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.player_mark_rules() from public, anon, authenticated;

create trigger player_mark_rules before update on public.player_marks for each row
  when (not private.gone_account_cleared('public.player_marks', to_jsonb(old), to_jsonb(new))) execute function private.player_mark_rules();
create trigger refuse_when_retired before insert or update or delete on public.player_marks
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.player_marks
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.player_marks
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- One mark of the signed-in player's. Refused for the GM, for anyone not in the campaign, and for a hook or a rumour
-- they may not read (undone, or to a character they didn't play when it was sent). A repeat answers the mark as it is.
create function private.mark_for_me(campaign uuid, the_mark text, the_kind text, the_about text) returns public.player_marks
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
revoke execute on function private.mark_for_me(uuid, text, text, text) from public, anon, authenticated;

-- notice.putAway: ✕ on a notice's tile.
create function public.put_notice_away(campaign uuid, notice_kind text, notice_about text) returns public.player_marks
language sql security definer set search_path = '' as $$
  select private.mark_for_me(campaign, 'putAway', notice_kind, notice_about);
$$;
revoke execute on function public.put_notice_away(uuid, text, text) from public, anon;
grant execute on function public.put_notice_away(uuid, text, text) to authenticated, service_role;

-- hook.archive: a hook sent to the player, for them alone. A rumour can't be archived.
create function public.archive_hook("send" uuid) returns public.player_marks
language sql security definer set search_path = '' as $$
  select private.mark_for_me((select s.campaign_id from public.hook_sends s where s.id = "send"), 'archived', 'hook', "send"::text);
$$;
revoke execute on function public.archive_hook(uuid) from public, anon;
grant execute on function public.archive_hook(uuid) to authenticated, service_role;

-- 4. A player's Notes ----------------------------------------------------------------------------------------------------

create table public.player_notes (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- Whose Notes they are; empty once that account is deleted.
  player_user_id uuid references public.profiles (id) on delete set null,
  body text not null default '' check (length(body) <= 20000),
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index player_notes_one on public.player_notes (campaign_id, player_user_id) where not undone;

alter table public.player_notes enable row level security;
revoke all on public.player_notes from anon, authenticated;
-- Update for Undo alone, which runs as the person undoing (private.player_note_rules).
grant select, update on public.player_notes to authenticated;
grant select, insert, update, delete on public.player_notes to service_role;
create policy "player notes: the player and the GM read" on public.player_notes
  for select to authenticated using (
    private.is_gm(campaign_id) or (player_user_id = (select auth.uid()) and private.is_member(campaign_id))
  );
create policy "player notes: an undo by the player" on public.player_notes
  for update to authenticated
  using (player_user_id = (select auth.uid()) and private.is_member(campaign_id))
  with check (player_user_id = (select auth.uid()) and private.is_member(campaign_id));

-- Security invoker on purpose (as private.place_row_show_rules): a direct write through the API is refused unless it is
-- an Undo putting things back; write_player_notes runs as the database, so its writes pass. An Undo is the player's
-- alone: the GM's runs as the database too (private.undo_as_gm), past the policy above, so it is refused here.
create function private.player_note_rules() returns trigger
language plpgsql set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if (current_user = 'authenticated' and not reverting) or (reverting and old.player_user_id is distinct from (select auth.uid())) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - array['body', 'undone', 'version', 'updated_at']) is distinct from (to_jsonb(old) - array['body', 'undone', 'version', 'updated_at'])
    or (new.undone <> old.undone and not reverting) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.player_note_rules() from public, anon, authenticated;

create trigger check_copy_version before insert or update on public.player_notes
  for each row execute function private.check_copy_version();
create trigger player_note_rules before update on public.player_notes for each row
  when (not private.gone_account_cleared('public.player_notes', to_jsonb(old), to_jsonb(new))) execute function private.player_note_rules();
create trigger refuse_when_retired before insert or update or delete on public.player_notes
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.player_notes
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.player_notes
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- playerNotes.write: the signed-in player's Notes, whole, as they stand on their device; kept as typed. `was_version` is
-- the version they were read at (null: none yet): a save from an old copy, on a second device, is refused (GR409), so
-- neither device's words are lost.
create function public.write_player_notes(campaign uuid, body text, was_version integer default null) returns public.player_notes
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  made uuid := private.made_by_request('player_notes');
  typed text := coalesce(write_player_notes.body, '');
  kept public.player_notes;
begin
  if who is null or not private.is_member(campaign) or private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if length(typed) > 20000 then
    raise exception 'Your Notes are at most 20000 characters.';
  end if;
  if made is not null then
    select * into kept from public.player_notes n where n.id = made;
    return kept;
  end if;
  select * into kept from public.player_notes n
  where n.campaign_id = campaign and n.player_user_id = who and not n.undone for update;
  if kept.id is null then
    if was_version is not null then
      raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
    end if;
    begin
      insert into public.player_notes (campaign_id, player_user_id, body) values (campaign, who, typed) returning * into kept;
    exception when unique_violation then
      raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
    end;
    return kept;
  end if;
  if kept.body <> typed then
    update public.player_notes n set body = typed, version = was_version where n.id = kept.id returning * into kept;
  end if;
  return kept;
end;
$$;
revoke execute on function public.write_player_notes(uuid, text, integer) from public, anon;
grant execute on function public.write_player_notes(uuid, text, integer) to authenticated, service_role;

-- 5. The log ---------------------------------------------------------------------------------------------------------------

-- The player whose row it is (the GM reads every line); a deleted account's, the GM alone.
create function private.log_audience_player_marks(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  owner := (coalesce(new_row, old_row) ->> 'player_user_id')::uuid;
  who_sees := case when owner is null then 'gm' else 'owner' end;
end;
$$;
revoke execute on function private.log_audience_player_marks(jsonb, jsonb) from public, anon, authenticated;

create function private.log_audience_player_notes(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable security definer set search_path = '' as $$
  select a.who_sees, a.owner from private.log_audience_player_marks(old_row, new_row) a;
$$;
revoke execute on function private.log_audience_player_notes(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('player_marks'), ('player_notes');
-- Each makes a row (the Notes, on their first save): Undo marks it undone.
insert into public.undoable_makings (name) values ('notice.putAway'), ('hook.archive'), ('playerNotes.write');
insert into public.logged_commands (name, level, gm_only) values
  ('notice.putAway', 'verbose', false),
  ('hook.archive', 'verbose', false),
  ('playerNotes.write', 'verbose', false);
