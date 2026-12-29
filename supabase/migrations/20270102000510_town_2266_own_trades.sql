-- The Undo of a trade in a town is the character's own, whichever command it was (#2266; docs/specs/town.md, L8 and L9).
-- A purchase and its Undo were private by name (#2259: private.undo_body knows `shop.buy`). Each later trade needs the same,
-- so the closed list of payments now says it:
--   1. private.payment_commands.own_trade: true, the payment is one character's own trade. Its Undo sets
--      `grimoire.own_trade`, as the command itself does: every line is the player's and the GM's, the campaign hears of the
--      clock alone, and the player's own devices read their page again. False, as it is unless said: the Undo tells every
--      device, as before.
--   2. private.undo_payment reads it. private.undo_body stays as it is.
-- The mark lives as long as the transaction, for the campaign's signal is sent at its end; an Undo that is refused takes
-- its mark back with everything else.
-- A later trade: `insert into private.payment_commands (name, own_trade) values ('<command>', true);`
-- Adds one column with a value for each row; replaces one function (same signature, settings and rights). Drops, renames
-- and deletes nothing; changes no read rule.

alter table private.payment_commands add column own_trade boolean not null default false;
comment on column private.payment_commands.own_trade is 'The payment is one character''s own trade: no other player learns of it or of its Undo (#2266).';
update private.payment_commands set own_trade = true where name = 'shop.buy';

-- As there, and: the Undo of an own trade is the character's own, as the trade was.
-- builds on: private.undo_payment from 20270102000080_town_2258_pay_any_coins.sql
create or replace function private.undo_payment(event_id uuid, as_gm boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  picked public.events;
  own_request uuid := gen_random_uuid();
  ids uuid[];
  purses uuid[];
  purse_lines integer;
  reversals integer;
  writers integer;
  reversed uuid[];
  own boolean;
begin
  select * into picked from public.events e where e.id = event_id;
  if picked.reverts_event_id is not null then
    raise exception 'An Undo of a payment can''t be undone. Pay again instead.';
  end if;
  select array_agg(e.id), array_agg(distinct e.target_id) filter (where e.target_table = 'purses'),
         count(*) filter (where e.target_table = 'purses'), count(e.reverts_event_id), count(distinct e.xmin::text)
    into ids, purses, purse_lines, reversals, writers
  from public.events e
  where e.campaign_id = picked.campaign_id
    and (e.id = picked.id or (e.request_id = picked.request_id and e.actor_user_id is not distinct from picked.actor_user_id));
  if reversals > 0 or purse_lines <> cardinality(purses) or (not as_gm and writers > 1) then
    raise exception 'That can''t be undone.';
  end if;
  perform private.lock_purses(purses);
  if not as_gm and exists (select 1 from public.purses p where p.id = any (purses) and not private.owns_purse(p)) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  own := exists (
    select 1 from public.events e join private.payment_commands c on c.name = e.type
    where e.id = any (ids) and e.target_table = 'purses' and c.own_trade
  );
  if own then
    perform set_config('grimoire.own_trade', 'on', true);
  end if;
  -- The reversal lines are filed under an id of the database's own, as private.undo_coin_checked files them.
  perform set_config('grimoire.request_id', own_request::text, true);
  perform set_config('grimoire.event_type', 'event.undo', true);
  perform private.undo_body(event_id);
  perform set_config('grimoire.request_id', '', true);
  perform set_config('grimoire.event_type', '', true);
  -- Whole, or nothing stands: each line reversed, once. (A line that reverses nothing is a follow-on of the Undo, such as
  -- what a clock put back brings.)
  select coalesce(array_agg(e.reverts_event_id), '{}') into reversed
  from public.events e where e.request_id = own_request and e.reverts_event_id is not null;
  if not (reversed @> ids and ids @> reversed and cardinality(reversed) = cardinality(ids)) then
    raise exception 'That can''t be undone.';
  end if;
  -- Last, after every lock: the devices of the player whose coins came back, once (private.tick_person counts a person once
  -- in a transaction, so a purchase, which private.undo_body told already, is not told twice).
  if own then
    perform private.end_own_trade(picked.campaign_id, a.owner_user_id)
    from public.purses p join public.actors a on a.id = p.actor_id and a.owner_type = 'user'
    where p.id = any (purses);
  end if;
end;
$$;
