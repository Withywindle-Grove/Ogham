-- M3 of the Scene build (#1664; docs/specs/scene-build.md, SB4 "Pictures"). Data and logic only: no screen. The GM shows
-- a creature's or a person's picture to one group; that group's players get a copy of it with its alternative text; each
-- player can put it away.
--   * Which picture, and its words, are the database's: read from the entry as the pack stores it, never sent by the
--     GM's device. Only a picture the import kept as art counts (`imageId` with `imageAlt`), never a map in that folder.
--   * The players' copy is a file of its own in campaign-files, uploaded by the GM's device before the show. Its asset is
--     a players' copy (kind `mapView`) that stays the GM's (visibility `gm`) and has no name, so the rules there are give
--     a player nothing of it: not the row, not the file. Only a live show opens the file, to the group it was shown to.
--   * A show is the group's, as a row of a place's book text (M1): a group made by a split starts with it; a group number
--     used again does not. A hide takes the picture from every player of the group.
--   * Each show brings a new copy, and a player puts away the copy: a picture shown again after a hide is there again for
--     everyone, while the Undo of a hide brings back the same copy, still put away by whoever had put it away.
--
-- What it adds (all new; add-only):
--   1. private.entry_picture: the picture an entry has kept as art: its file in pack-files, its words, the entry's name.
--   2. public.picture_shows (the store): the GM alone reads it; only the functions below and Undo write it. Logged for
--      the GM alone (private.log_audience's default), undoable, ticked.
--   3. private.carry_picture_shows and private.clear_picture_shows (triggers on party_group_members).
--   4. private.can_read_shown_picture and one more select policy on storage.objects: the file of a live show, for the
--      players of its group. private.can_read_file and the assets' read rule stay as they are.
--   5. public.picture_put_aways: a player's own; read by that player and the GM.
--   6. public.show_picture and public.hide_picture (picture.show, picture.hide), public.picture_eye (the GM's read),
--      public.shown_pictures (the players' read), public.put_picture_away (picture.putAway).
--   7. Rows in logged_commands, undoable_tables and undoable_makings.
-- Replaces, drops, renames and deletes nothing; no existing row changes.

-- 1. The picture an entry has --------------------------------------------------------------------------------------------

-- No row: no such stat block or person in a pack of this campaign, or it has no picture kept as art. Read from the entry
-- as stored, so an option's override or a patch in play changes nothing. The image's id keeps the pattern of an id
-- (src/modules/library/entryId.ts), so the path can't leave the pack's folder; an id that is one of the pack's maps is
-- refused, whatever words stand beside it.
create function private.entry_picture(campaign uuid, pack uuid, the_kind text, the_entry text)
returns table (picture_path text, alt text, entry_name text)
language sql stable security definer set search_path = '' as $$
  select f.name, private.book_words(e.data -> 'imageAlt'), e.name
  from public.library_entries e
  cross join lateral (select case when jsonb_typeof(e.data -> 'imageId') = 'string' then private.stock_trim(e.data ->> 'imageId') end as id) image
  join storage.objects f on f.bucket_id = 'pack-files' and f.name = e.pack_id::text || '/' || image.id
  where e.pack_id = pack and e.kind = the_kind and e.pack_entry_id = the_entry and the_kind in ('statBlock', 'npc')
    and exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = e.pack_id)
    and image.id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    and private.book_words(e.data -> 'imageAlt') is not null
    and not exists (select 1 from public.library_entries m where m.pack_id = e.pack_id and m.kind = 'map' and private.stock_trim(m.pack_entry_id) = image.id);
$$;
revoke execute on function private.entry_picture(uuid, uuid, text, text) from public, anon, authenticated;

-- 2. What was shown ------------------------------------------------------------------------------------------------------

create table public.picture_shows (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The group it was shown to (1 is the party).
  group_number integer not null check (group_number between 1 and 50),
  -- Whose picture: the entry as its pack names it. No link to the pack, so the show outlives it.
  pack_id uuid not null,
  entry_kind text not null check (entry_kind in ('statBlock', 'npc')),
  entry_id text not null,
  -- The entry's name when it was shown, for the GM's log line alone.
  entry_name text not null,
  -- The players' copy, and its words as players read them. A copy that was shown is not deleted on its own (it goes with
  -- its campaign).
  asset_id uuid not null references public.assets (id),
  alt text not null check (alt <> ''),
  shown boolean not null default true,
  shown_at timestamptz not null default clock_timestamp(),
  undone boolean not null default false,
  -- What an earlier group of this number was shown, and since when (as public.place_row_shows).
  replaced boolean not null default false,
  replaced_at timestamptz,
  -- Brought along when the group was made from another; its making isn't a command's, so it has no log line.
  carried boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  -- The moment itself, as a log line's time: private.carry_picture_shows sets the two side by side.
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  check (replaced = (replaced_at is not null))
);
create unique index picture_shows_one on public.picture_shows (campaign_id, group_number, pack_id, entry_kind, entry_id) where not undone and not replaced;
create index picture_shows_asset on public.picture_shows (asset_id);

alter table public.picture_shows enable row level security;
revoke all on public.picture_shows from anon, authenticated;
-- No insert or delete policy, so neither for a signed-in person. Undo runs as the GM and needs select and update.
grant select, update on public.picture_shows to authenticated;
grant select, insert, update, delete on public.picture_shows to service_role;

create policy "picture shows: the GM reads" on public.picture_shows
  for select to authenticated using (private.is_gm(campaign_id));
create policy "picture shows: an undo by the GM" on public.picture_shows
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- Security invoker on purpose (as private.place_row_show_rules): a direct write through the API is refused unless it is
-- an Undo putting things back; the functions below run as the database, so their writes pass.
create function private.picture_show_rules() returns trigger
language plpgsql set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  may_change text[] := array['entry_name', 'asset_id', 'alt', 'shown', 'shown_at', 'undone', 'replaced', 'replaced_at', 'updated_at'];
begin
  if current_user = 'authenticated' and not reverting then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if reverting and old.replaced then
    raise exception 'That group has changed since.';
  end if;
  if (to_jsonb(new) - may_change) is distinct from (to_jsonb(old) - may_change) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.picture_show_rules() from public, anon, authenticated;

create trigger picture_show_rules before update on public.picture_shows for each row
  when (not private.gone_account_cleared('public.picture_shows', to_jsonb(old), to_jsonb(new))) execute function private.picture_show_rules();
create trigger refuse_when_retired before insert or update or delete on public.picture_shows
  for each row execute function private.refuse_when_retired();
-- The GM's lines alone; a group's start (carried in, or the earlier group's put aside) is no one's change.
create trigger log_change_made after insert on public.picture_shows
  for each row when (not new.carried) execute function private.log_change();
create trigger log_change after update on public.picture_shows
  for each row when (old.replaced = new.replaced) execute function private.log_change();

-- A picture shown, hidden or undone: the group's players read again (a number only, as the book's rows).
create function private.tick_picture_show() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tick_group(new.campaign_id, new.group_number);
  return null;
end;
$$;
revoke execute on function private.tick_picture_show() from public, anon, authenticated;
create trigger tick_picture_show after insert or update of shown, asset_id, alt, undone, replaced on public.picture_shows
  for each row execute function private.tick_picture_show();
create constraint trigger tick_campaign after insert or update or delete on public.picture_shows
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- 3. A group made from another, a group left -------------------------------------------------------------------------------

-- The same rule as a place's book rows (M1, private.carry_place_rows; its reasons are there), for the pictures: the first
-- into a group number nobody is in bring their old group's record, on the same copies; on an Undo of a move the number
-- gets its own record as it stood; a number left with nobody in it has its record put aside.
create function private.put_picture_shows_aside(campaign uuid, group_no integer) returns void
language sql security definer set search_path = '' as $$
  update public.picture_shows s set replaced = true, replaced_at = clock_timestamp()
  where s.campaign_id = campaign and s.group_number = group_no and not s.undone and not s.replaced;
$$;
revoke execute on function private.put_picture_shows_aside(uuid, integer) from public, anon, authenticated;

create function private.carry_picture_shows() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  moved record;
  back_to timestamptz;
begin
  select e.created_at into back_to from public.events e
  where e.id = nullif(current_setting('grimoire.reverting', true), '')::uuid;
  for moved in
    -- One old group for each new one: that of a character in play first.
    select distinct on (n.campaign_id, n.group_number) n.campaign_id, n.group_number as into_group, o.group_number as from_group
    from came n
    join gone o on o.id = n.id and o.group_number <> n.group_number
    left join public.actors a on a.id = n.actor_id
    where not exists (
      select 1 from public.party_group_members m
      join public.actors x on x.id = m.actor_id and x.approval = 'approved' and x.status = 'active'
      where m.campaign_id = n.campaign_id and m.group_number = n.group_number
        and not exists (select 1 from came c join gone g on g.id = c.id and g.group_number <> c.group_number where c.id = m.id)
    )
    order by n.campaign_id, n.group_number, coalesce(a.approval = 'approved' and a.status = 'active', false) desc, o.group_number
  loop
    perform private.put_picture_shows_aside(moved.campaign_id, moved.into_group);
    insert into public.picture_shows (campaign_id, group_number, pack_id, entry_kind, entry_id, entry_name, asset_id, alt, shown, shown_at, carried, created_by)
    select s.campaign_id, moved.into_group, s.pack_id, s.entry_kind, s.entry_id, s.entry_name, s.asset_id, s.alt, s.shown, s.shown_at, true, s.created_by
    from public.picture_shows s
    where s.campaign_id = moved.campaign_id and not s.undone
      and case when back_to is null then s.group_number = moved.from_group and not s.replaced
        else s.group_number = moved.into_group and s.created_at < back_to and s.replaced_at >= back_to end;
  end loop;
  for moved in
    select distinct o.campaign_id, o.group_number as left_group
    from came n join gone o on o.id = n.id and o.group_number <> n.group_number
  loop
    if not private.group_in_play(moved.campaign_id, moved.left_group) then
      perform private.put_picture_shows_aside(moved.campaign_id, moved.left_group);
    end if;
  end loop;
  return null;
end;
$$;
revoke execute on function private.carry_picture_shows() from public, anon, authenticated;
create trigger carry_picture_shows after update on public.party_group_members
  referencing old table as gone new table as came
  for each statement execute function private.carry_picture_shows();

-- A character added to a number nobody else plays in, or the last one taken out of it: the same. While the campaign
-- itself is being deleted, nothing.
create function private.clear_picture_shows() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  member public.party_group_members := case when tg_op = 'DELETE' then old else new end;
begin
  if exists (select 1 from public.campaigns c where c.id = member.campaign_id)
    and not exists (
      select 1 from public.party_group_members m
      join public.actors a on a.id = m.actor_id and a.approval = 'approved' and a.status = 'active'
      where m.campaign_id = member.campaign_id and m.group_number = member.group_number and m.id <> member.id
    ) then
    perform private.put_picture_shows_aside(member.campaign_id, member.group_number);
  end if;
  return null;
end;
$$;
revoke execute on function private.clear_picture_shows() from public, anon, authenticated;
create trigger clear_picture_shows after insert or delete on public.party_group_members
  for each row execute function private.clear_picture_shows();

-- 4. Who reads the copy's file ------------------------------------------------------------------------------------------------

-- The players of a group it is shown to now, asked at the read, whether or not they put it away. The GM reads it by the
-- rule there is (private.can_read_file).
create function private.can_read_shown_picture(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assets a
    join public.picture_shows s on s.asset_id = a.id and s.shown and not s.undone and not s.replaced
    where a.storage_path = path and private.in_my_group(s.campaign_id, s.group_number)
  );
$$;
revoke execute on function private.can_read_shown_picture(text) from public, anon;
grant execute on function private.can_read_shown_picture(text) to authenticated;

create policy "campaign-files: a picture shown to the reader's group" on storage.objects
  for select to authenticated using (bucket_id = 'campaign-files' and private.can_read_shown_picture(name));

-- 5. A picture put away ----------------------------------------------------------------------------------------------------------

create table public.picture_put_aways (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- Who put it away; empty once that account is deleted.
  player_user_id uuid references public.profiles (id) on delete set null,
  -- The copy put away, not the show: a new show brings a new copy.
  asset_id uuid not null references public.assets (id),
  undone boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index picture_put_aways_one on public.picture_put_aways (asset_id, player_user_id) where not undone;
create index picture_put_aways_campaign on public.picture_put_aways (campaign_id);

alter table public.picture_put_aways enable row level security;
revoke all on public.picture_put_aways from anon, authenticated;
-- Update for Undo alone, which runs as the person undoing (private.player_mark_rules).
grant select, update on public.picture_put_aways to authenticated;
grant select, insert, update, delete on public.picture_put_aways to service_role;
create policy "picture put aways: the player and the GM read" on public.picture_put_aways
  for select to authenticated using (
    private.is_gm(campaign_id) or (player_user_id = (select auth.uid()) and private.is_member(campaign_id))
  );
create policy "picture put aways: an undo by the player" on public.picture_put_aways
  for update to authenticated
  using (player_user_id = (select auth.uid()) and private.is_member(campaign_id))
  with check (player_user_id = (select auth.uid()) and private.is_member(campaign_id));

-- The rules of a player's own mark (M7): never changed, but for Undo's own mark, by its player alone.
create trigger player_mark_rules before update on public.picture_put_aways for each row
  when (not private.gone_account_cleared('public.picture_put_aways', to_jsonb(old), to_jsonb(new))) execute function private.player_mark_rules();
create trigger refuse_when_retired before insert or update or delete on public.picture_put_aways
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.picture_put_aways
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.picture_put_aways
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- The player whose row it is, and the GM.
create function private.log_audience_picture_put_aways(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable security definer set search_path = '' as $$
  select a.who_sees, a.owner from private.log_audience_player_marks(old_row, new_row) a;
$$;
revoke execute on function private.log_audience_picture_put_aways(jsonb, jsonb) from public, anon, authenticated;

-- 6. The GM's eye, and the players' read ----------------------------------------------------------------------------------------

-- What the GM's eye on an entry says, for one group: the picture as the pack keeps it (its file in pack-files, for the
-- device to copy; none when the entry has none, so there is no eye to draw) and whether it is shown now (still so when
-- the pack has since lost it, so it can be hidden). Nothing for anyone but the GM.
create function public.picture_eye(campaign uuid, party_group integer, pack uuid, the_kind text, the_entry text)
returns table (picture_path text, alt text, shown boolean)
language sql stable security definer set search_path = '' as $$
  select p.picture_path, p.alt, exists (
    select 1 from public.picture_shows s
    where s.campaign_id = campaign and s.group_number = party_group and s.pack_id = pack and s.entry_kind = the_kind and s.entry_id = the_entry
      and s.shown and not s.undone and not s.replaced
  )
  from (select 1) one
  left join private.entry_picture(campaign, pack, the_kind, the_entry) p on true
  where private.is_gm(campaign);
$$;
revoke execute on function public.picture_eye(uuid, integer, uuid, text, text) from public, anon;
grant execute on function public.picture_eye(uuid, integer, uuid, text, text) to authenticated, service_role;

-- picture.show: `players_copy` is the asset the GM's device made for it, its file uploaded. Shown already (a second tap,
-- a second device): the show as it is, and the copy stays unread. The words come from the pack; that the copy's file is
-- that very picture is the GM's device's word, as it is for "+ Map".
create function public.show_picture(campaign uuid, party_group integer, pack uuid, the_kind text, the_entry text, players_copy uuid)
returns public.picture_shows
language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
  row_now public.picture_shows;
  picture record;
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  made := private.made_by_request('picture_shows');
  if made is not null then
    select * into row_now from public.picture_shows s where s.id = made;
    return row_now;
  end if;
  -- The group, locked until this is done: two devices at once wait for each other.
  perform 1 from public.party_groups g where g.campaign_id = campaign and g.number = party_group for update;
  if not private.group_in_play(campaign, party_group) then
    raise exception 'There''s nobody in that group.';
  end if;
  select * into row_now from public.picture_shows s
  where s.campaign_id = campaign and s.group_number = party_group and s.pack_id = pack and s.entry_kind = the_kind and s.entry_id = the_entry
    and not s.undone and not s.replaced
  for update;
  if row_now.shown then
    return row_now;
  end if;
  select * into picture from private.entry_picture(campaign, pack, the_kind, the_entry);
  if picture.picture_path is null then
    raise exception 'There''s no picture of that to show.';
  end if;
  -- A copy made for this and nothing else: a players' copy the GM alone reads, nameless, its file there, never shown yet.
  if not exists (
    select 1 from public.assets a
    join storage.objects f on f.bucket_id = 'campaign-files' and f.name = a.storage_path
    where a.id = players_copy and a.campaign_id = campaign and a.kind = 'mapView' and a.visibility = 'gm' and a.name = ''
      and not exists (select 1 from public.picture_shows s where s.asset_id = a.id)
  ) then
    raise exception 'The picture didn''t arrive. Try again.';
  end if;
  if row_now.id is null then
    insert into public.picture_shows (campaign_id, group_number, pack_id, entry_kind, entry_id, entry_name, asset_id, alt, created_by)
    values (campaign, party_group, pack, the_kind, the_entry, picture.entry_name, players_copy, picture.alt, (select auth.uid()))
    returning * into row_now;
  else
    update public.picture_shows s
    set shown = true, shown_at = clock_timestamp(), entry_name = picture.entry_name, asset_id = players_copy, alt = picture.alt
    where s.id = row_now.id returning * into row_now;
  end if;
  return row_now;
end;
$$;
revoke execute on function public.show_picture(uuid, integer, uuid, text, text, uuid) from public, anon;
grant execute on function public.show_picture(uuid, integer, uuid, text, text, uuid) to authenticated, service_role;

-- picture.hide: needs nothing but the show, so a picture the pack has since lost can still be hidden. Hidden already: the
-- row as it is; never shown: null.
create function public.hide_picture(campaign uuid, party_group integer, pack uuid, the_kind text, the_entry text)
returns public.picture_shows
language plpgsql security definer set search_path = '' as $$
declare
  row_now public.picture_shows;
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into row_now from public.picture_shows s
  where s.campaign_id = campaign and s.group_number = party_group and s.pack_id = pack and s.entry_kind = the_kind and s.entry_id = the_entry
    and not s.undone and not s.replaced
  for update;
  if row_now.shown then
    update public.picture_shows s set shown = false where s.id = row_now.id returning * into row_now;
  end if;
  return row_now;
end;
$$;
revoke execute on function public.hide_picture(uuid, integer, uuid, text, text) from public, anon;
grant execute on function public.hide_picture(uuid, integer, uuid, text, text) to authenticated, service_role;

-- The pictures shown to the reader's own groups (or, for the GM, to a player's: private.group_read_as), without those that
-- player put away. The copy and its words alone: nothing names the creature, the pack, the entry or the image.
create function public.shown_pictures(campaign uuid, as_player uuid default null)
returns table (group_number integer, asset_id uuid, alt text)
language sql stable security definer set search_path = '' as $$
  select s.group_number, s.asset_id, s.alt
  from public.party_groups g
  join public.picture_shows s on s.campaign_id = campaign and s.group_number = g.number and s.shown and not s.undone and not s.replaced
  where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
    and not exists (
      select 1 from public.picture_put_aways p
      where p.asset_id = s.asset_id and p.player_user_id = coalesce(as_player, (select auth.uid())) and not p.undone
    )
  order by s.group_number, s.shown_at, s.id;
$$;
revoke execute on function public.shown_pictures(uuid, uuid) from public, anon;
grant execute on function public.shown_pictures(uuid, uuid) to authenticated, service_role;

-- picture.putAway: for the signed-in player alone. One refusal for a copy that is not there, is not shown now or is
-- another group's, so it tells nothing. A repeat answers the row as it is.
create function public.put_picture_away(campaign uuid, players_copy uuid) returns public.picture_put_aways
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  made uuid;
  kept public.picture_put_aways;
begin
  if who is null or not private.is_member(campaign) or private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  made := private.made_by_request('picture_put_aways');
  if made is not null then
    select * into kept from public.picture_put_aways p where p.id = made;
    return kept;
  end if;
  if not exists (
    select 1 from public.picture_shows s
    where s.campaign_id = campaign and s.asset_id = players_copy and s.shown and not s.undone and not s.replaced
      and private.in_my_group(campaign, s.group_number)
  ) then
    raise exception 'That picture isn''t shown to you now.';
  end if;
  insert into public.picture_put_aways (campaign_id, player_user_id, asset_id) values (campaign, who, players_copy)
  on conflict (asset_id, player_user_id) where not undone do nothing
  returning * into kept;
  if kept.id is null then
    select * into kept from public.picture_put_aways p where p.asset_id = players_copy and p.player_user_id = who and not p.undone;
  end if;
  return kept;
end;
$$;
revoke execute on function public.put_picture_away(uuid, uuid) from public, anon;
grant execute on function public.put_picture_away(uuid, uuid) to authenticated, service_role;

-- 7. The log and Undo --------------------------------------------------------------------------------------------------------------

insert into public.undoable_tables (name) values ('picture_shows'), ('picture_put_aways');
insert into public.undoable_makings (name) values ('picture.show'), ('picture.putAway');
insert into public.logged_commands (name, level, gm_only) values
  ('picture.addCopy', 'verbose', true),
  ('picture.show', 'verbose', true),
  ('picture.hide', 'verbose', true),
  ('picture.putAway', 'verbose', false);
