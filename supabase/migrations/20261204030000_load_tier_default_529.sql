-- Ticket #529 (follow-up from #482): the load tiers read an option's own default when the campaign has stored no choice for
-- it, as the app does.
--
-- What it changes, plainly. A pack's rules set can say "with lamp oil on, these are the load tiers". With no choice stored
-- for that rule, the app reads the option's default. So do the database's rules sets (#486), but its load tiers read "no
-- choice": a character's tier in the log and on the screen could differ. Now private.campaign_choices reads the default,
-- for the rules sets and the load tiers alike. private.campaign_encumbrance, which asks it, is not touched.
--   A choice the rules set's own pack stores still comes first. Which choice counts when two packs share an option id is as
-- it was for the rules sets (#538 is its own ticket).
--   A tier kept from before is worked out again at the next change to what the character carries, or to the campaign's
-- setting rules, as ever.
-- Replaces two bodies. Same signatures, volatility, security settings and grants. No table, column, policy or grant
-- changes; drops, renames and deletes nothing, and writes no stored row.

-- Each of the campaign's packs, with the rule choices its rules sets read: those it stores, read through its renames, over
-- every option's choice in play.
-- builds on: private.campaign_choices from 20261203233000_load_rename_482.sql
-- As there, but for `in_play`, moved here from private.campaign_rules_sets, where its reading is unchanged.
create or replace function private.campaign_choices(campaign uuid) returns table (pack_id uuid, choices jsonb)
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
  ), stored as materialized (
    -- Each pack's stored choices, read through its renames.
    select cp.pack_id, coalesce(r.choices, '{}'::jsonb) || cp.option_choices as choices
    from public.campaign_packs cp
    left join renamed r on r.pack_id = cp.pack_id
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
      from options o
      join stored s on s.pack_id = o.pack_id
      order by o.pack_entry_id, o.id
    ) f
  )
  select s.pack_id, in_play.choices || s.choices
  from stored s
  cross join in_play;
$$;

-- builds on: private.campaign_rules_sets from 20261203233000_load_rename_482.sql
-- As there, but for the choices in play, which private.campaign_choices now gives with the stored ones.
create or replace function private.campaign_rules_sets(campaign uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.rules_with_choices(x.data, x.choices) order by x.homebrew, x.priority, x.pack_id desc, x.id), '[]'::jsonb)
  from (
    select e.data || coalesce(hidden.data, '{}'::jsonb) as data, c.choices,
      (p.kind = 'homebrew') as homebrew, cp.priority, p.id as pack_id, e.id
    from public.campaign_packs cp
    join private.campaign_choices(campaign) c on c.pack_id = cp.pack_id
    join public.packs p on p.id = cp.pack_id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet'
    left join public.library_entry_secrets hidden on hidden.id = e.id
    where cp.campaign_id = campaign
  ) x;
$$;
