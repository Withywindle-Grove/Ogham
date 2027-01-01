-- A caster's first spell book keeps its title (#2649, point 2; docs/07-content-packs.md, tables, `spells`).
-- A setting may have the player roll for a whole book: each row of the class's first spells table lists the spells of one
-- book and gives its title. The character then got a book with the name "Spell book".
--   1. private.first_book_title, new: the title of the book whose every spell the character has, from a first spells table
--      of its class. Only a class that casts from a book, only a table that players may read ("gmOnly": false, no rumours),
--      and only a row with two spells or more: a row with one spell gives a spell, not a book. None when no row fits, when two
--      different titles do, or when the title is not 1 to 80 characters. The words come from the pack, never from a player.
--   2. private.books_follow_list, replaced (same signature, settings and grants): the first book it makes takes that title,
--      else "Spell book" as before. Before the approval the first book follows a new roll, unless the GM named it since.
-- A book that exists keeps its name: this file changes no row, and an approved character's book is never renamed.
-- What it changes, plainly. Adds one private function, replaces one. Drops, renames and deletes nothing.
--
-- The way back: run private.books_follow_list again as it is in 20261228000010 (as "create or replace"), then
--   drop function private.first_book_title(public.actors);
-- A book made in between keeps its title.

create function private.first_book_title(hero public.actors) returns text
language sql stable security definer set search_path = '' as $$
  select case when count(distinct said.title) = 1 then min(said.title) end
  from (
    select private.stock_trim(private.plain_link_text(r.entry ->> 'result')) as title
    from jsonb_array_elements(case when jsonb_typeof(hero.classes) = 'array' then hero.classes else '[]'::jsonb end) held
    cross join lateral private.entries_named(hero.campaign_id, 'class', held ->> 'classRef') c
    cross join lateral (select c.data #> '{spellcasting,firstSpells,rollTable}' as ids) roll
    cross join lateral jsonb_array_elements_text(
      case jsonb_typeof(roll.ids) when 'array' then roll.ids when 'string' then jsonb_build_array(roll.ids) else '[]'::jsonb end) rolled(id)
    cross join lateral private.entries_named(hero.campaign_id, 'table', private.stock_trim(rolled.id)) t
    cross join lateral jsonb_array_elements(case when jsonb_typeof(t.data -> 'rows') = 'array' then t.data -> 'rows' else '[]'::jsonb end) r(entry)
    where c.data #>> '{spellcasting,type}' = 'book'
      and t.data -> 'gmOnly' = 'false'::jsonb
      and not private.is_rumours_table(t.data)
      and jsonb_typeof(r.entry -> 'result') = 'string'
      and case when jsonb_typeof(r.entry -> 'spells') = 'array' then jsonb_array_length(r.entry -> 'spells') else 0 end >= 2
      and hero.spell_book @> (r.entry -> 'spells')
  ) said
  where char_length(said.title) between 1 and 80;
$$;
revoke execute on function private.first_book_title(public.actors) from public, anon, authenticated;

-- builds on: private.books_follow_list from 20261228000010_mgt2_996_spell_books.sql
-- The old list was written: the books follow. Runs after log_change (a trigger's name sets its turn), so the
-- character's line is there to file the books' lines under. Settings of its own, each put back at the end:
--   grimoire.books_settled  the character whose list and books the database is making equal: the other trigger rests;
--   grimoire.book_in_hand   the book a new spell goes into (put_spell_in_book sets it).
create or replace function private.books_follow_list() returns trigger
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
  was_named text;
  now_named text;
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
          undone = coalesce((change.before ->> 'undone')::boolean, b.undone),
          name = coalesce(change.before ->> 'name', b.name)
        where b.id = change.target_id
          and b.spells = coalesce(change.after -> 'spells', b.spells)
          and b.undone = coalesce((change.after ->> 'undone')::boolean, b.undone)
          and b.name = coalesce(change.after ->> 'name', b.name);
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
      select new.campaign_id, new.id, coalesce(private.first_book_title(new), 'Spell book'), coalesce(max(b.place), 0) + 1, missing
      from public.spell_books b where b.actor_id = new.id;
    else
      update public.spell_books b set spells = b.spells || missing where b.id = target;
    end if;
  end if;

  -- Another book rolled before the approval: the first book takes its title, unless the GM named it since
  -- ("Spell book" too: a draft's book from before this file).
  if tg_op = 'UPDATE' and reverting = '' and new.approval <> 'approved' then
    was_named := coalesce(private.first_book_title(old), 'Spell book');
    now_named := coalesce(private.first_book_title(new), 'Spell book');
    if now_named <> was_named then
      update public.spell_books b set name = now_named
      where b.name in (was_named, 'Spell book')
        and b.id = (select f.id from public.spell_books f where f.actor_id = new.id and not f.undone order by f.place limit 1);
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
