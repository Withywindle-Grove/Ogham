-- Three small points of the review of #2018 (#2053). No table, column or row changes, and nothing is dropped or deleted.
--   1. The log's line of a suggestion was the caller's too when the suggestion stood neither before nor after the change
--      (the Undo of a taking back that leaves it replaced). Whoever is the caller by then could never read it.
--   2. A shared section of a place in the same Area did not reach players when the pack wrote blanks around that place's
--      `parentId`. The GM's device trims it.
--   3. A rule whose id has blanks around it could not be closed: the GM's device sends the id without them. The switch is
--      kept, and the players' read finds it, by the trimmed id; and a rule whose id is blanks alone, which the GM's device
--      does not list and nobody could close, is not sent.

-- builds on: private.log_audience_scene_suggestions from 20261226021606_fix_2018_suggestion_readers_and_times.sql
-- As there, but the caller only when the suggestion stood before or after the change, as the table's own rule has it.
create or replace function private.log_audience_scene_suggestions(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid, out group_no integer, out readers uuid[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if array[old_row ->> 'ended_by', new_row ->> 'ended_by'] && private.scene_suggestion_endings() then
    who_sees := 'gm';
    return;
  end if;
  who_sees := 'group';
  group_no := private.scene_player_group((new_row ->> 'actor_id')::uuid);
  select array_agg(distinct r.reader) into readers
  from (
    select (new_row ->> 'player_user_id')::uuid as reader
    union all
    select private.scene_caller((new_row ->> 'campaign_id')::uuid, group_no)
    where exists (
      select 1 from unnest(array[old_row, new_row]) s(one)
      where s.one is not null and s.one ->> 'ended_at' is null and not (s.one ->> 'undone')::boolean
    )
  ) r
  where r.reader is not null;
end;
$$;
revoke execute on function private.log_audience_scene_suggestions(jsonb, jsonb) from public, anon, authenticated;

-- builds on: public.knowledge_for_players from 20261226021558_reads_1924_new_eyes.sql
-- As there, but a neighbour's link to its Area is read without the blanks around it.
create or replace function public.knowledge_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, share_id uuid, place_name text, heading text, body jsonb, shared_clock bigint)
language sql stable security definer set search_path = '' as $$
  with here as (
    select g.number as group_number, p.pack_id, p.pack_entry_id, coalesce(p.pack_parent_id, '') as parent,
      -- The ids its entry and the place it sits in have now.
      coalesce((select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n), p.pack_entry_id) as entry_now,
      (select n.pack_entry_id from private.location_now(p.pack_id, p.pack_parent_id) n) as parent_now,
      private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)) as name
    from public.party_groups g
    cross join lateral private.current_group_place(g.campaign_id, g.number) gp
    -- A group that is nowhere yet (a new one) reads what is open too.
    left join public.places p on p.id = gp.place_id and not p.undone
    where g.campaign_id = campaign
  ),
  -- The campaign's shares, each with the id its entry has now; where one section has a row under an old id and one under
  -- the new, the newest decides, so a section taken back stays closed (ruling 4: the newest wins).
  shares as (
    select distinct on (k.group_number, k.pack_id, k.entry_now, k.section_at) k.*
    from (
      select s.*, coalesce((select n.pack_entry_id from private.location_now(s.pack_id, s.entry_id) n), s.entry_id) as entry_now
      from public.knowledge_shares s
      where s.campaign_id = campaign and not s.undone
    ) k
    order by k.group_number, k.pack_id, k.entry_now, k.section_at, k.updated_at desc, k.id
  ),
  -- Each open section once, whichever group it was shared with.
  sections as (
    select distinct on (o.pack_id, o.entry_now, o.section_at) o.*
    from shares o where o.shared
    order by o.pack_id, o.entry_now, o.section_at, o.updated_at desc, o.id
  ),
  -- The sections each group's place holds: its own, those of the places it sits in, and of the other places of its Area.
  held as (
    select h.group_number, s.id
    from here h
    -- A pack no longer attached to the campaign sends nothing, as place_rules_for_players (review of P4).
    join public.campaign_packs cp on cp.campaign_id = campaign and cp.pack_id = h.pack_id
    join sections s on s.pack_id = h.pack_id
    where private.group_in_play(campaign, h.group_number)
      and (s.entry_now in (select (c.entry).pack_entry_id from private.place_chain(h.pack_id, h.pack_entry_id) c)
        or (h.parent <> '' and exists (
          select 1 from public.library_entries e
          where e.pack_id = s.pack_id and e.kind = 'location' and e.pack_entry_id = s.entry_now and private.stock_trim(e.data ->> 'parentId') in (h.parent, h.parent_now)
        )))
  )
  select h.group_number, s.id,
    case when s.pack_id = h.pack_id and s.entry_now = h.entry_now then h.name
      else coalesce(private.known_entry_name(campaign, h.group_number, s.pack_id, s.entry_now),
        case when exists (select 1 from held m where m.id = s.id and m.group_number = h.group_number) then h.name else '' end) end,
    private.plain_link_text(s.heading), private.plain_link_marks(s.body), s.shared_clock
  from here h
  cross join sections s
  where private.group_read_as(campaign, h.group_number, as_player)
    and exists (select 1 from held m where m.id = s.id)
  order by h.group_number, s.shared_clock, s.updated_at, s.id;
$$;
revoke execute on function public.knowledge_for_players(uuid, uuid) from public, anon;
grant execute on function public.knowledge_for_players(uuid, uuid) to authenticated, service_role;

-- builds on: public.set_place_rule_switch from 20261226021548_m4_1663_region_switches_and_way.sql
-- As there, but a rule's id is matched and kept without the blanks around it.
create or replace function public.set_place_rule_switch(campaign uuid, pack uuid, entry_id text, rule_id text, which text, value boolean)
returns public.place_rule_switches
language plpgsql security invoker set search_path = '' as $$
declare
  entry public.library_entries;
  row_now public.place_rule_switches;
  name_of_rule text;
  the_rule jsonb;
begin
  -- As the GM's device reads the rule, and as the switch is kept; blanks alone name no rule.
  rule_id := nullif(private.stock_trim(rule_id), '');
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if which is null or which not in ('eye', 'inForce', 'encounters', 'resting') or value is null or rule_id is null then
    raise exception 'That isn''t a switch on a rule.';
  end if;
  select * into entry from public.library_entries e where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = entry_id;
  if entry.id is null or not exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = pack) then
    raise exception 'That place isn''t in an attached pack.';
  end if;
  if which in ('encounters', 'resting') then
    -- The Region's two switches: any place of the pack may have them, and they name themselves.
    if rule_id <> which then
      raise exception 'That isn''t a switch on a rule.';
    end if;
    name_of_rule := which;
  elsif which = 'inForce' then
    if jsonb_typeof(entry.data -> 'encounterCheck') is distinct from 'object' then
      raise exception 'That place has no encounter check of its own.';
    end if;
    name_of_rule := coalesce(nullif(trim(entry.data #>> '{encounterCheck,name}'), ''), 'Encounter check');
  else
    select r into the_rule
    from jsonb_array_elements(case when jsonb_typeof(entry.data -> 'rules') = 'array' then entry.data -> 'rules' else '[]'::jsonb end) r
    where jsonb_typeof(r) = 'object' and private.stock_trim(r ->> 'id') = set_place_rule_switch.rule_id
    limit 1;
    if the_rule is null then
      raise exception 'That rule isn''t in that place.';
    end if;
    -- A rule the pack keeps for the GM is never opened to players (Francis: "never a rule the pack marks GM-only").
    if value and (the_rule -> 'gmOnly') = 'true'::jsonb then
      raise exception 'The book keeps this for the GM: players never see it.';
    end if;
    name_of_rule := coalesce(the_rule ->> 'name', '');
  end if;
  select * into row_now from public.place_rule_switches s
  where s.campaign_id = campaign and s.pack_id = pack and s.entry_id = set_place_rule_switch.entry_id
    and s.rule_id = set_place_rule_switch.rule_id and s.which = set_place_rule_switch.which and not s.undone;
  if row_now.id is null then
    insert into public.place_rule_switches (campaign_id, pack_id, entry_id, rule_id, which, value, rule_name, place_name)
    values (campaign, pack, entry_id, rule_id, which, value, left(coalesce(name_of_rule, ''), 200), left(coalesce(entry.name, ''), 200))
    returning * into row_now;
  elsif row_now.value is distinct from value then
    update public.place_rule_switches s set value = set_place_rule_switch.value where s.id = row_now.id
    returning * into row_now;
  end if;
  return row_now;
end;
$$;
revoke execute on function public.set_place_rule_switch(uuid, uuid, text, text, text, boolean) from public, anon;
grant execute on function public.set_place_rule_switch(uuid, uuid, text, text, text, boolean) to authenticated, service_role;

-- builds on: public.place_rules_for_players from 20261226021558_reads_1924_new_eyes.sql
-- As there, but a rule's switch is found by its id without the blanks around it, and a rule with no other id is left out.
create or replace function public.place_rules_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, name text, body jsonb, button text)
language sql stable security definer set search_path = '' as $$
  with levels as materialized (
    select g.number as group_number, p.pack_id, coalesce(nullif(p.players_name, ''), p.name) as own_name, c.depth, c.entry, w.marks,
      -- The narrowest level with a marked rule or a check of its own, the GM's part and the GM's own rules counted:
      -- its encounter rules hold, every wider level's are replaced (srp-9; the same rule as levelsAt, placeLevels.ts).
      min(c.depth) filter (where cardinality(w.marks) > 0 or w.has_check) over (partition by g.number) as winner
    from public.party_groups g
    cross join lateral private.current_group_place(g.campaign_id, g.number) gp
    join public.places p on p.id = gp.place_id and not p.undone and p.pack_id is not null
    join public.campaign_packs cp on cp.campaign_id = g.campaign_id and cp.pack_id = p.pack_id
    cross join lateral private.place_chain(p.pack_id, p.pack_entry_id) c
    left join public.library_entry_secrets h on h.id = (c.entry).id
    cross join lateral (select (c.entry).data || coalesce(h.data, '{}'::jsonb) as whole) d
    cross join lateral (select private.encounter_marks(d.whole) as marks, coalesce(jsonb_typeof(d.whole -> 'encounterCheck') = 'object', false) as has_check) w
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
      and private.place_shown(campaign, g.number, p.id)
  )
  select l.group_number,
    case when l.depth = 0 then private.plain_link_text(l.own_name)
      else private.shown_place_name(campaign, l.group_number, l.pack_id, (l.entry).pack_entry_id, l.own_name) end,
    private.plain_link_text(r.value ->> 'name'), private.plain_link_marks(r.value -> 'text'), private.plain_link_text(coalesce(r.value ->> 'button', ''))
  from levels l
  -- Only from the part of the entry players may read.
  cross join lateral jsonb_array_elements(case when jsonb_typeof((l.entry).data -> 'rules') = 'array' then (l.entry).data -> 'rules' else '[]'::jsonb end) with ordinality r(value, at)
  where jsonb_typeof(r.value) = 'object'
    and coalesce(private.stock_trim(r.value ->> 'id'), '') <> '' and coalesce(r.value ->> 'name', '') <> ''
    -- A replaced encounter rule is left out whole, and nothing says so.
    and not (l.depth > coalesce(l.winner, l.depth)
      and (coalesce(r.value -> 'encounter' = 'true'::jsonb, false) or private.stock_trim(r.value ->> 'id') = any (l.marks)))
    -- Never a rule the pack keeps for the GM, whatever a switch says (Francis's approved words); else open unless closed.
    and (r.value -> 'gmOnly') is distinct from 'true'::jsonb
    and coalesce(
      (select s.value from public.place_rule_switches s
       where s.campaign_id = campaign and s.pack_id = l.pack_id
         and (s.entry_id = (l.entry).pack_entry_id
           or (jsonb_typeof((l.entry).data -> 'replaces') = 'array' and ((l.entry).data -> 'replaces') ? s.entry_id
             and not exists (
               select 1 from public.library_entries x
               where x.pack_id = s.pack_id and x.kind = 'location' and x.pack_entry_id = s.entry_id
             )
             and not exists (
               select 1 from public.library_entries y
               where y.pack_id = s.pack_id and y.kind = 'location' and y.id <> (l.entry).id
                 and jsonb_typeof(y.data -> 'replaces') = 'array' and (y.data -> 'replaces') ? s.entry_id
             )))
         and s.rule_id = private.stock_trim(r.value ->> 'id') and s.which = 'eye' and not s.undone
       order by s.updated_at desc, s.id
       limit 1),
      true
    )
  order by l.group_number, l.depth, r.at;
$$;
revoke execute on function public.place_rules_for_players(uuid, uuid) from public, anon;
grant execute on function public.place_rules_for_players(uuid, uuid) to authenticated, service_role;
