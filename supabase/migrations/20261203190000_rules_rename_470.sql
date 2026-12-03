-- Ticket #470 (spec supplement-import, sitting C, a technical follow-up): the campaign's rules sets read a rule choice
-- through its option's rename, as the app reads them (src/modules/library/renamedChoices.ts, choicesReadThrough).
--
-- What it changes, plainly. A pack's rules set says what changes with a choice (`byOption`: "lamp-oil=on"). When an
-- Update renames the option through its `replaces`, the campaign's choice stays stored under the old id, and the
-- database no longer read it: the rules sets came back as if no choice had been made. Now each pack's choices are read
-- under the option's own id first, as before; with none stored there, under an old id its `replaces` lists, in the order
-- listed. An old id that is still one of the pack's options, or that two of them claim, is no rename (replaces.ts,
-- replacedBy; as private.weather_every reads it, 20261203140000).
-- Everything that reads the rules sets here follows: private.down_at, activity_who, campaign_coin_keys, weather_every.
-- Replaces one body. Same signature, volatility, security settings and grants. No table, column, policy or grant
-- changes; drops, renames and deletes nothing, and writes no stored row.

-- builds on: private.campaign_rules_sets from 20261101120000_m5_review_fixes.sql
-- As there, plus `renamed`: a pack's choices stored under an old id, each under its option's id now. The stored choices
-- go over them, so the option's own id wins.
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
      -- Of an option's old ids with a choice, the first listed counts: it is added last, and the last one stays.
      select jsonb_object_agg(o.pack_entry_id, cp.option_choices -> r.old_id order by r.at desc) as choices
      from public.library_entries o
      cross join lateral jsonb_array_elements_text(
        case when jsonb_typeof(o.data -> 'replaces') = 'array' then o.data -> 'replaces' else '[]'::jsonb end
      ) with ordinality r(old_id, at)
      where o.pack_id = cp.pack_id and o.kind = 'option'
        and cp.option_choices ? r.old_id
        and not exists (
          select 1 from public.library_entries still
          where still.pack_id = o.pack_id and still.kind = 'option' and still.pack_entry_id = r.old_id
        )
        and not exists (
          select 1 from public.library_entries y
          where y.pack_id = o.pack_id and y.kind = 'option' and y.id <> o.id
            and jsonb_typeof(y.data -> 'replaces') = 'array' and (y.data -> 'replaces') ? r.old_id
        )
    ) renamed
    where cp.campaign_id = campaign
  ) x;
$$;
