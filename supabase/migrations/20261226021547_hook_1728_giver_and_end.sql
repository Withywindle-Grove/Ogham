-- Who gave a sent hook, and the GM ending one (#1728; docs/specs/scene-build.md, SB17 "Quest"; Francis, 22 December
-- 2026). Data and logic only: no screen.
--   * A send keeps its giver: the name and the role the hook's library entry holds (`giver`: the person of its
--     `giverNpcId`, or the pack's own words for one with no person entry). Copied by the database when the GM sends the
--     hook, so a later pack update does not change it, and nothing the device says is used. The giver's place is the
--     GM's words (it carries the map key): never copied. The place a player reads is public.send_places' (#1658).
--   * The GM ends a sent hook: players who have it read that it is ended. The send, and a player's own marks and Notes,
--     stay as they are. Undo takes the end away.
--
-- What it adds (all new; add-only):
--   1. public.hook_send_givers (the store), filled by a trigger on hook_sends, so public.send_hook and
--      public.give_rumour are untouched. Whoever may read a send reads its giver: the rule is hook_sends' own (ca-1). Not
--      logged, so no line of an undone send tells of it. A rumour has none; an older send has none and reads as before.
--   2. public.hook_send_ends: one live end for each send. Written by public.end_hook (hook.end), the GM's.
--   3. private.log_audience_hook_send_ends: an end's lines go to whom its send's lines go.
-- Neither table links to an account (the log says who ended a hook), so an account's deletion changes no row of them.
-- Replaces, drops, renames and deletes nothing; no existing row changes; no read rule of an existing table changes.

-- 1. Who gave it --------------------------------------------------------------------------------------------------------

create table public.hook_send_givers (
  send_id uuid primary key references public.hook_sends (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  name text not null check (length(name) between 1 and 200),
  -- Empty when the book gives none.
  role text not null default '' check (length(role) <= 200),
  created_at timestamptz not null default now()
);
create index hook_send_givers_campaign on public.hook_send_givers (campaign_id);

alter table public.hook_send_givers enable row level security;
revoke all on public.hook_send_givers from anon, authenticated;
grant select on public.hook_send_givers to authenticated;
grant select, insert, update, delete on public.hook_send_givers to service_role;
-- The inner read runs under hook_sends' own rule: a giver is read by whoever reads its send.
create policy "hook send givers: whoever reads the send" on public.hook_send_givers
  for select to authenticated using (exists (select 1 from public.hook_sends s where s.id = hook_send_givers.send_id));

create trigger refuse_when_retired before insert or update or delete on public.hook_send_givers
  for each row execute function private.refuse_when_retired();
create constraint trigger tick_campaign after insert or update or delete on public.hook_send_givers
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- The giver at the moment of the send. It never stops a send: a giver that is missing, has no name in words, or whose
-- name is over 200 characters keeps none, and a role that isn't words or is over 200 characters keeps no role. Read from
-- the entries' readable part: what a pack marks as the GM's (`gmOnly`), on the hook or on the person who gives it, is
-- in library_entry_secrets and is not copied.
create function private.keep_send_giver() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  hook jsonb;
  hidden jsonb;
  named text;
  part text := '';
begin
  select e.data into hook from public.library_entries e
  where e.pack_id = new.pack_id and e.kind = 'adventureHook' and e.pack_entry_id = new.hook_key;
  if jsonb_typeof(hook -> 'giver' -> 'name') is distinct from 'string' then
    return null;
  end if;
  select x.data into hidden
  from public.library_entries p join public.library_entry_secrets x on x.id = p.id
  where p.pack_id = new.pack_id and p.kind = 'npc' and p.pack_entry_id = hook ->> 'giverNpcId';
  named := private.stock_trim(private.plain_link_text(hook -> 'giver' ->> 'name'));
  if length(named) not between 1 and 200 or coalesce(hidden ? 'name', false) then
    return null;
  end if;
  if jsonb_typeof(hook -> 'giver' -> 'role') = 'string' and not coalesce(hidden ? 'role', false) then
    part := private.stock_trim(private.plain_link_text(hook -> 'giver' ->> 'role'));
  end if;
  insert into public.hook_send_givers (send_id, campaign_id, name, role)
  values (new.id, new.campaign_id, named, case when length(part) <= 200 then part else '' end);
  return null;
end;
$$;
revoke execute on function private.keep_send_giver() from public, anon, authenticated;
create trigger keep_send_giver after insert on public.hook_sends
  for each row when (new.kind = 'hook') execute function private.keep_send_giver();

-- 2. The GM ends a sent hook ----------------------------------------------------------------------------------------------

create table public.hook_send_ends (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  send_id uuid not null references public.hook_sends (id) on delete cascade,
  undone boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index hook_send_ends_campaign on public.hook_send_ends (campaign_id);
create index hook_send_ends_send on public.hook_send_ends (send_id);
-- One live end for each send.
create unique index hook_send_ends_one on public.hook_send_ends (send_id) where not undone;

alter table public.hook_send_ends enable row level security;
revoke all on public.hook_send_ends from anon, authenticated;
grant select on public.hook_send_ends to authenticated;
grant select, insert, update, delete on public.hook_send_ends to service_role;
create policy "hook send ends: the GM, and whoever reads the send" on public.hook_send_ends
  for select to authenticated using (
    private.is_gm(campaign_id)
    or (not undone and exists (select 1 from public.hook_sends s where s.id = hook_send_ends.send_id))
  );

-- Never changed, but for Undo's mark, once: an undone end never comes back, as the hook may be ended again since.
create function private.hook_send_end_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.undone or (to_jsonb(new) - array['undone', 'updated_at']) is distinct from (to_jsonb(old) - array['undone', 'updated_at']) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.hook_send_end_rules() from public, anon, authenticated;
create trigger hook_send_end_rules before update on public.hook_send_ends
  for each row execute function private.hook_send_end_rules();
create trigger refuse_when_retired before insert or update or delete on public.hook_send_ends
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.hook_send_ends
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.hook_send_ends
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- hook.end: the GM ends one send of a hook. The send is held until the request ends, so of two GM devices one ends it and
-- the other is told, and a send taken back in the same moment is not ended.
create function public.end_hook("send" uuid) returns public.hook_send_ends
language plpgsql security definer set search_path = '' as $$
declare
  sent public.hook_sends;
  made uuid;
  ended public.hook_send_ends;
begin
  if not exists (select 1 from public.hook_sends s where s.id = end_hook."send" and private.is_gm(s.campaign_id)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into sent from public.hook_sends s where s.id = end_hook."send" for update;
  made := private.made_by_request('hook_send_ends');
  if made is not null then
    select * into ended from public.hook_send_ends e where e.id = made;
    return ended;
  end if;
  if sent.kind <> 'hook' then
    raise exception 'A rumour can''t be ended. Only a call to adventure can.';
  end if;
  if sent.undone then
    raise exception 'That call to adventure was undone, so there is nothing to end.';
  end if;
  if exists (select 1 from public.hook_send_ends e where e.send_id = sent.id and not e.undone) then
    raise exception 'That call to adventure has already ended. Nothing changed.';
  end if;
  insert into public.hook_send_ends (campaign_id, send_id) values (sent.campaign_id, sent.id) returning * into ended;
  return ended;
end;
$$;
revoke execute on function public.end_hook(uuid) from public, anon;
grant execute on function public.end_hook(uuid) to authenticated, service_role;

-- 3. The log ---------------------------------------------------------------------------------------------------------------

-- An end's lines, and its Undo's: whoever reads its send's lines (private.log_audience_hook_sends).
create function private.log_audience_hook_send_ends(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable security definer set search_path = '' as $$
  select a.who_sees, a.owner
  from public.hook_sends s cross join lateral private.log_audience_hook_sends(null, to_jsonb(s)) a
  where s.id = (coalesce(new_row, old_row) ->> 'send_id')::uuid;
$$;
revoke execute on function private.log_audience_hook_send_ends(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('hook_send_ends');
-- It makes a row: Undo marks it undone.
insert into public.undoable_makings (name) values ('hook.end');
insert into public.logged_commands (name, level, gm_only) values ('hook.end', 'simple', false);
