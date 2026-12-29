-- A player's copy of the setting keeps the book's bold, italic and underline marks (#2505; the later step #2367 names;
-- hard rule 5). Data and logic only: no screen.
-- Before: a class, a spell, a chapter of the rules or a step of creation reached a player as plain words with links; its
-- `[[mark:b|words]]` marks (#2365) were read as links that nobody may open.
--   1. private.player_marked_text(text, text[]), new: a text as private.marked_text reads it (each well-formed style mark
--      stays, a broken one is its words), but a link whose target is in the list stays too, also inside a style mark. A
--      style mark in such a link's label is its words: a link holds none (docs/07).
--   2. private.player_marked_data(jsonb, text[]), new: the same through an entry's data. What is under a name, a title, a
--      heading, a lead, a group, an id, a source or a table's column heads and die goes through private.player_link_marks,
--      as before; so does each key.
--   3. private.library_read: the data of an entry that is no unidentified item goes through (2). A name and an
--      unidentified item's face stay plain, as before.
--   4. private.plain_link_text, for a text that a pack wrote wrong. Every read that strips links goes through it.
--      Its last pass runs until no start of a mark is left. It ran once, and where it took a piece out, the words on each
--      side could meet as a whole link with its id ("[[[x:]][npc:id|a man]]"). It takes the whole target of a broken
--      link: the id of "[[npc: id|a man]" or "[[npc:pack: id|a man]" stayed. The last start goes first, and a link's
--      target holds no `[`, as in the app. A style mark (`mark`) reads as its words, never as its letters. A well written link
--      reads as before.
-- The read's name, arguments, fields and rows are unchanged, and so is all that the GM reads. An entry with no style mark
-- reads as before, but for (4). private.player_link_text, private.player_link_marks and private.marked_text do not change.
-- Writes no row; drops, renames and deletes nothing. A device that holds a pack reads the new words when it next reads
-- that pack: after an import of it, or a change of what the players may see.
-- builds on: private.plain_link_text(text) from 20261113200000_players_never_get_link_ids.sql
-- builds on: private.library_read from 20261226021540_fix_2103_link_marks_for_players.sql

-- 1. A text with its style marks and the links a player may open ------------------------------------------------------------

create function private.player_marked_text(body text, open_links text[]) returns text
language plpgsql immutable set search_path = '' as $$
declare
  done text := body;
  kept text[] := '{}';
  label text;
  m text[];
begin
  if done is null or strpos(done, '[[mark:') = 0 then
    return private.player_link_text(done, open_links);
  end if;
  -- The signs that links are set aside with never come from a pack.
  done := regexp_replace(done, '[' || chr(1) || '-' || chr(7) || ']', '', 'g');
  if coalesce(cardinality(open_links), 0) = 0 then
    return private.marked_text(done);
  end if;
  -- Each link that stays is set aside as chr(6) its number chr(7) while private.marked_text reads the rest: that function
  -- leaves no link at all, so no other id can stay. The blanks beside a link's colons go first, as in
  -- private.player_link_text, so a target reads the same here. A style mark's blank stays: such a mark is its words.
  done := regexp_replace(done, '(\[\[(?!mark:)[A-Za-z]+:)[[:space:]]+', '\1', 'g');
  done := regexp_replace(done, '(\[\[[A-Za-z]+:[^][|:[:space:]]*)[[:space:]]*:[[:space:]]*', '\1:', 'g');
  -- A link's label ends at its first `]`, but for the end of a style mark inside it.
  for m in select distinct x from regexp_matches(done, '\[\[(?!mark:)([A-Za-z]+):([^][|":]+)(\|(?:[^]]|\[\[mark:[A-Za-z]*\|[^][|]*\]\])*)?\]\]', 'g') x loop
    label := regexp_replace(coalesce(m[3], ''), '\[\[mark:[A-Za-z]*\|([^][|]*)\]\]', '\1', 'g');
    -- Where a style mark went, not even one `[` may stay: two pieces could meet and make a mark of another entry.
    if strpos(label, case when label = coalesce(m[3], '') then '[[' else '[' end) = 0 and m[1] || ':' || private.stock_trim(m[2]) = any (open_links) then
      kept := kept || ('[[' || m[1] || ':' || m[2] || label || ']]');
      done := replace(done, '[[' || m[1] || ':' || m[2] || coalesce(m[3], '') || ']]', chr(6) || cardinality(kept) || chr(7));
    end if;
  end loop;
  done := private.marked_text(done);
  for n in 1 .. cardinality(kept) loop
    done := replace(done, chr(6) || n || chr(7), kept[n]);
  end loop;
  return done;
end;
$$;
revoke execute on function private.player_marked_text(text, text[]) from public, anon, authenticated;

-- 2. The same through an entry's data ---------------------------------------------------------------------------------------

create function private.player_marked_data(body jsonb, open_links text[]) returns jsonb
language plpgsql immutable set search_path = '' as $$
begin
  if body is null or strpos(body::text, '[[') = 0 then
    return body;
  end if;
  case jsonb_typeof(body)
    when 'string' then
      return to_jsonb(private.player_marked_text(body #>> '{}', open_links));
    when 'array' then
      return (select jsonb_agg(private.player_marked_data(e.value, open_links) order by e.at) from jsonb_array_elements(body) with ordinality e(value, at));
    else
      -- Names, titles, leads and ids are plain words, whatever a pack wrote: the keys of private.plain_link_marks.
      return (select jsonb_object_agg(private.player_link_text(e.key, open_links), case
          when e.key = any (array['id', 'name', 'title', 'h', 'heading', 'lead', 'group', 'source', 'columns', 'die', 'tableRef', 'statBlockId'])
            then private.player_link_marks(e.value, open_links)
          else private.player_marked_data(e.value, open_links) end) from jsonb_each(body) e);
  end case;
end;
$$;
revoke execute on function private.player_marked_data(jsonb, text[]) from public, anon, authenticated;

-- 3. The setting's read -----------------------------------------------------------------------------------------------------

-- As in 20261226021540_fix_2103_link_marks_for_players.sql, but the data of a row with a mark, which keeps its style marks.
create or replace function private.library_read(campaign uuid, packs uuid[], after_id uuid, page_size integer)
returns table (id uuid, pack_id uuid, kind text, pack_entry_id text, name text, data jsonb, removed boolean)
language sql stable security definer set search_path = '' as $$
  with by_entry as materialized (
    -- The kinds whose answer reads the entry's data, so they are asked about entry by entry (keep pack gaps KG-2: a
    -- condition's gmOnly list). A kind whose answer comes to read its data joins this list.
    select b.kind from (values ('patch'), ('condition')) b(kind)
  ), open_items as materialized (
    select o.item
    from private.items_open_in(campaign) o(item)
    where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
  ), kinds as materialized (
    -- The kinds of the packs read, once (materialized: kept apart, so the next step runs once per kind).
    select distinct e.kind
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id
    where cp.campaign_id = campaign and (packs is null or cp.pack_id = any (packs))
  ), facing as materialized (
    -- The kinds a player may read, asked once per kind: for every kind but those of `by_entry`,
    -- private.player_facing_entry's answer depends on the kind alone.
    select k.kind from kinds k
    where k.kind not in (select b.kind from by_entry b) and private.player_facing_entry(k.kind, null)
  ), masking as materialized (
    select private.unidentified_categories(campaign) as categories
    where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
  ), marks as materialized (
    -- For a player: the categories that start unidentified, once for each campaign that holds one of the packs read (this
    -- one first), for the rule changes below. No more lists than there are rule changes on items to ask with; a campaign
    -- left out is asked there.
    select jsonb_object_agg(h.campaign_id, to_jsonb(case when h.campaign_id = campaign then (select m.categories from masking m)
      else private.unidentified_categories(h.campaign_id) end)) as lists
    from (
      select held.campaign_id
      from (
        select distinct cp.campaign_id
        from public.campaign_packs mine
        join public.campaign_packs cp on cp.pack_id = mine.pack_id
        where mine.campaign_id = campaign and (packs is null or mine.pack_id = any (packs))
      ) held
      where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
      order by held.campaign_id <> campaign, held.campaign_id
      limit (
        select count(*)
        from public.campaign_packs mine
        join public.library_entries p on p.pack_id = mine.pack_id and p.kind = 'patch'
        where mine.campaign_id = campaign and (packs is null or mine.pack_id = any (packs))
          and p.data -> 'match' ->> 'kind' = 'item'
      )
    ) h
  ), rows_read as materialized (
    select e.id, e.pack_id, e.kind, e.pack_entry_id, e.name, e.data, e.removed
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id
    where cp.campaign_id = campaign
      and (select private.is_member(campaign))
      and (packs is null or cp.pack_id = any (packs))
      and (after_id is null or e.id > after_id)
      and (
        (select private.is_gm(campaign))
        or (case when e.kind in (select b.kind from by_entry b) then private.player_facing_entry(e.kind, e.data)
              else e.kind in (select f.kind from facing f) end
          and case e.kind
            when 'item' then e.pack_entry_id in (select o.item from open_items o)
            when 'patch' then private.patch_open_in(campaign, e.pack_id, e.data, (select k.lists from marks k))
            else true
          end)
        -- fs-1: a table the pack opens to players, never a rumours table (rm-3).
        or (e.kind = 'table' and (e.data -> 'gmOnly') = 'false'::jsonb and not private.is_rumours_table(e.data))
        -- LR-10 (G-247): a GM reference panel not marked "gmOnly": true.
        or (e.kind = 'gmReferencePanel' and private.panel_open_to_players(e.data))
      )
    order by e.id
    -- null: every row (the rules read); public.campaign_library holds its own page to 1 to 1,000.
    limit page_size
  ), linked as materialized (
    -- The entries with a link mark, through the index library_entries_with_links. Only for a player, as `masking`.
    select e.id
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id
    where cp.campaign_id = campaign
      and (packs is null or cp.pack_id = any (packs))
      and e.data::text ~ '\[\[[A-Za-z]+:'
      and exists (select 1 from masking)
  ), open_links as materialized (
    -- What the rows' marks name that a player may open: asked once for the whole read.
    select private.links_open_to_players(campaign,
      (select array_agg(distinct t.target) from rows_read r cross join lateral unnest(private.link_targets(r.data::text)) t(target)
       where r.id in (select k.id from linked k)),
      (select array_agg(o.item) from open_items o)) as targets
    where exists (select 1 from linked)
  ), faces as materialized (
    -- The unidentified items among the rows, for a player: the whole entry its face is made of, put together once for
    -- each item (`offset 0` keeps the planner from writing it out again at each use).
    select w.id, w.whole,
      -- The category the face shows: its magic word taken off while the item is magic, as private.item_face_data does.
      case when private.is_magic(w.whole, w.category) then private.face_category(w.category) else w.category end as name_category
    from masking m
    cross join lateral (
      select r.id, r.data ->> 'category' as category, r.data || coalesce(s.data, '{}'::jsonb) as whole
      from rows_read r
      left join public.library_entry_secrets s on s.id = r.id
      where r.kind = 'item'
      offset 0
    ) w
    where private.is_masked(w.whole, m.categories)
  ), singulars as materialized (
    -- One read of the category's word per category read, not one per item. Only for a player (`masking` is empty for
    -- the GM and for someone outside the campaign, who get no face).
    -- Each category read and its face (fix 3: a hidden magic item is named by its face's word).
    select c.category, private.category_singular(campaign, c.category) as singular
    from (
      select distinct x.category
      from rows_read r
      cross join lateral (values (r.data ->> 'category'), (private.face_category(r.data ->> 'category'))) x(category)
      where r.kind = 'item'
    ) c
    where exists (select 1 from masking)
  )
  select r.id, r.pack_id, r.kind, r.pack_entry_id,
    -- private.face_name, written out: what the item appears as, else the word of the category its face shows (the face's
    -- of a magic item, fix 3). A player reads a name as plain words (#2103).
    case when f.id is not null then left(private.player_link_text(coalesce(
           nullif(btrim(coalesce(f.whole ->> 'appearsAs', '')), ''), -- btrim-ok: copied unchanged from public.campaign_library (20261213020000); private.stock_trim would change the rows sent.
           (select sg.singular from singulars sg where sg.category is not distinct from f.name_category)), '{}'), 200)
         when strpos(r.name, '[[') > 0 and exists (select 1 from masking) then private.player_link_text(r.name, '{}')
         else r.name end,
    case when f.id is not null then private.player_link_marks(private.item_face_data(f.whole)
           || jsonb_strip_nulls(jsonb_build_object('appearsAs', f.whole -> 'appearsAs', 'noticed', f.whole -> 'noticed')), '{}')
         when r.id in (select k.id from linked k) then private.player_marked_data(r.data, (select l.targets from open_links l))
         else r.data end,
    r.removed
  from rows_read r
  left join faces f on f.id = r.id
  order by r.id;
$$;

-- 4. No start of a mark is left ---------------------------------------------------------------------------------------------

-- As in 20261113200000_players_never_get_link_ids.sql, but the last pass, a target with no `[`, and a style mark's words.
create or replace function private.plain_link_text(body text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  found text[];
  target text;
  label text;
  words text;
  done text := body;
  n integer := 0;
  turns integer := 0;
begin
  if done is null then
    return null;
  end if;
  loop
    -- As linkMarks.ts: `[[`, the kind's letters, `:`, a target with no `[`, `]` or `|`, then an optional `|label` with no `]`.
    found := regexp_match(done, '\[\[([A-Za-z]+):([^][|]+)(\|([^]]*))?\]\]');
    exit when found is null or n >= 200;
    target := found[2];
    label := btrim(coalesce(found[4], ''), E' \t\r\n');
    if found[1] = 'mark' then
      words := coalesce(found[4], '');
    elsif label <> '' then
      words := label;
    else
      if position(':' in target) > 0 then
        target := substr(target, position(':' in target) + 1);
      end if;
      words := btrim(regexp_replace(btrim(target), '[-_]+', ' ', 'g'));
    end if;
    done := replace(done, '[[' || found[1] || ':' || found[2] || coalesce(found[3], '') || ']]', words);
    n := n + 1;
  end loop;
  -- Anything still shaped like the start of a mark goes, with its target (to its `|`, or a pack's name and a word) and the
  -- word after it, up to `]]`. The last start first, so no other start is ever inside the piece. Again until none is left:
  -- what stood round a piece can meet and make another. After 200 the rest of the text goes. The signs 1, 2, 6 and 7 are a
  -- link's that stays (private.player_link_text, private.player_marked_text): a piece ends there.
  while done ~ '\[\[[A-Za-z]+:' loop
    turns := turns + 1;
    if turns > 200 then
      return regexp_replace(done, '\[\[[A-Za-z]+:.*$', '');
    end if;
    done := regexp_replace(done, '^(.*)\[\[[A-Za-z]+:(?:[[:space:]]|\](?!\]))*(?:[^][|\n\u0001\u0002\u0006\u0007]*\||[^][|:[:space:]\u0001\u0002\u0006\u0007]*[[:space:]]*:)?[[:space:]]*[^][:space:]\u0001\u0002\u0006\u0007]*(?:\]\])?', '\1');
  end loop;
  return done;
end;
$$;
-- No revoke here: a signed-in GM's tell runs it (granted in 20261226021541_fix_2157_link_marks_on_lines.sql), and the
-- replace keeps that grant.
