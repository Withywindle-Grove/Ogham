-- Rooms, food and a bath in a town (#2269; docs/specs/town.md, TWN11; L9, L15; twn-35, twn-46, twn-47, twn-62). Data and
-- logic only: the pop-ups come in a thread of their own.
--   1. public.town_rooms: the room that a character has taken. One live row a character: another room closes it, an Undo
--      marks it; nothing is removed.
--      WHO MAY READ IT: the GM all of it, a player the rows of their own characters. No other player reads a row, a count
--      or a line of the log (L9). A write moves the campaign's tick, a bare number, as a purchase does (#2259).
--   2. private.lodging_pay: the ways to pay for a room that the setting allows; with none given, by the day (twn-47).
--   3. private.town_inn: an inn, whole: its rooms, and its food and more. From the setting's items of the inn's quality and
--      from the lines of the merchants there. No town's rule changes a price here (twn-46). A lodging of the setting that
--      names an inn (`downtime.lodgings` with a `placeId`) is not read: the rules set is on every device before the inn is
--      known, so only the GM's page shows such a room, and nobody can take it.
--   4. public.town_inn_for_players: what a player reads at the inn where their character stands. A special line is there
--      once its eye is open (#2244), and nothing says that one is missing. public.town_inn_for_gm: the whole, with who
--      sleeps where. Neither is a part of the Scene's reads: the pop-up asks when it opens.
--   5. private.pay_service: the payment of a line that is no thing: a room in advance, food, a bath; a town's services too.
--   6. public.take_town_room and public.buy_at_town_inn. The price and the row are worked out again here.
--   7. A room and its Undo are the character's own (L8, L9): private.own_room_undone names the Undo of a room that took no
--      coin so, as private.undo_payment does with one that paid; private.own_room_told tells the character's own devices.
-- builds on (calls, replaces nothing): private.town_where, private.pay_price, private.town_items, private.town_price,
-- private.town_names_to; and the column private.payment_commands.own_trade (#2266).
-- Adds one table with its rules, and functions. Replaces, drops, renames and deletes nothing; changes no row.
-- Codes for the app, as a purchase has them: GR425 too little coin, GR426 another price than the player saw (detail:
-- `price`, null where the GM names it), GR427 the row is not there now.

-- 1. The rooms taken ------------------------------------------------------------------------------------------------------

create table public.town_rooms (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- Who took it, and pays.
  actor_id uuid not null references public.actors (id) on delete cascade,
  -- The settlement, the inn there (a key of private.town_names, by the id it had then), and the row of private.town_inn.
  town_id uuid not null references public.places (id) on delete cascade,
  inn text not null check (length(inn) between 1 and 440),
  room text not null check (length(room) between 1 and 440),
  -- As the room was when it was taken: its name, and the price of a night.
  name text not null check (length(name) between 1 and 200),
  price jsonb not null,
  -- The pack's own words (betweenAdventures.lodging.pay).
  pay text not null check (pay in ('byDay', 'inAdvance', 'afterwards')),
  nights_ahead integer not null default 0 check (nights_ahead between 0 and 99),
  nights_slept integer not null default 0 check (nights_slept >= 0),
  -- The clock when it was taken, and when it ended.
  taken_seconds bigint not null,
  ended_seconds bigint,
  -- Live (null), or how it ended: another room was taken, the nights paid in advance are over, a night was not paid, or
  -- the character gave it up.
  ended_by text check (ended_by in ('another', 'over', 'unpaid', 'left')),
  undone boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint town_rooms_ahead check ((pay = 'inAdvance') = (nights_ahead > 0)),
  constraint town_rooms_ended check ((ended_by is null) = (ended_seconds is null))
);
create unique index town_rooms_one_live on public.town_rooms (actor_id) where ended_by is null and not undone;
create index town_rooms_actor on public.town_rooms (actor_id);
create index town_rooms_campaign on public.town_rooms (campaign_id);
create index town_rooms_town on public.town_rooms (town_id);
create index town_rooms_author on public.town_rooms (created_by);

alter table public.town_rooms enable row level security;
revoke all on public.town_rooms from anon, authenticated;
grant select, update on public.town_rooms to authenticated;
grant select, insert, update, delete on public.town_rooms to service_role;
create policy "town rooms: the GM, and each player their own" on public.town_rooms
  for select to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id));
-- Only an Undo writes through this one (private.town_rooms_by_functions).
create policy "town rooms: an undo" on public.town_rooms
  for update to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id))
  with check (private.is_gm(campaign_id) or private.is_my_character(actor_id));

create function private.town_room_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  -- Here and not in a check of the table: private.is_coin_map is nobody's to call, the service role neither.
  if not private.is_coin_map(new.price) or new.price = '{}'::jsonb then
    raise exception 'A price is a whole number of coins, 0 or more.' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.places p where p.id = new.town_id and p.campaign_id = new.campaign_id)
      or not exists (select 1 from public.actors a where a.id = new.actor_id and a.campaign_id = new.campaign_id) then
      raise exception 'That place isn''t in this campaign.';
    end if;
    new.nights_slept := 0;
    new.ended_by := null;
    new.ended_seconds := null;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if (to_jsonb(new) - array['nights_slept', 'ended_by', 'ended_seconds', 'undone', 'updated_at', 'created_by'])
      is distinct from (to_jsonb(old) - array['nights_slept', 'ended_by', 'ended_seconds', 'undone', 'updated_at', 'created_by'])
    -- An account that is deleted leaves its rows with no author.
    or (new.created_by is distinct from old.created_by and new.created_by is not null)
    or (not reverting and (new.undone <> old.undone or (old.ended_by is not null and new.ended_by is distinct from old.ended_by))) then
    raise exception 'That can''t be changed.';
  end if;
  if reverting and new.ended_by is null and not new.undone and exists (
    select 1 from public.town_rooms r where r.actor_id = new.actor_id and r.id <> new.id and r.ended_by is null and not r.undone
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.town_room_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.shop_stock_by_functions): a write straight through the API is refused, unless it
-- is an Undo that puts things back.
create function private.town_rooms_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- 7 of the head. An Undo of a room by the day has no coins in it, so private.undo_payment never sees it: what it writes is
-- the character's own all the same. Before the row, so the line of the log and the tick that follow know it.
create function private.own_room_undone() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting uuid := nullif(current_setting('grimoire.reverting', true), '')::uuid;
begin
  if reverting is not null and exists (
    select 1 from public.events e
    left join public.events first on first.id = e.reverts_event_id
    join private.payment_commands c on c.name = coalesce(first.type, e.type) and c.own_trade
    where e.id = reverting
  ) then
    perform set_config('grimoire.own_trade', 'on', true);
  end if;
  return new;
end;
$$;
revoke execute on function private.own_room_undone() from public, anon, authenticated;

-- The devices of the character's player read again: the campaign's own signal says no more than the clock then. At the end,
-- after every lock of the work.
create function private.own_room_told() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.end_own_trade(new.campaign_id, (select a.owner_user_id from public.actors a where a.id = new.actor_id and a.owner_type = 'user'));
  return null;
end;
$$;
revoke execute on function private.own_room_told() from public, anon, authenticated;

create trigger own_room_undone before update on public.town_rooms
  for each row execute function private.own_room_undone();
create constraint trigger own_room_told after insert or update on public.town_rooms
  deferrable initially deferred for each row execute function private.own_room_told();
create trigger town_room_rules before insert or update on public.town_rooms
  for each row execute function private.town_room_rules();
create trigger town_rooms_by_functions before insert or update on public.town_rooms
  for each row execute function private.town_rooms_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.town_rooms
  for each row execute function private.refuse_when_retired();
create constraint trigger tick_campaign after insert or update or delete on public.town_rooms
  deferrable initially deferred for each row execute function private.tick_campaign_row();
create trigger log_change after insert or update on public.town_rooms
  for each row execute function private.log_change();

-- A line of a room is for the GM and the character's own player (L9).
create function private.log_audience_town_rooms(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  select case when a.owner_type = 'user' then a.owner_user_id end into owner from public.actors a
  where a.id = (coalesce(new_row, old_row) ->> 'actor_id')::uuid;
  who_sees := case when owner is null then 'gm' else 'owner' end;
end;
$$;
revoke execute on function private.log_audience_town_rooms(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('town_rooms');
insert into public.logged_commands (name, level, gm_only) values ('lodging.takeRoom', 'simple', false), ('lodging.buy', 'simple', false);
insert into public.undoable_makings (name) values ('lodging.takeRoom');
insert into private.payment_commands (name, own_trade) values ('lodging.takeRoom', true), ('lodging.buy', true);

-- 2. The ways to pay ------------------------------------------------------------------------------------------------------

-- As readBetweenAdventures reads `lodging.pay` (src/modules/expedition/betweenAdventures.ts): from the top rules set whose
-- section, its option on, gives it. A word that the app does not know is left out; none left, or none given: by the day.
create function private.lodging_pay(campaign uuid) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare
  sets jsonb := private.campaign_rules_sets(campaign);
  section jsonb;
  given jsonb;
  spec text;
  ways text[];
  choice record;
  i integer;
begin
  for i in reverse jsonb_array_length(sets) - 1 .. 0 loop
    section := sets -> i -> 'betweenAdventures';
    continue when jsonb_typeof(section) is distinct from 'object';
    spec := null;
    select string_agg(private.stock_trim(o.value #>> '{}'), ',') into spec
    from jsonb_array_elements(case jsonb_typeof(section -> 'option') when 'array' then section -> 'option' when 'string' then jsonb_build_array(section -> 'option') else '[]'::jsonb end) o(value)
    where jsonb_typeof(o.value) = 'string' and private.stock_trim(o.value #>> '{}') <> '';
    continue when spec is not null and not private.spec_in_play(private.choices_in_play(campaign), spec, false, false);
    for choice in select b.key, b.value from jsonb_each(case when jsonb_typeof(section -> 'byOption') = 'object' then section -> 'byOption' else '{}'::jsonb end) b where jsonb_typeof(b.value) = 'object' loop
      if private.spec_in_play(private.choices_in_play(campaign), choice.key, true, false) then
        section := private.jsonb_deep_merge(section, choice.value);
      end if;
    end loop;
    given := nullif(section -> 'lodging' -> 'pay', 'null'::jsonb);
    exit when given is not null;
  end loop;
  ways := array(
    select w.way from unnest(array['byDay', 'inAdvance', 'afterwards']) with ordinality w(way, at)
    where jsonb_typeof(given) = 'array' and exists (select 1 from jsonb_array_elements(given) g(value) where private.book_words(g.value) = w.way)
    order by w.at
  );
  return case when cardinality(ways) > 0 then ways else array['byDay'] end;
end;
$$;
revoke execute on function private.lodging_pay(uuid) from public, anon, authenticated;

-- 3. The inn ----------------------------------------------------------------------------------------------------------------

-- What a place in a town has as an inn (`entry_key`: `place:<id>`); null when it takes no guests, or is not in this town.
--   { rooms: [row], food: [row] }, a row: { ref, item, name, note, per, price, sleeps, quality, special, shown, face, thing }
--   * The setting's items of the inn's quality (`establishment`, `innList`), and the lines of the merchants there
--     (`services`), these first. A line is a room when it says so (`innList`), or when the item that it names does.
--   * `ref`: how a row is named: `item:<id>`, or a line's own row as its eye has it, `service:<shop>:<line>`.
--   * `price`: null is an Ask. The town's rule does not touch it.
--   * `special`, and `shown` when its eye is open: always true of any other row.
--   * `face`: what players call an item whose name they may not read. `item`: the item whose words the row opens.
--   * `thing`: the line sells an item that is on no inn's list, which goes into a pack: a town's service (#2264), never
--     food. A line that works on a thing handed over (`onItem`) is not here: that is a service too.
-- For the GM's eyes: a players' read takes its own rows out of it.
create function private.town_inn(the_town public.places, entry_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  campaign uuid := (the_town).campaign_id;
  here public.library_entries;
  whole jsonb;
  beds_quality text;
  food_quality text;
  worths jsonb;
  wanted text[];
  built jsonb;
begin
  if (the_town).pack_id is null or left(entry_key, 6) is distinct from 'place:'
    or not exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = (the_town).pack_id) then
    return null;
  end if;
  select * into here from private.location_now((the_town).pack_id, substr(entry_key, 7));
  if here.id is null or not exists (
    select 1 from private.place_chain(here.pack_id, here.pack_entry_id) c
    join private.location_now((the_town).pack_id, (the_town).pack_entry_id) t on t.id = (c.entry).id
    where c.depth > 0
  ) then
    return null;
  end if;
  whole := here.data || coalesce((select h.data from public.library_entry_secrets h where h.id = here.id), '{}'::jsonb);
  if not exists (
    select 1 from jsonb_array_elements(case jsonb_typeof(whole -> 'offers') when 'array' then whole -> 'offers' when 'string' then jsonb_build_array(whole -> 'offers') else '[]'::jsonb end) o(value)
    where private.book_words(o.value) = 'lodging'
  ) then
    return null;
  end if;
  beds_quality := private.book_words(case when jsonb_typeof(whole -> 'quality') = 'object' then whole -> 'quality' -> 'lodging' else whole -> 'quality' end);
  food_quality := private.book_words(case when jsonb_typeof(whole -> 'quality') = 'object' then whole -> 'quality' -> 'food' else whole -> 'quality' end);
  if beds_quality not in ('poor', 'common', 'fancy') then
    beds_quality := null;
  end if;
  if food_quality not in ('poor', 'common', 'fancy') then
    food_quality := null;
  end if;
  worths := private.campaign_coin_worths(campaign);

  -- The items that may be on an inn's list, or that a line here names. A choice may put an item on a list (`byOption`).
  wanted := array(
    select distinct e.pack_entry_id
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item' and not e.removed
    left join public.library_entry_secrets h on h.id = e.id
    cross join lateral (select e.data || coalesce(h.data, '{}'::jsonb) as whole) w
    where cp.campaign_id = campaign and coalesce(beds_quality, food_quality) is not null
      and (w.whole ? 'innList' or w.whole -> 'byOption' @? '$.*.innList')
  );
  with line as materialized (
    select distinct on (e.pack_entry_id, n.id) e.pack_entry_id as shop, n.id, l.value, l.at,
      coalesce(
        nullif(case when jsonb_typeof(l.value -> 'itemRef') = 'string' then private.bare_item_id(l.value ->> 'itemRef') end, ''),
        nullif(case when jsonb_typeof(l.value -> 'itemId') = 'string' then private.stock_trim(l.value ->> 'itemId') end, '')
      ) as item
    from public.library_entries e
    left join public.library_entry_secrets h on h.id = e.id
    cross join lateral (select e.data || coalesce(h.data, '{}'::jsonb) as whole) w
    cross join lateral jsonb_array_elements(case when jsonb_typeof(w.whole -> 'services') = 'array' then w.whole -> 'services' else '[]'::jsonb end) with ordinality l(value, at)
    cross join lateral (select coalesce(private.book_words(l.value -> 'id'), lower(private.book_words(l.value -> 'name'))) as id) n
    where e.pack_id = here.pack_id and e.kind = 'shop' and not e.removed
      and private.place_id_now(e.pack_id, private.stock_trim(w.whole ->> 'locationId')) = here.pack_entry_id
      and jsonb_typeof(l.value) = 'object' and private.book_words(l.value -> 'name') is not null and l.value -> 'onItem' is distinct from 'true'::jsonb
    order by e.pack_entry_id, n.id, l.at
  ), item as materialized (
    select i.*, private.book_words(d.data -> 'establishment') as establishment, case when i.at_inn then private.book_words(d.data -> 'innList') end as list,
      d.data -> 'sleeps' as sleeps, d.data -> 'per' as per
    from private.town_items(campaign, wanted || array(select distinct l.item from line l where l.item is not null)) i
    join public.library_entries e on e.id = i.entry
    left join public.library_entry_secrets h on h.id = e.id
    join private.campaign_choices(campaign) c on c.pack_id = e.pack_id
    cross join lateral (select private.rules_with_choices(e.data || coalesce(h.data, '{}'::jsonb), c.choices) as data) d
  ), row_of as (
    select 1 as part, l.shop as first, l.at, 'service:' || l.shop || ':' || l.id as ref,
      i.item, private.book_words(l.value -> 'name') as name, coalesce(private.book_words(l.value -> 'note'), '') as note,
      coalesce(private.book_words(l.value -> 'per'), private.book_words(i.per), '') as per,
      private.town_price(case when l.value ? 'price' then l.value -> 'price' else i.price end, null, 100, worths) as price,
      coalesce(l.value -> 'sleeps', i.sleeps) as sleeps, coalesce(i.establishment, beds_quality) as quality,
      l.value -> 'special' is not distinct from 'true'::jsonb as special, i.face,
      coalesce(case when private.book_words(l.value -> 'innList') in ('lodging', 'food') then private.book_words(l.value -> 'innList') end, i.list, 'food') as list,
      i.item is not null and i.list is null and private.book_words(l.value -> 'innList') is null as thing
    from line l
    left join item i on i.item = l.item
    union all
    select 2, lower(i.name), 0, 'item:' || i.item, i.item, i.name, '', coalesce(private.book_words(i.per), ''), private.town_price(i.price, null, 100, worths), i.sleeps, i.establishment,
      false, i.face, i.list, false
    from item i
    where i.establishment = case i.list when 'lodging' then beds_quality when 'food' then food_quality end
  ), told as (
    select r.*, not r.special or exists (
      select 1 from public.place_row_shows s
      join public.places p on p.id = s.place_id and not p.undone and p.pack_id = here.pack_id and private.place_id_now(p.pack_id, p.pack_entry_id) = here.pack_entry_id
      where s.campaign_id = campaign and s.group_number = 0 and s.row_id = r.ref and s.shown and not s.undone and not s.replaced
    ) as shown
    from row_of r
  )
  select jsonb_object_agg(k.list, coalesce((
    select jsonb_agg(jsonb_build_object(
      'ref', r.ref, 'item', r.item, 'name', r.name, 'note', r.note, 'per', r.per, 'price', r.price,
      'sleeps', nullif(private.whole_number(r.sleeps), 0), 'quality', r.quality, 'special', r.special, 'shown', r.shown, 'face', r.face, 'thing', r.thing
    ) order by r.part, r.first, r.at, r.ref)
    from told r where r.list = k.list
  ), '[]'::jsonb)) into built
  from (values ('lodging'), ('food')) k(list);
  return jsonb_build_object('rooms', built -> 'lodging', 'food', built -> 'food');
end;
$$;
revoke execute on function private.town_inn(public.places, text) from public, anon, authenticated;

-- Whether a player may read a row of private.town_inn and pay for it.
create function private.inn_row_open(line jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select line -> 'shown' = 'true'::jsonb and line -> 'thing' = 'false'::jsonb
    -- An item whose name the players may not read is on no list of theirs. A line has a name of its own.
    and (line -> 'face' = 'null'::jsonb or left(line ->> 'ref', 8) = 'service:');
$$;
revoke execute on function private.inn_row_open(jsonb) from public, anon, authenticated;

-- 4. The two reads ----------------------------------------------------------------------------------------------------------

-- The inn at `entry_key` for the player of the character `who`, who stands there: { name, rooms, food, pay, mine }. Null in
-- every other case, and the answer never says which. A row: { ref, item, name, note, per, price, sleeps }. `mine`: the
-- character's live room, here or elsewhere. `as_player`: the GM reads as that character's player (C15f).
create function public.town_inn_for_players(campaign uuid, who uuid, entry_key text, as_player uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  reader uuid := case when as_player is null then (select auth.uid()) when private.is_gm(campaign) then as_player end;
  tw public.places;
  spot text;
  called text;
  inn jsonb;
begin
  if not exists (
    select 1 from public.actors a join public.members m on m.campaign_id = a.campaign_id and m.user_id = reader
    where a.id = who and a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ) then
    return null;
  end if;
  select w.spot into spot from private.town_where(campaign, who) w;
  if spot is null or spot is distinct from entry_key then
    return null;
  end if;
  select p.* into tw from private.town_where(campaign, who) w join public.places p on p.id = w.town;
  select n.name into called from private.town_names_to(tw, reader) n where n.entry_key = town_inn_for_players.entry_key and n.listed limit 1;
  if called is null then
    return null;
  end if;
  inn := private.town_inn(tw, entry_key);
  if inn is null then
    return null;
  end if;
  return (
    select jsonb_object_agg(k.part, coalesce((
      select jsonb_agg(jsonb_build_object('ref', r.value -> 'ref', 'item', case when r.value -> 'face' = 'null'::jsonb then r.value -> 'item' end,
        'name', r.value -> 'name', 'note', r.value -> 'note', 'per', r.value -> 'per', 'price', r.value -> 'price', 'sleeps', r.value -> 'sleeps') order by r.at)
      from jsonb_array_elements(inn -> k.part) with ordinality r(value, at) where private.inn_row_open(r.value)
    ), '[]'::jsonb))
    from (values ('rooms'), ('food')) k(part)
  ) || jsonb_build_object('name', called, 'pay', to_jsonb(private.lodging_pay(campaign)), 'mine', (
    select jsonb_build_object('id', t.id, 'here', t.town_id = tw.id and private.town_key_now(tw, t.inn) = entry_key, 'ref', t.room, 'name', t.name,
      'pay', t.pay, 'price', t.price, 'nights_ahead', t.nights_ahead, 'nights_slept', t.nights_slept)
    from public.town_rooms t where t.actor_id = who and t.ended_by is null and not t.undone
  ));
end;
$$;
revoke execute on function public.town_inn_for_players(uuid, uuid, text, uuid) from public, anon;
grant execute on function public.town_inn_for_players(uuid, uuid, text, uuid) to authenticated, service_role;

-- The same inn for its GM: every row as private.town_inn has it, the ways to pay, and `sleepers`: each room taken here.
create function public.town_inn_for_gm(campaign uuid, town uuid, entry_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  tw public.places;
  inn jsonb;
begin
  if not private.is_gm(campaign) then
    return null;
  end if;
  select p.* into tw from public.places p
  where p.id = town and p.campaign_id = campaign and not p.undone and (p.settlement is not null or p.safety is not null);
  inn := private.town_inn(tw, entry_key);
  if inn is null then
    return null;
  end if;
  return inn || jsonb_build_object('pay', to_jsonb(private.lodging_pay(campaign)), 'sleepers', coalesce((
    select jsonb_agg(jsonb_build_object('actor_id', t.actor_id, 'ref', t.room, 'name', t.name, 'pay', t.pay, 'price', t.price,
      'nights_ahead', t.nights_ahead, 'nights_slept', t.nights_slept) order by t.created_at, t.id)
    from public.town_rooms t
    where t.town_id = tw.id and t.ended_by is null and not t.undone and private.town_key_now(tw, t.inn) = private.town_key_now(tw, entry_key)
  ), '[]'::jsonb));
end;
$$;
revoke execute on function public.town_inn_for_gm(uuid, uuid, text) from public, anon;
grant execute on function public.town_inn_for_gm(uuid, uuid, text) to authenticated, service_role;

-- 5. The payment of a line ----------------------------------------------------------------------------------------------------

-- `actor` pays `times` the price of one line that is no thing, under this command: a room in advance, food, a bath, a
-- town's service. `price`: as the database has it now; `seen_price`: as the player read it. Another price, or an Ask, takes
-- nothing (GR426), as too little coin does (GR425). `said`: words for the log, kept beside who, count and sum.
--   The caller has checked who asks, and that this request did not pay before; it writes any row of its own after this, then
--   calls private.end_coin_action. With `times` 0 nothing is paid at this tap: the price alone is checked.
--   Answers the purse, or null when no coin moved (a price of 0), so there is no line of the log to undo.
create function private.pay_service(actor uuid, command text, price jsonb, seen_price jsonb, times integer, said jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  purse uuid;
  sum jsonb;
begin
  if price is null or price = 'null'::jsonb then
    raise exception 'Your GM names the price of this. You paid nothing.' using errcode = 'GR426', detail = '{"price": null}';
  elsif price is distinct from seen_price then
    raise exception 'The price is different now. You paid nothing.' using errcode = 'GR426', detail = jsonb_build_object('price', price)::text;
  end if;
  select jsonb_object_agg(c.key, c.value::numeric * times) into sum from jsonb_each_text(price) c;
  perform set_config('grimoire.own_trade', 'on', true);
  perform private.begin_coin_action(command);
  perform set_config('grimoire.event_reason', jsonb_build_object('paid', said || jsonb_build_object('who', actor, 'count', times, 'sum', sum))::text, true);
  select p.id into purse from public.purses p where p.actor_id = pay_service.actor;
  if times = 0 then
    -- Two takes of one character wait for each other all the same.
    perform private.lock_purses(array[purse]);
    return null;
  end if;
  perform private.pay_price(purse, sum);
  return case when exists (select 1 from jsonb_each_text(sum) c where c.value::numeric > 0) then purse end;
end;
$$;
revoke execute on function private.pay_service(uuid, text, jsonb, jsonb, integer, jsonb) from public, anon, authenticated;

-- 6. The two commands -------------------------------------------------------------------------------------------------------

-- The character `actor`, if the person asking may act for them here: their player, or the GM.
create function private.inn_guest(campaign uuid, actor uuid) returns public.actors
language plpgsql stable security definer set search_path = '' as $$
declare
  who public.actors;
begin
  select * into who from public.actors a
  where a.id = inn_guest.actor and a.campaign_id = inn_guest.campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
    and (private.is_gm(a.campaign_id) or (a.owner_type = 'user' and a.owner_user_id = (select auth.uid())));
  if who.id is null or not private.is_member(inn_guest.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return who;
end;
$$;
revoke execute on function private.inn_guest(uuid, uuid) from public, anon, authenticated;

-- The row `ref` of the inn at `entry_key`, for `actor` who stands there, as the person asking may pay for it: the town and
-- the row. A row that they can't read, one that is not there, and an inn that is not named to them get one answer (L15).
create function private.inn_row_for(campaign uuid, actor uuid, entry_key text, part text, ref text, out town uuid, out line jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  gm boolean := private.is_gm(campaign);
  who public.actors := private.inn_guest(campaign, actor);
  tw public.places;
  spot text;
begin
  select w.town, w.spot into town, spot from private.town_where(campaign, actor) w;
  select * into tw from public.places p where p.id = town;
  if tw.id is not null and (gm or exists (
    select 1 from private.town_names_to(tw, (select auth.uid())) n where n.entry_key = inn_row_for.entry_key and n.listed
  )) then
    select r.value into line from jsonb_array_elements(private.town_inn(tw, entry_key) -> part) r(value)
    where r.value ->> 'ref' = ref and r.value -> 'thing' = 'false'::jsonb and (gm or private.inn_row_open(r.value));
  end if;
  if line is null then
    raise exception 'That isn''t here now. You paid nothing.' using errcode = 'GR427';
  end if;
  if spot is distinct from entry_key then
    raise exception '% isn''t at that inn.', who.name;
  end if;
end;
$$;
revoke execute on function private.inn_row_for(uuid, uuid, text, text, text) from public, anon, authenticated;

-- `actor` takes a room of the inn where they stand. `pay_way`: byDay and afterwards take no coin now; inAdvance takes the
-- price of `nights` nights (1 to 99) at once. A room that the character had ends, with no coin back (ours). Answers the
-- room's row; the same request twice takes it once.
-- no-canary: its only answer is the id of the character's own row.
create function public.take_town_room(campaign uuid, actor uuid, entry_key text, room text, pay_way text, seen_price jsonb, nights integer default 0) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  guest public.actors;
  made uuid;
  picked record;
  ahead integer := case when pay_way = 'inAdvance' then nights else 0 end;
  now_seconds bigint;
  had public.town_rooms;
begin
  guest := private.inn_guest(campaign, actor);
  made := private.made_by_request('town_rooms');
  if made is not null then
    return made;
  end if;
  if pay_way is null or not pay_way = any (private.lodging_pay(campaign)) then
    raise exception 'A room isn''t paid that way here.';
  elsif pay_way = 'inAdvance' and (nights is null or nights not between 1 and 99) then
    raise exception 'You can pay for 1 to 99 nights at a time.';
  end if;
  select * into picked from private.inn_row_for(campaign, actor, entry_key, 'rooms', room);
  perform private.pay_service(actor, 'lodging.takeRoom', picked.line -> 'price', seen_price, ahead,
    jsonb_build_object('name', left(picked.line ->> 'name', 120), 'pay', pay_way));
  select c.seconds into now_seconds from public.campaign_clocks c where c.campaign_id = take_town_room.campaign;
  -- Until none is live: an Undo that this waited for may have opened the one before.
  loop
    select * into had from public.town_rooms t where t.actor_id = take_town_room.actor and t.ended_by is null and not t.undone;
    exit when had.id is null;
    if had.town_id = picked.town and had.inn = entry_key and had.room = take_town_room.room and (had.pay = pay_way or had.pay = 'inAdvance') then
      raise exception '% has that room already. You paid nothing.', guest.name;
    end if;
    update public.town_rooms t set ended_by = 'another', ended_seconds = coalesce(now_seconds, 0) where t.id = had.id and t.ended_by is null and not t.undone;
  end loop;
  insert into public.town_rooms (campaign_id, actor_id, town_id, inn, room, name, price, pay, nights_ahead, taken_seconds)
  values (campaign, actor, picked.town, entry_key, room, left(picked.line ->> 'name', 200), picked.line -> 'price', pay_way, ahead, coalesce(now_seconds, 0))
  returning id into made;
  perform private.end_coin_action();
  return made;
end;
$$;
revoke execute on function public.take_town_room(uuid, uuid, text, text, text, jsonb, integer) from public, anon;
grant execute on function public.take_town_room(uuid, uuid, text, text, text, jsonb, integer) to authenticated, service_role;

-- `actor` buys `how_many` (1 to 99) of one row of the inn's food and more: a meal, a bath, stabling. The coins go, and
-- nothing comes into the pack. Answers the purse, or null for a price of 0; the same request twice pays once.
-- no-canary: its only answer is the id of the character's own purse.
create function public.buy_at_town_inn(campaign uuid, actor uuid, entry_key text, ref text, how_many integer, seen_price jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  guest public.actors := private.inn_guest(campaign, actor);
  before_now uuid[];
  picked record;
  purse uuid;
begin
  before_now := private.request_targets('purses');
  if cardinality(before_now) > 0 then
    return before_now[1];
  end if;
  if how_many is null or how_many not between 1 and 99 then
    raise exception 'You can buy 1 to 99 at a time.';
  end if;
  select * into picked from private.inn_row_for(campaign, actor, entry_key, 'food', ref);
  purse := private.pay_service(actor, 'lodging.buy', picked.line -> 'price', seen_price, how_many, jsonb_build_object('name', left(picked.line ->> 'name', 120)));
  perform private.end_coin_action();
  perform private.end_own_trade(campaign, case when guest.owner_type = 'user' then guest.owner_user_id end);
  return purse;
end;
$$;
revoke execute on function public.buy_at_town_inn(uuid, uuid, text, text, integer, jsonb) from public, anon;
grant execute on function public.buy_at_town_inn(uuid, uuid, text, text, integer, jsonb) to authenticated, service_role;
