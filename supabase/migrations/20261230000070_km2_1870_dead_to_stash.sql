-- KM2 (#1870, PKT2 of docs/specs/pack-tab.md; pkb-27): what a dead character carried goes to the Party Stash. Data and logic only.
--
-- What it changes, plainly.
--   1. public.character_dies (character.die): in the same change as the death, a player character's lit light goes out, and
--      all its things and all its coin go to the Party Stash. A container keeps its contents, and each thing its conditions,
--      charges, face and told facts; nothing is worn, in hand or pinned any more. A hireling's things stay, as before.
--   2. Its Undo (private.undo_death, from public.undo_request) always takes the death back. What is still in the stash goes
--      back to where it was; the answer (public.undo_request_said) names what did not, and which character took it.
--   3. Nothing goes to a dead character, by any way in, the GM's too: a trigger on public.inventory_lines and one on
--      public.purses refuse it, with the reason. An Undo that would do so is refused as well. What a dead character already
--      has can be changed and moved away.
--   4. public.divide_stash refuses a sharer who is dead, with the reason.
--   5. public.undo_request also sends a player's Undo of their own purse.add to private.undo_own_coin_add (#1825's hand-off).
-- Drops, renames and deletes nothing; changes no stored row and no read rule. A character that was dead before keeps its things.
--
-- builds on: public.character_dies from 20261229000040_ptb_1828_character_dies.sql
-- builds on: public.divide_stash from 20261211000000_mg1_1031_divide_and_hide_again.sql
-- builds on: public.undo_request from 20261230000020_km1_1869_conditions_stored.sql

-- 1. Nothing goes to a dead character -----------------------------------------------------------------------------------

-- Held while a thing goes to a character (shared), and while that character dies (alone): so a gift made at the same moment
-- as the death either lands first and goes to the stash with the rest, or comes after and is refused.
create function private.hold_carrier(actor uuid, dying boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if dying then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('carrier:' || actor::text, 0));
  else
    perform pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('carrier:' || actor::text, 0));
  end if;
end;
$$;
revoke execute on function private.hold_carrier(uuid, boolean) from public, anon, authenticated;

-- An Undo of what was done after the death (or to a character dead before this migration) puts back what stood: the GM who
-- gave from a dead character's purse takes it back. An Undo of anything older waits for the Undo of the death.
create function private.refuse_dead_receiver(actor uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  who text;
  undoing uuid := nullif(current_setting('grimoire.reverting', true), '')::uuid;
begin
  select a.name into who from public.actors a where a.id = actor and a.kind = 'pc' and a.status = 'dead';
  if who is not null and not exists (
    select 1 from public.events r
    where r.id = undoing and not exists (
      select 1 from public.events d
      where d.campaign_id = r.campaign_id and d.target_table = 'actors' and d.target_id = refuse_dead_receiver.actor
        and d.type = 'character.die' and d.reverts_event_id is null and d.seq > r.seq
        and not exists (select 1 from public.events u where u.reverts_event_id = d.id)
    )
  ) then
    raise exception '% is dead and can''t carry anything.', who;
  end if;
end;
$$;
revoke execute on function private.refuse_dead_receiver(uuid) from public, anon, authenticated;

-- A thing that comes to a character. A part split off stays where its stack is.
create function private.no_things_for_the_dead() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.actor_id is null or (select auth.uid()) is null
    or (tg_op = 'UPDATE' and new.actor_id is not distinct from old.actor_id)
    or (tg_op = 'INSERT' and nullif(current_setting('grimoire.splitting', true), '') is not null) then
    return new;
  end if;
  perform private.hold_carrier(new.actor_id, false);
  perform private.refuse_dead_receiver(new.actor_id);
  return new;
end;
$$;
revoke execute on function private.no_things_for_the_dead() from public, anon, authenticated;
create trigger no_things_for_the_dead before insert or update on public.inventory_lines
  for each row execute function private.no_things_for_the_dead();

-- Coin that comes to a purse. Its row is locked by the change, and a death locks it too.
create function private.no_coin_for_the_dead() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.actor_id is not null and (select auth.uid()) is not null and new.coins is distinct from old.coins and exists (
    select 1 from jsonb_each_text(new.coins) c where c.value::bigint > coalesce((old.coins ->> c.key)::bigint, 0)
  ) then
    perform private.refuse_dead_receiver(new.actor_id);
  end if;
  return new;
end;
$$;
revoke execute on function private.no_coin_for_the_dead() from public, anon, authenticated;
create trigger no_coin_for_the_dead before update on public.purses
  for each row execute function private.no_coin_for_the_dead();

-- 2. Dies ---------------------------------------------------------------------------------------------------------------

-- The word for a character's load, brought up to date with no line in the log: a death and its Undo are one line each. An
-- empty word is left to private.record_load_tier, which knows when it counts.
create function private.settle_load_quietly(actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  campaign uuid := (select a.campaign_id from public.actors a where a.id = actor);
  now_word text;
begin
  perform private.tick_campaign(campaign);
  now_word := left(private.load_tier_words(campaign, actor), 60);
  if now_word <> '' then
    update public.carrier_loads c set tier = now_word where c.actor_id = actor and c.tier <> now_word;
  end if;
end;
$$;
revoke execute on function private.settle_load_quietly(uuid) from public, anon, authenticated;

-- As in 20261229000040_ptb_1828_character_dies.sql, plus the light, the things and the coin. Security definer now: only the
-- database writes a purse. Who may is checked here, first.
create or replace function public.character_dies(actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  who public.actors;
  stash uuid;
  own public.purses;
  pot public.purses;
  moved jsonb;
begin
  select * into who from public.actors a where a.id = character_dies.actor;
  if who.id is null or not private.is_gm(who.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- Before the request id is asked for, so a direct call reads why. A request sent again goes on, to its own answer below.
  if (who.approval <> 'approved' or who.status = 'archived') and not private.repeated_request('actors', who.id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.begin_coin_action('character.die');
  -- Locked, and read after the wait: the same request sent twice at once finds its own change below. Then the purses by id
  -- and the lines by id, in the order of public.divide_stash.
  select * into who from public.actors a where a.id = who.id for no key update;
  if who.kind = 'pc' then
    select l.id into stash from public.locations l where l.campaign_id = who.campaign_id and l.kind = 'stash' order by l.id limit 1;
    own := private.purse_of(who.campaign_id, who.id, null);
    pot := private.purse_of(who.campaign_id, null, stash);
    perform private.lock_purses(array[own.id, pot.id]);
    perform private.hold_carrier(who.id, true);
    perform 1 from public.inventory_lines l where l.actor_id = who.id order by l.id for update;
  end if;
  -- Sent again after a lost answer: it counts once, whatever was done since.
  if private.repeated_request('actors', who.id) then
    perform private.end_coin_action();
    return;
  end if;
  if who.approval <> 'approved' or who.status = 'archived' then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if who.status = 'dead' then
    raise exception '% is dead already.', who.name;
  end if;
  update public.actors a set status = 'dead' where a.id = who.id;

  if who.kind = 'pc' then
    if exists (select 1 from public.character_lights c where c.actor_id = who.id and c.lit_at is not null) then
      perform public.douse_light(who.id);
    end if;
    select jsonb_object_agg(c.key, c.value::bigint) into moved
    from jsonb_each_text((private.purse_now(own.id)).coins) c where c.value::bigint > 0;
    if stash is null and (moved is not null or exists (select 1 from public.inventory_lines l where l.actor_id = who.id)) then
      raise exception 'This campaign has no party stash.';
    end if;
    if moved is not null then
      perform set_config('grimoire.event_reason', private.coin_counterpart(pot), true);
      perform private.change_purse(private.purse_now(own.id), moved, -1);
      perform set_config('grimoire.event_reason', private.coin_counterpart(own), true);
      perform private.change_purse(private.purse_now(pot.id), moved, 1);
      perform set_config('grimoire.event_reason', '', true);
    end if;
    -- What is inside a container goes with it (private.carry_contents), and stays in it.
    update public.inventory_lines l set equipped = false where l.actor_id = who.id and l.container_line_id is not null and l.equipped;
    update public.inventory_lines l set actor_id = null, location_id = stash, equipped = false
    where l.actor_id = who.id and l.container_line_id is null;
    perform private.settle_load_quietly(who.id);
  end if;
  perform private.end_coin_action();
end;
$$;

-- 3. Its Undo -----------------------------------------------------------------------------------------------------------

-- A line as it stood just after the log line `after_seq`: what it is now (empty once it is gone), with the first value that
-- each later change replaced.
create function private.line_as_of(campaign uuid, line uuid, after_seq bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((select to_jsonb(l) from public.inventory_lines l where l.id = line_as_of.line), '{}'::jsonb) || coalesce((
    select jsonb_object_agg(was.key, was.value) from (
      select distinct on (kv.key) kv.key, kv.value
      from public.events e cross join lateral jsonb_each(e.before) kv
      where e.campaign_id = line_as_of.campaign and e.target_table = 'inventory_lines' and e.target_id = line_as_of.line
        and e.seq > after_seq and e.before is not null
      order by kv.key, e.seq
    ) was), '{}'::jsonb)
$$;
revoke execute on function private.line_as_of(uuid, uuid, bigint) from public, anon, authenticated;

-- The names of the characters who took a thing, or part of it, out of the stash after `after_seq`: whom each change gave it to, or
-- for a part or a joined stack, who holds the other lines of that change. Empty when no character did (thrown away, say).
create function private.line_takers(campaign uuid, line uuid, after_seq bigint) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct a.name order by a.name), '{}')
  from public.events e
  cross join lateral (
    select (e.after ->> 'actor_id')::uuid as id where e.after ->> 'actor_id' is not null
    union
    select coalesce(o.after ->> 'actor_id', l.actor_id::text)::uuid
    from public.events o left join public.inventory_lines l on l.id = o.target_id
    where e.after ->> 'actor_id' is null and e.request_id is not null
      and o.campaign_id = e.campaign_id and o.request_id = e.request_id and o.actor_user_id is not distinct from e.actor_user_id
      and o.target_table = 'inventory_lines' and o.target_id <> e.target_id
  ) taker
  join public.actors a on a.id = taker.id
  where e.campaign_id = line_takers.campaign and e.target_table = 'inventory_lines' and e.target_id = line_takers.line
    and e.seq > after_seq and e.reverts_event_id is null and not private.event_undone(e.id)
    and (e.after is null or e.after ? 'actor_id' or e.after ? 'location_id' or (e.after ->> 'qty')::bigint < (e.before ->> 'qty')::bigint)
$$;
revoke execute on function private.line_takers(uuid, uuid, bigint) from public, anon, authenticated;

-- The same for one coin of the stash's purse.
create function private.coin_takers(campaign uuid, stash_purse uuid, coin text, after_seq bigint) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct a.name order by a.name), '{}')
  from public.events e
  join public.events o on o.campaign_id = e.campaign_id and o.request_id = e.request_id
    and o.actor_user_id is not distinct from e.actor_user_id and o.target_table = 'purses' and o.target_id <> e.target_id
  join public.purses p on p.id = o.target_id
  join public.actors a on a.id = p.actor_id
  where e.campaign_id = coin_takers.campaign and e.target_table = 'purses' and e.target_id = stash_purse
    and e.seq > after_seq and e.reverts_event_id is null and not private.event_undone(e.id)
    and coalesce((e.after -> 'coins' ->> coin)::bigint, 0) < coalesce((e.before -> 'coins' ->> coin)::bigint, 0)
$$;
revoke execute on function private.coin_takers(uuid, uuid, text, bigint) from public, anon, authenticated;

-- The GM's Undo of a death, `event_id` any line of it. The status goes back always; a thing or coin only while the stash
-- still has it, up to what the death put there. Its lines go under an id of the database's own, as a division's Undo.
-- `grimoire.came_back`, when something stayed behind: {"notBack": [{"name", "qty", "of", "who": [names]}],
-- "coins": [{"coin", "qty", "who": [names]}]}. The names of things are those everyone read at the death.
create function private.undo_death(event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  picked public.events;
  death public.events;
  who public.actors;
  own public.purses;
  pot public.purses;
  pot_line public.events;
  own_line public.events;
  light public.events;
  stash uuid;
  last_seq bigint;
  thing record;
  things jsonb;
  here uuid[];
  back jsonb;
  missing jsonb := '[]'::jsonb;
  coins_missing jsonb := '[]'::jsonb;
begin
  perform set_config('grimoire.came_back', '', true);
  perform set_config('grimoire.used', '', true);
  select * into picked from public.events e where e.id = undo_death.event_id;
  if picked.id is null or picked.type <> 'character.die' or picked.reverts_event_id is not null or not private.is_gm(picked.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- The lines of the death, by its request (one from before a request had an id stands alone).
  select * into death from public.events e
  where e.campaign_id = picked.campaign_id and e.type = 'character.die' and e.target_table = 'actors'
    and (e.id = picked.id or (e.request_id = picked.request_id and e.actor_user_id is not distinct from picked.actor_user_id))
  order by e.seq limit 1;
  select max(e.seq) into last_seq from public.events e
  where e.campaign_id = death.campaign_id and e.type = 'character.die' and (e.id = death.id
    or (e.request_id = death.request_id and e.actor_user_id is not distinct from death.actor_user_id));
  -- Locked as public.character_dies locks: the character, the purses, the lines.
  select * into who from public.actors a where a.id = death.target_id for no key update;
  own := private.purse_of(who.campaign_id, who.id, null);
  select l.id into stash from public.locations l where l.campaign_id = who.campaign_id and l.kind = 'stash' order by l.id limit 1;
  pot := private.purse_of(who.campaign_id, null, stash);
  perform private.lock_purses(array[own.id, pot.id]);
  perform private.hold_carrier(who.id, true);
  perform 1 from public.inventory_lines l
  where l.location_id = stash and (l.container_line_id is not null or l.id in (
    select e.target_id from public.events e
    where e.campaign_id = death.campaign_id and e.request_id = death.request_id and e.type = 'character.die' and e.target_table = 'inventory_lines'))
  order by l.id for update;
  if exists (select 1 from public.events r where r.reverts_event_id = death.id) then
    raise exception 'That was already undone.';
  end if;
  if who.status is distinct from 'dead' then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;

  perform set_config('grimoire.request_id', gen_random_uuid()::text, true);
  perform set_config('grimoire.event_type', 'event.undo', true);
  perform set_config('grimoire.reverting', death.id::text, true);
  update public.actors a set status = death.before ->> 'status' where a.id = who.id;
  perform set_config('grimoire.reverting', '', true);

  -- Each thing of the death, those that held others first: its values before (`before`), and where, how many and by what
  -- name it stood in the stash just after.
  with recursive mine as (
    select e.* from public.events e
    where e.campaign_id = death.campaign_id and e.request_id = death.request_id and e.type = 'character.die'
      and e.actor_user_id is not distinct from death.actor_user_id and e.target_table = 'inventory_lines'
  ), moved as (
    select m.target_id as line, (array_agg(m.id order by m.seq desc))[1] as event,
      jsonb_object_agg(kv.key, kv.value order by m.seq desc) as before
    from mine m cross join lateral jsonb_each(m.before) kv group by m.target_id
  ), stood as (
    select m.*, a.whole ->> 'name' as name, (a.whole ->> 'qty')::integer as qty, (a.whole ->> 'container_line_id')::uuid as inside
    from moved m cross join lateral (select private.line_as_of(death.campaign_id, m.line, last_seq) as whole) a
  ), deep as (
    select s.line, 0 as depth from stood s where s.inside is null
    union all
    select s.line, d.depth + 1 from stood s join deep d on d.line = s.inside
  )
  select coalesce(jsonb_agg(to_jsonb(s) order by d.depth, s.name collate "C", s.line), '[]'::jsonb) into things from stood s join deep d on d.line = s.line;
  here := array(select l.id from jsonb_array_elements(things) t join public.inventory_lines l on l.id = (t ->> 'line')::uuid where l.location_id = stash);

  -- What others put there since stays there: more of a stack, and what lies in a container that goes back.
  for thing in
    select l.id, l.qty - (t ->> 'qty')::integer as more
    from jsonb_array_elements(things) t join public.inventory_lines l on l.id = (t ->> 'line')::uuid
    where l.id = any (here) and l.qty > (t ->> 'qty')::integer
  loop
    perform public.split_inventory_line(thing.id, thing.more);
  end loop;
  update public.inventory_lines l set container_line_id = null where l.container_line_id = any (here) and not (l.id = any (here));

  for thing in
    select x.*, l.qty as now_qty, l.container_line_id as now_inside
    from jsonb_array_elements(things) with ordinality t(value, at)
    cross join lateral jsonb_to_record(t.value) x(line uuid, event uuid, before jsonb, name text, qty integer, inside uuid)
    left join public.inventory_lines l on l.id = x.line
    order by t.at
  loop
    if thing.line = any (here) then
      perform set_config('grimoire.reverting', thing.event::text, true);
      update public.inventory_lines l
      set actor_id = who.id, location_id = null, container_line_id = case when thing.inside = any (here) then thing.inside end,
        equipped = coalesce((thing.before ->> 'equipped')::boolean, false), mode_id = was.mode_id
      from jsonb_populate_record(null::public.inventory_lines, thing.before) was
      where l.id = thing.line;
      -- A pin goes with every change of hands (private.unpin_when_handed_on), so it is put back after.
      update public.inventory_lines l
      set pinned = coalesce((thing.before ->> 'pinned')::boolean, false), at_hand_hidden = coalesce((thing.before ->> 'at_hand_hidden')::boolean, false)
      where l.id = thing.line and (thing.before ->> 'pinned' = 'true' or thing.before ->> 'at_hand_hidden' = 'true');
      perform set_config('grimoire.reverting', '', true);
    end if;
    -- What still lies in a container that went is not named beside it.
    if (not (thing.line = any (here)) and (thing.now_inside is null or thing.now_inside is distinct from thing.inside))
      or (thing.line = any (here) and thing.now_qty < thing.qty) then
      missing := missing || jsonb_build_object('name', thing.name, 'of', thing.qty,
        'qty', thing.qty - case when thing.line = any (here) then thing.now_qty else 0 end,
        'who', to_jsonb(private.line_takers(death.campaign_id, thing.line, last_seq)));
    end if;
  end loop;

  -- The light burns again as it did, if nobody touched it since and what burns came back.
  select e.* into light from public.events e
  where e.campaign_id = death.campaign_id and e.request_id = death.request_id and e.type = 'character.die' and e.target_table = 'character_lights'
    and e.actor_user_id is not distinct from death.actor_user_id;
  if light.id is not null then
    perform set_config('grimoire.reverting', light.id::text, true);
    update public.character_lights l
    set lit_at = (light.before ->> 'lit_at')::bigint,
      left_seconds = case when light.before ? 'left_seconds' then (light.before ->> 'left_seconds')::bigint else l.left_seconds end
    where l.id = light.target_id and to_jsonb(l) @> (light.after - 'updated_at')
      and (l.line_id is null or exists (select 1 from public.inventory_lines i where i.id = l.line_id and i.actor_id = who.id));
    perform set_config('grimoire.reverting', '', true);
  end if;

  -- The coin: of each kind what the death moved, up to what the stash holds now.
  select e.* into pot_line from public.events e
  where e.campaign_id = death.campaign_id and e.request_id = death.request_id and e.type = 'character.die' and e.target_table = 'purses'
    and e.target_id = pot.id and e.actor_user_id is not distinct from death.actor_user_id;
  select e.* into own_line from public.events e
  where e.campaign_id = death.campaign_id and e.request_id = death.request_id and e.type = 'character.die' and e.target_table = 'purses'
    and e.target_id = own.id and e.actor_user_id is not distinct from death.actor_user_id;
  if own_line.id is not null then
    pot := private.purse_now(pot.id);
    select jsonb_object_agg(c.key, least(c.value::bigint, (pot.coins ->> c.key)::bigint)) filter (where (pot.coins ->> c.key)::bigint > 0),
      coalesce(jsonb_agg(jsonb_build_object('coin', c.key, 'qty', c.value::bigint - coalesce((pot.coins ->> c.key)::bigint, 0),
        'who', to_jsonb(private.coin_takers(death.campaign_id, pot.id, c.key, last_seq))) order by c.key)
        filter (where coalesce((pot.coins ->> c.key)::bigint, 0) < c.value::bigint), '[]'::jsonb)
    into back, coins_missing
    from jsonb_each_text(own_line.before -> 'coins') c where c.value::bigint > 0;
    if back is not null then
      perform set_config('grimoire.reverting', pot_line.id::text, true);
      perform set_config('grimoire.event_reason', private.coin_counterpart(own), true);
      perform private.change_purse(pot, back, -1);
      perform set_config('grimoire.reverting', own_line.id::text, true);
      perform set_config('grimoire.event_reason', private.coin_counterpart(pot), true);
      perform private.change_purse(private.purse_now(own.id), back, 1);
      perform set_config('grimoire.reverting', '', true);
    end if;
  end if;

  if who.kind = 'pc' then
    perform private.settle_load_quietly(who.id);
  end if;
  perform private.end_coin_action();
  perform set_config('grimoire.request_id', '', true);
  if missing <> '[]'::jsonb or coins_missing <> '[]'::jsonb then
    perform set_config('grimoire.came_back', jsonb_build_object('notBack', missing, 'coins', coins_missing)::text, true);
  end if;
end;
$$;
revoke execute on function private.undo_death(uuid) from public, anon;
grant execute on function private.undo_death(uuid) to authenticated, service_role;

-- As in 20261230000020_km1_1869_conditions_stored.sql, plus three branches: a death, the Undo of one (which can't be undone:
-- coin moved in it), and a player's own purse.add.
create or replace function public.undo_request(event_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  picked public.events;
begin
  -- Only an entry this person can see (the events reading rule applies here).
  select * into picked from public.events e where e.id = event_id;
  if picked.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- Fix 4: a line of the action is now the GM's (a hide, or a tell undone, since): the player's Undo would act on part
  -- of it, losing or doubling things. The GM reads every line, so the GM's Undo runs as before. Fix 5: a player who is
  -- not the action's author is refused as every branch below refuses one, saying nothing of that line.
  if not private.is_gm(picked.campaign_id) and private.request_has_gm_only_line(event_id) then
    if picked.actor_user_id is distinct from (select auth.uid()) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    raise exception 'It''s changed since, so it can''t go back.';
  end if;
  if picked.type = 'stash.divide' and picked.reverts_event_id is null then
    perform private.undo_divide(event_id);
  elsif picked.type = 'inventory.markCondition' and picked.reverts_event_id is null and private.marked_part_of(event_id) is not null then
    perform private.undo_marked_part(event_id);
  elsif private.is_gm(picked.campaign_id) and picked.type = 'character.die' and picked.reverts_event_id is null then
    perform private.undo_death(event_id);
  elsif private.is_gm(picked.campaign_id) and exists (
    select 1 from public.events d where d.id = picked.reverts_event_id and d.type = 'character.die'
  ) then
    raise exception 'The Undo of a death can''t be undone. Mark the character dead again instead.';
  elsif private.is_gm(picked.campaign_id) then
    perform private.undo_as_gm(event_id);
  elsif picked.type = 'travel.forceMarch' and picked.target_table = 'travel_groups' and picked.audience = 'group' then
    perform private.undo_own_march(event_id);
  elsif picked.type = 'rest.answerGroup' and picked.reverts_event_id is null then
    perform private.undo_group_rest(event_id);
  elsif picked.target_table = 'purses' and picked.type in ('purse.spend', 'purse.give', 'purse.take') then
    perform private.undo_coin_as_author(event_id);
  elsif picked.target_table = 'purses' and picked.type = 'purse.add' then
    perform private.undo_own_coin_add(event_id);
  else
    perform private.undo_body(event_id);
  end if;
end;
$$;

-- 4. Divide ------------------------------------------------------------------------------------------------------------

-- As in 20261211000000_mg1_1031_divide_and_hide_again.sql, plus: nobody dead shares.
create or replace function public.divide_stash(campaign uuid, stash uuid, sharers uuid[], things jsonb default '[]'::jsonb, seen_coins jsonb default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  pot public.purses := private.purse_of(campaign, null, stash);
  sharer_count integer := coalesce(cardinality(sharers), 0);
  id_pattern constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  receivers uuid[];
  lines uuid[];
  share jsonb;
  total jsonb;
  sharer uuid;
  receiver public.purses;
  thing record;
begin
  -- Who may: the GM, or any member, on this campaign's own Party stash (as Take, pk-2). Checked on unlocked reads.
  if pot.id is null or not (private.is_gm(campaign) or private.is_member(campaign))
    or not exists (select 1 from public.locations l where l.id = stash and l.campaign_id = campaign and l.kind = 'stash') then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if sharer_count = 0 then
    raise exception 'Choose who shares.' using errcode = '22023';
  end if;
  -- Those who share: the party's characters (approved, not archived: ⚑ 6; the dead just below), each once (a repeated one would get two shares).
  if sharer_count > 200
    or sharer_count <> (select count(distinct s) from unnest(sharers) s where s is not null)
    or exists (
      select 1 from unnest(sharers) s
      where not exists (
        select 1 from public.actors a
        where a.id = s and a.campaign_id = campaign and a.kind = 'pc' and a.approval = 'approved' and a.status <> 'archived'
      )
    ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- The dead have no share (pkb-14): said with the name, as the sheet may have been open when they died.
  perform private.refuse_dead_receiver(s) from unnest(sharers) s;
  if things is null or jsonb_typeof(things) <> 'array' or jsonb_array_length(things) > 1000
    or exists (
      select 1 from jsonb_array_elements(things) t
      where jsonb_typeof(t) <> 'object' or coalesce(t ->> 'line', '') !~ id_pattern or coalesce(t ->> 'to', '') !~ id_pattern
    ) then
    raise exception 'That can''t be divided.' using errcode = '22023';
  end if;
  lines := array(select (t ->> 'line')::uuid from jsonb_array_elements(things) t);
  if cardinality(lines) <> (select count(distinct x) from unnest(lines) x) then
    raise exception 'That can''t be divided.' using errcode = '22023';
  end if;
  -- Each thing goes to one of those who share; a thing nobody is given stays in the stash (B4).
  if exists (select 1 from jsonb_array_elements(things) t where not ((t ->> 'to')::uuid = any (sharers))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if seen_coins is not null and not private.is_coin_map(seen_coins) then
    raise exception 'That can''t be divided.' using errcode = '22023';
  end if;
  receivers := array(select p.id from public.purses p where p.campaign_id = campaign and p.actor_id = any (sharers));
  if cardinality(receivers) <> sharer_count then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;

  perform private.begin_coin_action('stash.divide');
  -- Locked in one order (purses by id, then lines by id), before the repeat check, so a retry waits and then reads as one.
  perform private.lock_purses(array[pot.id] || receivers);
  perform 1 from public.inventory_lines l where l.id = any (lines) order by l.id for update;
  if private.repeated_request('purses', pot.id)
    or exists (select 1 from unnest(lines) x where private.repeated_request('inventory_lines', x)) then
    perform private.end_coin_action();
    return pot.id;
  end if;
  pot := private.purse_now(pot.id);
  if seen_coins is not null and pot.coins is distinct from seen_coins then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  if exists (
    select 1 from unnest(lines) x
    where not exists (select 1 from public.inventory_lines l where l.id = x and l.campaign_id = campaign and l.location_id = stash)
  ) then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;

  -- The coin: each share is each coin divided by the number who share, rounded down; the rest stays (pt-46).
  select coalesce(jsonb_object_agg(c.key, (c.value #>> '{}')::bigint / sharer_count), '{}'::jsonb) into share
  from jsonb_each(pot.coins) c
  where (c.value #>> '{}')::bigint >= sharer_count;
  if share <> '{}'::jsonb then
    select jsonb_object_agg(c.key, (c.value #>> '{}')::bigint * sharer_count) into total from jsonb_each(share) c;
    perform set_config('grimoire.event_reason', '', true);
    perform private.change_purse(private.purse_now(pot.id), total, -1);
    -- Each sharer's line names the stash as its other side (pu-7), never what another purse holds.
    perform set_config('grimoire.event_reason', 'with:stash', true);
    foreach sharer in array sharers loop
      receiver := private.purse_of(campaign, sharer, null);
      begin
        perform private.change_purse(private.purse_now(receiver.id), share, 1);
      exception when sqlstate 'GR423' then
        -- As public.purse_give: to a divider who can't read that purse, the refusal names no one and says nothing of it.
        if not private.may_read_purse(receiver.campaign_id, receiver.actor_id, receiver.location_id) then
          raise exception 'That didn''t go through. Nothing changed.' using errcode = 'GR424';
        end if;
        raise;
      end;
    end loop;
    perform set_config('grimoire.event_reason', '', true);
  end if;

  -- The things: each whole, loose on its person (as inventory.move puts a thing on another carrier). What sits inside a
  -- container goes first, so a container that follows takes along only what is still in it.
  for thing in
    select (t ->> 'line')::uuid as line_id, (t ->> 'to')::uuid as to_actor
    from jsonb_array_elements(things) t
    join public.inventory_lines l on l.id = (t ->> 'line')::uuid
    order by (l.container_line_id is null), l.id
  loop
    update public.inventory_lines l
    set actor_id = thing.to_actor, location_id = null, container_line_id = null, equipped = false
    where l.id = thing.line_id;
  end loop;
  -- EN-1 (#1037, spec 10c) records each receiver's load tier again here (record_load_tier); not built in MG-1.

  perform private.end_coin_action();
  return pot.id;
end;
$$;
