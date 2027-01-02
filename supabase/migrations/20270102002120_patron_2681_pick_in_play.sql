-- A character in play picks a patron when its rule went on after the character was made (#2681; design/rulings/
-- pick-a-circle-in-play-2026-12-30.md, pcp-1 to pcp-7).
--   1. public.pick_patron: the character's player, or the GM for them, names the patron of a character in play that has
--      none. The patron goes on the creation record as creation writes it, and its garb, each tier the character has
--      reached, goes in the pack as free lines of their own, in the same request. The character is locked first, so two
--      devices never pick twice; the same request sent again changes nothing.
--   2. public.undo_pick_patron: whoever picked it, or the GM, takes the patron and its garb out again, while the garb is
--      as it came and no level was taken since.
-- Both name their own log lines (grimoire.event_type), never trusting the device's header for it, and the Undo takes back
-- only a line that put a patron on the record of a character already in play: one that creation gave stays.
-- What the database checks: who asks, the character, that the patron is in play in this campaign, that it takes the
-- character's class, and that each garb item is this patron's at a tier reached. Whether the patron takes the character's
-- alignment is the app's to say, as it is in creation.
-- What it changes, plainly. Adds four functions and two rows to the app's command list. Replaces no function; drops,
-- renames and deletes no data; changes no existing row, policy or grant.
-- Its database test: patron-2681-pick-in-play.
-- Its canary step: runGarb in supabase/tests/hidden-canary.test.ts (a pick's garb, hidden charges on it, the Undo refused).

insert into public.logged_commands (name, level, gm_only) values
  ('character.pickPatron', 'simple', false),
  ('character.undoPickPatron', 'simple', false);

-- Whether the patron's garb holds this item at a tier the character has reached, from creation on (the app's garbItemIds;
-- private.level_garb_due says the same of one level). Any attached copy of the class or the patron that says so is enough,
-- and the tier is not judged where it can't be read (no class or progression, or something that may change the spells a day
-- or the garb).
create function private.patron_garb_due(hero public.actors, patron text, item uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with class_copies as materialized (
    select c.data, private.top_spell_level(c.data -> 'progression', hero.level) as now
    from private.entries_named(hero.campaign_id, 'class', hero.classes -> 0 ->> 'classRef') c
  ), unread as materialized (
    select not exists (select 1 from class_copies)
      or exists (select 1 from class_copies c where c.now is null or private.key_may_move(hero.campaign_id, 'class', c.data, 'progression'))
      or exists (
        select 1 from public.campaign_packs cp
        join public.library_entries h on h.pack_id = cp.pack_id and h.kind = 'hook'
        where cp.campaign_id = hero.campaign_id and h.data ->> 'from' is distinct from 'classProgression'
          and (h.data -> 'target' = '"spellSlots"'::jsonb or h.data -> 'target' @> '["spellSlots"]'::jsonb)
      ) as tier
  )
  select exists (
    select 1
    from private.entries_named(hero.campaign_id, 'patron', patron_garb_due.patron) p
    cross join lateral jsonb_array_elements(case when jsonb_typeof(p.data -> 'holyGarb') = 'array' then p.data -> 'holyGarb' else '[]'::jsonb end) tier(value)
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(tier.value -> 'itemIds') = 'array' then tier.value -> 'itemIds' else '[]'::jsonb end) named(id)
    where private.stock_trim(named.id) = any (private.item_garb_names(hero.campaign_id, patron_garb_due.item))
      and (tier.value -> 'atSpellLevel' = '0'::jsonb
        or (select u.tier from unread u)
        or private.key_may_move(hero.campaign_id, 'patron', p.data, 'holyGarb')
        or exists (select 1 from class_copies c where tier.value -> 'atSpellLevel' <= to_jsonb(c.now)))
  );
$$;
revoke execute on function private.patron_garb_due(public.actors, text, uuid) from public, anon, authenticated;

create function public.pick_patron(campaign uuid, actor uuid, patron text, garb uuid[] default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare
  hero public.actors;
  settled jsonb;
  picked public.library_entries;
  lines jsonb;
  item_ids jsonb;
  was_type text := coalesce(current_setting('grimoire.event_type', true), '');
begin
  if (select auth.uid()) is null
    or not (private.is_gm(pick_patron.campaign) or private.owns_actor_of(pick_patron.campaign, pick_patron.actor)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- Locked to the end: a pick from another device waits here, then finds the patron picked.
  select * into hero from public.actors a where a.id = pick_patron.actor and a.campaign_id = pick_patron.campaign for update;
  if private.repeated_request('actors', hero.id) then
    return;
  end if;
  if hero.id is null or hero.kind <> 'pc' or hero.approval <> 'approved' or hero.status <> 'active' then
    raise exception 'That character isn''t in play in this campaign.';
  end if;
  if private.stock_trim(coalesce(hero.creation #>> '{patron,id}', '')) <> '' then
    raise exception 'That was picked already.';
  end if;
  settled := private.choices_in_play(hero.campaign_id);
  select e.* into picked
  from private.entries_named(hero.campaign_id, 'patron', private.stock_trim(coalesce(pick_patron.patron, ''))) e
  where private.entry_in_play(hero.campaign_id, e.id, settled, false, true)
  order by e.id limit 1;
  if picked.id is null then
    raise exception 'That isn''t in this campaign''s setting rules now.';
  end if;
  -- A class it names, by the class's id now or one it had before; not judged where a choice or a patch may change it.
  if not exists (
    select 1 from private.entries_named(hero.campaign_id, 'patron', picked.pack_entry_id) p
    where private.key_may_move(hero.campaign_id, 'patron', p.data, 'followers')
      or exists (
        select 1
        from jsonb_array_elements_text(case when jsonb_typeof(p.data #> '{followers,classes}') = 'array' then p.data #> '{followers,classes}' else '[]'::jsonb end) f(id)
        where private.stock_trim(f.id) = private.stock_trim(hero.classes -> 0 ->> 'classRef')
          or private.stock_trim(f.id) in (select c.pack_entry_id from private.entries_named(hero.campaign_id, 'class', hero.classes -> 0 ->> 'classRef') c)
      )
  ) then
    raise exception 'That isn''t open to this character''s class.';
  end if;
  if cardinality(coalesce(pick_patron.garb, '{}')) > 20
    or (select count(distinct g.id) from unnest(pick_patron.garb) g(id)) <> cardinality(coalesce(pick_patron.garb, '{}'))
    or exists (
      select 1 from unnest(pick_patron.garb) g(id)
      where not exists (
        select 1 from public.library_entries e
        join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = hero.campaign_id
        where e.id = g.id and e.kind = 'item'
      ) or not private.patron_garb_due(hero, picked.pack_entry_id, g.id)
    ) then
    raise exception 'That garb isn''t given with it.';
  end if;

  -- The garb as the record keeps it (creation's patronGarb): the lines given, and the items' ids.
  select coalesce(jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'qty', 1, 'entry', e.id) order by g.n), '[]'::jsonb),
    coalesce(jsonb_agg(e.pack_entry_id order by g.n), '[]'::jsonb)
  into lines, item_ids
  from unnest(pick_patron.garb) with ordinality g(id, n)
  join public.library_entries e on e.id = g.id;

  perform set_config('grimoire.levelling', hero.id::text, true);
  perform set_config('grimoire.event_type', 'character.pickPatron', true);
  update public.actors a
  set creation = coalesce(a.creation, '{}'::jsonb) || jsonb_build_object(
    'patron', jsonb_build_object('id', picked.pack_entry_id, 'name', picked.name),
    'patronGarb', jsonb_build_object('patron', picked.pack_entry_id, 'items', item_ids,
      'lines', (select coalesce(jsonb_agg(l.value - 'entry' order by l.n), '[]'::jsonb) from jsonb_array_elements(lines) with ordinality l(value, n))))
  where a.id = hero.id;
  insert into public.inventory_lines (id, campaign_id, actor_id, library_entry_id, name, how_got, qty)
  select (l.value ->> 'id')::uuid, hero.campaign_id, hero.id, e.id, e.name, 'found', 1
  from jsonb_array_elements(lines) with ordinality l(value, n)
  join public.library_entries e on e.id = (l.value ->> 'entry')::uuid
  order by l.n;
  perform set_config('grimoire.event_type', was_type, true);
  perform set_config('grimoire.levelling', '', true);
end;
$$;
revoke execute on function public.pick_patron(uuid, uuid, text, uuid[]) from public, anon;
grant execute on function public.pick_patron(uuid, uuid, text, uuid[]) to authenticated, service_role;

-- Whether a garb line is no longer as the pick made it: gone, changed, lit, holding something, or moved and put back since
-- (private.garb_touched asks the same of a level's garb).
create function private.pick_garb_touched(made public.events) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.inventory_lines l where l.id = made.target_id and l.version = 1)
    or exists (select 1 from public.character_lights c where c.line_id = made.target_id)
    or exists (select 1 from public.inventory_lines inside where inside.container_line_id = made.target_id)
    or exists (
      select 1 from public.events e
      where e.campaign_id = made.campaign_id and e.seq > made.seq and e.request_id is distinct from made.request_id
        and ((e.target_table in ('inventory_lines', 'inventory_line_secrets') and e.target_id = made.target_id)
          or (e.target_table = 'character_lights' and (e.before ->> 'line_id' = made.target_id::text or e.after ->> 'line_id' = made.target_id::text)))
    );
$$;
revoke execute on function private.pick_garb_touched(public.events) from public, anon, authenticated;

create function public.undo_pick_patron(campaign uuid, actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  hero public.actors;
  pick public.events;
  made public.events;
  garb_line text;
  was_type text := coalesce(current_setting('grimoire.event_type', true), '');
begin
  if (select auth.uid()) is null
    or not (private.is_gm(undo_pick_patron.campaign) or private.owns_actor_of(undo_pick_patron.campaign, undo_pick_patron.actor)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into hero from public.actors a where a.id = undo_pick_patron.actor and a.campaign_id = undo_pick_patron.campaign for update;
  if private.repeated_request('actors', hero.id) then
    return;
  end if;
  if hero.id is null or hero.approval <> 'approved' or hero.status <> 'active' then
    raise exception 'That character isn''t in play in this campaign.';
  end if;
  -- The line of the latest pick. A device can send this name with a save of its own, so the line itself must show a pick
  -- in play: the record had no patron before it and has one after it, and the character was not approved again since.
  select * into pick from public.events e
  where e.campaign_id = hero.campaign_id and e.target_table = 'actors' and e.target_id = hero.id and e.type = 'character.pickPatron'
    and e.reverts_event_id is null
    and e.before ? 'creation' and e.before #> '{creation,patron}' is null and e.after #> '{creation,patron}' is not null
    and not exists (
      select 1 from public.events later
      where later.campaign_id = e.campaign_id and later.target_table = 'actors' and later.target_id = e.target_id and later.seq > e.seq
        and later.after ->> 'approval' = 'approved'
    )
  order by e.seq desc limit 1;
  if pick.id is null or private.event_undone(pick.id) or hero.creation -> 'patron' is distinct from pick.after #> '{creation,patron}' then
    raise exception 'That was already undone.';
  end if;
  if not private.is_gm(hero.campaign_id) and pick.actor_user_id is distinct from (select auth.uid()) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- A level taken since may have brought more of its garb. Since: by the log's own order, never by two clocks.
  if exists (
    select 1 from public.level_ups l join public.events e on e.id = l.actor_event_id
    where l.actor_id = hero.id and not l.undone and e.seq > pick.seq
  ) then
    raise exception 'A level was taken since. Undo the level first.';
  end if;
  perform set_config('grimoire.event_type', 'character.undoPickPatron', true);
  for garb_line in select g.value ->> 'id' from jsonb_array_elements(pick.after #> '{creation,patronGarb,lines}') g loop
    perform 1 from public.inventory_lines l where l.id = garb_line::uuid for update;
    select * into made from public.events e
    where e.campaign_id = hero.campaign_id and e.target_table = 'inventory_lines' and e.target_id = garb_line::uuid and e.before is null
    order by e.seq limit 1;
    if made.id is null or private.pick_garb_touched(made) then
      raise exception 'The garb has been used since, so this can''t be undone.';
    end if;
    perform set_config('grimoire.reverting', made.id::text, true);
    delete from public.inventory_lines l where l.id = made.target_id;
  end loop;
  perform set_config('grimoire.levelling', hero.id::text, true);
  perform set_config('grimoire.reverting', pick.id::text, true);
  update public.actors a set creation = a.creation - 'patron' - 'patronGarb' where a.id = hero.id;
  perform set_config('grimoire.reverting', '', true);
  perform set_config('grimoire.event_type', was_type, true);
  perform set_config('grimoire.levelling', '', true);
end;
$$;
revoke execute on function public.undo_pick_patron(uuid, uuid) from public, anon;
grant execute on function public.undo_pick_patron(uuid, uuid) to authenticated, service_role;
