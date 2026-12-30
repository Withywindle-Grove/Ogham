-- The shop's readers (audit rows 6, 75, 83; ticket #2001). Three rules:
--   1. public.shop_stock_in is the service role's alone. No screen calls it: a player learns what a shop has by asking
--      (public.ask_for_thing), and the GM reads public.shop_stock itself. It is called with no signed-in person now, so
--      its membership check (which answers nothing to the service role) goes with the grant.
--   2. public.ask_for_thing writes a price only for a thing open in the campaign (private.item_open_in: known, for sale,
--      in a starting kit or a patron's garb), or one that the shop, offered where the asker's group is, has in stock
--      today (private.shop_offered_to and private.stock_answer_for, as already read for the answer). For any other
--      thing the price is '', as for a thing with no price, and the request waits for the GM. The GM's card then reads
--      the price from the GM's own copy of the entry, as it does today for a thing that starts unidentified.
--   3. An entry its pack no longer has is kept, marked removed (#316). In the three readers a removed copy gives way to
--      a live copy in another pack, whatever the order and whatever the GM's exception, as the app picks it
--      (src/modules/library/stack.ts, resolveStack). A thing with only removed copies is offered nowhere: not in the
--      list, no answer at once, no price.
-- private.item_open_in: `authenticated` may run it now, because public.ask_for_thing is a security invoker function
-- (as private.shop_offered_to; the private schema is not open to the API).
-- Same arguments, return types, security and search_path as before. Drops, renames and deletes no data; no rows
-- written; a request already stored keeps its price.

-- 1. The day's stock ---------------------------------------------------------------------------------------------------

-- As in 20261115150000_dec_3_stock_reader_narrow.sql, less the membership check, plus: the live copies alone.
-- builds on: public.shop_stock_in from 20261115150000_dec_3_stock_reader_narrow.sql
create or replace function public.shop_stock_in(campaign uuid, service text, on_day integer, offered text[] default null)
returns table (item_id text)
language plpgsql stable security definer set search_path = '' as $$
declare
  -- A pack's shop: the GM's stored answers only, the device's list ignored.
  pack_shop boolean := starts_with(coalesce(shop_stock_in.service, ''), 'place:');
begin
  if coalesce(cardinality(offered), 0) > 2000 then
    raise exception 'That''s too many things at once.';
  end if;
  return query
  with winners as (
    select distinct on (e.pack_entry_id) e.pack_entry_id as item, e.data || coalesce(h.data, '{}'::jsonb) as whole
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    left join public.campaign_pack_secrets s on s.id = cp.id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item' and not e.removed
    left join public.library_entry_secrets h on h.id = e.id
    where cp.campaign_id = shop_stock_in.campaign
      and (pack_shop or shop_stock_in.offered is null or e.pack_entry_id = any (shop_stock_in.offered))
    order by e.pack_entry_id, coalesce(s.overrides ? ('item:' || e.pack_entry_id), false) desc, (p.kind = 'homebrew') desc,
      cp.priority desc, cp.pack_id::text
  )
  select w.item
  from winners w
  left join public.shop_stock r
    on r.campaign_id = shop_stock_in.campaign and r.service_id = shop_stock_in.service and r.day = shop_stock_in.on_day
      and not r.undone and r.item_id = w.item
  where private.for_sale(w.whole)
    and case
      when pack_shop then r.answer is not distinct from 'in'
      else coalesce(r.answer, private.stock_default(w.whole -> 'availability', null)) = 'in'
    end
  order by w.item;
end;
$$;
revoke execute on function public.shop_stock_in(uuid, text, integer, text[]) from public, anon, authenticated;
grant execute on function public.shop_stock_in(uuid, text, integer, text[]) to service_role;

-- 2. What the day's stock says of one thing ----------------------------------------------------------------------------

-- As in 20261125180000_dec16_tc12_ask_answered_at_once.sql, plus: the live copies alone.
-- builds on: private.stock_answer_for from 20261125180000_dec16_tc12_ask_answered_at_once.sql
create or replace function private.stock_answer_for(campaign uuid, service text, item text, on_day integer) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  whole jsonb;
  stored text;
  newest integer;
  answer text;
begin
  if not private.is_member(campaign) or on_day is null or on_day < 1
    or length(coalesce(service, '')) not between 1 and 200 or length(coalesce(item, '')) not between 1 and 200 then
    return null;
  end if;
  select max(s.day) into newest from public.shop_stock s where s.campaign_id = campaign and not s.undone;
  if newest is not null and on_day < newest then
    return null;
  end if;
  -- The item's winning version in the campaign, as public.shop_stock_in picks it.
  select e.data || coalesce(h.data, '{}'::jsonb) into whole
  from public.campaign_packs cp
  join public.packs p on p.id = cp.pack_id
  left join public.campaign_pack_secrets sec on sec.id = cp.id
  join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item' and e.pack_entry_id = item and not e.removed
  left join public.library_entry_secrets h on h.id = e.id
  where cp.campaign_id = campaign
  order by coalesce(sec.overrides ? ('item:' || e.pack_entry_id), false) desc, (p.kind = 'homebrew') desc,
    cp.priority desc, cp.pack_id::text
  limit 1;
  if whole is null or not private.for_sale(whole) then
    return null;
  end if;
  select r.answer into stored
  from public.shop_stock r
  where r.campaign_id = campaign and r.service_id = service and r.item_id = item and r.day = on_day and not r.undone;
  answer := case
    when starts_with(service, 'place:') then stored
    else coalesce(stored, private.stock_default(whole -> 'availability', null))
  end;
  return case when answer in ('in', 'out') then answer end;
end;
$$;
revoke execute on function private.stock_answer_for(uuid, text, text, integer) from public, anon;
grant execute on function private.stock_answer_for(uuid, text, text, integer) to authenticated, service_role;

-- 3. A thing's price in words ------------------------------------------------------------------------------------------

-- As in 20261205210000_pp1_value_off_face.sql, plus: the live copies alone.
-- builds on: private.stock_price_for from 20261205210000_pp1_value_off_face.sql
create or replace function private.stock_price_for(campaign uuid, item text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when private.starts_unidentified(campaign, w.whole) then ''
             else private.price_words(private.visible_part(w.whole) -> 'value') end
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    left join public.campaign_pack_secrets sec on sec.id = cp.id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item' and e.pack_entry_id = item and not e.removed
    left join public.library_entry_secrets h on h.id = e.id
    cross join lateral (select e.data || coalesce(h.data, '{}'::jsonb) as whole) w
    where cp.campaign_id = campaign and private.is_member(campaign)
    order by coalesce(sec.overrides ? ('item:' || e.pack_entry_id), false) desc, (p.kind = 'homebrew') desc,
      cp.priority desc, cp.pack_id::text
    limit 1
  ), '');
$$;
revoke execute on function private.stock_price_for(uuid, text) from public, anon;
grant execute on function private.stock_price_for(uuid, text) to authenticated, service_role;

-- 4. Ask for… ----------------------------------------------------------------------------------------------------------

grant execute on function private.item_open_in(uuid, text) to authenticated, service_role;

-- As in 20261126150000_dec16_tc12_ask_prompt_server_price.sql, plus: a price only for a thing open in the campaign, or
-- one the shop has in stock today.
-- builds on: public.ask_for_thing from 20261126150000_dec16_tc12_ask_prompt_server_price.sql
create or replace function public.ask_for_thing(campaign uuid, actor uuid, body text, on_day integer, prompt jsonb default '{}'::jsonb)
returns public.requests
language plpgsql security invoker set search_path = '' as $$
declare
  made uuid := private.made_by_request('requests');
  request public.requests;
  asked jsonb := case when jsonb_typeof(prompt) = 'object' then prompt else '{}'::jsonb end;
  service text := case when jsonb_typeof(asked -> 'serviceId') = 'string' then asked ->> 'serviceId' end;
  item text := case when jsonb_typeof(asked -> 'itemId') = 'string' then asked ->> 'itemId' end;
  price text := '';
  stored jsonb;
  decided text;
  answer jsonb;
begin
  if made is not null then
    select * into request from public.requests r where r.id = made;
    return request;
  end if;
  if not private.is_member(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if body is null or length(trim(body)) = 0 then
    raise exception 'Write what you want to do.';
  end if;
  if length(trim(body)) > 2000 then
    raise exception 'A request is at most 2000 characters.';
  end if;
  if on_day is null or on_day < 1 then
    raise exception 'That day isn''t on the campaign''s clock.';
  end if;
  -- Only a shop offered where the asker's group is (shown, open, in this town) answers at once; any other waits.
  if service is not null and item is not null and private.shop_offered_to(campaign, actor, service) then
    decided := private.stock_answer_for(campaign, service, item, on_day);
  end if;
  -- The price is the entry's, never the device's: said in the answer, and written on the stored prompt. None for a
  -- thing that is neither open in the campaign nor in stock at this shop today.
  if item is not null and (decided is not distinct from 'in' or private.item_open_in(campaign, item)) then
    price := private.stock_price_for(campaign, item);
  end if;
  -- The prompt stored (and so logged): the buy prompt's own fields as sent, with the server's price.
  stored := coalesce((select jsonb_object_agg(f.key, f.value) from jsonb_each(asked) f where f.key in ('serviceId', 'shop', 'itemId', 'item')), '{}'::jsonb)
    || jsonb_build_object('price', price);
  -- In stock needs a price to say (Buy it replies to a priced answer); without one the GM prices it, as today.
  if decided = 'in' and price <> '' then
    answer := jsonb_build_object('kind', 'buy', 'result', 'inStock', 'price', price, 'note', '');
  elsif decided = 'out' then
    answer := jsonb_build_object('kind', 'buy', 'result', 'notHere', 'price', '', 'note', '');
  end if;
  if answer is not null then
    perform set_config('grimoire.stock_answer',
      jsonb_build_object('campaign', campaign, 'actor', actor, 'item', item, 'answer', answer)::text, true);
  end if;
  insert into public.requests (campaign_id, expedition_id, group_number, requester_id, actor_id, kind, direction, text, cost_text, prompt)
  values (
    campaign, private.expedition_under_way(campaign),
    (select m.group_number from public.party_group_members m where m.campaign_id = campaign and m.actor_id = actor limit 1),
    (select auth.uid()), actor, 'buy', 'playerAsks', body, '', stored)
  returning * into request;
  perform set_config('grimoire.stock_answer', '', true);
  return request;
end;
$$;
revoke execute on function public.ask_for_thing(uuid, uuid, text, integer, jsonb) from public, anon;
grant execute on function public.ask_for_thing(uuid, uuid, text, integer, jsonb) to authenticated, service_role;
