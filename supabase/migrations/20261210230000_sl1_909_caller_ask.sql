-- SL1 (#909): the caller's ask (docs/specs/scene-loop.md, SC1 and Testing seam 2; ruling sl-1,
-- docs/design/rulings/scene-loop-a-2026-12-09.md). Data and logic only.
--   The caller (the campaign setting `caller`, a character's id, 04) asks the GM to move the party on: a request of a
--   new kind, `moveOn`, that names the way chosen. The party moves only when the GM moves it.
--   1. `moveOn` joins the closed list of request kinds (the table's check; newest: 20261102202000_m5b_0c_no_ask_allow.sql,
--      kept `not valid` as there).
--   2. private.request_move_on_ask() and its trigger request_rules_on_insert_move_on (before insert on public.requests,
--      after request_rules_on_insert by name, only for a `moveOn` row): on every path in (public.send_request, newest
--      20261101090000_m5_requests.sql, unchanged here, and a direct insert, which `authenticated` may make) it refuses a
--      `moveOn` unless a player asks for the campaign's caller (not the GM); it stores the ask in the caller's group; it
--      keeps of the prompt only what a player's own ways list holds (the far end as read, the way and its words, its
--      time: short strings), so nothing the player can't read is stored; and it withdraws any `moveOn` still waiting
--      for that group, in the same request, so the party never has two (a new caller's ask replaces the old caller's
--      too). Undo of the new ask takes it back and puts the one it replaced back to waiting.
--   3. Who reads it: SC1 makes the ask the group's. private.in_my_group(campaign, group) (newest:
--      20261031180000_m5_places_review.sql, unchanged; the players' places read by it) is true for a member whose own
--      character in play is in that group; the ask always has its group (2. above). The read policy on public.requests
--      (newest: 20261125150000_account_deletion_orphaned_requests_stay_hidden.sql) gains "or a `moveOn` of my group". The update policy is unchanged: only the GM and the caller's own player change it, so no
--      other player can withdraw it. The log lines stay the asker's own (and the GM's), as for every player's request.
-- The GM's move closing the waiting asks is the app's (src/modules/expedition/moveOnAsks.ts): an update of the GM's in
-- the move's own request, so the move's one Undo puts them back.
-- Adds one function and one trigger; replaces the kind check and the read policy. Drops, renames and deletes no data.

-- 1. The kind ----------------------------------------------------------------------------------------------------------

alter table public.requests drop constraint requests_kind_check;
alter table public.requests add constraint requests_kind_check
  check (kind in ('describe', 'escapeRoll', 'secretActivity', 'buy', 'sell', 'lodging', 'askGm', 'moveOn')) not valid;

-- 2. Only the caller asks; one ask waits at a time; the prompt holds only what the player reads ------------------------

create function private.request_move_on_ask() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  caller text;
  kept jsonb;
begin
  select c.settings ->> 'caller' into caller from public.campaigns c where c.id = new.campaign_id;
  if new.direction <> 'playerAsks' or new.actor_id is null or caller is null or caller <> new.actor_id::text
    or private.is_gm(new.campaign_id) then
    raise exception 'Only the caller asks the GM to move on.' using errcode = '42501';
  end if;
  new.group_number := coalesce(
    new.group_number,
    (select m.group_number from public.party_group_members m where m.campaign_id = new.campaign_id and m.actor_id = new.actor_id limit 1),
    1);
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into kept
  from jsonb_each(case when jsonb_typeof(new.prompt) = 'object' then new.prompt else '{}'::jsonb end) e
  where e.key in ('to', 'place', 'way', 'word', 'time', 'by')
    and jsonb_typeof(e.value) = 'string' and length(e.value #>> '{}') <= 200;
  new.prompt := kept;
  update public.requests r set status = 'withdrawn'
  where r.campaign_id = new.campaign_id and r.kind = 'moveOn' and r.status = 'waiting' and not r.undone
    and coalesce(r.group_number, 1) = new.group_number;
  return new;
end;
$$;
revoke execute on function private.request_move_on_ask() from public, anon, authenticated;

create trigger request_rules_on_insert_move_on before insert on public.requests
  for each row when (new.kind = 'moveOn') execute function private.request_move_on_ask();

-- 3. The group reads it ------------------------------------------------------------------------------------------------

drop policy "requests: the GM, the requester, and everyone for the party's" on public.requests;
create policy "requests: the GM, the requester, and everyone for the party's" on public.requests
  for select to authenticated using (
    private.request_for_me(campaign_id, requester_id, direction, actor_id)
    or (kind = 'moveOn' and private.in_my_group(campaign_id, group_number))
  );
