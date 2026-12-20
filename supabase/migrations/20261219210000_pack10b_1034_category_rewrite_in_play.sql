-- Pack 10b follow-up (#1034; Francis's ⚑ 1 answered "Yes, rewrite the stored rows", 2026-12-19; hard rule 5): hidden
-- magic items handed out before 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql still held their true
-- category ("magic-ring") on their row, their copy and their log lines. This puts the face's category there, as that
-- migration does going forward. Francis's ⚑ 2 answered "Keep it": a category that is only "magic" shows no word.
--
-- What it changes, plainly (stored rows only; done quietly: no new log line, no version moved).
--   Each line in play whose "That it's magic" is still hidden (private.hidden_facts, read with its entry's whole data)
--     and that still carries its entry's magic category: its `category` column, and the `category` in its copy where the
--     copy says the true one, become the face's (private.face_category: "magic-ring" → "ring"; "magic" alone → none).
--   Each line thrown away (its row gone) while "magic" was hidden, as its last removal's log line (the whole row) shows.
--   Every log line's snapshot of those lines (before and after): where it says the true category (the `category` key,
--     or the `category` in its copy), it says the face's instead.
--   One bump of the seen stamp of every campaign with such a line, or using an item that starts unidentified in a magic
--     category, so a device's cache fetches the lines and the entry's face again.
-- Left as they are: a line whose "magic" is told (its true category is right), a plain line, a one-off, and a line
-- whose setting rules entry is gone (its true category would be lost for good, as nothing else holds it).
-- A player's read of an entry (public.campaign_library) needs no rewrite: it is the face, made at each read (A4 of
-- 20261219200000). Part C (private.gm_only_event) is a read rule: a hide that stood before 20261219200000 already keeps
-- its line's earlier log lines the GM's, with no stored row to change.
-- Drops, renames or deletes no table, column, row or log line; changes no function, grant or read rule.

-- supabase/tests/pack10b-category-rewrite.test.ts replays the block from the next line to "The rewrite ends".
-- The rewrite (#1034)
do $rewrite$
declare
  touched uuid[];
begin
  -- The lines to rewrite: in play, or thrown away (their last removal's snapshot), with "magic" hidden then, each with
  -- its entry's true category and that category's face.
  create temporary table pack10b_rewrite (id uuid primary key, campaign_id uuid, true_category text, face text);
  insert into pack10b_rewrite (id, campaign_id, true_category, face)
  select l.id, l.campaign_id, t.true_category, private.face_category(t.true_category)
  from public.inventory_lines l
  cross join lateral (
    select w.whole, left(coalesce(w.whole ->> 'category', ''), 60) as true_category
    from (
      select private.entry_whole(e.id) as whole
      from public.library_entries e
      where e.kind = 'item' and e.pack_id = l.source_pack_id and e.pack_entry_id = l.source_entry_id
      limit 1
    ) w
  ) t
  where l.category = t.true_category
    and private.face_category(t.true_category) <> t.true_category
    and 'magic' = any (private.hidden_facts(l.identified, l.revealed_fields, l.item_data, l.charges_hidden, t.true_category, t.whole));
  insert into pack10b_rewrite (id, campaign_id, true_category, face)
  select g.target_id, g.campaign_id, t.true_category, private.face_category(t.true_category)
  from (
    select distinct on (e.target_id) e.target_id, e.campaign_id, e.before
    from public.events e
    where e.target_table = 'inventory_lines' and e.after is null and jsonb_typeof(e.before) = 'object'
      and not exists (select 1 from public.inventory_lines l where l.id = e.target_id)
    order by e.target_id, e.seq desc
  ) g
  cross join lateral (
    select w.whole, left(coalesce(w.whole ->> 'category', ''), 60) as true_category
    from (
      select private.entry_whole(e.id) as whole
      from public.library_entries e
      where e.kind = 'item' and e.pack_id::text = g.before ->> 'source_pack_id' and e.pack_entry_id = g.before ->> 'source_entry_id'
      limit 1
    ) w
  ) t
  where g.before ->> 'category' = t.true_category
    and private.face_category(t.true_category) <> t.true_category
    and 'magic' = any (private.hidden_facts(
      coalesce((g.before ->> 'identified')::boolean, true),
      array(select jsonb_array_elements_text(case when jsonb_typeof(g.before -> 'revealed_fields') = 'array' then g.before -> 'revealed_fields' else '[]'::jsonb end)),
      case when jsonb_typeof(g.before -> 'item_data') = 'object' then g.before -> 'item_data' else '{}'::jsonb end,
      coalesce((g.before ->> 'charges_hidden')::boolean, false),
      t.true_category, t.whole))
  on conflict (id) do nothing;

  alter table public.inventory_lines disable trigger user;
  -- The lines in play: the column, and the copy where it says the true category.
  update public.inventory_lines l set
    category = r.face,
    item_data = case when l.item_data ->> 'category' = r.true_category
                     then l.item_data || jsonb_build_object('category', r.face) else l.item_data end
  from pack10b_rewrite r
  where l.id = r.id and l.category = r.true_category;
  -- Their log lines: each snapshot's category, and its copy's, where it says the true one.
  -- realtime-ok: few rows (only the log lines of hidden magic items in a "magic" category, a handful per campaign at most); a listening device reads the face's category in them, which is what it should hold.
  update public.events e set
    before = case when jsonb_typeof(e.before) <> 'object' then e.before else e.before
      || case when e.before ->> 'category' = r.true_category then jsonb_build_object('category', r.face) else '{}'::jsonb end
      || case when jsonb_typeof(e.before -> 'item_data') = 'object' and e.before #>> '{item_data,category}' = r.true_category
              then jsonb_build_object('item_data', (e.before -> 'item_data') || jsonb_build_object('category', r.face)) else '{}'::jsonb end end,
    after = case when jsonb_typeof(e.after) <> 'object' then e.after else e.after
      || case when e.after ->> 'category' = r.true_category then jsonb_build_object('category', r.face) else '{}'::jsonb end
      || case when jsonb_typeof(e.after -> 'item_data') = 'object' and e.after #>> '{item_data,category}' = r.true_category
              then jsonb_build_object('item_data', (e.after -> 'item_data') || jsonb_build_object('category', r.face)) else '{}'::jsonb end end
  from pack10b_rewrite r
  where e.target_table = 'inventory_lines' and e.target_id = r.id
    and (e.before ->> 'category' = r.true_category or e.before #>> '{item_data,category}' = r.true_category
      or e.after ->> 'category' = r.true_category or e.after #>> '{item_data,category}' = r.true_category);
  set constraints all immediate;
  alter table public.inventory_lines enable trigger user;

  -- Devices that stored the lines, or the face of an item that starts unidentified in a magic category, read them again.
  touched := array(
    select distinct r.campaign_id from pack10b_rewrite r
    union
    select distinct cp.campaign_id
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item'
    where private.face_category(left(coalesce(e.data ->> 'category', ''), 60)) <> left(coalesce(e.data ->> 'category', ''), 60)
      and private.starts_unidentified(cp.campaign_id, private.entry_whole(e.id))
  );
  -- realtime-ok: few campaigns (only those with a hidden magic item in a "magic" category); their devices must fetch the face's category once (#1034, ⚑ 1).
  perform private.bump_seen_revs(touched);
  drop table pack10b_rewrite;
end
$rewrite$;
-- The rewrite ends.
