-- #2453: the GM removes a player from a campaign, with Undo (Francis, 28 Dec 2026: "Add remove player button").
--   * public.remove_player (the command member.remove), the GM's alone, in one transaction: the membership ends; the
--     player's approved characters, hirelings and animals (archived ones too) become the GM's; the open invite links
--     close, when asked. A draft, a waiting or a sent-back character stays the person's, as it is.
--   * public.removed_players keeps a full copy of the membership row, with the person's name for the log. Undo marks
--     that record undone, and its trigger makes the membership again from the copy (same id, role, join date and who was
--     in play). Then today's Undo puts back the characters and the links.
--   * The membership row goes, and is not only marked: every read rule and function asks public.members, and one that
--     missed a mark would be a leak. Deletion exceptions (docs/09-decisions-log.md): ruled by Francis, 29 Dec 2026.
--   * Some rules asked who owns a character, or who sent something, and not who is a member: private.may_act_for,
--     private.may_read_alignment, a company's member in public.answer_invitation and public.ask_or_invite, the sender in
--     public.cancel_invitation, and the read rule of private.sent_back_words. Each now asks for the membership too.
--
-- What it adds: the table public.removed_players with its rules; public.remove_player; private.log_audience_removed_players;
--   private.removed_player_rules; private.joined_since; private.bring_player_back; private.keep_link_closed with its
--   trigger on public.invites; rows in logged_commands, undoable_tables, undoable_makings and undoable_deletions.
-- What it replaces (same signatures and grants): private.may_act_for, private.may_read_alignment, public.log_names,
--   private.undo_check_change, public.cancel_invitation, public.answer_invitation, public.ask_or_invite. It narrows one
--   read rule (private.sent_back_words). Nothing is dropped or renamed, and applying it changes and deletes no row.
--
-- Locks, always in this order: the person's characters (by id), the campaign's switch requests (as
-- public.switch_character), their membership, the invite links. A give of a character to the person at the same moment
-- reads their membership and does not wait for it: it may leave them owner of a character while they are out. They read
-- nothing of it and do nothing with it, and the GM can give it on.
-- no-canary: every value of a removed_players row is one that the members' list or a fellow member's profile already sent to the same readers, but closes_links: it says only whether the open links closed then, and names no link and no code

-- 1. The removed players ---------------------------------------------------------------------------------------------------

create table public.removed_players (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The person. A deleted account takes the record with it, as it takes a membership.
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Their name at that moment: a profile is read only by those who share a campaign with the person.
  name text not null,
  -- The membership row, as it was.
  member_id uuid not null,
  base_role text not null check (base_role = 'player'),
  joined_at timestamptz not null,
  member_created_at timestamptz not null,
  member_created_by uuid references public.profiles (id) on delete set null,
  -- Who was in play. No link to the character: the record is a copy, and Undo looks whether the character is there.
  active_actor_id uuid,
  -- Whether the GM closed the open invite links with it: they stay closed while this removal stands.
  closes_links boolean not null,
  removed_by uuid references public.profiles (id) on delete set null,
  -- The moment of the write, as the log's: two removals at once wait for each other, so the later one says later.
  removed_at timestamptz not null default clock_timestamp(),
  undone boolean not null default false
);
create index removed_players_campaign on public.removed_players (campaign_id, removed_at desc);
create index removed_players_user on public.removed_players (user_id);
create index removed_players_member_created_by on public.removed_players (member_created_by);
create index removed_players_removed_by on public.removed_players (removed_by);

alter table public.removed_players enable row level security;
revoke all on public.removed_players from anon, authenticated;
grant select on public.removed_players to authenticated;
grant select, insert, update, delete on public.removed_players to service_role;

-- As the members' list: who is in the campaign reads it, so the removed person reads nothing of it.
create policy "removed players: members read" on public.removed_players
  for select to authenticated using (private.is_member(campaign_id));

-- The record changes once: an Undo marks it undone. An Undo of that Undo would leave a member beside a standing record.
create function private.removed_player_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - 'undone') is distinct from (to_jsonb(old) - 'undone') or old.undone or not new.undone
    or nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'That can''t be changed.';
  end if;
  return new;
end;
$$;
revoke execute on function private.removed_player_rules() from public, anon, authenticated;

-- Whether the person has joined again since this removal: they are in now, or a later removal took them out again.
create function private.joined_since(removal public.removed_players) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where m.campaign_id = removal.campaign_id and m.user_id = removal.user_id)
    or exists (
      select 1 from public.removed_players r
      where r.campaign_id = removal.campaign_id and r.user_id = removal.user_id and r.removed_at > removal.removed_at
    );
$$;
revoke execute on function private.joined_since(public.removed_players) from public, anon;
grant execute on function private.joined_since(public.removed_players) to authenticated, service_role;

-- An Undo: the membership again, from the copy, before the Undo gives the characters back (they go only to a player).
create function private.bring_player_back() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.joined_since(new) then
    insert into public.members (id, campaign_id, user_id, base_role, active_actor_id, joined_at)
    values (
      new.member_id, new.campaign_id, new.user_id, new.base_role,
      -- Archived since, or gone: they come back with nobody in play.
      (select a.id from public.actors a
       where a.id = new.active_actor_id and a.campaign_id = new.campaign_id and a.approval = 'approved' and a.status <> 'archived'),
      new.joined_at
    )
    on conflict (campaign_id, user_id) do nothing;
    if found then
      return null;
    end if;
  end if;
  -- Joined again since, or at this same moment.
  raise exception '% has joined again since, so this can''t be undone.', new.name;
end;
$$;
revoke execute on function private.bring_player_back() from public, anon, authenticated;

-- The Undo of a removal opens the links it closed. One stays closed while a later removal stands that closed the links
-- too: whoever that one put out may hold the same link.
create function private.keep_link_closed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.events e
    join public.removed_players r on r.campaign_id = e.campaign_id and r.removed_at > e.created_at
    where e.id = nullif(current_setting('grimoire.reverting', true), '')::uuid and e.type = 'member.remove'
      and r.closes_links and not r.undone
  ) then
    new.status := old.status;
  end if;
  return new;
end;
$$;
revoke execute on function private.keep_link_closed() from public, anon, authenticated;
create trigger keep_link_closed before update of status on public.invites for each row
  when (old.status = 'revoked' and new.status = 'pending') execute function private.keep_link_closed();

create trigger refuse_when_retired before insert or update or delete on public.removed_players
  for each row execute function private.refuse_when_retired();
create trigger removed_player_rules before update on public.removed_players for each row
  when (not private.gone_account_cleared('public.removed_players', to_jsonb(old), to_jsonb(new))) execute function private.removed_player_rules();
create trigger bring_player_back after update of undone on public.removed_players for each row
  when (new.undone and not old.undone) execute function private.bring_player_back();
create trigger log_change after insert or update on public.removed_players
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.removed_players
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- Everyone in the campaign reads the line, as they read a member's.
create function private.log_audience_removed_players(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable set search_path = '' as $$ select * from private.log_audience_everyone(); $$;
revoke execute on function private.log_audience_removed_players(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('removed_players');
insert into public.undoable_makings (name) values ('member.remove');
insert into public.undoable_deletions (name) values ('member.remove');
insert into public.logged_commands (name, level, gm_only) values ('member.remove', 'simple', true);

-- 2. The command -----------------------------------------------------------------------------------------------------------

-- member.remove: the GM's alone. Answers the record's id; a repeat of the same request answers the same id and changes
-- nothing. `close_links`: every open invite link closes too, so the person can't come back by one.
create function public.remove_player(campaign uuid, player uuid, close_links boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  theirs public.members;
  made uuid;
begin
  if me is null or player is null or not private.is_gm(campaign) or player = me then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  made := private.made_by_request('removed_players');
  if made is not null then
    return made;
  end if;
  -- All of the person's, drafts too, so that none is approved for them in the meantime.
  perform 1 from public.actors a
  where a.campaign_id = remove_player.campaign and a.owner_type = 'user' and a.owner_user_id = player
  order by a.id for no key update;
  perform private.lock_character_switches(remove_player.campaign);
  select * into theirs from public.members m where m.campaign_id = remove_player.campaign and m.user_id = player for update;
  if theirs.id is null then
    if exists (select 1 from public.removed_players r where r.campaign_id = remove_player.campaign and r.user_id = player and not r.undone) then
      raise exception 'That player was already removed.';
    end if;
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if theirs.base_role <> 'player' then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;

  -- One action in the log, whatever the request says of itself, so that Undo finds all of it.
  perform set_config('grimoire.event_type', 'member.remove', true);
  if private.request_tag() ->> 'requestId' is null then
    perform set_config('grimoire.request_id', gen_random_uuid()::text, true);
  end if;
  insert into public.removed_players (campaign_id, user_id, name, member_id, base_role, joined_at, member_created_at, member_created_by, active_actor_id, closes_links, removed_by)
  select theirs.campaign_id, theirs.user_id, p.display_name, theirs.id, theirs.base_role, theirs.joined_at, theirs.created_at, theirs.created_by, theirs.active_actor_id, coalesce(close_links, true), me
  from public.profiles p where p.id = theirs.user_id
  returning id into made;
  -- The membership goes before the characters: the record alone holds who was in play, so Undo asks once whether that
  -- character may be played still (part 1).
  delete from public.members m where m.id = theirs.id;
  -- What follows a new owner (the alignment, a waiting switch) follows here too.
  update public.actors a set owner_type = 'gm', owner_user_id = null
  where a.campaign_id = remove_player.campaign and a.owner_type = 'user' and a.owner_user_id = player and a.approval = 'approved';
  if coalesce(close_links, true) then
    update public.invites i set status = 'revoked'
    where i.campaign_id = remove_player.campaign and i.status = 'pending' and i.expires_at > now();
  end if;
  perform set_config('grimoire.event_type', '', true);
  perform set_config('grimoire.request_id', '', true);
  return made;
end;
$$;
revoke execute on function public.remove_player(uuid, uuid, boolean) from public, anon;
grant execute on function public.remove_player(uuid, uuid, boolean) to authenticated, service_role;

-- 3. Its Undo --------------------------------------------------------------------------------------------------------------

-- builds on: private.undo_check_change from 20261029170000_m5_clock.sql
-- As there, plus one rule before the others, for a removal: refused when the person has joined again since, whichever of
-- its lines is asked first. Its membership line needs no more: the record's own trigger brings that back (part 1).
create or replace function private.undo_check_change(picked public.events, change public.events, as_gm boolean, is_drop boolean, dropped uuid[])
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  moved_line boolean := picked.type = 'inventory.move' and change.target_table = 'inventory_lines';
  current_row jsonb;
  key text;
  id_column text;
  removal public.removed_players;
begin
  if picked.type = 'member.remove' then
    select r.* into removal from public.removed_players r
    join public.events e on e.target_table = 'removed_players' and e.target_id = r.id and e.before is null
    where e.campaign_id = change.campaign_id and e.request_id = change.request_id
      and e.actor_user_id is not distinct from change.actor_user_id;
    if removal.id is not null then
      if removal.undone then
        raise exception 'That was already undone.';
      end if;
      if private.joined_since(removal) then
        raise exception '% has joined again since, so this can''t be undone.', removal.name;
      end if;
      if change.target_table = 'members' and change.target_id = removal.member_id and change.before is not null then
        return;
      end if;
    end if;
  end if;
  if change.before is null
    or (change.after is null and not (is_drop and change.target_table in ('inventory_lines', 'inventory_line_secrets'))) then
    raise exception 'Making or deleting things can''t be undone.';
  end if;
  if not exists (select 1 from public.undoable_tables u where u.name = change.target_table) then
    raise exception 'That can''t be undone.';
  end if;
  if exists (select 1 from public.events r where r.reverts_event_id = change.id) then
    raise exception 'That was already undone.';
  end if;
  id_column := private.undo_id_column(change.target_table);
  if moved_line then
    -- A moved line may now be on another character, which the giver can read but not lock; private.unmove_line
    -- locks it and checks it again when it puts it back.
    select to_jsonb(t) into current_row from public.inventory_lines t where t.id = change.target_id;
  else
    -- Locked until the undo finishes, so nothing slips in between the check and the write.
    execute format('select to_jsonb(t) from public.%I t where t.%I = $1 for update', change.target_table, id_column)
      into current_row using change.target_id;
  end if;
  if change.after is null then
    perform private.undo_check_drop(change, dropped, current_row);
    return;
  end if;
  -- A change to a line this action then removed (whoever it went to): the line comes back as the removal left it,
  -- so nothing can have changed it since; the change is put back after.
  if change.target_table = 'inventory_lines' and change.target_id = any (dropped) then
    return;
  end if;
  if moved_line then
    perform private.undo_check_move(change, current_row);
    return;
  end if;
  if current_row is null then
    if as_gm then
      raise exception 'That''s changed since. Undo the later change first.';
    end if;
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  for key in select jsonb_object_keys(change.after) loop
    if (current_row -> key) is distinct from (change.after -> key) then
      raise exception 'That''s changed since. Undo the later change first.';
    end if;
  end loop;
end;
$$;

-- 4. Who owns a character is asked with who is a member --------------------------------------------------------------------

-- builds on: private.may_act_for from 20261025130000_m4b_companies.sql
-- As there, plus the membership: a removed player founds no company, asks to join none and answers no invitation.
create or replace function private.may_act_for(actor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.actors a
    where a.id = actor and a.status <> 'archived'
      and (
        private.is_gm(a.campaign_id)
        or (a.owner_type = 'user' and a.owner_user_id = (select auth.uid()) and a.approval = 'approved' and private.is_member(a.campaign_id))
      )
  );
$$;

-- builds on: private.may_read_alignment from 20261102200000_m5b_0c_creation_data.sql
-- As there, plus the membership for the owner's own: a removed player keeps their draft, and reads nothing of it.
create or replace function private.may_read_alignment(actor uuid, campaign uuid, owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (owner is not null and owner = (select auth.uid()) and private.is_member(campaign))
    or (private.is_gm(campaign) and not private.is_others_draft(actor))
    or (
      private.is_member(campaign)
      and private.alignment_visible_to_all(campaign)
      and exists (select 1 from public.actors a where a.id = actor and a.approval = 'approved')
    );
$$;

-- builds on: public.cancel_invitation from 20261025130000_m4b_companies.sql
-- As there, plus the membership of whoever sent it: asked first, so that one who is out gets one answer for an open
-- invitation, a closed one and none.
create or replace function public.cancel_invitation(invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  inv public.company_invitations;
begin
  select * into inv from public.company_invitations i where i.id = invitation;
  if inv.id is null or not private.is_member(inv.campaign_id) or inv.status <> 'open' then
    raise exception 'That isn''t waiting any more.';
  end if;
  if not (private.is_gm(inv.campaign_id) or inv.created_by = (select auth.uid())) then
    raise exception 'Only whoever sent it can take it back.' using errcode = '42501';
  end if;
  update public.company_invitations set status = 'cancelled' where id = invitation;
end;
$$;

-- builds on: public.answer_invitation from 20261025130000_m4b_companies.sql
-- As there, plus the membership of whoever answers, asked first as above.
create or replace function public.answer_invitation(invitation uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  inv public.company_invitations;
begin
  select * into inv from public.company_invitations i where i.id = invitation;
  if inv.id is null or not private.is_member(inv.campaign_id) or inv.status <> 'open' then
    raise exception 'That isn''t waiting any more.';
  end if;
  if not private.companies_on(inv.campaign_id) then
    raise exception 'Companies are switched off in this campaign.';
  end if;
  if not (
    private.is_gm(inv.campaign_id)
    or (inv.kind in ('invite', 'cofounder') and private.may_act_for(inv.actor_id))
    or (inv.kind = 'ask' and exists (
      select 1 from public.actors m where m.company_id = inv.company_id and m.owner_type = 'user' and m.owner_user_id = (select auth.uid()) and m.status <> 'archived'
    ))
  ) then
    raise exception 'That isn''t yours to answer.' using errcode = '42501';
  end if;
  update public.company_invitations set status = case when accept then 'accepted' else 'declined' end where id = invitation;
  if accept then
    perform private.join_company(inv.actor_id, inv.company_id);
    if inv.kind = 'cofounder' then
      update public.companies set founder_ids = array_append(founder_ids, inv.actor_id) where id = inv.company_id;
    end if;
  end if;
end;
$$;

-- builds on: public.ask_or_invite from 20261028090000_m4b_review_fixes.sql
-- As there, plus the membership of whoever asks or invites, asked first: one answer for what is there and what is not.
create or replace function public.ask_or_invite(company uuid, actor uuid, ask boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  target public.actors;
  co public.companies;
  made uuid;
begin
  select * into co from public.companies c where c.id = company;
  select * into target from public.actors a where a.id = actor;
  if co.id is null or target.id is null or co.campaign_id <> target.campaign_id or not private.is_member(co.campaign_id) then
    raise exception 'That company or character isn''t here.';
  end if;
  if not private.companies_on(co.campaign_id) then
    raise exception 'Companies are switched off in this campaign.';
  end if;
  if target.company_id is not null then
    raise exception 'That character is already in a company.';
  end if;
  if ask then
    if not private.may_act_for(actor) then
      raise exception 'You can''t ask for that character.' using errcode = '42501';
    end if;
  else
    if not (private.is_gm(co.campaign_id) or exists (
      select 1 from public.actors m where m.company_id = company and m.owner_type = 'user' and m.owner_user_id = (select auth.uid()) and m.status <> 'archived'
    )) then
      raise exception 'Only the company''s members invite.' using errcode = '42501';
    end if;
    if not (target.kind = 'pc' and target.approval = 'approved' and target.status <> 'archived') then
      raise exception 'Only approved characters still in play can be invited.';
    end if;
  end if;
  insert into public.company_invitations (campaign_id, company_id, actor_id, kind)
  values (co.campaign_id, company, actor, case when ask then 'ask' else 'invite' end)
  returning id into made;
  return made;
end;
$$;

-- As in 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql, plus the membership of the line's owner.
alter policy "sent back words: the line's owner and the GM read" on private.sent_back_words
  using ((select private.is_gm(campaign_id)) or (owner_user_id = (select auth.uid()) and (select private.is_member(campaign_id))));

-- 5. The log's names -------------------------------------------------------------------------------------------------------

-- builds on: public.log_names from 20261211080000_kg2_968_secret_statuses.sql
-- As there, plus one part: the removed players' names, under the record's own read rule.
create or replace function public.log_names(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    -- The people (and who is the GM), each with the name on their profile when the reader may read it.
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', m.user_id, 'base_role', m.base_role,
        'profiles', case when p.id is null then null else jsonb_build_object('display_name', p.display_name) end
      )), '[]'::jsonb)
      from public.members m left join public.profiles p on p.id = m.user_id
      where m.campaign_id = campaign),
    -- Those the GM removed, by the name they had then: their lines and notes stay.
    'removed_players', (
      select coalesce(jsonb_agg(jsonb_build_object('user_id', r.user_id, 'name', r.name) order by r.removed_at), '[]'::jsonb)
      from public.removed_players r where r.campaign_id = campaign and not r.undone),
    'actors', (
      select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name)), '[]'::jsonb)
      from public.actors a where a.campaign_id = campaign),
    'companies', (
      select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name)), '[]'::jsonb)
      from public.companies c where c.campaign_id = campaign),
    'field_definitions', (
      select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'label', f.label)), '[]'::jsonb)
      from public.field_definitions f where f.campaign_id = campaign),
    'campaign_packs', (
      select coalesce(jsonb_agg(jsonb_build_object('id', cp.id, 'pack_name', cp.pack_name)), '[]'::jsonb)
      from public.campaign_packs cp where cp.campaign_id = campaign),
    'inventory_lines', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id, 'name', i.name, 'category', i.category, 'item_data', i.item_data, 'stack', i.stack, 'qty', i.qty,
        'actor_id', i.actor_id, 'location_id', i.location_id, 'container_line_id', i.container_line_id
      )), '[]'::jsonb)
      from public.inventory_lines i where i.campaign_id = campaign),
    'locations', (
      select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'kind', l.kind)), '[]'::jsonb)
      from public.locations l where l.campaign_id = campaign),
    'character_lights', (
      select coalesce(jsonb_agg(jsonb_build_object('id', cl.id, 'actor_id', cl.actor_id, 'name', cl.name)), '[]'::jsonb)
      from public.character_lights cl where cl.campaign_id = campaign),
    'character_statuses', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'actor_id', s.actor_id, 'name', s.name, 'levels', s.levels, 'level', s.level)), '[]'::jsonb)
      from public.character_statuses s where s.campaign_id = campaign),
    -- KG-2: the truth of a status from a secret condition, for the GM's lines (a player reads none of these rows).
    'status_truths', (
      select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name, 'levels', h.levels)), '[]'::jsonb)
      from public.status_hidden_parts h where h.campaign_id = campaign),
    'character_rests', (
      select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'actor_id', r.actor_id)), '[]'::jsonb)
      from public.character_rests r where r.campaign_id = campaign),
    'places', (
      select coalesce(jsonb_agg(jsonb_build_object('id', pl.id, 'name', pl.name)), '[]'::jsonb)
      from public.places pl where pl.campaign_id = campaign),
    'group_places', (
      select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'place_id', g.place_id)), '[]'::jsonb)
      from public.group_places g where g.campaign_id = campaign),
    'gm_messages', (
      select coalesce(jsonb_agg(jsonb_build_object('id', gm.id, 'body', gm.body)), '[]'::jsonb)
      from public.gm_messages gm where gm.campaign_id = campaign),
    'place_pieces', (
      select coalesce(jsonb_agg(jsonb_build_object('id', pp.id, 'body', pp.body)), '[]'::jsonb)
      from public.place_pieces pp where pp.campaign_id = campaign),
    'piece_shows', (
      select coalesce(jsonb_agg(jsonb_build_object('id', sh.id, 'piece_id', sh.piece_id, 'group_number', sh.group_number)), '[]'::jsonb)
      from public.piece_shows sh where sh.campaign_id = campaign),
    -- The expeditions that ended in a safe place.
    'safe_ends', (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id)), '[]'::jsonb)
      from public.expeditions x where x.campaign_id = campaign and x.ended_safe = true),
    'sheet_changes', (
      select coalesce(jsonb_agg(jsonb_build_object('id', sc.id, 'actor_id', sc.actor_id, 'label', sc.label, 'to_value', sc.to_value)), '[]'::jsonb)
      from public.sheet_changes sc where sc.campaign_id = campaign),
    -- Only the purses the reader may read (the read rule decides), so a line names whose it is.
    'purses', (
      select coalesce(jsonb_agg(jsonb_build_object('id', pu.id, 'actor_id', pu.actor_id)), '[]'::jsonb)
      from public.purses pu where pu.campaign_id = campaign),
    'party_moves', (
      select coalesce(jsonb_agg(jsonb_build_object('clock_event_id', pm.clock_event_id, 'turns', pm.turns, 'to_name', pm.to_name, 'from_name', pm.from_name)), '[]'::jsonb)
      from public.party_moves(campaign) pm),
    -- The log's copies of item lines that are gone (used up, dropped, given out of the party), oldest first, so a later
    -- copy wins; under the log's own rules, so a reader gets only copies already in their log. All of them: one
    -- answer is not held to the 1,000 rows a table read sends.
    'gone_lines', (
      select coalesce(jsonb_agg(jsonb_build_object('target_id', e.target_id, 'before', e.before, 'seq', e.seq) order by e.seq), '[]'::jsonb)
      from public.events e
      where e.campaign_id = campaign and e.target_table = 'inventory_lines' and e.after is null),
    -- The expeditions' changes the reader may see, for which were undone.
    'expedition_events', (
      select coalesce(jsonb_agg(jsonb_build_object('reverts_event_id', e.reverts_event_id)), '[]'::jsonb)
      from public.events e
      where e.campaign_id = campaign and e.target_table = 'expeditions')
  );
$$;
