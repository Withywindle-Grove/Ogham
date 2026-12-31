-- #2628: the starting coin reaches the purse.
--   Creation keeps the coin a character starts with, and what the gear cost, in its creation record; the review says what
--   is left. Nothing ever put that coin into the purse: the purses came later (20261111160000), and each was made empty.
--   1. A character that becomes approved (the GM's yes, or a send in a campaign with no approval) gets the coin that is left
--      in its purse, in the same transaction, on top of any coin the GM put there before.
--        How much: worked out here from the stored record, as the review does (src/app/creationReview.ts, moneyOf): what was
--        typed plus what the picks give, less what was spent when it was bought. A later price in the pack changes nothing.
--        In which coins: the one creation counted in; a rest that is not whole in it, in the smaller coins of the setting.
--        Nothing left, more spent than there was, or a record the app did not make: nothing is paid, and the approval stands.
--        Once: a character whose starting coin was paid, and not taken back by an Undo, is not paid again.
--   2. The Undo of the approval takes that coin back. When coin of a kind it paid has left the purse since (spent, given,
--      changed), the Undo is refused with the words of every such Undo, and nothing changes: what the purse holds then may
--      be coin the GM gave. Undoing the spending first opens it again. Sending an approved character back is no Undo: the
--      coin stays.
--   3. The log: a line of its own, character.startingCoin, read as every purse line is (its player and the GM; hard rule 5).
--      It has a request id of its own, so that the Undo of the approval is not taken for an Undo of coin
--      (private.undo_as_gm refuses a mixed one).
-- What it changes, plainly. Adds two functions, one trigger on public.actors, which fires only when a player character becomes
-- approved or stops being so, and one row in public.logged_commands. Replaces, drops and renames nothing, and changes no
-- stored row: a character approved before this keeps its purse as it is.

insert into public.logged_commands (name, level, gm_only) values ('character.startingCoin', 'simple', false);

-- The coin a creation record leaves, by coin name ({} for nothing).
create function private.starting_coin_left(campaign uuid, record jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  most constant numeric := 999999999;
  unit_key text := 'gp';
  unit_worth numeric := 1;
  left_over numeric := 0;
  sets jsonb;
  smaller jsonb;
  coin record;
  paid jsonb := '{}'::jsonb;
  n numeric;
begin
  if jsonb_typeof(record) is distinct from 'object' then
    return paid;
  end if;
  -- A part that is there and that the app can't have written pays nothing: the review would say another sum than a guess here.
  if jsonb_typeof(record -> 'moneyCoin' -> 'key') = 'string' then
    unit_key := record -> 'moneyCoin' ->> 'key';
    if length(unit_key) not between 1 and 40 or unit_key <> private.stock_trim(unit_key) then
      return paid;
    end if;
  end if;
  if jsonb_typeof(record -> 'moneyCoin' -> 'valueInBase') = 'number' then
    if (record -> 'moneyCoin' ->> 'valueInBase') !~ '^[1-9][0-9]{0,8}$' then
      return paid;
    end if;
    unit_worth := (record -> 'moneyCoin' ->> 'valueInBase')::numeric;
  end if;
  if jsonb_typeof(record -> 'startingMoney') = 'number' then
    if (record ->> 'startingMoney') !~ '^[0-9]{1,9}$' then
      return paid;
    end if;
    left_over := (record ->> 'startingMoney')::numeric;
  end if;
  select left_over + coalesce(sum((m.value #>> '{}')::numeric), 0) into left_over
  from jsonb_each(case when jsonb_typeof(record -> 'traitMoney') = 'object' then record -> 'traitMoney' else '{}'::jsonb end) m
  where case when jsonb_typeof(m.value) = 'number' then (m.value #>> '{}') ~ '^[0-9]{1,9}$' else false end;
  left_over := left_over * unit_worth;
  if jsonb_typeof(record -> 'spentBase') = 'number' then
    -- Never below 0: that would add coin the review does not show.
    if (record ->> 'spentBase') !~ '^[0-9]{1,15}$' then
      return paid;
    end if;
    left_over := left_over - (record ->> 'spentBase')::numeric;
  end if;
  if left_over <= 0 then
    return paid;
  end if;

  -- The top rules set last: the first from the top that names a coin wins (private.campaign_coin_keys).
  if left_over % unit_worth <> 0 then
    sets := private.campaign_rules_sets(campaign);
    for i in reverse jsonb_array_length(sets) - 1 .. 0 loop
      select jsonb_agg(c.value) into smaller
      from jsonb_array_elements(case when jsonb_typeof(sets -> i -> 'currency') = 'array' then sets -> i -> 'currency' else '[]'::jsonb end) c
      where jsonb_typeof(c.value) = 'object'
        and jsonb_typeof(c.value -> 'key') = 'string' and length(c.value ->> 'key') between 1 and 40
        and c.value ->> 'key' = private.stock_trim(c.value ->> 'key')
        and jsonb_typeof(c.value -> 'valueInBase') = 'number' and (c.value ->> 'valueInBase') ~ '^[1-9][0-9]{0,8}$';
      exit when smaller is not null;
    end loop;
  end if;
  if smaller is null then
    n := least(trunc(left_over / unit_worth), most);
    return case when n > 0 then jsonb_build_object(unit_key, n) else paid end;
  end if;
  for coin in
    select c.value ->> 'key' as key, (c.value ->> 'valueInBase')::numeric as worth
    from jsonb_array_elements(smaller) with ordinality c(value, place)
    where (c.value ->> 'valueInBase')::numeric <= unit_worth
    order by 2 desc, c.place
  loop
    n := least(trunc(left_over / coin.worth), most);
    if n > 0 and not paid ? coin.key then
      paid := paid || jsonb_build_object(coin.key, n);
      left_over := left_over - n * coin.worth;
    end if;
  end loop;
  return paid;
end;
$$;
revoke execute on function private.starting_coin_left(uuid, jsonb) from public, anon, authenticated;

-- Pays it when the character becomes approved; takes it back when an Undo ends the approval.
create function private.pay_starting_coin() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.purses;
  paid public.events;
  coins jsonb;
  was_reverting text := coalesce(current_setting('grimoire.reverting', true), '');
  was_type text := coalesce(current_setting('grimoire.event_type', true), '');
  was_reason text := coalesce(current_setting('grimoire.event_reason', true), '');
  was_request text := coalesce(current_setting('grimoire.request_id', true), '');
begin
  if new.approval <> 'approved' and was_reverting = '' then
    return null;
  end if;
  p := private.purse_of(new.campaign_id, new.id, null);
  if p.id is null then
    return null;
  end if;
  -- The payment that stands: its line, with no Undo of it.
  select e.* into paid from public.events e
  where e.campaign_id = new.campaign_id and e.target_table = 'purses' and e.target_id = p.id
    and e.type = 'character.startingCoin' and e.reverts_event_id is null
    and not exists (select 1 from public.events r where r.reverts_event_id = e.id)
  order by e.seq desc limit 1;

  if new.approval = 'approved' then
    if paid.id is not null then
      return null;
    end if;
    coins := private.starting_coin_left(new.campaign_id, new.creation);
  elsif paid.id is null then
    return null;
  else
    -- What it added, coin by coin.
    select jsonb_object_agg(a.key, a.value::bigint - coalesce((paid.before -> 'coins' ->> a.key)::bigint, 0)) into coins
    from jsonb_each_text(paid.after -> 'coins') a
    where a.value::bigint > coalesce((paid.before -> 'coins' ->> a.key)::bigint, 0);
  end if;
  if coins is null or coins = '{}'::jsonb then
    return null;
  end if;

  perform private.lock_purses(array[p.id]);
  perform set_config('grimoire.request_id', gen_random_uuid()::text, true);
  perform set_config('grimoire.event_reason', '', true);
  if new.approval = 'approved' then
    perform set_config('grimoire.reverting', '', true);
    perform set_config('grimoire.event_type', 'character.startingCoin', true);
    begin
      perform private.change_purse(private.purse_now(p.id), coins, 1);
    exception when sqlstate 'GR423' or check_violation then
      null; -- More than a purse can hold: the approval stands, and the purse stays as it is.
    end;
  else
    -- Any later line that stands and took out coin of a kind this one paid (an Undo of a coin line can't be undone itself).
    if exists (
      select 1 from public.events e, jsonb_object_keys(coins) k
      where e.campaign_id = new.campaign_id and e.target_table = 'purses' and e.target_id = p.id and e.seq > paid.seq
        and e.reverts_event_id is null and not exists (select 1 from public.events r where r.reverts_event_id = e.id)
        and coalesce((e.after -> 'coins' ->> k)::bigint, 0) < coalesce((e.before -> 'coins' ->> k)::bigint, 0)
    ) then
      raise exception 'That''s changed since. Undo the later change first.';
    end if;
    perform set_config('grimoire.reverting', paid.id::text, true);
    perform set_config('grimoire.event_type', 'event.undo', true);
    begin
      perform private.change_purse(private.purse_now(p.id), coins, -1);
    exception when sqlstate 'GR422' then
      raise exception 'That''s changed since. Undo the later change first.';
    end;
  end if;
  perform set_config('grimoire.reverting', was_reverting, true);
  perform set_config('grimoire.event_type', was_type, true);
  perform set_config('grimoire.event_reason', was_reason, true);
  perform set_config('grimoire.request_id', was_request, true);
  return null;
end;
$$;
revoke execute on function private.pay_starting_coin() from public, anon, authenticated;

-- After log_change, by name: the approval's line comes first.
create trigger pay_starting_coin after update of approval on public.actors
  for each row when (new.kind = 'pc' and old.approval is distinct from new.approval and (old.approval = 'approved' or new.approval = 'approved'))
  execute function private.pay_starting_coin();
