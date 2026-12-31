-- A repair of stored data: four place lines that an older pack Update did not store (its causes are mended on main:
-- PR 2352, PR 2449). Two campaigns, two places in each, found by id. Francis, 30 Dec 2026: "Repair them".
--
-- What it changes, plainly, in public.place_pieces only:
--   1. Four lines are added, one in each place, all hidden from players. Each line's words are read from the pack as
--      the library holds it, and must be the words that were found missing on 28 Dec (compared by fingerprint).
--   2. Two hidden lines that only repeat a line of the same place are marked undone. Nothing is deleted.
--   3. Six lines move down one position, to make room for the added line. Their words and their shown state stay.
-- It stops, and saves nothing, when anything is not as it was read: the campaigns, the places, each place's live lines
-- (id, position, version), the repeated line, the pack's words, or the number of rows written.
-- On a database that holds neither campaign (TEST, a local one, CI) it does nothing.
-- Every change is logged by the table's own trigger, for the GM, all under one request id; with it the way back finds them.
-- Drops, renames and deletes no data; no table, column, function, read rule or grant changes.
do $repair$
declare
  request constant uuid := '5f0c1330-2701-4d02-8133-0a0c1e7a1330';
  counted integer;
  fix record;
  place public.places;
  live text[];
  words text;
  lead_words text;
  matches integer;
  added integer := 0;
  taken_off integer := 0;
  moved integer := 0;
begin
  select count(*) into counted from public.campaigns c
  where c.id in ('491bf97a-87c7-4422-8d3c-e8225080bf51', 'a9f5b81a-67e0-42a6-a596-9f247e531a65');
  if counted = 0 then
    raise notice 'The two campaigns are not in this database: nothing to repair.';
    return;
  end if;
  perform set_config('lock_timeout', '5s', true);
  perform 1 from public.campaigns c
  where c.id in ('491bf97a-87c7-4422-8d3c-e8225080bf51', 'a9f5b81a-67e0-42a6-a596-9f247e531a65') and c.retired_at is null
  for share;
  get diagnostics counted = row_count;
  if counted <> 2 then
    raise exception 'Repair stopped: % of the 2 campaigns found in use.', counted;
  end if;
  if exists (select 1 from public.events e where e.request_id = request) then
    raise exception 'Repair stopped: it ran before.';
  end if;

  perform set_config('grimoire.refreshing_places', 'on', true);
  perform set_config('grimoire.request_id', request::text, true);

  for fix in
    select * from (values
      -- campaign, place, the live lines as read on 28 Dec (id:position:version), the repeated line (null: none),
      -- the added line's position, the fingerprint of its words (lead-in, line break, body)
      ('491bf97a-87c7-4422-8d3c-e8225080bf51'::uuid, 'c8cc42f7-58b3-4ea9-80c1-2e775f204d35'::uuid,
        array['fb72dd2c-6053-4112-9db2-a1a0e69ad270:0:1', '97c51783-c37a-4337-b4ff-876c512a87b6:1:1', '5d9db0fc-dfa6-4125-a3b3-e1cfd5a45e94:2:1',
              '8c08cda5-d8b9-49f9-b948-dd1041761865:3:1', 'e7983592-e2d1-4467-8e12-0223ed120611:4:1'],
        null::uuid, 5, '9e9a495685f443d0ce3395099ab44bed'),
      ('491bf97a-87c7-4422-8d3c-e8225080bf51', 'dab9d97d-1e96-4540-ba4c-c4e113b44dd4',
        array['760e21d1-582f-4b32-87a4-0146c281b7f2:0:1', 'b2380020-daab-4d70-a4ab-a134546a29d7:1:1', 'c28a8aa5-2379-46b2-9c36-5ec180f45989:2:1',
              '9879223e-11d0-42c0-85f6-e35371d98566:3:1', '90fe4cd1-e063-4c1f-81dd-8115fbacff9b:4:1'],
        '90fe4cd1-e063-4c1f-81dd-8115fbacff9b', 1, 'bd9f5f060ef65dce7a9b2755d4d48874'),
      ('a9f5b81a-67e0-42a6-a596-9f247e531a65', '13faf7d5-20d2-432e-9649-cb8f5d6fbc03',
        array['f08bc364-882a-4a4b-938f-bfed8ff166c1:0:1', 'f1c1ec31-d23f-42e7-8a73-078f8c683fdf:1:1', '2828818c-2d81-4b52-9a8d-6fe89edf4c1f:2:1',
              '05ebb7ca-a6a6-4d94-b3bf-7e5b6c076bba:3:1', 'd6e9b5c3-101c-4ac6-bdb4-c751b90b7d83:4:1'],
        'd6e9b5c3-101c-4ac6-bdb4-c751b90b7d83', 1, 'bd9f5f060ef65dce7a9b2755d4d48874'),
      ('a9f5b81a-67e0-42a6-a596-9f247e531a65', 'e6915056-3c17-40f7-881b-028e57352d8b',
        array['872af5f2-7d0f-4bcc-86b2-1481236a65c3:0:1', '41dcf4ee-3b40-4620-8d1d-9a664dbc7b55:1:1', '5863e9d4-ff2f-4a6a-8e67-b15207a48228:2:1',
              'a65b675d-cad0-4a56-a758-e5b63e8f6799:3:1', '40d94a26-2564-4b95-b987-e11b922eb9b6:4:1'],
        null, 5, '9e9a495685f443d0ce3395099ab44bed')
    ) as f (campaign_id, place_id, lines, repeated, at_position, print)
  loop
    -- The place, held until the end, so that no line is added to it meanwhile.
    select p.* into place from public.places p
    where p.id = fix.place_id and p.campaign_id = fix.campaign_id and p.pack_id is not null and p.pack_entry_id is not null and not p.undone
      and exists (select 1 from public.campaign_packs cp where cp.campaign_id = p.campaign_id and cp.pack_id = p.pack_id)
    for update;
    if place.id is null then
      raise exception 'Repair stopped: place % is not there, or its campaign no longer uses the pack.', fix.place_id;
    end if;
    perform 1 from public.place_pieces x where x.place_id = place.id for update;
    select array_agg(x.id || ':' || x.position || ':' || x.version order by x.position, x.id) into live
    from public.place_pieces x where x.place_id = place.id and not x.undone;
    if live is distinct from fix.lines then
      raise exception 'Repair stopped: the lines of place % changed since they were read.', place.id;
    end if;

    -- The repeated line: never shown to anyone, and word for word another live line of the place.
    if fix.repeated is not null then
      if exists (select 1 from public.piece_shows s where s.piece_id = fix.repeated)
        or exists (select 1 from public.town_piece_shows s where s.piece_id = fix.repeated) then
        raise exception 'Repair stopped: the repeated line of place % was shown.', place.id;
      end if;
      if not exists (
        select 1 from public.place_pieces twin join public.place_pieces x on x.id = fix.repeated
        where twin.place_id = x.place_id and twin.id <> x.id and not twin.undone
          and (twin.kind, twin.body, coalesce(twin.lead, ''), twin.gm_value, twin.gm_trigger, twin.gm_stat_line)
            = (x.kind, x.body, coalesce(x.lead, ''), x.gm_value, x.gm_trigger, x.gm_stat_line)
      ) then
        raise exception 'Repair stopped: the repeated line of place % repeats nothing.', place.id;
      end if;
    end if;

    -- The missing line, in the pack's own words: an aspect of the place, or a magic item of its treasure.
    select count(*), min(w.lead), min(w.body) into matches, lead_words, words
    from public.library_entries e
    cross join lateral (
      select private.book_words(a.value -> 'lead') as lead, private.book_words(a.value -> 'text') as body
      from jsonb_array_elements(case when jsonb_typeof(e.data #> '{playerView,aspects}') = 'array' then e.data #> '{playerView,aspects}' else '[]'::jsonb end) a
      union all
      select private.book_words(t.value #> '{magicItem,name}'),
        coalesce(private.book_words(t.value #> '{magicItem,text}'),
          (select string_agg(private.book_words(m.value -> 'text'), ' ' order by m.at)
           from jsonb_array_elements(case when jsonb_typeof(t.value #> '{magicItem,properties}') = 'array' then t.value #> '{magicItem,properties}' else '[]'::jsonb end)
             with ordinality as m (value, at)))
      from jsonb_array_elements(case when jsonb_typeof(e.data -> 'treasure') = 'array' then e.data -> 'treasure' else '[]'::jsonb end) t
    ) w
    where e.pack_id = place.pack_id and e.kind = 'location' and e.pack_entry_id = place.pack_entry_id and not e.removed
      and md5(w.lead || chr(10) || w.body) = fix.print;
    if matches <> 1 then
      raise exception 'Repair stopped: the pack does not hold the missing line of place % in the words that were read.', place.id;
    end if;
    if exists (select 1 from public.place_pieces x where x.place_id = place.id and not x.undone and x.lead = lead_words) then
      raise exception 'Repair stopped: place % has its missing line already.', place.id;
    end if;

    if fix.repeated is not null then
      update public.place_pieces x set undone = true where x.id = fix.repeated;
      get diagnostics counted = row_count;
      taken_off := taken_off + counted;
      update public.place_pieces x set position = x.position + 1
      where x.place_id = place.id and not x.undone and x.position >= fix.at_position;
      get diagnostics counted = row_count;
      moved := moved + counted;
    end if;
    insert into public.place_pieces (campaign_id, place_id, kind, body, lead, position)
    values (place.campaign_id, place.id, 'other', words, lead_words, fix.at_position);
    get diagnostics counted = row_count;
    added := added + counted;
  end loop;

  if (added, taken_off, moved) is distinct from (4, 2, 6) then
    raise exception 'Repair stopped: % added, % taken off, % moved, not 4, 2 and 6.', added, taken_off, moved;
  end if;
  select count(*) into counted from public.events e where e.request_id = request and e.target_table = 'place_pieces' and e.audience = 'gm';
  if counted <> 12 then
    raise exception 'Repair stopped: % lines in the log, not 12.', counted;
  end if;
  perform set_config('grimoire.request_id', '', true);
  perform set_config('grimoire.refreshing_places', '', true);
end;
$repair$;
