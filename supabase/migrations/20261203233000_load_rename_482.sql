-- Ticket #482 (follow-up from the review of #481; spec supplement-import, sitting C): the load tiers read a campaign's rule
-- choices through a renamed option, as the app does (src/modules/library/renamedChoices.ts).
--
-- What it changes, plainly. A rule choice is stored under the option's id. When a pack's update renames that option, the app
-- and the database's copy of the rules sets still find the choice under the old id (#470). The load tiers did not: a
-- character's load was worked out as if the choice had never been made. Now both read it in one place, campaign_choices.
--   A tier kept from before is worked out again at the next change to what the character carries, or to the campaign's
-- setting rules, as ever.
-- One new function, for the database's own use. Replaces two bodies: same signatures, volatility, security settings and
-- grants. No table, column, policy or grant changes; drops, renames and deletes nothing, and writes no stored row.

-- Each of the campaign's packs, with its stored rule choices read through the pack's renames.
-- Moved from private.campaign_rules_sets (20261203230000_by_option_default_486.sql), where its reading is unchanged.
create function private.campaign_choices(campaign uuid) returns table (pack_id uuid, choices jsonb)
language sql stable security definer set search_path = '' as $$
  with options as materialized (
    select o.id, o.pack_id, o.pack_entry_id, o.data, cp.option_choices
    from public.campaign_packs cp
    join public.library_entries o on o.pack_id = cp.pack_id and o.kind = 'option'
    where cp.campaign_id = campaign
  ), old as materialized (
    select o.id as option, o.pack_id, o.pack_entry_id, o.option_choices, t.old_id, r.at
    from options o
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(o.data -> 'replaces') = 'array' then o.data -> 'replaces' else '[]'::jsonb end
    ) with ordinality r(written, at)
    cross join lateral (
      select btrim(
        r.written #>> '{}',
        E' \u0009\u000a\u000b\u000c\u000d                 　﻿'
      ) as old_id
    ) t
    where jsonb_typeof(r.written) = 'string' and t.old_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ), renamed as (
    -- Of an option's old ids with a choice, the first listed counts: it is added last, and the last one stays.
    select old.pack_id, jsonb_object_agg(old.pack_entry_id, old.option_choices -> old.old_id order by old.at desc) as choices
    from old
    where old.option_choices ? old.old_id
      and not exists (select 1 from options still where still.pack_id = old.pack_id and still.pack_entry_id = old.old_id)
      and not exists (select 1 from old y where y.pack_id = old.pack_id and y.option <> old.option and y.old_id = old.old_id)
    group by old.pack_id
  )
  select cp.pack_id, coalesce(r.choices, '{}'::jsonb) || cp.option_choices
  from public.campaign_packs cp
  left join renamed r on r.pack_id = cp.pack_id
  where cp.campaign_id = campaign;
$$;
revoke execute on function private.campaign_choices(uuid) from public, anon, authenticated;

-- builds on: private.campaign_rules_sets from 20261203230000_by_option_default_486.sql
-- As there, but for the renames, which `stored` now reads from private.campaign_choices.
create or replace function private.campaign_rules_sets(campaign uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with stored as materialized (
    select cp.pack_id, cp.priority, c.choices
    from public.campaign_packs cp
    join private.campaign_choices(campaign) c on c.pack_id = cp.pack_id
    where cp.campaign_id = campaign
  ), in_play as materialized (
    -- Each option's choice in play (campaignSetting.ts, choiceInPlay): of the options with one id, the first by entry id.
    select coalesce(jsonb_object_agg(f.pack_entry_id, f.choice) filter (where f.choice is not null), '{}'::jsonb) as choices
    from (
      select distinct on (o.pack_entry_id) o.pack_entry_id,
        case
          when jsonb_typeof(o.data -> 'extends') = 'string' and btrim(o.data ->> 'extends', E' \t\r\n') <> '' then null
          else coalesce(s.choices ->> o.pack_entry_id, case when jsonb_typeof(o.data -> 'default') = 'string' then o.data ->> 'default' end)
        end as choice
      from stored s
      join public.library_entries o on o.pack_id = s.pack_id and o.kind = 'option'
      order by o.pack_entry_id, o.id
    ) f
  )
  select coalesce(jsonb_agg(private.rules_with_choices(x.data, x.choices) order by x.homebrew, x.priority, x.pack_id desc, x.id), '[]'::jsonb)
  from (
    select e.data || coalesce(hidden.data, '{}'::jsonb) as data, in_play.choices || s.choices as choices,
      (p.kind = 'homebrew') as homebrew, s.priority, p.id as pack_id, e.id
    from stored s
    cross join in_play
    join public.packs p on p.id = s.pack_id
    join public.library_entries e on e.pack_id = s.pack_id and e.kind = 'rulesSet'
    left join public.library_entry_secrets hidden on hidden.id = e.id
  ) x;
$$;

-- builds on: private.campaign_encumbrance from 20261029160000_m5_intents.sql
-- As there, but for `choices`, the pack's stored ones read through its renames.
create or replace function private.campaign_encumbrance(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  combined jsonb := '{}'::jsonb;
  section jsonb;
begin
  for section in
    with links as (
      select cp.pack_id, cp.priority, (p.kind = 'homebrew') as homebrew, coalesce(cp.overrides, '{}'::jsonb) as overrides,
        c.choices
      from public.campaign_packs cp join public.packs p on p.id = cp.pack_id
      join private.campaign_choices(campaign) c on c.pack_id = cp.pack_id
      where cp.campaign_id = campaign
    ), entries as (
      select e.id, e.pack_entry_id, e.data, l.pack_id, l.priority, l.homebrew, l.choices,
        l.overrides ? ('rulesSet:' || e.pack_entry_id) as preferred,
        min(e.id::text) over (partition by e.pack_entry_id) as first_seen
      from public.library_entries e join links l on l.pack_id = e.pack_id
      where e.kind = 'rulesSet'
    ), winners as (
      select distinct on (en.pack_entry_id) en.*
      from entries en
      order by en.pack_entry_id, en.preferred desc, en.homebrew desc, en.priority desc, en.pack_id::text
    )
    select private.resolved_encumbrance(w.data, w.choices)
    from winners w
    order by w.homebrew, w.priority, w.pack_id::text desc, w.first_seen
  loop
    if jsonb_typeof(section) = 'object' then
      combined := private.jsonb_merge(combined, section);
    end if;
  end loop;
  return combined;
end;
$$;
