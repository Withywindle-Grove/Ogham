-- Ticket #791 (FX3-17, spec fixes-loop-3): the database's load words follow the app's burden levels, as fixes loop 2
-- made the app read them (FX2-5, #746: settingInPlay.ts burdenSets, encumbrance.ts readTiers, burdenWords.ts nameLevels).
--
-- What it changes, plainly. A character's load line (carrier_loads.tier) and the log's "… is now <level>" line now say the
-- same word as the app's load tile:
--   1. Every pack's rules sets count for the load, lowest pack first, each filling in only what it says. Before, of two
--      rules sets with one id only the higher one counted, so a higher pack that gave no coin levels hid the lower pack's.
--      A rules set kept, marked removed (#316), is left out, as the app leaves it out.
--   2. A level with no label is kept (before, it was dropped, and a load in it read the next level up).
--   3. A level with no name of its own (no label, or a label that only says its own limit, "Up to 400 coins") reads the
--      name at its place in a pack's `levelNames`: the levels' own pack first, then the highest pack whose list is as long
--      as the levels. Before, the database kept the label as the pack wrote it.
--   A word kept from before is worked out again at the next change to what the character carries, or to the campaign's
-- setting rules, as ever.
-- Three new functions, for the database's own use. Replaces two bodies: same signatures, volatility, security settings and
-- grants. No table, column, policy or grant changes; drops, renames and deletes nothing, and writes no stored row.

-- Every pack's rules sets' encumbrance, lowest pack first (settingInPlay.ts, burdenSets): the homebrew layer last, then by
-- priority, equal priorities by pack id (stack.ts stackOrder, read from the bottom), and inside a pack by entry id (the
-- order campaign_library gives). Each read through its own pack's choices. Only sections that are objects.
create function private.campaign_burden_sections(campaign uuid) returns table (pack_id uuid, section jsonb, at bigint)
language sql stable security definer set search_path = '' as $$
  select s.pack_id, s.section, row_number() over (order by s.homebrew, s.priority, s.pack_id::text desc, s.id)
  from (
    select cp.pack_id, cp.priority, (p.kind = 'homebrew') as homebrew, e.id, private.resolved_encumbrance(e.data, c.choices) as section
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    join private.campaign_choices(campaign) c on c.pack_id = cp.pack_id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet' and not e.removed
    where cp.campaign_id = campaign
  ) s
  where jsonb_typeof(s.section) = 'object';
$$;
revoke execute on function private.campaign_burden_sections(uuid) from public, anon, authenticated;

-- A level with no name of its own (burdenWords.ts isUnnamed): no label, or a label that holds its own limit's figure, as
-- "400" or "1,600", which only says the table's limit again.
create function private.level_unnamed(label text, max_value numeric) returns boolean
language sql immutable set search_path = '' as $$
  select private.stock_trim(label) = '' or exists (
    select 1
    from unnest(array[trunc(max_value)::text, regexp_replace(trunc(max_value)::text, '(\d)(?=(\d{3})+$)', '\1,', 'g')]) f(figure)
    where coalesce(label, '') ~ ('(^|[^0-9,])' || f.figure || '([^0-9,]|$)')
  );
$$;
revoke execute on function private.level_unnamed(text, numeric) from public, anon, authenticated;

-- One mode's levels as the app reads them, each with its word (encumbrance.ts readTiers, burdenWords.ts levelWords): the
-- valid levels lightest first, a level with no label kept; when one has no name of its own, the names from a pack's
-- `levelNames` (every one words, as many as the levels): the levels' own pack's (the highest that gives this mode's
-- `tiers`) first, then the highest other pack's; else as built. `sources`: campaign_burden_sections, lowest first.
create function private.named_levels(tiers jsonb, max_key text, mode text, sources jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  levels jsonb;
  own text;
  names jsonb;
begin
  select coalesce(jsonb_agg(l.tier || jsonb_build_object('label', l.label) order by l.max_value, l.at), '[]'::jsonb)
  into levels
  from (
    select t.tier, t.at, private.whole_or_null(t.tier -> max_key) as max_value,
      case when jsonb_typeof(t.tier -> 'label') = 'string' then t.tier ->> 'label' else '' end as label
    from jsonb_array_elements(case when jsonb_typeof(tiers) = 'array' then tiers else '[]'::jsonb end) with ordinality as t(tier, at)
    where jsonb_typeof(t.tier) = 'object'
  ) l
  where l.max_value is not null;
  if jsonb_array_length(levels) = 0 or not exists (
    select 1 from jsonb_array_elements(levels) l(v) where private.level_unnamed(l.v ->> 'label', private.whole_or_null(l.v -> max_key))
  ) then
    return levels;
  end if;
  select s.v ->> 'pack' into own
  from jsonb_array_elements(sources) with ordinality as s(v, at)
  where jsonb_typeof(s.v -> 'section' -> mode) = 'object' and jsonb_typeof(s.v -> 'section' -> mode -> 'tiers') = 'array'
  order by s.at desc limit 1;
  select n.names into names
  from jsonb_array_elements(sources) with ordinality as s(v, at)
  cross join lateral (
    select case when jsonb_typeof(s.v -> 'section' -> 'levelNames') = 'array'
      and not exists (
        select 1 from jsonb_array_elements(s.v -> 'section' -> 'levelNames') w(word)
        where jsonb_typeof(w.word) <> 'string' or private.stock_trim(w.word #>> '{}') = ''
      )
      then (select jsonb_agg(to_jsonb(private.stock_trim(w.word #>> '{}')) order by w.at)
            from jsonb_array_elements(s.v -> 'section' -> 'levelNames') with ordinality as w(word, at))
    end as names
  ) n
  where jsonb_array_length(n.names) = jsonb_array_length(levels)
  order by coalesce(s.v ->> 'pack' = own, false) desc, s.at desc limit 1;
  if names is null then
    return levels;
  end if;
  return (
    select jsonb_agg(case when private.level_unnamed(l.v ->> 'label', private.whole_or_null(l.v -> max_key))
      then l.v || jsonb_build_object('label', names ->> (l.at - 1)::int) else l.v end order by l.at)
    from jsonb_array_elements(levels) with ordinality as l(v, at)
  );
end;
$$;
revoke execute on function private.named_levels(jsonb, text, text, jsonb) from public, anon, authenticated;

-- builds on: private.campaign_encumbrance from 20261203233000_load_rename_482.sql
-- The campaign's encumbrance rules, combined (settingInPlay.ts, its `encumbrance`): every pack's rules sets merged lowest
-- first (campaign_burden_sections), where before one rules set per id won whole; then the coin and slot levels as the app
-- reads them, each with its word (named_levels). Same signature, volatility and security settings.
create or replace function private.campaign_encumbrance(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  sources jsonb;
  combined jsonb := '{}'::jsonb;
  section jsonb;
  mode text;
begin
  select coalesce(jsonb_agg(jsonb_build_object('pack', s.pack_id, 'section', s.section) order by s.at), '[]'::jsonb)
  into sources from private.campaign_burden_sections(campaign) s;
  for section in select x.v -> 'section' from jsonb_array_elements(sources) with ordinality as x(v, at) order by x.at loop
    combined := private.jsonb_merge(combined, section);
  end loop;
  foreach mode in array array['coin', 'slot'] loop
    if jsonb_typeof(combined -> mode) = 'object' then
      combined := jsonb_set(combined, array[mode, 'tiers'],
        private.named_levels(combined -> mode -> 'tiers', case when mode = 'coin' then 'max' else 'maxSlots' end, mode, sources));
    end if;
  end loop;
  return combined;
end;
$$;

-- builds on: private.load_tiers from 20261029160000_m5_intents.sql
-- A mode's tiers: valid ones (a whole max), lightest first (encumbrance.ts readTiers). A level with no label is kept, its
-- label '' (B16, FX2-5); before, it was dropped. Same signature, volatility and security settings.
create or replace function private.load_tiers(value jsonb, max_key text) returns table (label text, max_value numeric, at bigint)
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(t.tier -> 'label') = 'string' then t.tier ->> 'label' else '' end, private.whole_or_null(t.tier -> max_key), t.at
  from jsonb_array_elements(case when jsonb_typeof(value) = 'array' then value else '[]'::jsonb end) with ordinality as t(tier, at)
  where jsonb_typeof(t.tier) = 'object' and private.whole_or_null(t.tier -> max_key) is not null;
$$;
