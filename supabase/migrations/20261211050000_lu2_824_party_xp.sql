-- The level-up loop, LU2 (ticket #824; docs/specs/level-up-loop.md, Implementation Decisions "The data" and "The
-- commands"; rulings docs/design/rulings/level-up-loop-a-2026-12-08.md, lu-1, lu-3, lu-5, lu-6, lu-10, lu-29): migration
-- A, group 1. The XP the party earns waits in one shared pot, party XP, until the GM shares it out back in safety.
--   1. party_xp_lines: one row a line of party XP: the campaign, the source (`foes`, `treasure`, `gm`, or a pack's own
--      source id, lu-5, lu-6), the amount (a whole number), what fed it in words ("Bog lurker"), what it came from
--      (`from_kind` and `from_ref`: a fight, an encounter, a treasure's inventory line, …; both or neither), the
--      share-out it went out in (`shared_in`, empty until shared), and `removed` (the GM took it out before sharing).
--      Every member of the campaign reads them (lu-1); their log lines are every member's. A line is never deleted:
--      an edit or a removal is a change, and Undo puts it back (hard rule 4).
--   2. The treasure mark (lu-3): a treasure counted for XP is a `treasure` line naming the treasure it came from, with
--      the XP it gave as its amount. A database rule (a unique index) keeps one standing line a treasure, so a second
--      return counts nothing. A line taken out by the GM still marks its treasure (the GM said it gives no XP); an
--      undone line does not (the count never happened).
--   3. xp_shares: the share-out record, one row a character a share-out: the share-out it belongs to (`share_out`,
--      the id the shared lines carry in `shared_in`), the character, the XP given, and its parts as the app worked them
--      out (`parts`: each source's part, each bonus by name, the cap's and the training's loss; docs/04-data-model.md),
--      so that where-from (lu-10) reads them later. The character's own XP stays on actors.classes[].xp. The GM and
--      the character's owner read a record; its log line is theirs.
--   4. The commands' functions, each the GM's alone (refused with 42501 for anyone else), each a repeat-safe request:
--        public.add_party_xp       xp.addToParty, and xp.give into party XP: one line.
--        public.edit_party_xp_line xp.editPartyLine: a line's amount and words, before sharing.
--        public.remove_party_xp_line xp.removePartyLine: a line taken out, before sharing.
--        public.share_out_party_xp xp.shareOut: the lines the GM saw marked shared, one record a character, each
--                                  character's XP raised, in one request.
--        public.give_xp            xp.give to characters: their XP raised at once (lu-29); the reason rides on the
--                                  request's tag (a GM ruling).
--      Players write nothing directly (hard rule 3): the tables' guards refuse a write through the API unless it is an
--      undo putting things back.
--   5. Five rows in public.logged_commands (all Simple, all the GM's), three in public.undoable_makings (the commands
--      that make a line or a record) and the two tables in public.undoable_tables: Undo is the generic one (a made
--      line or record marked undone, a changed line or character put back).
-- What it changes, plainly. Adds two tables with their rules, policies and triggers; seven functions; rows in
-- logged_commands, undoable_makings and undoable_tables. Replaces no function. Drops, renames and deletes no data;
-- changes no existing row.

-- 1. Party XP lines --------------------------------------------------------------------------------------------------

create table public.party_xp_lines (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The bucket: `foes`, `treasure`, `gm` (the core three, lu-5) or a pack's own source id (lu-6).
  source text not null check (source ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$'),
  amount integer not null check (amount between 0 and 10000000),
  -- What fed it, in words: "Bog lurker", "A silver hook", "The keep's door held".
  what text not null check (length(btrim(what)) between 1 and 200),
  -- What it came from: a kind ("fight", "encounter", "inventory_line", …) and that thing's id. Both or neither.
  from_kind text check (from_kind is null or from_kind ~ '^[a-z][a-z_]{0,39}$'),
  from_ref text check (from_ref is null or length(btrim(from_ref)) between 1 and 200),
  -- The share-out it went out in (xp_shares.share_out); empty until shared.
  shared_in uuid,
  removed boolean not null default false,
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint party_xp_lines_from_both check ((from_kind is null) = (from_ref is null))
);
create index party_xp_lines_campaign on public.party_xp_lines (campaign_id, created_at);
-- The treasure mark (lu-3): one standing line a treasure, so it is never counted again.
create unique index party_xp_lines_treasure_once on public.party_xp_lines (campaign_id, from_kind, from_ref)
  where source = 'treasure' and from_kind is not null and not undone;

alter table public.party_xp_lines enable row level security;
grant select, update on public.party_xp_lines to authenticated;
grant select, insert, update, delete on public.party_xp_lines to service_role;

-- Every member reads party XP (lu-1).
create policy "party xp lines: members read" on public.party_xp_lines
  for select to authenticated using (private.is_member(campaign_id));
-- An undo by the GM (the log's undo runs as the person undoing and puts the row back or marks it undone).
create policy "party xp lines: an undo by the GM" on public.party_xp_lines
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- What may change on a line, and how: its amount and words while it waits; taken out once; shared once. Anything may
-- be put back by an undo. Nothing else changes after it is made.
create function private.party_xp_line_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.shared_in := null;
    new.removed := false;
    new.undone := false;
    new.what := btrim(new.what);
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.source is distinct from old.source
    or new.from_kind is distinct from old.from_kind or new.from_ref is distinct from old.from_ref
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting then
    if new.undone <> old.undone then
      raise exception 'That can''t be changed.';
    end if;
    if (new.amount is distinct from old.amount or new.what is distinct from old.what or new.removed <> old.removed
        or new.shared_in is distinct from old.shared_in)
      and (old.shared_in is not null or old.removed or old.undone) then
      raise exception 'That party XP has been shared out or taken out already.';
    end if;
    if old.removed and not new.removed then
      raise exception 'That can''t be changed.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.party_xp_line_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.encounter_answers_by_functions): a direct write through the API is refused
-- unless it is an undo putting things back; the functions below run as the database, so their writes pass.
create function private.party_xp_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.party_xp_lines
  for each row execute function private.check_copy_version();
-- The guard's update half skips a deleted account's link being emptied (20261124160000_account_deletion_keeps_rows.sql).
create trigger party_xp_line_rules before update on public.party_xp_lines for each row
  when (not private.gone_account_cleared('public.party_xp_lines', to_jsonb(old), to_jsonb(new))) execute function private.party_xp_line_rules();
create trigger party_xp_line_rules_on_insert before insert on public.party_xp_lines
  for each row execute function private.party_xp_line_rules();
create trigger party_xp_lines_by_functions before insert or update on public.party_xp_lines
  for each row execute function private.party_xp_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.party_xp_lines
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.party_xp_lines
  for each row execute function private.log_change();
-- The campaign's tick (perf_723): the players' party XP on change.
create constraint trigger tick_campaign after insert or update or delete on public.party_xp_lines
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- A party XP line's log line is every member's, as party XP is (lu-1).
create function private.log_audience_party_xp_lines(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable security definer set search_path = '' as $$
  select 'all'::text, null::uuid;
$$;
revoke execute on function private.log_audience_party_xp_lines(jsonb, jsonb) from public, anon, authenticated;

-- 2. The share-out record ----------------------------------------------------------------------------------------------

create table public.xp_shares (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- One share-out: every record it wrote carries the same id, and so does every line it shared (shared_in).
  share_out uuid not null,
  actor_id uuid not null references public.actors (id) on delete cascade,
  -- The XP given: the sum of what went to each of the character's classes.
  given integer not null check (given between 0 and 100000000),
  -- Its parts as the app worked them out (docs/04-data-model.md, "XP share"): each source's part, each bonus by name,
  -- the cap's loss, the training's loss.
  parts jsonb not null default '{}'::jsonb check (jsonb_typeof(parts) = 'object' and length(parts::text) <= 8000),
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index xp_shares_campaign on public.xp_shares (campaign_id, created_at);
create index xp_shares_actor on public.xp_shares (actor_id, created_at);
create unique index xp_shares_one_a_character on public.xp_shares (share_out, actor_id);

alter table public.xp_shares enable row level security;
grant select, update on public.xp_shares to authenticated;
grant select, insert, update, delete on public.xp_shares to service_role;

-- The GM reads every record; a member reads the records of the characters they own (lu-10).
create function private.owns_actor_of(campaign uuid, actor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_member(campaign) and exists (
    select 1 from public.actors a
    where a.id = actor and a.campaign_id = campaign and a.owner_type = 'user'
      and a.owner_user_id = (select auth.uid())
  );
$$;
revoke execute on function private.owns_actor_of(uuid, uuid) from public, anon;
grant execute on function private.owns_actor_of(uuid, uuid) to authenticated, service_role;

create policy "xp shares: the GM and the character's owner read" on public.xp_shares
  for select to authenticated using (private.is_gm(campaign_id) or private.owns_actor_of(campaign_id, actor_id));
create policy "xp shares: an undo by the GM" on public.xp_shares
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- Written only by share_out_party_xp (and marked undone by an undo): nothing changes after it is made but that mark.
create function private.xp_share_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.share_out is distinct from old.share_out
    or new.actor_id is distinct from old.actor_id or new.given is distinct from old.given
    or new.parts is distinct from old.parts or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and new.undone <> old.undone then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.xp_share_rules() from public, anon, authenticated;

create trigger check_copy_version before insert or update on public.xp_shares
  for each row execute function private.check_copy_version();
create trigger xp_share_rules before update on public.xp_shares for each row
  when (not private.gone_account_cleared('public.xp_shares', to_jsonb(old), to_jsonb(new))) execute function private.xp_share_rules();
create trigger xp_share_rules_on_insert before insert on public.xp_shares
  for each row execute function private.xp_share_rules();
create trigger xp_shares_by_functions before insert or update on public.xp_shares
  for each row execute function private.party_xp_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.xp_shares
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.xp_shares
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.xp_shares
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- A record's log line is its character's owner's (and the GM's); a character no person owns, the GM's alone.
create function private.log_audience_xp_shares(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  this_row jsonb := coalesce(new_row, old_row);
  carrier_owner_type text;
  carrier_owner uuid;
begin
  who_sees := 'gm';
  owner := null;
  select a.owner_type, a.owner_user_id into carrier_owner_type, carrier_owner
  from public.actors a where a.id = (this_row ->> 'actor_id')::uuid;
  if carrier_owner_type = 'user' and carrier_owner is not null then
    who_sees := 'owner';
    owner := carrier_owner;
  end if;
end;
$$;
revoke execute on function private.log_audience_xp_shares(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('party_xp_lines'), ('xp_shares');

-- 3. The commands' functions -------------------------------------------------------------------------------------------

-- A character's XP raised by `gains`, one whole number a class in the order of actors.classes (the app splits a
-- multi-classed character's share). Refused for a character not in play in the campaign. Returns the XP given.
create function private.add_class_xp(campaign uuid, actor uuid, gains jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  found public.actors;
  new_classes jsonb;
  gain jsonb;
  was bigint;
  added integer;
  total integer := 0;
  i integer;
begin
  if gains is null or jsonb_typeof(gains) <> 'array' then
    raise exception 'Each character''s XP is a list of whole numbers, one a class.';
  end if;
  select * into found from public.actors a where a.id = actor and a.campaign_id = campaign for update;
  if found.id is null or found.approval <> 'approved' or found.status <> 'active' then
    raise exception 'That character isn''t in play in this campaign.';
  end if;
  new_classes := case when jsonb_typeof(found.classes) = 'array' then found.classes else '[]'::jsonb end;
  if jsonb_array_length(gains) > jsonb_array_length(new_classes) then
    raise exception 'That''s more XP lines than the character has classes.';
  end if;
  for i in 0 .. jsonb_array_length(gains) - 1 loop
    gain := gains -> i;
    if jsonb_typeof(gain) <> 'number' or (gain #>> '{}') !~ '^[0-9]{1,9}$' then
      raise exception 'XP is a whole number, 0 or more.';
    end if;
    added := (gain #>> '{}')::integer;
    was := case when jsonb_typeof(new_classes -> i -> 'xp') = 'number' then floor((new_classes -> i ->> 'xp')::numeric)::bigint else 0 end;
    if was + added > 100000000 then
      raise exception 'XP goes up to 100,000,000.';
    end if;
    if added > 0 then
      new_classes := jsonb_set(new_classes, array[i::text, 'xp'], to_jsonb(was + added));
    end if;
    total := total + added;
  end loop;
  if total > 100000000 then
    raise exception 'XP goes up to 100,000,000.';
  end if;
  if new_classes is distinct from found.classes then
    update public.actors a set classes = new_classes where a.id = actor;
  end if;
  return total;
end;
$$;
revoke execute on function private.add_class_xp(uuid, uuid, jsonb) from public, anon, authenticated;

-- xp.addToParty (foes at a fight's or an encounter's end, treasure at a settlement, the GM's any source), and xp.give
-- into party XP: one line. A treasure already counted is refused (lu-3). A repeat of the request gives back its line.
create function public.add_party_xp(campaign uuid, source text, amount integer, what text,
  from_kind text default null, from_ref text default null)
returns public.party_xp_lines
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('party_xp_lines');
  found public.party_xp_lines;
begin
  if made is not null then
    select * into found from public.party_xp_lines l where l.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(add_party_xp.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if add_party_xp.amount is null or add_party_xp.amount < 0 or add_party_xp.amount > 10000000 then
    raise exception 'Party XP is a whole number from 0 to 10,000,000.';
  end if;
  if length(btrim(coalesce(add_party_xp.what, ''))) = 0 then
    raise exception 'Say what the XP is for.';
  end if;
  if length(btrim(add_party_xp.what)) > 200 then
    raise exception 'Say what the XP is for in 200 characters or fewer.';
  end if;
  if coalesce(add_party_xp.source, '') !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$' then
    raise exception 'That isn''t a source of XP.';
  end if;
  if (nullif(btrim(coalesce(add_party_xp.from_kind, '')), '') is null) <> (nullif(btrim(coalesce(add_party_xp.from_ref, '')), '') is null)
    or coalesce(nullif(btrim(add_party_xp.from_kind), ''), 'none') !~ '^[a-z][a-z_]{0,39}$'
    or length(btrim(coalesce(add_party_xp.from_ref, ''))) > 200 then
    raise exception 'Say what the XP came from, or leave it out.';
  end if;
  if add_party_xp.source = 'treasure' and nullif(btrim(coalesce(add_party_xp.from_kind, '')), '') is not null and exists (
    select 1 from public.party_xp_lines l
    where l.campaign_id = add_party_xp.campaign and l.source = 'treasure' and l.from_kind = btrim(add_party_xp.from_kind)
      and l.from_ref = btrim(add_party_xp.from_ref) and not l.undone
  ) then
    raise exception 'That treasure has been counted already.';
  end if;
  insert into public.party_xp_lines (campaign_id, source, amount, what, from_kind, from_ref)
  values (add_party_xp.campaign, add_party_xp.source, add_party_xp.amount, add_party_xp.what,
    nullif(btrim(coalesce(add_party_xp.from_kind, '')), ''), nullif(btrim(coalesce(add_party_xp.from_ref, '')), ''))
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.add_party_xp(uuid, text, integer, text, text, text) from public, anon;
grant execute on function public.add_party_xp(uuid, text, integer, text, text, text) to authenticated, service_role;

-- xp.editPartyLine: a line's amount and words, while it waits to be shared. Refused from an old copy (seen_version).
create function public.edit_party_xp_line(line uuid, amount integer, what text, seen_version integer default null)
returns public.party_xp_lines
language plpgsql security definer set search_path = '' as $$
declare
  found public.party_xp_lines;
begin
  select * into found from public.party_xp_lines l where l.id = edit_party_xp_line.line;
  if found.id is null or (select auth.uid()) is null or not private.is_gm(found.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if edit_party_xp_line.amount is null or edit_party_xp_line.amount < 0 or edit_party_xp_line.amount > 10000000 then
    raise exception 'Party XP is a whole number from 0 to 10,000,000.';
  end if;
  if length(btrim(coalesce(edit_party_xp_line.what, ''))) = 0 then
    raise exception 'Say what the XP is for.';
  end if;
  if length(btrim(edit_party_xp_line.what)) > 200 then
    raise exception 'Say what the XP is for in 200 characters or fewer.';
  end if;
  update public.party_xp_lines l
  set amount = edit_party_xp_line.amount, what = btrim(edit_party_xp_line.what),
    version = coalesce(edit_party_xp_line.seen_version, l.version)
  where l.id = edit_party_xp_line.line
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.edit_party_xp_line(uuid, integer, text, integer) from public, anon;
grant execute on function public.edit_party_xp_line(uuid, integer, text, integer) to authenticated, service_role;

-- xp.removePartyLine: a line taken out before sharing. It stays, marked; Undo puts it back.
create function public.remove_party_xp_line(line uuid, seen_version integer default null)
returns public.party_xp_lines
language plpgsql security definer set search_path = '' as $$
declare
  found public.party_xp_lines;
begin
  select * into found from public.party_xp_lines l where l.id = remove_party_xp_line.line;
  if found.id is null or (select auth.uid()) is null or not private.is_gm(found.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  update public.party_xp_lines l
  set removed = true, version = coalesce(remove_party_xp_line.seen_version, l.version)
  where l.id = remove_party_xp_line.line
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.remove_party_xp_line(uuid, integer) from public, anon;
grant execute on function public.remove_party_xp_line(uuid, integer) to authenticated, service_role;

-- xp.shareOut: the lines the GM saw (`lines`, each waiting: not shared, not taken out, not undone) are marked shared in
-- one new share-out; `shares` is one entry a character, {"actor": id, "gains": [whole numbers, one a class], "parts":
-- {…}}, each written as a record and its XP raised. All in one request: any refusal changes nothing. A repeat of the
-- request gives back the records it made.
create function public.share_out_party_xp(campaign uuid, lines uuid[], shares jsonb)
returns setof public.xp_shares
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('xp_shares');
  share_id uuid := gen_random_uuid();
  share jsonb;
  actor uuid;
  given integer;
  waiting integer;
begin
  if made is not null then
    return query select s.* from public.xp_shares s
      where s.share_out = (select m.share_out from public.xp_shares m where m.id = made) and private.is_gm(s.campaign_id)
      order by s.created_at, s.id;
    return;
  end if;
  if (select auth.uid()) is null or not private.is_gm(share_out_party_xp.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if share_out_party_xp.lines is null or cardinality(share_out_party_xp.lines) = 0 then
    raise exception 'There''s no party XP to share out.';
  end if;
  select count(*) into waiting from public.party_xp_lines l
  where l.id = any (share_out_party_xp.lines) and l.campaign_id = share_out_party_xp.campaign
    and l.shared_in is null and not l.removed and not l.undone;
  if waiting <> (select count(distinct x) from unnest(share_out_party_xp.lines) x) then
    raise exception 'That party XP has changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  if share_out_party_xp.shares is null or jsonb_typeof(share_out_party_xp.shares) <> 'array'
    or jsonb_array_length(share_out_party_xp.shares) = 0 then
    raise exception 'Choose who shares the party XP.';
  end if;
  update public.party_xp_lines l set shared_in = share_id
  where l.id = any (share_out_party_xp.lines) and l.campaign_id = share_out_party_xp.campaign;
  for share in select value from jsonb_array_elements(share_out_party_xp.shares) loop
    if jsonb_typeof(share) <> 'object' or coalesce(share ->> 'actor', '') !~ '^[0-9a-fA-F-]{36}$' then
      raise exception 'Each share names a character.';
    end if;
    actor := (share ->> 'actor')::uuid;
    given := private.add_class_xp(share_out_party_xp.campaign, actor, coalesce(share -> 'gains', '[]'::jsonb));
    insert into public.xp_shares (campaign_id, share_out, actor_id, given, parts)
    values (share_out_party_xp.campaign, share_id, actor, given,
      case when jsonb_typeof(share -> 'parts') = 'object' then share -> 'parts' else '{}'::jsonb end);
  end loop;
  return query select s.* from public.xp_shares s where s.share_out = share_id order by s.created_at, s.id;
end;
$$;
revoke execute on function public.share_out_party_xp(uuid, uuid[], jsonb) from public, anon;
grant execute on function public.share_out_party_xp(uuid, uuid[], jsonb) to authenticated, service_role;

-- xp.give to characters (lu-29): `gives` is one entry a character, {"actor": id, "gains": [whole numbers, one a class]},
-- taken at once, with no gate. The reason rides on the request's tag (a GM ruling). Returns the characters raised.
create function public.give_xp(campaign uuid, gives jsonb)
returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  give jsonb;
  actor uuid;
  raised uuid[] := '{}';
  request uuid;
begin
  if (select auth.uid()) is null or not private.is_gm(give_xp.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if give_xp.gives is null or jsonb_typeof(give_xp.gives) <> 'array' or jsonb_array_length(give_xp.gives) = 0 then
    raise exception 'Choose who gets the XP.';
  end if;
  -- A repeat of the request (sent again after its answer was lost) changes nothing: the characters it raised already
  -- carry this request's change (an earlier transaction's lines with its id).
  begin
    request := (private.request_tag() ->> 'requestId')::uuid;
  exception when others then
    request := null;
  end;
  if request is not null and exists (
    select 1 from public.events e
    where e.request_id = request and e.target_table = 'actors'
      and e.actor_user_id is not distinct from (select auth.uid()) and e.created_at < now()
  ) then
    select coalesce(array_agg(distinct e.target_id), '{}') into raised from public.events e
    where e.request_id = request and e.target_table = 'actors';
    return raised;
  end if;
  for give in select value from jsonb_array_elements(give_xp.gives) loop
    if jsonb_typeof(give) <> 'object' or coalesce(give ->> 'actor', '') !~ '^[0-9a-fA-F-]{36}$' then
      raise exception 'Each give names a character.';
    end if;
    actor := (give ->> 'actor')::uuid;
    perform private.add_class_xp(give_xp.campaign, actor, coalesce(give -> 'gains', '[]'::jsonb));
    raised := raised || actor;
  end loop;
  return raised;
end;
$$;
revoke execute on function public.give_xp(uuid, jsonb) from public, anon;
grant execute on function public.give_xp(uuid, jsonb) to authenticated, service_role;

-- 4. Logged commands and Undo ------------------------------------------------------------------------------------------

insert into public.logged_commands (name, level, gm_only) values
  ('xp.addToParty', 'simple', true),
  ('xp.editPartyLine', 'simple', true),
  ('xp.removePartyLine', 'simple', true),
  ('xp.shareOut', 'simple', true),
  ('xp.give', 'simple', true);

insert into public.undoable_makings (name) values ('xp.addToParty'), ('xp.give'), ('xp.shareOut');
