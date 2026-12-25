-- #2155: the title of a table in a check's record.
--
-- The GM's device records a check with no name of its own under its table's name, and a rolled row after the names of the
-- tables it went through ("Abbey › Mortal: Pilgrims"). The record now holds each table's title as players read it
-- (docs/07 §2, `playerView.name` on a table of a pack): the printed one, unless the pack holds one for players. Where
-- that one can't be used, the check is "Encounter check", and the row's words stand without that title.
--
-- One new trigger function on public.check_results. Replaces no function, drops nothing, and changes no stored row: a
-- record made before keeps its words.

create function private.check_players_titles() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  part text;
  rest text;
  said text;
  titles text[];
  changed boolean;
  one record;
begin
  -- An Undo puts back the words the record had.
  if nullif(current_setting('grimoire.reverting', true), '') is not null then
    return new;
  end if;
  foreach part in array case when tg_op = 'INSERT' then array['name', 'row_text'] else array['row_text'] end loop
    -- The name is read as one table's title with no words after it.
    rest := case when part = 'name' then private.stock_trim(new.name) || ': ' else new.row_text end;
    titles := '{}';
    changed := false;
    -- One table after another, until the ": " before the row's own words. The longest printed title first, so one that
    -- begins another's doesn't take its place; of two tables with one printed title, the one with a title for players.
    loop
      select t.printed, m.mark, t.title into one
      from (
        select n.printed, cp.priority, e.id,
          -- A `playerView` that isn't an object, or that holds only the key of a table in a text, can't be used (#2092).
          case when jsonb_typeof(v.view) <> 'null' and (jsonb_typeof(v.view) <> 'object' or (v.view ? 'title' and not v.view ? 'name')) then ''
            else private.players_alias(e) end as title
        from public.campaign_packs cp
        join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'table'
        left join public.library_entry_secrets x on x.id = e.id
        cross join lateral (select e.data -> 'playerView' as view) v
        cross join lateral (values (e.name), (private.stock_trim(e.name)), (private.book_words(to_jsonb(e.name))), (private.stock_trim(x.data ->> 'name'))) n(printed)
        where cp.campaign_id = new.campaign_id and n.printed <> '' and starts_with(rest, n.printed)
      ) t
      cross join (values (' › '), (': ')) m(mark)
      where case when part = 'name' then rest = t.printed || ': ' and m.mark = ': ' else starts_with(rest, t.printed || m.mark) end
      order by length(t.printed) desc, (t.title is null), t.priority desc, t.id
      limit 1;
      exit when not found;
      if one.title is distinct from '' then
        titles := titles || coalesce(one.title, one.printed);
      end if;
      changed := changed or one.title is not null;
      rest := substr(rest, length(one.printed || one.mark) + 1);
      exit when one.mark = ': ';
    end loop;
    if changed then
      said := array_to_string(titles, ' › ');
      if part = 'name' then
        new.name := coalesce(nullif(said, ''), 'Encounter check');
      else
        new.row_text := nullif(left(case when said = '' then rest else said || ': ' || rest end, 1000), '');
      end if;
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function private.check_players_titles() from public, anon, authenticated;
create trigger check_titles_for_players before insert or update of row_text on public.check_results
  for each row execute function private.check_players_titles();
