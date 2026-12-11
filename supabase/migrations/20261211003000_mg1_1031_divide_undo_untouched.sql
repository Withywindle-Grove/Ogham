-- MG-1 (#1031), a fix forward on 20261211000000_mg1_1031_divide_and_hide_again.sql (already applied on TEST): the Undo of
-- a division is refused, in plain words, once a thing it gave was taken in hand or put in a container since.
-- Why: a division's line on a thing keeps only what it changed (its carrier); the things go loose and out of hand, but
-- when they were already loose those columns did not change, so the generic check ("changed since") never looked at
-- them. Undone as it stood, a thing taken in hand went back to the stash still in hand, and one put in a bag stopped
-- the Undo with the container rule's raw words.
-- What it changes, plainly.
--   Replaces private.divide_action_lines: as before, plus, for the GM and the divider alike: every line the division
--   moved must be out of hand and loose, or in a container the same division moved (what a sack carried along), else
--   "That's changed since. Undo the later change first."
-- Adds, drops, renames and deletes nothing; changes no stored row and no access rule.
--
-- builds on: private.divide_action_lines from 20261211000000_mg1_1031_divide_and_hide_again.sql

-- As in 20261211000000_mg1_1031_divide_and_hide_again.sql, plus the check of the things as they are now.
create or replace function private.divide_action_lines(picked public.events, as_gm boolean) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[];
  odd_lines integer;
  reversals integer;
  unbalanced integer;
begin
  if picked.id is null or picked.type <> 'stash.divide' or picked.request_id is null or picked.reverts_event_id is not null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select coalesce(array_agg(e.id), '{}'),
         count(*) filter (where e.type <> 'stash.divide' or e.target_table not in ('purses', 'inventory_lines')
                            or e.before is null or e.after is null),
         count(*) filter (where e.reverts_event_id is not null)
    into ids, odd_lines, reversals
  from public.events e
  where e.campaign_id = picked.campaign_id and e.request_id = picked.request_id
    and e.actor_user_id is not distinct from picked.actor_user_id;
  select count(*) into unbalanced from (
    select k.coin
    from public.events e
    cross join lateral (
      select jsonb_object_keys(coalesce(e.after -> 'coins', '{}'::jsonb)) as coin
      union
      select jsonb_object_keys(coalesce(e.before -> 'coins', '{}'::jsonb))
    ) k
    where e.id = any (ids) and e.target_table = 'purses'
    group by k.coin
    having sum(coalesce((e.after -> 'coins' ->> k.coin)::bigint, 0) - coalesce((e.before -> 'coins' ->> k.coin)::bigint, 0)) <> 0
  ) moved;
  if odd_lines > 0 or reversals > 0 or unbalanced > 0 then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- The things as they are now: still out of hand, and loose or in a container this division moved.
  if exists (
    select 1
    from public.events e
    join public.inventory_lines l on l.id = e.target_id
    where e.id = any (ids) and e.target_table = 'inventory_lines'
      and (
        l.equipped
        or (l.container_line_id is not null and not exists (
          select 1 from public.events c
          where c.id = any (ids) and c.target_table = 'inventory_lines' and c.target_id = l.container_line_id))
      )
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  if not as_gm and exists (
    select 1
    from public.events e
    left join public.purses p on e.target_table = 'purses' and p.id = e.target_id
    where e.id = any (ids)
      and (
        (e.target_table = 'purses' and (p.id is null or not private.may_receive_coin(p)))
        or (e.target_table = 'inventory_lines' and (e.after ->> 'actor_id') is not null and not exists (
          select 1 from public.actors a
          where a.id = (e.after ->> 'actor_id')::uuid and a.approval = 'approved' and a.status <> 'archived'))
      )
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  return ids;
end;
$$;
revoke execute on function private.divide_action_lines(public.events, boolean) from public, anon, authenticated;
