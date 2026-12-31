-- #2628: the starting coin for the characters that were approved before 20270102001530 and never got it.
--   Francis, 30 Dec 2026 (card): "Pay the 83 with empty purses". The count on the live database that day: 84 approved
--   characters in 13 campaigns never paid, 83 of them with an empty purse, none with coin put in by hand.
--   Pays each approved player character, once, the coin its creation left (private.starting_coin_left, the same sum as at an
--   approval), with the same log line (character.startingCoin, read by its player and the GM). Only when, at this moment:
--     - its purse was never paid the starting coin, and holds nothing;
--     - no coin was ever put into the purse by hand (purse.add), also if it is gone again;
--     - the character is not archived and not dead, and its campaign is not retired: the app gives those no coin either.
--   A second run pays nobody. It prints the counts before and after, and stops, changing nothing, if one purse does not hold
--   what was paid. It has no limit of its own: the push reads the count on the live database first (the push sheet).
--   The Undo of an approval from before this file takes the coin back too, by the rules of 20270102001530.
-- What it changes, plainly. Adds no table, function or trigger, and drops nothing: it fills empty purses and writes one log
-- line for each.
-- How to take it back, as the database's owner. Each line has its own time. Right after the run, read the first and the last
-- (no other payment has an empty actor_user_id: an approval has its GM's or its player's), and keep them:
--   select min(e.created_at), max(e.created_at), count(*) from public.events e
--   where e.type = 'character.startingCoin' and e.actor_user_id is null and e.target_table = 'purses';
-- Write them in place of THE FIRST and THE LAST, whole, to the last digit. A purse that holds another sum by then stays as it
-- is, and so does its line. A purse taken back is not paid by this file again; a new approval pays it.
--   do $back$
--   declare line record;
--   begin
--     for line in
--       select e.id, e.target_id, e.after -> 'coins' as coins from public.events e
--       where e.type = 'character.startingCoin' and e.actor_user_id is null and e.target_table = 'purses'
--         and e.created_at between 'THE FIRST' and 'THE LAST' and not exists (select 1 from public.events r where r.reverts_event_id = e.id)
--       order by e.target_id
--     loop
--       perform private.lock_purses(array[line.target_id]);
--       continue when (private.purse_now(line.target_id)).coins is distinct from line.coins;
--       perform set_config('grimoire.reverting', line.id::text, true);
--       perform set_config('grimoire.event_type', 'event.undo', true);
--       perform set_config('grimoire.request_id', gen_random_uuid()::text, true);
--       perform private.change_purse(private.purse_now(line.target_id), line.coins, -1);
--     end loop;
--     perform set_config('grimoire.reverting', '', true);
--     perform set_config('grimoire.event_type', '', true);
--     perform set_config('grimoire.request_id', '', true);
--   end $back$;

do $pay$
declare
  one record;
  to_pay integer;
  passed_over integer;
  paid uuid[] := '{}';
  wrong integer;
begin
  create temporary table coin_owed on commit drop as
    select a.id as actor_id, a.campaign_id, p.id as purse_id, private.starting_coin_left(a.campaign_id, a.creation) as coins,
      exists (select 1 from jsonb_each_text(p.coins) c where c.value::bigint > 0) as holds,
      exists (select 1 from public.events e where e.target_table = 'purses' and e.target_id = p.id and e.type = 'purse.add') as by_hand,
      a.status = 'dead' or private.campaign_is_retired(a.campaign_id) as shut
    from public.actors a join public.purses p on p.actor_id = a.id
    where a.kind = 'pc' and a.approval = 'approved' and a.status <> 'archived'
      and not exists (select 1 from public.events e where e.target_table = 'purses' and e.target_id = p.id and e.type = 'character.startingCoin');
  delete from coin_owed o where o.coins = '{}'::jsonb;
  select count(*) filter (where not (o.holds or o.by_hand or o.shut)), count(*) filter (where o.holds or o.by_hand or o.shut)
    into to_pay, passed_over from coin_owed o;
  raise notice 'Starting coin, before: % characters never paid; % to pay, % passed over (% hold coin, % got coin by hand, % dead or in a retired campaign).',
    to_pay + passed_over, to_pay, passed_over,
    (select count(*) from coin_owed o where o.holds), (select count(*) from coin_owed o where o.by_hand), (select count(*) from coin_owed o where o.shut);

  perform private.lock_purses(array(select o.purse_id from coin_owed o where not (o.holds or o.by_hand or o.shut)));
  for one in select * from coin_owed o where not (o.holds or o.by_hand or o.shut) order by o.campaign_id, o.actor_id loop
    -- Read again now that it is locked: the purse, and the character it is for.
    continue when exists (select 1 from public.purses p, jsonb_each_text(p.coins) c where p.id = one.purse_id and c.value::bigint > 0)
      or not exists (select 1 from public.actors a where a.id = one.actor_id and a.approval = 'approved' and a.status not in ('archived', 'dead'));
    perform set_config('grimoire.event_type', 'character.startingCoin', true);
    perform set_config('grimoire.request_id', gen_random_uuid()::text, true);
    perform private.change_purse(private.purse_now(one.purse_id), one.coins, 1);
    paid := paid || one.purse_id;
  end loop;
  perform set_config('grimoire.event_type', '', true);
  perform set_config('grimoire.request_id', '', true);

  -- One line for each, and the purse holds that sum.
  select cardinality(paid) - count(*) into wrong from coin_owed o
  join public.purses p on p.id = o.purse_id and p.coins = o.coins
  where o.purse_id = any (paid)
    and 1 = (select count(*) from public.events e where e.target_table = 'purses' and e.target_id = o.purse_id and e.type = 'character.startingCoin' and e.after -> 'coins' = o.coins);
  if wrong <> 0 then
    raise exception 'Starting coin: % of % purses do not hold what was paid. Nothing was changed.', wrong, cardinality(paid);
  end if;
  raise notice 'Starting coin, after: % characters paid, % still without it.',
    cardinality(paid), to_pay + passed_over - cardinality(paid);
end;
$pay$;
