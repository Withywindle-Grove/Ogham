-- #1594 (hard rule 5; Francis, 22 Dec 2026, "Yes, clean it with the fix"): the text that two fixed leaks left stored. #1588
-- stopped the true name of an activity's find, #1591 the GM's send-back note; what was written before them stayed readable.
--
-- What it changes, plainly. It runs once and rewrites stored text; every value it changes is first kept, as it was, in
-- private.cleaned_text, which no role of the app may read.
--   1. An activity's find whose pack line started unidentified: the run's name, and the name in the run's log lines,
--      become the name the line was given when it was made (its first log line).
--   2. An approved character's send-back note that does not start with "Allowed: " is emptied, and so are the parts
--      ticked with it. The same in each character log line that is for everyone.
-- It prints how many rows of each kind it changed. A second run changes nothing. It moves no version and no time, writes
-- no log line and reaches a retired campaign, whose players still read it. It deletes no row, and drops and renames nothing.
-- No read rule and no grant of the app's changes.
--
-- To put back what each row held (a row that has changed since stays as it is), as the database's owner:
--   do $back$ begin
--     alter table public.activity_runs disable trigger user;
--     alter table public.actors disable trigger user;
--     alter table public.events disable trigger user;
--     update public.activity_runs r set yield_name = k.was ->> 'yield_name' from private.cleaned_text k
--       where k.row_table = 'activity_runs' and k.row_id = r.id and to_jsonb(r) @> k.became;
--     update public.actors a set review_note = coalesce(k.was ->> 'review_note', a.review_note),
--         review_sections = case when k.was ? 'review_sections' then array(select jsonb_array_elements_text(k.was -> 'review_sections')) else a.review_sections end
--       from private.cleaned_text k where k.row_table = 'actors' and k.row_id = a.id and to_jsonb(a) @> k.became
--         and (not k.became ? 'review_sections' or a.review_sections = '{}');
--     update public.events e set before = e.before || k.was from private.cleaned_text k
--       where k.row_table = 'events' and k.side = 'before' and k.row_id = e.id and e.before @> k.became;
--     update public.events e set after = e.after || k.was from private.cleaned_text k
--       where k.row_table = 'events' and k.side = 'after' and k.row_id = e.id and e.after @> k.became;
--     set constraints all immediate;
--     alter table public.events enable trigger user;
--     alter table public.actors enable trigger user;
--     alter table public.activity_runs enable trigger user;
--   end $back$;

create table private.cleaned_text (
  row_table text not null check (row_table in ('activity_runs', 'actors', 'events')),
  row_id uuid not null,
  side text not null check (side in ('row', 'before', 'after')),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The changed values alone, by their column.
  was jsonb not null,
  became jsonb not null,
  created_at timestamptz not null default now(),
  primary key (row_id, side)
);
create index cleaned_text_campaign on private.cleaned_text (campaign_id);
alter table private.cleaned_text enable row level security;
revoke all on private.cleaned_text from public, anon, authenticated;
grant select, insert, update, delete on private.cleaned_text to service_role;

do $clean$
declare
  finds integer;
  find_lines integer;
  characters integer;
  character_lines integer;
begin
  alter table public.activity_runs disable trigger user;
  alter table public.actors disable trigger user;
  alter table public.events disable trigger user;

  -- 1. The finds. The log first: both read the shown name from the pack line's first log line.
  with shown as materialized (
    select r.id, made.name
    from public.activity_runs r
    cross join lateral (
      select e.after ->> 'name' as name, e.after ->> 'identified' as identified
      from public.events e
      where e.campaign_id = r.campaign_id and e.target_table = 'inventory_lines' and e.target_id = r.yield_line_id and e.before is null
      order by e.seq limit 1
    ) made
    where made.identified = 'false' and made.name <> ''
  ), sides as materialized (
    select e.id, e.campaign_id, v.side, v.data ->> 'yield_name' as was, s.name as became
    from shown s
    join public.events e on e.target_table = 'activity_runs' and e.target_id = s.id
    cross join lateral (values ('before', e.before), ('after', e.after)) v(side, data)
    where v.data ->> 'yield_name' <> s.name
  ), kept as (
    insert into private.cleaned_text (row_table, row_id, side, campaign_id, was, became)
    select 'events', s.id, s.side, s.campaign_id, jsonb_build_object('yield_name', s.was), jsonb_build_object('yield_name', s.became) from sides s
    on conflict (row_id, side) do update set was = excluded.was || cleaned_text.was, became = cleaned_text.became || excluded.became
  )
  -- realtime-ok: only the log lines of the few finds that started unidentified; a listening device reads the shown name,
  -- which is the fix.
  update public.events e set
    before = case when s.before is null then e.before else e.before || jsonb_build_object('yield_name', s.before) end,
    after = case when s.after is null then e.after else e.after || jsonb_build_object('yield_name', s.after) end
  from (
    select x.id, max(x.became) filter (where x.side = 'before') as before, max(x.became) filter (where x.side = 'after') as after
    from sides x group by x.id
  ) s
  where e.id = s.id;
  get diagnostics find_lines = row_count;

  with shown as materialized (
    select r.id, r.campaign_id, r.yield_name as was, made.name as became
    from public.activity_runs r
    cross join lateral (
      select e.after ->> 'name' as name, e.after ->> 'identified' as identified
      from public.events e
      where e.campaign_id = r.campaign_id and e.target_table = 'inventory_lines' and e.target_id = r.yield_line_id and e.before is null
      order by e.seq limit 1
    ) made
    where made.identified = 'false' and made.name <> '' and r.yield_name <> made.name
  ), kept as (
    insert into private.cleaned_text (row_table, row_id, side, campaign_id, was, became)
    select 'activity_runs', s.id, 'row', s.campaign_id, jsonb_build_object('yield_name', s.was), jsonb_build_object('yield_name', s.became) from shown s
    on conflict (row_id, side) do update set was = excluded.was || cleaned_text.was, became = cleaned_text.became || excluded.became
  )
  -- realtime-ok: only the runs of those finds.
  update public.activity_runs r set yield_name = s.became from shown s where r.id = s.id;
  get diagnostics finds = row_count;

  -- 2. The send-back notes, and the parts ticked with them.
  with held as materialized (
    select a.id, a.campaign_id, a.review_note <> '' and a.review_note not like 'Allowed: %' as note, a.review_sections <> '{}' as ticks,
      a.review_note, a.review_sections
    from public.actors a
    where a.approval = 'approved' and ((a.review_note <> '' and a.review_note not like 'Allowed: %') or a.review_sections <> '{}')
  ), kept as (
    insert into private.cleaned_text (row_table, row_id, side, campaign_id, was, became)
    select 'actors', h.id, 'row', h.campaign_id,
      case when h.note then jsonb_build_object('review_note', h.review_note) else '{}'::jsonb end
        || case when h.ticks then jsonb_build_object('review_sections', h.review_sections) else '{}'::jsonb end,
      case when h.note then '{"review_note": ""}'::jsonb else '{}'::jsonb end
        || case when h.ticks then '{"review_sections": []}'::jsonb else '{}'::jsonb end
    from held h
    on conflict (row_id, side) do update set was = excluded.was || cleaned_text.was, became = cleaned_text.became || excluded.became
  )
  -- realtime-ok: only the approved characters that still hold a send-back; a listening device reads the emptied note,
  -- which is the fix.
  update public.actors a set
    review_note = case when h.note then '' else a.review_note end,
    review_sections = '{}'
  from held h where a.id = h.id;
  get diagnostics characters = row_count;

  -- What a change wrote ("after") loses the note and the ticks whole, as private.log_change leaves them out since #1591:
  -- Undo compares that side with the row, which holds them still while the character is sent back.
  with sides as materialized (
    select e.id, e.campaign_id, v.side, v.data, v.side = 'after' and e.before is not null as leave_out,
      array_remove(array[
        case when v.data ->> 'review_note' <> '' and v.data ->> 'review_note' not like 'Allowed: %' then 'review_note' end,
        case when jsonb_typeof(v.data -> 'review_sections') = 'array' and v.data -> 'review_sections' <> '[]'::jsonb then 'review_sections' end
      ], null) as keys
    from public.events e
    cross join lateral (values ('before', e.before), ('after', e.after)) v(side, data)
    where e.target_table = 'actors' and e.audience = 'all' and v.data ?| array['review_note', 'review_sections']
  ), changed as materialized (
    select s.id, s.campaign_id, s.side, s.keys, s.data,
      case when s.leave_out then '{}'::jsonb
        else (select jsonb_object_agg(k, case when k = 'review_note' then '""'::jsonb else '[]'::jsonb end) from unnest(s.keys) k) end as became
    from sides s where cardinality(s.keys) > 0
  ), kept as (
    insert into private.cleaned_text (row_table, row_id, side, campaign_id, was, became)
    select 'events', c.id, c.side, c.campaign_id, (select jsonb_object_agg(k, c.data -> k) from unnest(c.keys) k), c.became
    from changed c
    on conflict (row_id, side) do update set was = excluded.was || cleaned_text.was, became = cleaned_text.became || excluded.became
  )
  -- realtime-ok: only the log lines for everyone that still hold a send-back; a listening device reads the emptied note.
  update public.events e set
    before = coalesce((select (e.before - c.keys) || c.became from changed c where c.id = e.id and c.side = 'before'), e.before),
    after = coalesce((select (e.after - c.keys) || c.became from changed c where c.id = e.id and c.side = 'after'), e.after)
  where e.id in (select c.id from changed c);
  get diagnostics character_lines = row_count;

  set constraints all immediate;
  alter table public.events enable trigger user;
  alter table public.actors enable trigger user;
  alter table public.activity_runs enable trigger user;
  raise notice '#1594 cleaned: % finds, % log lines of finds, % approved characters, % log lines of characters.', finds, find_lines, characters, character_lines;
end;
$clean$;
