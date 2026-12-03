-- Ticket #470, review of #481: the campaign's rules sets read an option's old ids (`replaces`) as the app reads them
-- (src/modules/library/replaces.ts).
--
-- What it changes, plainly. 20261203190000 matched each old id as the pack wrote it. The app takes only texts, trims
-- them, and passes over one that is no valid id. With a padded id ("lantern-oil ") the two disagreed on which choice
-- counts, and so on the HP at which a character is Down and its purse open to the others. Now each old id is trimmed and
-- checked once, and the choice, the "still in the pack" test and the other options' claims all read that.
-- Replaces one body. Same signature, volatility, security settings and grants. No table, column, policy or grant
-- changes; drops, renames and deletes nothing, and writes no stored row.

-- builds on: private.campaign_rules_sets from 20261203190000_rules_rename_470.sql
-- As there, but for `old`: the old ids the pack's options list, trimmed (of every blank the app's trim takes) and valid.
create or replace function private.campaign_rules_sets(campaign uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.rules_with_choices(x.data, x.choices) order by x.homebrew, x.priority, x.pack_id desc, x.id), '[]'::jsonb)
  from (
    select e.data || coalesce(s.data, '{}'::jsonb) as data, coalesce(renamed.choices, '{}'::jsonb) || cp.option_choices as choices,
      (p.kind = 'homebrew') as homebrew, cp.priority, p.id as pack_id, e.id
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet'
    left join public.library_entry_secrets s on s.id = e.id
    cross join lateral (
      with old as (
        select o.id as option, o.pack_entry_id, t.old_id, r.at
        from public.library_entries o
        cross join lateral jsonb_array_elements(
          case when jsonb_typeof(o.data -> 'replaces') = 'array' then o.data -> 'replaces' else '[]'::jsonb end
        ) with ordinality r(written, at)
        cross join lateral (
          select btrim(
            r.written #>> '{}',
            E' \u0009\u000a\u000b\u000c\u000d                 　﻿'
          ) as old_id
        ) t
        where o.pack_id = cp.pack_id and o.kind = 'option'
          and jsonb_typeof(r.written) = 'string' and t.old_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      )
      -- Of an option's old ids with a choice, the first listed counts: it is added last, and the last one stays.
      select jsonb_object_agg(old.pack_entry_id, cp.option_choices -> old.old_id order by old.at desc) as choices
      from old
      where cp.option_choices ? old.old_id
        and not exists (
          select 1 from public.library_entries still
          where still.pack_id = cp.pack_id and still.kind = 'option' and still.pack_entry_id = old.old_id
        )
        and not exists (select 1 from old y where y.option <> old.option and y.old_id = old.old_id)
    ) renamed
    where cp.campaign_id = campaign
  ) x;
$$;
