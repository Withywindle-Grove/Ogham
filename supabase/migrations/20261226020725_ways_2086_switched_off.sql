-- The ways players are sent leave out what the campaign has switched off (#2086, the players' half; 07 "Supplements: parts,
-- groups and pick lists"; docs/specs/scene-build.md, SB8). Data and logic only.
--
-- A pack's part or option that is off is not there: its places and ways are in no list of the GM's (#2078, #2086). The
-- players' ways on (public.campaign_ways_on) read neither, so a way to such a place was still offered. Now, by the rule of
-- the GM's Move on (src/modules/expedition/placesInPlay.ts, waysInPlay):
--   * a way is not sent when it is off itself, or when the place at its far end is off: by a toolkit or adventure part that is
--     not allowed, by its `option`, by a patch that takes it out, or because the pack's newest version left it out;
--   * a way to a place the campaign has already stays when only a part is off; a way whose own option is off does not;
--   * a party that stands in a place that is off keeps all its ways.
-- The database had no gate for parts and options as entries have them. Four private functions read it, as the app does
-- (settingInPlay.ts, bookView). private.option_spec_on (#1356) is not used: it answers "can't tell" for an option in a part,
-- one that needs or extends another, and another pack's, all of which a way may name.
-- Where attached packs have an option of one id, the app reads the copy it was sent first, whatever the stack. Here a way needs
-- the choice in every copy, a patch takes a way out by the choice in any, and the party's place is off only by every copy:
-- players get less, never more.
-- The GM's Move on looks at a patch only where the entry names a part or an option; this looks at every patch (bookView). So a
-- way that a patch alone takes out is on Move on and not sent; and a place that a patch alone takes out keeps all its ways here.
-- Adds four private functions; replaces one body from its newest definition, with the same signature, settings and grants.
-- No table, column, trigger or policy changes; writes no row and deletes no data.

-- Whether a pack's part is in play in the campaign (campaignAllowed.ts, allowedParts; supplementParts.ts, partOff). A rules
-- part, a part the pack does not list and no part at all always are; a toolkit or adventure part once it is stored "on", and a
-- setting's toolkit that starts on until it is stored otherwise.
create function private.part_in_play(campaign uuid, pack uuid, part text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when f.kind not in ('toolkit', 'adventure') then true
      when cp.option_choices ? ('$part:' || part_in_play.part) then coalesce(cp.option_choices ->> ('$part:' || part_in_play.part), '') = 'on'
      else p.kind = 'setting' and f.kind = 'toolkit' and f.starts_on
    end
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    cross join lateral (
      select coalesce(q.value ->> 'kind', '') as kind, coalesce(q.value -> 'startsOn' = 'true'::jsonb, false) as starts_on
      from jsonb_array_elements(case when jsonb_typeof(p.extra_meta -> '$parts') = 'array' then p.extra_meta -> '$parts' else '[]'::jsonb end) with ordinality q(value, at)
      where private.stock_trim(q.value ->> 'id') = part_in_play.part
      order by q.at
      limit 1
    ) f
    where cp.campaign_id = part_in_play.campaign and cp.pack_id = part_in_play.pack and part_in_play.part <> ''
  ), true);
$$;
revoke execute on function private.part_in_play(uuid, uuid, text) from public, anon, authenticated;

-- The campaign's choices in play, settled once for a read (settingChoices.ts, choicesWithPackKeys): each option's by its id, and
-- by "<pack id>:<its id>" as other packs name it (packMeta.ts, packRefId: the pack's `meta.id`, else its short name or name as a
-- slug). Each is a list of the choices it may be, '' for none: one, but where attached packs have an option of one id. The app
-- reads the copy it was sent first there, so the list holds every copy's.
-- A choice is the one stored, under the option's id or an old one, when the option lists it or one that extends it does; else
-- its default. It is the default too while the option's part is off, or while what it `requires` is not chosen.
create function private.choices_in_play(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  copies jsonb;
  settled jsonb;
  copy jsonb;
  was jsonb;
  now_may jsonb;
  met boolean;
  may_be_met boolean;
  moved boolean;
  narrows boolean;
begin
  with written as materialized (
    select o.pack_id, o.pack_entry_id as id, w.whole, cp.option_choices as stored, private.replaces_of(w.whole) as claims,
      case when jsonb_typeof(w.whole -> 'extends') = 'string' then private.stock_trim(w.whole ->> 'extends') else '' end as extends,
      case when jsonb_typeof(w.whole -> 'default') = 'string' then w.whole ->> 'default' end as base,
      case when jsonb_typeof(w.whole -> 'choices') = 'array' then w.whole -> 'choices' else '[]'::jsonb end as choices,
      private.part_in_play(choices_in_play.campaign, o.pack_id, case when jsonb_typeof(w.whole -> 'part') = 'string' then private.stock_trim(w.whole ->> 'part') else '' end) as allowed,
      coalesce(
        case when jsonb_typeof(p.extra_meta -> 'id') = 'string' then nullif(private.stock_trim(p.extra_meta ->> 'id'), '') end,
        btrim(regexp_replace(lower(coalesce(
          case when jsonb_typeof(p.extra_meta -> 'shortName') = 'string' then nullif(private.stock_trim(p.extra_meta ->> 'shortName'), '') end, p.name
        )), '[^a-z0-9]+', '-', 'g'), '-')) as named
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    join public.library_entries o on o.pack_id = cp.pack_id and o.kind = 'option' and not o.removed
    left join public.library_entry_secrets h on h.id = o.id
    cross join lateral (select o.data || coalesce(h.data, '{}'::jsonb) as whole) w
    where cp.campaign_id = choices_in_play.campaign
  ), options as materialized (
    -- An old id that another option of the pack has, or claims too, is not this one's.
    select x.*, array(
      select r.id from unnest(x.claims) with ordinality r(id, at)
      where not exists (select 1 from written o where o.pack_id = x.pack_id and o.id <> x.id and (o.id = r.id or r.id = any (o.claims)))
      order by r.at
    ) as old_ids
    from written x
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    -- An option that lists no choice needs nothing (options.ts, readOptions).
    'id', x.id, 'key', x.named || ':' || x.id, 'needs', case when own.first is not null then needs.of_options end,
    'raw', case when x.extends <> '' then '' when not x.allowed then coalesce(x.base, '')
      when known.ids is null or made.choice = any (known.ids) then coalesce(made.choice, x.base, '') else coalesce(x.base, '') end,
    -- While a need is not met: the default the option lists, else its first choice (options.ts, readOptions).
    'unmet', case when x.choices @> jsonb_build_array(jsonb_build_object('id', x.base)) then x.base else coalesce(own.first, '') end
  )), '[]'::jsonb)
  into copies
  from options x
  cross join lateral (
    select coalesce(x.stored ->> x.id, (select x.stored ->> r.id from unnest(x.old_ids) with ordinality r(id, at) where x.stored ->> r.id is not null order by r.at limit 1)) as choice
  ) made
  cross join lateral (
    select (select c.value ->> 'id' from jsonb_array_elements(x.choices) with ordinality c(value, at)
      where jsonb_typeof(c.value -> 'id') = 'string' and private.stock_trim(c.value ->> 'id') <> '' order by c.at limit 1) as first
  ) own
  cross join lateral (
    select array_agg(c.value ->> 'id') as ids
    from options l
    cross join lateral jsonb_array_elements(l.choices) c(value)
    where ((l.pack_id = x.pack_id and l.id = x.id) or (l.extends <> '' and l.extends = any (array[x.id] || x.old_ids))) and jsonb_typeof(c.value -> 'id') = 'string'
  ) known
  cross join lateral (
    select jsonb_object_agg(private.stock_trim(n.key), w.ids) as of_options
    from jsonb_each(case when jsonb_typeof(x.whole -> 'requires') = 'object' then x.whole -> 'requires' else '{}'::jsonb end) n
    cross join lateral (
      select jsonb_agg(private.stock_trim(i.value #>> '{}')) as ids
      from jsonb_array_elements(case when jsonb_typeof(n.value) = 'array' then n.value else jsonb_build_array(n.value) end) i(value)
      where jsonb_typeof(i.value) = 'string' and private.stock_trim(i.value #>> '{}') <> ''
    ) w
    where private.stock_trim(n.key) <> '' and w.ids is not null
  ) needs;

  select coalesce(jsonb_object_agg(f.id, f.may), '{}'::jsonb) into settled
  from (select c.value ->> 'id' as id, jsonb_agg(distinct c.value -> 'raw') as may from jsonb_array_elements(copies) c(value) group by 1) f;

  -- An option whose need is not met has its default, and so may an option that needs it (optionGate.ts, withRequires). First
  -- each option gets every choice it may have, whatever the order they are read in, until nothing changes. Then one whose need
  -- can't be met has its default alone.
  foreach narrows in array array[false, true] loop
    for pass in 0 .. jsonb_array_length(copies) loop
      moved := false;
      for copy in select c.value from jsonb_array_elements(copies) c(value) where jsonb_typeof(c.value -> 'needs') = 'object' loop
        was := settled -> (copy ->> 'id');
        select bool_and(coalesce(settled -> n.key, '[""]'::jsonb) <@ n.value),
          bool_and(exists (select 1 from jsonb_array_elements(coalesce(settled -> n.key, '[""]'::jsonb)) m(value) where n.value @> m.value))
        into met, may_be_met
        from jsonb_each(copy -> 'needs') n;
        continue when met;
        now_may := case
          when narrows and not may_be_met and (select count(*) from jsonb_array_elements(copies) c(value) where c.value -> 'id' = copy -> 'id') = 1 then jsonb_build_array(copy -> 'unmet')
          when was @> (copy -> 'unmet') then was
          else was || (copy -> 'unmet')
        end;
        if now_may is distinct from was then
          settled := settled || jsonb_build_object(copy ->> 'id', now_may);
          moved := true;
        end if;
      end loop;
      exit when not moved;
    end loop;
  end loop;

  -- By a pack's name: that copy's own choice as well, where another pack has the id too.
  return settled || coalesce((
    select jsonb_object_agg(f.key, f.may)
    from (
      select c.value ->> 'key' as key, jsonb_agg(distinct m.value) as may
      from jsonb_array_elements(copies) c(value)
      cross join lateral jsonb_array_elements(
        (settled -> (c.value ->> 'id')) || case when (select count(*) from jsonb_array_elements(copies) o(value) where o.value -> 'id' = c.value -> 'id') > 1
          then jsonb_build_array(c.value -> 'raw') else '[]'::jsonb end
      ) m(value)
      group by 1
    ) f
  ), '{}'::jsonb);
end;
$$;
revoke execute on function private.choices_in_play(uuid) from public, anon, authenticated;

-- Whether an option spec is on (optionGate.ts, specParts and optionSpecOn) under the choices settled above: any of the choices it
-- names, by commas, is the campaign's: "<option>" (its `on` choice), "<option>=<choice>", "<option>:<choice>", or another pack's
-- "<pack id>:<option>=<choice>". One that names no option is on. `of_patch`: a patch's `byOption` instead (byOptionKeyOn): it
-- names an option, and a choice of each. `doubt`: the answer where the choice may be one of several.
create function private.spec_in_play(settled jsonb, spec text, of_patch boolean, doubt boolean) returns boolean
language sql immutable security definer set search_path = '' as $$
  with named as (
    select private.stock_trim(coalesce(other.m[1], '')) as pack, other.m is not null as of_pack,
      private.stock_trim(coalesce(other.m[2], own.m[1])) as option, private.stock_trim(coalesce(other.m[3], own.m[2])) as choice
    from unnest(string_to_array(coalesce(spec_in_play.spec, ''), ',')) w(piece)
    cross join lateral (select regexp_match(w.piece, '^([^=:]*):([^=]*)=(.*)$') as m) other
    cross join lateral (select regexp_match(w.piece, '^([^=:]*)[=:]?(.*)$') as m) own
  ), kept as (
    select n.choice, spec_in_play.settled -> (case when n.of_pack then n.pack || ':' else '' end || n.option) as may, to_jsonb(coalesce(nullif(n.choice, ''), 'on')) as wanted
    from named n where n.option <> '' and (n.pack <> '' or not n.of_pack)
  )
  select case
    when not exists (select 1 from kept) then not spec_in_play.of_patch
    when spec_in_play.of_patch and exists (select 1 from kept where choice = '') then false
    when spec_in_play.doubt then exists (select 1 from kept where may @> wanted)
    else exists (select 1 from kept where may = jsonb_build_array(wanted))
  end;
$$;
revoke execute on function private.spec_in_play(jsonb, text, boolean, boolean) from public, anon, authenticated;

-- Whether an entry of an attached pack is on in the campaign, as every list of the GM's has it (settingInPlay.ts, bookView):
-- still in the pack, its part allowed, its `option` (else the older `onlyWithOption`) on, and no patch in play takes it out.
-- `any_part`: leave its part out of it. `doubt`: the answer where the choices settled can't tell.
create function private.entry_in_play(campaign uuid, entry uuid, settled jsonb, any_part boolean, doubt boolean) returns boolean
language sql stable security definer cost 1000 set search_path = '' as $$
  select not e.removed
    and (entry_in_play.any_part or private.part_in_play(entry_in_play.campaign, e.pack_id, case when jsonb_typeof(w.whole -> 'part') = 'string' then private.stock_trim(w.whole ->> 'part') else '' end))
    and private.spec_in_play(entry_in_play.settled, coalesce(nullif(spec.of_option, ''), spec.of_older), false, entry_in_play.doubt)
    and not exists (
      -- A patch that takes entries out (patches.ts: `option: null`). The cheap tests come first: a pack may have many patches,
      -- and nearly none is about this entry.
      select 1
      from public.campaign_packs cp
      join public.library_entries t on t.pack_id = cp.pack_id and t.kind = 'patch' and not t.removed
      left join public.library_entry_secrets h on h.id = t.id
      cross join lateral (select t.data || coalesce(h.data, '{}'::jsonb) as whole) patch
      -- What it matches by; anything that isn't words is left out.
      cross join lateral (
        select case when jsonb_typeof(patch.whole -> 'match' -> 'category') = 'string' then private.stock_trim(patch.whole -> 'match' ->> 'category') else '' end as category,
          case when patch.whole -> 'match' ? 'ids' then array(
            select private.stock_trim(i.value #>> '{}') from jsonb_array_elements(case when jsonb_typeof(patch.whole -> 'match' -> 'ids') = 'array' then patch.whole -> 'match' -> 'ids' else '[]'::jsonb end) i(value)
            where jsonb_typeof(i.value) = 'string' and private.stock_trim(i.value #>> '{}') <> ''
          ) else '{}' end as ids
      ) named
      where cp.campaign_id = entry_in_play.campaign
        and case
          when patch.whole -> 'option' is distinct from 'null'::jsonb or strpos(coalesce(patch.whole -> 'match' ->> 'kind', ''), e.kind) = 0 then false
          when strpos(coalesce(patch.whole -> 'match' ->> 'ids', ''), e.pack_entry_id) = 0 and not w.whole ? 'replaces' and named.ids <> '{}' then false
          else private.stock_trim(patch.whole -> 'match' ->> 'kind') = e.kind
            -- By category: as written, or as a choice of the entry's own may make it (`byOption`), which can't be told.
            and (named.category = '' or case
              when not exists (select 1 from jsonb_each(turns.by_option) b where jsonb_typeof(b.value) = 'object' and b.value ? 'category') then named.category = turns.category
              else not entry_in_play.doubt and (named.category = turns.category or exists (select 1 from jsonb_each(turns.by_option) b where private.stock_trim(b.value ->> 'category') = named.category))
            end)
            -- By id: its own, or an old one that no entry of the campaign still has and no other claims.
            and (named.ids = '{}' or e.pack_entry_id = any (named.ids) or exists (
              select 1 from unnest(private.replaces_of(w.whole)) r(id)
              where r.id = any (named.ids) and not exists (
                select 1 from public.campaign_packs op
                join public.library_entries o on o.pack_id = op.pack_id and o.kind = e.kind and not o.removed
                left join public.library_entry_secrets oh on oh.id = o.id
                where op.campaign_id = entry_in_play.campaign and o.pack_entry_id <> e.pack_entry_id
                  and (o.pack_entry_id = r.id or r.id = any (private.replaces_of(o.data || coalesce(oh.data, '{}'::jsonb))))
              )
            ))
            and private.part_in_play(entry_in_play.campaign, t.pack_id, case when jsonb_typeof(patch.whole -> 'part') = 'string' then private.stock_trim(patch.whole ->> 'part') else '' end)
            and private.spec_in_play(entry_in_play.settled, patch.whole ->> 'byOption', true, not entry_in_play.doubt)
        end
    )
  from public.library_entries e
  left join public.library_entry_secrets s on s.id = e.id
  cross join lateral (select e.data || coalesce(s.data, '{}'::jsonb) as whole) w
  -- A list of specs is any of them.
  cross join lateral (
    select
      coalesce((select string_agg(private.stock_trim(i.value #>> '{}'), ',') from jsonb_array_elements(case jsonb_typeof(w.whole -> 'option') when 'array' then w.whole -> 'option' when 'string' then jsonb_build_array(w.whole -> 'option') else '[]'::jsonb end) i(value)
        where jsonb_typeof(i.value) = 'string' and private.stock_trim(i.value #>> '{}') <> ''), '') as of_option,
      coalesce((select string_agg(private.stock_trim(i.value #>> '{}'), ',') from jsonb_array_elements(case jsonb_typeof(w.whole -> 'onlyWithOption') when 'array' then w.whole -> 'onlyWithOption' when 'string' then jsonb_build_array(w.whole -> 'onlyWithOption') else '[]'::jsonb end) i(value)
        where jsonb_typeof(i.value) = 'string' and private.stock_trim(i.value #>> '{}') <> ''), '') as of_older
  ) spec
  cross join lateral (
    select case when jsonb_typeof(w.whole -> 'category') = 'string' then private.stock_trim(w.whole ->> 'category') else '' end as category,
      case when jsonb_typeof(w.whole -> 'byOption') = 'object' then w.whole -> 'byOption' else '{}'::jsonb end as by_option
  ) turns
  where e.id = entry_in_play.entry;
$$;
revoke execute on function private.entry_in_play(uuid, uuid, jsonb, boolean, boolean) from public, anon, authenticated;

-- builds on: public.campaign_ways_on from 20261226020625_fix_2077_place_in_doubt.sql
-- As there, but for what the campaign has switched off (#2086).
create or replace function public.campaign_ways_on(campaign uuid, as_player uuid)
returns table (group_number integer, route_id uuid, to_place_id uuid, to_name text, ways jsonb, to_number text, elsewhere boolean, to_area_name text)
language sql stable security definer set search_path = '' as $$
  -- The campaign's places, each with the id its pack entry has now (one nothing replaced, or two claim: as stored).
  with made as (
    select p.*, coalesce((select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n), p.pack_entry_id) as entry_now
    from public.places p
    where p.campaign_id = campaign and p.pack_id is not null and p.pack_entry_id is not null
  ),
  -- The campaign's choices, settled once (#2086).
  choices as materialized (
    select private.choices_in_play(campaign) as settled
  )
  select g.number, r.id, far.id, case when far.id is not null then private.plain_link_text(coalesce(nullif(far.players_name, ''), far.name)) end,
    -- The part players may read, not the whole route: a `travel` the pack keeps for the GM is never sent (#2025).
    private.route_ways(r.data -> 'travel'),
    case when reach.known and not far_in.container_hidden then far_in.number end,
    not reach.known,
    -- The Area's players' name (#122's ⚑ 1): only for a way that does not lead elsewhere, only for an Area or a place
    -- the group has explored (far_area), and only a name given for players; never the Area's own name.
    private.plain_link_text(case when reach.known and far_in.container <> '' and far_area.nameable then coalesce(
      (select nullif(btrim(a.players_name, E' \t\n\r'), '') from made a
       where a.pack_id = here.pack_id and a.entry_now = far_in.container and not a.undone
       order by (a.pack_entry_id = far_in.container) desc, a.created_at, a.id
       limit 1),
      (select case when jsonb_typeof(ae.data #> '{playerView,name}') = 'string'
         then nullif(left(btrim(ae.data #>> '{playerView,name}', E' \t\n\r'), 200), '') end
       from public.library_entries ae
       where ae.pack_id = here.pack_id and ae.kind = 'location' and ae.pack_entry_id = far_in.container
         and not private.named_in_doubt(g.campaign_id, ae.pack_id, ae.pack_entry_id))
    ) end)
  from public.party_groups g
  cross join lateral private.current_group_place(g.campaign_id, g.number) gp
  join made here on here.id = gp.place_id and not here.undone
  join public.campaign_packs cp on cp.campaign_id = g.campaign_id and cp.pack_id = here.pack_id
  join public.library_entries r on r.pack_id = here.pack_id and r.kind = 'route'
  left join public.library_entry_secrets rs on rs.id = r.id
  cross join lateral (select r.data || coalesce(rs.data, '{}'::jsonb) as whole) w
  -- The two ends, trimmed as the app reads them (routes.ts).
  cross join lateral (select btrim(coalesce(w.whole ->> 'from', '')) as from_entry, -- btrim-ok: copied unchanged from 20261216210000_fix_1302b_more_place_names_plain.sql.
    btrim(coalesce(w.whole ->> 'to', '')) as to_entry) ends -- btrim-ok: copied unchanged from 20261216210000_fix_1302b_more_place_names_plain.sql.
  -- The far end, as the route names it.
  cross join lateral (
    select case when ends.from_entry in (here.entry_now, here.pack_entry_id) then ends.to_entry else ends.from_entry end as named
  ) e
  -- The far place as the pack has it (sf-9): its map number and the place it sits in. Read here, never sent as
  -- written; one row at most. Found by the id the route names, else by the id that replaced it.
  left join lateral private.location_now(here.pack_id, e.named) fe on true
  cross join lateral (select coalesce(fe.pack_entry_id, e.named) as far_entry) f
  -- Whether a piece of the place the group is at now has been shown to it, on any visit (mc-28b, mc-28c): the
  -- far end's own test below, asked of this place. Without it the group gets no row (the filter at the end).
  cross join lateral (
    select exists (
      select 1
      from public.group_places v
      join public.expeditions x on x.id = v.expedition_id and not x.undone
      join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where v.campaign_id = g.campaign_id and v.place_id = here.id and v.group_number = g.number and not v.undone
    ) as shown
  ) here_now
  -- One place at most, as before: the one made under the entry's own id, else the oldest made under an id it had.
  left join lateral (
    select m.* from made m
    where m.pack_id = here.pack_id and m.entry_now = f.far_entry and not m.undone
      and exists (
        select 1
        from public.group_places v
        join public.expeditions x on x.id = v.expedition_id and not x.undone
        join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
        join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
        where v.campaign_id = g.campaign_id and v.place_id = m.id and v.group_number = g.number and not v.undone
      )
    order by (m.pack_entry_id = f.far_entry) desc, m.created_at, m.id
    limit 1
  ) far on true
  -- The far place's GM-only part, read for one thing only: whether the pack hides where the place sits (one row at most).
  left join public.library_entry_secrets fes on fes.id = fe.id
  cross join lateral (
    select
      case when jsonb_typeof(fe.data -> 'key') = 'string' then nullif(left(btrim(fe.data ->> 'key', E' \t\n\r'), 200), '') end as number,
      case when coalesce(fes.data ? 'parentId', false) then ''
        when jsonb_typeof(fe.data -> 'parentId') = 'string' then btrim(fe.data ->> 'parentId', E' \t\n\r') else '' end as container,
      coalesce(fes.data ? 'parentId', false) as container_hidden
  ) far_in
  -- Whether the group knows the far place or where it sits (sf-19): explored, or one of its visits stood at the far
  -- place's container or inside it; with no container, at a place that has none either.
  cross join lateral (
    select far.id is not null or (
      fe.id is not null
      and not far_in.container_hidden
      and exists (
        select 1
        from public.places q
        cross join lateral private.place_chain(q.pack_id, q.pack_entry_id) c
        cross join lateral (
          select case when jsonb_typeof((c.entry).data -> 'parentId') = 'string' then btrim((c.entry).data ->> 'parentId', E' \t\n\r') else '' end as container
        ) up
        where q.campaign_id = g.campaign_id and q.pack_id = here.pack_id and q.pack_entry_id is not null and not q.undone
          and exists (
            select 1
            from public.group_places v
            join public.expeditions x on x.id = v.expedition_id and not x.undone
            where v.campaign_id = g.campaign_id and v.place_id = q.id and v.group_number = g.number and not v.undone
          )
          and case
            when far_in.container = '' then c.depth = 0 and up.container = ''
              and not exists (select 1 from public.library_entry_secrets cs where cs.id = (c.entry).id and cs.data ? 'parentId')
            else far_in.container in ((c.entry).pack_entry_id, up.container)
          end
      )
    ) as known
  ) reach
  -- Whether the far place's container may be named to this group: it is an Area as the pack has it, read by the pack's
  -- format version (lb-18, E-D8), or a place the group has itself explored (a piece of it shown on some visit: the far
  -- end's own test above).
  cross join lateral (
    select exists (
      select 1 from public.library_entries ae
      join public.packs ap on ap.id = ae.pack_id
      where ae.pack_id = here.pack_id and ae.kind = 'location' and ae.pack_entry_id = far_in.container
        and jsonb_typeof(ae.data -> 'type') = 'string'
        and private.place_type(btrim(ae.data ->> 'type', E' \t\n\r'), ap.format_version) = 'area'
    ) or exists (
      select 1
      from made a
      join public.group_places v on v.campaign_id = g.campaign_id and v.place_id = a.id and v.group_number = g.number and not v.undone
      join public.expeditions x on x.id = v.expedition_id and not x.undone
      join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where a.pack_id = here.pack_id and a.entry_now = far_in.container and not a.undone
    ) as nameable
  ) far_area
  -- Whether the route is open yet (#311; F5, G-229): a route whose `opensAfter` (read from the whole entry, as the GM's
  -- readers read it, when it is text, trimmed) names a place is open only once a visit by ANY group of the campaign
  -- (not this group alone: ruled A, 2026-11-30) stood at the campaign's place made from that entry of this pack, the
  -- visit not undone, in an expedition not undone; it stays open. `opensAfter` that is absent, blank or not text: open.
  -- The same test as src/modules/expedition/moveOnWays.ts, `openRoutes` (no test of the place's own `undone` there
  -- either), but that the place the route names is found through a rename too.
  cross join lateral (
    select case when jsonb_typeof(w.whole -> 'opensAfter') = 'string' then btrim(w.whole ->> 'opensAfter', E' \t\n\r') else '' end as entry
  ) gate
  left join lateral private.location_now(here.pack_id, gate.entry) gate_now on true
  cross join lateral (
    select gate.entry = '' or exists (
      select 1
      from public.group_places v
      join public.expeditions x on x.id = v.expedition_id and not x.undone
      join made q on q.id = v.place_id and q.pack_id = here.pack_id and q.entry_now = coalesce(gate_now.pack_entry_id, gate.entry)
      where v.campaign_id = g.campaign_id and not v.undone
    ) as is_open
  ) opens_after
  -- EB8 (G-177, elb-7 A): a route with `onlyAfter` (an object on the whole entry, as the app's readRoute reads it) is
  -- open only once the GM has opened it in this campaign (way_states, "opened", not undone; through a rename, #1822);
  -- any other route is as before.
  cross join lateral (
    select coalesce(jsonb_typeof(w.whole -> 'onlyAfter'), '') <> 'object'
      or private.way_state_kept(g.campaign_id, here.pack_id, r.pack_entry_id, 'opened') as is_open
  ) only_after
  -- FX3-2 (#932, fx3-1): whether the far end is its Area's arrival place and this group has left it, by the GM's rule
  -- (`leftLanding`, areas.ts; `loadLeftPlaces`, leftLandings.ts). The far end's chain is climbed by each entry read whole
  -- (open part and hidden part, as the GM's device reads it), through renames; only tested here, never sent.
  cross join lateral (
    select coalesce((
      with recursive up as (
        select 0 as depth, n.data || coalesce(s.data, '{}'::jsonb) as whole
        from private.location_now(here.pack_id, f.far_entry) n
        left join public.library_entry_secrets s on s.id = n.id
        union all
        select up.depth + 1, n.data || coalesce(s.data, '{}'::jsonb)
        from up
        cross join lateral private.location_now(here.pack_id, btrim(up.whole ->> 'parentId', E' \t\n\r')) n
        left join public.library_entry_secrets s on s.id = n.id
        where up.depth < 11 and jsonb_typeof(up.whole -> 'parentId') = 'string'
      ),
      -- The nearest Area up the chain, the far end itself included, by the pack's format version; its arrival place.
      area as (
        select case when jsonb_typeof(a.whole -> 'arrivalId') = 'string' then btrim(a.whole ->> 'arrivalId', E' \t\n\r') else '' end as arrival
        from up a
        join public.packs ap on ap.id = here.pack_id
        where jsonb_typeof(a.whole -> 'type') = 'string'
          and private.place_type(btrim(a.whole ->> 'type', E' \t\n\r'), ap.format_version) = 'area'
        order by a.depth
        limit 1
      )
      select ar.arrival <> ''
        and coalesce((select n.pack_entry_id from private.location_now(here.pack_id, ar.arrival) n), ar.arrival) = f.far_entry
        -- Left: the campaign's place for the far end has a visit not undone and moved on, by this group (#932's review,
        -- Important 3: a group that never stood there keeps its way in, story 9).
        and exists (
          select 1
          from made m
          join public.group_places v on v.place_id = m.id
          where m.pack_id = here.pack_id and m.entry_now = f.far_entry and not m.undone
            and v.campaign_id = g.campaign_id and v.group_number = g.number and not v.undone and v.moved_on
        )
      from area ar
    ), false) as is_left
  ) left_landing
  -- DT3 (#944, way.reveal): whether the GM has shown this `hidden` route in this campaign (way_reveals, shown, not
  -- undone; through a rename, #1822).
  cross join lateral (
    select private.way_shown(g.campaign_id, here.pack_id, r.pack_entry_id) as is_shown
  ) revealed
  -- Whether the place the group is at is itself off in the campaign (#2086): it then keeps all its ways. A place whose entry
  -- is not found is not, nor is one that only may be off.
  cross join lateral (
    select coalesce((select not private.entry_in_play(g.campaign_id, n.id, (select c.settled from choices c), false, true) from private.location_now(here.pack_id, here.pack_entry_id) n), false) as is_off
  ) here_off
  where g.campaign_id = campaign
    -- With nobody named: the GM every group, a player their own groups, as before. With a player named: only the
    -- campaign's GM, for that player's groups (private.group_read_as, C15f).
    and case
      when as_player is null then private.is_gm(campaign) or private.in_my_group(campaign, g.number)
      else private.group_read_as(campaign, g.number, as_player)
    end
    -- mc-28b: no ways at all until something of this place has been shown to the group.
    and here_now.shown
    -- #805's ⚑ 1, ruled A: a hidden route is unsent, but an `onlyAfter` way the GM has opened (only_after below). Hidden:
    -- as the pack hides it (private.way_hidden, #2025).
    and (
      not private.way_hidden(here.pack_id, r.pack_entry_id)
      or (coalesce(jsonb_typeof(w.whole -> 'onlyAfter'), '') = 'object' and only_after.is_open)
      -- DT3 (#944): a hidden route the GM has revealed (revealed above); an `onlyAfter` one still waits to be opened.
      or revealed.is_shown
    )
    -- #311 (F5, G-229, ruled A 2026-11-30): a route with `opensAfter` is sent only once anyone in the campaign has
    -- stood at that place, as the GM's readers decide it (opens_after above).
    and opens_after.is_open
    -- EB8 (elb-7 A): an `onlyAfter` route only once opened, then sent even when `hidden` (#805's ⚑ 1, ruled A, above).
    and only_after.is_open
    -- FX3-2 (#932): no way back to a landing place this group has left (left_landing above).
    and not left_landing.is_left
    -- #2086: neither a way that is off nor one to a place that is off, but from a place that is off itself. To a place the
    -- campaign has already, a way whose part alone is off stays.
    and (
      here_off.is_off
      or case
        when exists (select 1 from made m where m.pack_id = here.pack_id and m.entry_now = f.far_entry and not m.undone) then private.entry_in_play(g.campaign_id, r.id, (select c.settled from choices c), true, false)
        else private.entry_in_play(g.campaign_id, r.id, (select c.settled from choices c), false, false) and (fe.id is null or private.entry_in_play(g.campaign_id, fe.id, (select c.settled from choices c), false, false))
      end
    )
    and (
      -- A route may still name this place by the id it was made with.
      ends.from_entry in (here.entry_now, here.pack_entry_id)
      or (ends.to_entry in (here.entry_now, here.pack_entry_id) and coalesce(w.whole -> 'oneWay', 'false'::jsonb) = 'false'::jsonb)
    )
  order by g.number, r.id;
$$;
