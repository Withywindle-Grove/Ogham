-- The Magic tab, MM1 (#996; spec docs/specs/magic-tab.md, "MGT2: spell books, stored" and "The migrations"; rulings
-- mgt-10 to mgt-12; hard rules 3, 4 and 5): the database keeps a character's spell books, each with its state, and the
-- spells the character failed to learn.
--   1. public.spell_books, new: one row a book: its character, a name (1 to 80), a state (null, `lost` or `destroyed`),
--      its spell ids in order, and its place among the character's books. At most 8 a character. `undone`: the making
--      taken back by Undo (kept, never removed; nobody reads such a row).
--   2. public.spell_failures, new: one row a spell the character failed to learn: `again_at_level`, the level at which a
--      new try is allowed; null is never. No command writes it yet: the copy (MM5, #2140) does.
--   Who reads both: the GM and the character's player, and their log lines too. Another player reads nothing of them.
--   Nobody writes the tables directly: the functions below do.
--   3. Expand first: actors.spell_book, the old list, stays, and holds each spell of the books once. Two triggers keep
--      the two equal; public.cast_spell and public.confirm_level read and write the old list as before.
--        private.books_follow_list   the old list was written (a level, First spells, a redo, an Undo): a spell that is
--                                    new goes into the first book neither lost nor destroyed, else into the first book;
--                                    with no book, a book "Spell book" is made; a spell that is gone leaves every book.
--                                    The books' lines are filed on their own, under the id of the character's line they
--                                    follow, so the command's own Undo touches the character alone, and this trigger
--                                    then puts each book back as that line found it (a spell that was in two books, or
--                                    in a lost one, goes back there).
--        private.list_follows_books  a book was written with the old list left alone: the list is made again from the
--                                    books, in the order it had.
--   4. The GM's five commands: public.add_spell_book (spellBook.add), name_spell_book (spellBook.rename),
--      mark_spell_book (spellBook.mark: lost, destroyed, or null for found), put_spell_in_book (spellBook.putSpell),
--      take_spell_from_book (spellBook.takeSpell). Each refuses anyone but the GM; a request that arrives twice applies
--      once. Their rows in logged_commands, and spellBook.add in undoable_makings.
--   Lock order (#2183): the character's row first, then its books, in every function and in the trigger on the
--      character. One path is the other way round: the Undo of a change to a book alone, when the list must also change
--      (a spell taken out of its other book since). It locks the book, then the character; Postgres then ends one of two
--      crossing requests with an error, and nothing is half written.
--   5. private.guard_spell_book, replaced: a write the database's own books code makes passes (the copy, MM5, is a
--      player's act; the player's own write of the list stays refused).
--   6. private.scene_part_my_characters and private.player_tab_part_sheets, replaced: each of the reader's own characters
--      also carries its books and its failed spells.
--   7. Each character's old list becomes one book, "Spell book"; an empty list becomes none. Written before the triggers
--      exist, so it writes no log line.
-- Adds two tables, thirteen functions, their triggers, two rows in undoable_tables, one in undoable_makings and five in
-- logged_commands; replaces three functions (same signatures, settings and grants). Drops, renames and deletes nothing.

-- 1. The books ---------------------------------------------------------------------------------------------------------

create table public.spell_books (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  state text check (state in ('lost', 'destroyed')),
  -- The same shape as actors.spell_book, which holds every one of them.
  spells jsonb not null default '[]'::jsonb check (
    jsonb_typeof(spells) = 'array'
    and jsonb_array_length(spells) <= 200
    and pg_column_size(spells) <= 8000
    and not jsonb_path_exists(spells, '$[*] ? (@.type() != "string")')
  ),
  place integer not null check (place > 0),
  undone boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (actor_id, place)
);
create index spell_books_campaign on public.spell_books (campaign_id);
comment on table public.spell_books is 'A character''s spell books (MGT2, #996): the GM and the character''s player read them; no other player. actors.spell_book holds each of their spells once.';

-- 2. The spells the character failed to learn ----------------------------------------------------------------------------

create table public.spell_failures (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  spell text not null check (char_length(spell) between 1 and 80),
  -- The character's level at which a new try is allowed; null: never.
  again_at_level integer check (again_at_level between 1 and 100),
  undone boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index spell_failures_once on public.spell_failures (actor_id, spell) where not undone;
create index spell_failures_actor on public.spell_failures (actor_id);
create index spell_failures_campaign on public.spell_failures (campaign_id);
comment on table public.spell_failures is 'The spells a character failed to learn (MGT2, #996), each with the level at which a new try is allowed (null: never): the GM and the character''s player read them; no other player.';

alter table public.spell_books enable row level security;
alter table public.spell_failures enable row level security;
revoke all on public.spell_books, public.spell_failures from anon, authenticated;
grant select on public.spell_books, public.spell_failures to authenticated;
grant select, insert, update, delete on public.spell_books, public.spell_failures to service_role;

create policy "spell books: the GM and the character's player read" on public.spell_books
  for select to authenticated using (
    not undone and (private.is_gm(campaign_id) or (private.is_member(campaign_id) and private.plays_character(actor_id)))
  );
create policy "spell failures: the GM and the character's player read" on public.spell_failures
  for select to authenticated using (
    not undone and (private.is_gm(campaign_id) or (private.is_member(campaign_id) and private.plays_character(actor_id)))
  );

-- 7 (first, before any trigger). Each old list becomes one book ----------------------------------------------------------

insert into public.spell_books (campaign_id, actor_id, name, place, spells)
select a.campaign_id, a.id, 'Spell book', 1, (
  select jsonb_agg(to_jsonb(once.spell) order by once.n)
  from (select l.spell, min(l.n) as n from jsonb_array_elements_text(a.spell_book) with ordinality as l(spell, n) group by l.spell) once
)
from public.actors a
where a.spell_book <> '[]'::jsonb;

-- The rows' own rules ----------------------------------------------------------------------------------------------------

-- Whose row it is never changes, the character is the campaign's, and a character has at most 8 books.
create function private.spell_book_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.actor_id is distinct from old.actor_id or new.campaign_id is distinct from old.campaign_id) then
    raise exception 'That can''t be changed.';
  end if;
  if not exists (select 1 from public.actors a where a.id = new.actor_id and a.campaign_id = new.campaign_id) then
    raise exception 'That character isn''t in this campaign.';
  end if;
  if tg_table_name = 'spell_books' and not new.undone and (tg_op = 'INSERT' or old.undone) and (
    select count(*) from public.spell_books b where b.actor_id = new.actor_id and b.id <> new.id and not b.undone
  ) >= 8 then
    raise exception 'A character has at most 8 spell books.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.spell_book_rules() from public, anon, authenticated;

-- Their lines: the character's player and the GM (the GM reads every line); a character with no player, or one deleted:
-- the GM alone. Never every member: hidden means hidden.
create function private.log_audience_spell_books(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  select a.owner_user_id into owner
  from public.actors a
  where a.id = (coalesce(new_row, old_row) ->> 'actor_id')::uuid and a.owner_type = 'user';
  who_sees := case when owner is null then 'gm' else 'owner' end;
end;
$$;
revoke execute on function private.log_audience_spell_books(jsonb, jsonb) from public, anon, authenticated;

create function private.log_audience_spell_failures(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable security definer set search_path = '' as $$
  select a.who_sees, a.owner from private.log_audience_spell_books(old_row, new_row) a;
$$;
revoke execute on function private.log_audience_spell_failures(jsonb, jsonb) from public, anon, authenticated;

-- 3. The old list and the books, equal -----------------------------------------------------------------------------------

-- The old list was written: the books follow. Runs after log_change (a trigger's name sets its turn), so the
-- character's line is there to file the books' lines under. Settings of its own, each put back at the end:
--   grimoire.books_settled  the character whose list and books the database is making equal: the other trigger rests;
--   grimoire.book_in_hand   the book a new spell goes into (put_spell_in_book sets it).
create function private.books_follow_list() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting text := coalesce(current_setting('grimoire.reverting', true), '');
  own_request text := coalesce(current_setting('grimoire.request_id', true), '');
  own_type text := coalesce(current_setting('grimoire.event_type', true), '');
  in_hand text := coalesce(current_setting('grimoire.book_in_hand', true), '');
  line uuid;
  change public.events;
  missing jsonb;
  target uuid;
begin
  if coalesce(current_setting('grimoire.books_settled', true), '') = new.id::text then
    return null;
  end if;
  -- The character's row is locked by its write; its books next, in their order.
  perform 1 from public.spell_books b where b.actor_id = new.id order by b.place for update;
  select e.id into line from public.events e
  where e.target_table = 'actors' and e.target_id = new.id and e.created_at >= now()
  order by e.seq desc limit 1;
  perform set_config('grimoire.books_settled', new.id::text, true);
  perform set_config('grimoire.request_id', coalesce(line, gen_random_uuid())::text, true);
  perform set_config('grimoire.event_type', 'spell_books.follow', true);

  -- An Undo of a character's line: each book that line's write changed goes back as it was, where nothing changed it
  -- since. Those lines carry that line's id, and the database's own name (no command's).
  if reverting <> '' then
    for change in
      select e.* from public.events e
      join public.events undone on undone.id = reverting::uuid and undone.target_table = 'actors' and undone.target_id = new.id
      where e.request_id = undone.id and e.target_table = 'spell_books' and e.type like 'spell\_books.%'
        and not exists (select 1 from public.events r where r.reverts_event_id = e.id)
      order by e.seq desc
    loop
      perform set_config('grimoire.reverting', change.id::text, true);
      if change.before is null then
        update public.spell_books b set undone = true
        where b.id = change.target_id and not b.undone and b.state is null
          and b.name = change.after ->> 'name' and b.spells = change.after -> 'spells';
      else
        update public.spell_books b
        set spells = coalesce(change.before -> 'spells', b.spells),
          undone = coalesce((change.before ->> 'undone')::boolean, b.undone)
        where b.id = change.target_id
          and b.spells = coalesce(change.after -> 'spells', b.spells)
          and b.undone = coalesce((change.after ->> 'undone')::boolean, b.undone);
      end if;
    end loop;
    perform set_config('grimoire.reverting', '', true);
  end if;

  -- Gone from the list: gone from every book.
  update public.spell_books b
  set spells = (
    select coalesce(jsonb_agg(to_jsonb(s.spell) order by s.n), '[]'::jsonb)
    from jsonb_array_elements_text(b.spells) with ordinality as s(spell, n)
    where new.spell_book ? s.spell
  )
  where b.actor_id = new.id and not b.undone and not b.spells <@ new.spell_book;

  -- New on the list: into the book in hand, else the first book neither lost nor destroyed, else the first book.
  select jsonb_agg(to_jsonb(l.spell) order by l.n) into missing
  from (select x.spell, min(x.n) as n from jsonb_array_elements_text(new.spell_book) with ordinality as x(spell, n) group by x.spell) l
  where not exists (select 1 from public.spell_books b where b.actor_id = new.id and not b.undone and b.spells ? l.spell);
  if missing is not null then
    select b.id into target from public.spell_books b
    where b.actor_id = new.id and not b.undone
    order by b.id::text = in_hand desc, b.state is not null, b.place
    limit 1;
    if target is null then
      insert into public.spell_books (campaign_id, actor_id, name, place, spells)
      select new.campaign_id, new.id, 'Spell book', coalesce(max(b.place), 0) + 1, missing
      from public.spell_books b where b.actor_id = new.id;
    else
      update public.spell_books b set spells = b.spells || missing where b.id = target;
    end if;
  end if;

  perform set_config('grimoire.reverting', reverting, true);
  perform set_config('grimoire.event_type', own_type, true);
  perform set_config('grimoire.request_id', own_request, true);
  perform set_config('grimoire.books_settled', '', true);
  return null;
end;
$$;
revoke execute on function private.books_follow_list() from public, anon, authenticated;

-- A book was written and the old list was not: the list is each spell of the books once, those it had in the order it
-- had them, then the others by book.
create function private.list_follows_books() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  listed jsonb;
  wanted jsonb;
begin
  if coalesce(current_setting('grimoire.books_settled', true), '') = new.actor_id::text then
    return null;
  end if;
  select a.spell_book into listed from public.actors a where a.id = new.actor_id;
  select coalesce(jsonb_agg(to_jsonb(held.spell) order by was.n nulls last, held.place, held.n), '[]'::jsonb) into wanted
  from (
    select distinct on (s.spell) s.spell, b.place, s.n
    from public.spell_books b, jsonb_array_elements_text(b.spells) with ordinality as s(spell, n)
    where b.actor_id = new.actor_id and not b.undone
    order by s.spell, b.place, s.n
  ) held
  left join (
    select l.spell, min(l.n) as n from jsonb_array_elements_text(listed) with ordinality as l(spell, n) group by l.spell
  ) was on was.spell = held.spell;
  if not (wanted <@ listed and listed <@ wanted) then
    perform set_config('grimoire.books_settled', new.actor_id::text, true);
    update public.actors a set spell_book = wanted where a.id = new.actor_id;
    perform set_config('grimoire.books_settled', '', true);
  end if;
  return null;
end;
$$;
revoke execute on function private.list_follows_books() from public, anon, authenticated;

create trigger spell_books_follow after update of spell_book on public.actors
  for each row when (new.spell_book is distinct from old.spell_book) execute function private.books_follow_list();
create trigger spell_books_follow_new after insert on public.actors
  for each row when (new.spell_book <> '[]'::jsonb) execute function private.books_follow_list();

create trigger spell_book_rules before insert or update on public.spell_books
  for each row execute function private.spell_book_rules();
create trigger refuse_when_retired before insert or update or delete on public.spell_books
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update or delete on public.spell_books
  for each row execute function private.log_change();
create trigger spell_list_follows after insert or update of spells, undone on public.spell_books
  for each row execute function private.list_follows_books();
create constraint trigger tick_campaign after insert or update or delete on public.spell_books
  deferrable initially deferred for each row execute function private.tick_campaign_row();

create trigger spell_book_rules before insert or update on public.spell_failures
  for each row execute function private.spell_book_rules();
create trigger refuse_when_retired before insert or update or delete on public.spell_failures
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update or delete on public.spell_failures
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.spell_failures
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('spell_books'), ('spell_failures');

-- 4. The GM's commands ---------------------------------------------------------------------------------------------------

-- The character, locked, for the GM of its campaign alone: never a draft (its player's alone) or an archived one.
create function private.hold_spell_books_of(actor uuid) returns public.actors
language plpgsql volatile security definer set search_path = '' as $$
declare
  hero public.actors;
begin
  select a.* into hero from public.actors a
  where a.id = hold_spell_books_of.actor and a.approval <> 'draft' and a.status <> 'archived' and private.is_gm(a.campaign_id)
  for update;
  if hero.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return hero;
end;
$$;
revoke execute on function private.hold_spell_books_of(uuid) from public, anon, authenticated;

-- One book, its character locked before it.
create function private.hold_spell_book(book uuid) returns public.spell_books
language plpgsql volatile security definer set search_path = '' as $$
declare
  held public.spell_books;
begin
  perform private.hold_spell_books_of((select b.actor_id from public.spell_books b where b.id = hold_spell_book.book));
  select b.* into held from public.spell_books b where b.id = hold_spell_book.book and not b.undone for update;
  if held.id is null then
    raise exception 'That spell book isn''t there any more.';
  end if;
  return held;
end;
$$;
revoke execute on function private.hold_spell_book(uuid) from public, anon, authenticated;

-- A book's name as kept: trimmed, 1 to 80 characters.
create function private.spell_book_name(name text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  said text := private.stock_trim(spell_book_name.name);
begin
  if char_length(said) not between 1 and 80 then
    raise exception 'A spell book''s name is 1 to 80 characters.';
  end if;
  return said;
end;
$$;
revoke execute on function private.spell_book_name(text) from public, anon, authenticated;

-- spellBook.add: an empty book, after the character's others.
create function public.add_spell_book(actor uuid, name text) returns public.spell_books
language plpgsql security definer set search_path = '' as $$
declare
  hero public.actors := private.hold_spell_books_of(add_spell_book.actor);
  made uuid := private.made_by_request('spell_books');
  book public.spell_books;
begin
  if made is not null then
    select b.* into book from public.spell_books b where b.id = made and b.actor_id = hero.id;
    return book;
  end if;
  insert into public.spell_books (campaign_id, actor_id, name, place)
  select hero.campaign_id, hero.id, private.spell_book_name(add_spell_book.name), coalesce(max(b.place), 0) + 1
  from public.spell_books b where b.actor_id = hero.id
  returning * into book;
  return book;
end;
$$;

-- spellBook.rename.
create function public.name_spell_book(book uuid, name text) returns public.spell_books
language plpgsql security definer set search_path = '' as $$
declare
  held public.spell_books := private.hold_spell_book(name_spell_book.book);
begin
  if not private.repeated_request('spell_books', held.id) then
    update public.spell_books b set name = private.spell_book_name(name_spell_book.name) where b.id = held.id returning b.* into held;
  end if;
  return held;
end;
$$;

-- spellBook.mark: lost, destroyed, or null (found: the book is there again).
create function public.mark_spell_book(book uuid, state text default null) returns public.spell_books
language plpgsql security definer set search_path = '' as $$
declare
  held public.spell_books := private.hold_spell_book(mark_spell_book.book);
begin
  if mark_spell_book.state not in ('lost', 'destroyed') then
    raise exception 'A spell book is lost, destroyed or found.';
  end if;
  if not private.repeated_request('spell_books', held.id) then
    update public.spell_books b set state = mark_spell_book.state where b.id = held.id returning b.* into held;
  end if;
  return held;
end;
$$;

-- spellBook.putSpell: a spell into one book. New to the character: it goes on the old list, and the book in hand
-- follows; in another book already: into this one too, and the list stays.
create function public.put_spell_in_book(book uuid, spell text) returns public.spell_books
language plpgsql security definer set search_path = '' as $$
declare
  held public.spell_books := private.hold_spell_book(put_spell_in_book.book);
  id_said text := private.stock_trim(put_spell_in_book.spell);
  listed jsonb;
begin
  if char_length(id_said) not between 1 and 80 then
    raise exception 'Which spell?';
  end if;
  if held.spells ? id_said or private.repeated_request('spell_books', held.id) or private.repeated_request('actors', held.actor_id) then
    return held;
  end if;
  select a.spell_book into listed from public.actors a where a.id = held.actor_id;
  if listed ? id_said then
    update public.spell_books b set spells = b.spells || to_jsonb(id_said) where b.id = held.id;
  else
    if jsonb_array_length(listed) >= 200 then
      raise exception 'A character''s spell books hold at most 200 different spells.';
    end if;
    perform set_config('grimoire.book_in_hand', held.id::text, true);
    update public.actors a set spell_book = a.spell_book || to_jsonb(id_said) where a.id = held.actor_id;
    perform set_config('grimoire.book_in_hand', '', true);
  end if;
  select b.* into held from public.spell_books b where b.id = held.id;
  return held;
end;
$$;

-- spellBook.takeSpell: a spell out of one book. In another book too: it stays on the old list; else it leaves the list,
-- and the book follows.
create function public.take_spell_from_book(book uuid, spell text) returns public.spell_books
language plpgsql security definer set search_path = '' as $$
declare
  held public.spell_books := private.hold_spell_book(take_spell_from_book.book);
begin
  if take_spell_from_book.spell is null then
    raise exception 'Which spell?';
  end if;
  if not held.spells ? take_spell_from_book.spell or private.repeated_request('spell_books', held.id)
    or private.repeated_request('actors', held.actor_id) then
    return held;
  end if;
  if exists (
    select 1 from public.spell_books b
    where b.actor_id = held.actor_id and b.id <> held.id and not b.undone and b.spells ? take_spell_from_book.spell
  ) then
    update public.spell_books b set spells = b.spells - take_spell_from_book.spell where b.id = held.id;
  else
    update public.actors a set spell_book = a.spell_book - take_spell_from_book.spell where a.id = held.actor_id;
  end if;
  select b.* into held from public.spell_books b where b.id = held.id;
  return held;
end;
$$;

revoke execute on function public.add_spell_book(uuid, text) from public, anon;
revoke execute on function public.name_spell_book(uuid, text) from public, anon;
revoke execute on function public.mark_spell_book(uuid, text) from public, anon;
revoke execute on function public.put_spell_in_book(uuid, text) from public, anon;
revoke execute on function public.take_spell_from_book(uuid, text) from public, anon;
grant execute on function public.add_spell_book(uuid, text) to authenticated, service_role;
grant execute on function public.name_spell_book(uuid, text) to authenticated, service_role;
grant execute on function public.mark_spell_book(uuid, text) to authenticated, service_role;
grant execute on function public.put_spell_in_book(uuid, text) to authenticated, service_role;
grant execute on function public.take_spell_from_book(uuid, text) to authenticated, service_role;

insert into public.logged_commands (name, level, gm_only) values
  ('spellBook.add', 'simple', true),
  ('spellBook.rename', 'simple', true),
  ('spellBook.mark', 'simple', true),
  ('spellBook.putSpell', 'simple', true),
  ('spellBook.takeSpell', 'simple', true);
insert into public.undoable_makings (name) values ('spellBook.add');

-- 5. The guard of the old list -------------------------------------------------------------------------------------------

-- builds on: private.guard_spell_book from 20261212020000_lu7b_834_spell_book_guard.sql
-- As there, word for word, with one more way through: the database's own books code is writing this character's list.
create or replace function private.guard_spell_book() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.spell_book is not distinct from old.spell_book then
    return new;
  end if;
  if exists (
    select 1 from jsonb_array_elements_text(new.spell_book) as spell
    where length(spell) not between 1 and 80
  ) or (
    select count(*) from jsonb_array_elements_text(new.spell_book)
  ) <> (
    select count(distinct spell) from jsonb_array_elements_text(new.spell_book) as spell
  ) then
    raise exception 'Each spell goes in the book once.' using errcode = '23514';
  end if;
  if (select auth.uid()) is null
    or private.is_gm(old.campaign_id)
    or old.approval <> 'approved'
    or (jsonb_typeof(old.creation -> 'toFinish') = 'array' and old.creation -> 'toFinish' ? 'spells')
    or private.level_confirm_through(old.id)
    or coalesce(current_setting('grimoire.books_settled', true), '') = old.id::text
    or exists (
      select 1 from public.spell_books b
      where b.actor_id = old.id and b.id::text = coalesce(current_setting('grimoire.book_in_hand', true), '')
    ) then
    return new;
  end if;
  raise exception 'Only the GM can change the spell book once the character is approved.' using errcode = '42501';
end;
$$;

-- 6. The two reads of a player's own characters --------------------------------------------------------------------------

-- A character's books and failed spells, under the reader's own rights, as the app's direct read asks for them.
create function private.spell_books_part(actor uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id, 'name', b.name, 'state', b.state, 'spells', b.spells, 'place', b.place
  ) order by b.place), '[]'::jsonb)
  from public.spell_books b where b.actor_id = spell_books_part.actor and not b.undone;
$$;
create function private.spell_failures_part(actor uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('spell', f.spell, 'again_at_level', f.again_at_level) order by f.spell), '[]'::jsonb)
  from public.spell_failures f where f.actor_id = spell_failures_part.actor and not f.undone;
$$;
revoke execute on function private.spell_books_part(uuid) from public, anon;
revoke execute on function private.spell_failures_part(uuid) from public, anon;
grant execute on function private.spell_books_part(uuid) to authenticated, service_role;
grant execute on function private.spell_failures_part(uuid) to authenticated, service_role;

-- builds on: private.scene_part_my_characters from 20261207140000_perf_738_host_parts.sql
-- As there, with the books and the failed spells.
create or replace function private.scene_part_my_characters(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'campaign_id', a.campaign_id, 'owner_type', a.owner_type, 'owner_user_id', a.owner_user_id,
    'approval', a.approval, 'status', a.status, 'name', a.name, 'level', a.level, 'hp_current', a.hp_current,
    'hp_max', a.hp_max, 'backstory', a.backstory, 'review_note', a.review_note, 'review_sections', a.review_sections,
    'fields', a.fields, 'portrait_asset_id', a.portrait_asset_id, 'company_id', a.company_id, 'created_at', a.created_at,
    'classes', a.classes, 'race_ref', a.race_ref, 'creation', a.creation, 'edited_fields', a.edited_fields,
    'spell_book', a.spell_book, 'weapon_skills', a.weapon_skills, 'expertise', a.expertise, 'bonus_hp', a.bonus_hp,
    'bonus_hp_source', a.bonus_hp_source, 'bonus_hp_until_rest', a.bonus_hp_until_rest, 'bonus_hp_ends_at', a.bonus_hp_ends_at,
    'spell_books', private.spell_books_part(a.id), 'spell_failures', private.spell_failures_part(a.id)
  ) order by a.created_at), '[]'::jsonb)
  from public.actors a
  where a.campaign_id = campaign and a.kind = 'pc' and a.owner_user_id = (select auth.uid());
$$;

-- builds on: private.player_tab_part_sheets from 20261207120000_perf_728_player_tab_parts.sql
-- As there, with the books and the failed spells.
create or replace function private.player_tab_part_sheets(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'campaign_id', a.campaign_id, 'owner_type', a.owner_type, 'owner_user_id', a.owner_user_id,
    'approval', a.approval, 'status', a.status, 'name', a.name, 'level', a.level, 'hp_current', a.hp_current,
    'hp_max', a.hp_max, 'backstory', a.backstory, 'notes', a.notes, 'fields', a.fields,
    'portrait_asset_id', a.portrait_asset_id, 'company_id', a.company_id, 'classes', a.classes, 'race_ref', a.race_ref,
    'creation', a.creation, 'weapon_skills', a.weapon_skills, 'expertise', a.expertise, 'spell_book', a.spell_book,
    'edited_fields', a.edited_fields, 'bonus_hp', a.bonus_hp, 'bonus_hp_source', a.bonus_hp_source,
    'bonus_hp_until_rest', a.bonus_hp_until_rest, 'bonus_hp_ends_at', a.bonus_hp_ends_at,
    'spell_books', private.spell_books_part(a.id), 'spell_failures', private.spell_failures_part(a.id)
  ) order by a.name), '[]'::jsonb)
  from public.actors a
  where a.campaign_id = campaign and a.kind = 'pc' and a.owner_user_id = (select auth.uid());
$$;
