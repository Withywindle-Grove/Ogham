-- Three small faults in what is saved.
--   1. public.confirm_level refuses a level's garb that names one item twice ("The level's picks don't fit."; #1729): a
--      call made past the screen could take the same item up to 20 times.
--   2. private.settle_campaign_tiers works out the load word also of a character who holds coin and carries no item, when
--      the campaign's load rules change (#1408). Before, such a character got the word only with their next coin.
--   3. private.player_adds, the GM's note on what a player added: an Undo of an older add takes what was left of that add,
--      and the rest from the newest add down (#2708). Before, a take-back between them was forgotten, and the note said
--      too much. The steps of each line are walked in their order (private.adds_left, new).
-- builds on: public.confirm_level from 20270102001580_level_2569_earlier_rolls.sql
-- builds on: private.settle_campaign_tiers from 20261227000020_db_2183_tick_before_load.sql
-- builds on: private.player_adds from 20270102001360_note_2690_take_back.sql
-- Drops, renames and deletes nothing; changes no stored row and no read rule. The same signatures, settings and grants.

-- 1. A level's garb, each item once --------------------------------------------------------------------------------------

-- As before (20270102001580), but for the one check.
create or replace function public.confirm_level(campaign uuid, actor uuid, class_at integer, to_level integer, hp_gain integer,
  hp_roll integer default null, figures jsonb default '{}'::jsonb, picks jsonb default '{}'::jsonb, training uuid default null)
returns public.level_ups
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('level_ups');
  found public.level_ups;
  hero public.actors;
  trained public.trainings;
  was integer;
  scores text[];
  line uuid;
  learned jsonb := '[]'::jsonb;
  list text;
  garb_ids uuid[] := '{}';
begin
  if made is not null then
    select * into found from public.level_ups l where l.id = made;
    if found.id is null or not (private.is_gm(found.campaign_id) or private.owns_actor_of(found.campaign_id, found.actor_id)) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null
    or not (private.is_gm(confirm_level.campaign) or private.owns_actor_of(confirm_level.campaign, confirm_level.actor)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into hero from public.actors a where a.id = confirm_level.actor and a.campaign_id = confirm_level.campaign for update;
  if hero.id is null or hero.approval <> 'approved' or hero.status <> 'active' then
    raise exception 'That character isn''t in play in this campaign.';
  end if;
  was := private.class_level_of(hero, confirm_level.class_at);
  if was is null then
    raise exception 'That character has no such class.';
  end if;
  if confirm_level.to_level is distinct from was + 1 or confirm_level.to_level > 100 then
    raise exception 'A level is taken one at a time: the next is level %.', was + 1;
  end if;
  -- The XP and the campaign's needs (#1356), as the app checks them before it sends (levelGateOf); not for the GM.
  if not private.is_gm(confirm_level.campaign) and not private.level_needs_met(hero, confirm_level.class_at, confirm_level.to_level) then
    raise exception 'This level''s needs aren''t met yet.';
  end if;
  if confirm_level.hp_gain is null or confirm_level.hp_gain not between 0 and 999
    or (confirm_level.hp_roll is not null and confirm_level.hp_roll not between 0 and 999) then
    raise exception 'Hit points are a whole number from 0 to 999.';
  end if;
  if confirm_level.figures is null or jsonb_typeof(confirm_level.figures) <> 'object' or length(confirm_level.figures::text) > 8000 then
    raise exception 'The level''s figures don''t fit.';
  end if;
  scores := private.score_keys(confirm_level.campaign);
  if exists (select 1 from jsonb_object_keys(confirm_level.figures) k where k = any (scores) or left(k, 1) = '_') then
    raise exception 'A level-up doesn''t change a score: your GM does, from Edit.';
  end if;
  if confirm_level.picks is null or jsonb_typeof(confirm_level.picks) <> 'object' or length(confirm_level.picks::text) > 8000 then
    raise exception 'The level''s picks don''t fit.';
  end if;
  -- The spells and the cantrips the level learned, from the picks: each a list of spell ids.
  foreach list in array array['spells', 'cantrips'] loop
    if jsonb_typeof(confirm_level.picks -> list) = 'array' then
      learned := learned || (confirm_level.picks -> list);
    elsif coalesce(jsonb_typeof(confirm_level.picks -> list), 'null') <> 'null' then
      raise exception 'The level''s picks don''t fit.';
    end if;
  end loop;
  if jsonb_path_exists(learned, '$[*] ? (@.type() != "string")') then
    raise exception 'The level''s picks don''t fit.';
  end if;
  -- A trait's rolled spell (the creation record's traitSpells, by list id) and the expertise points, all of them (the
  -- saved ones with the new: an owner only adds them, private.guard_expertise).
  if coalesce(jsonb_typeof(confirm_level.picks -> 'traitSpells'), 'object') <> 'object'
    or coalesce(jsonb_typeof(confirm_level.picks -> 'expertise'), 'object') not in ('object', 'null') then
    raise exception 'The level''s picks don''t fit.';
  end if;
  -- The garb the level reaches (lu-27; LU12a): library entry ids, each an item of this campaign's setting rules that a
  -- patron's holy garb names (as the Gear step's garb may be read, private.item_in_patron_garb), by its id or by one it
  -- had before an Update (#1356); for the owner, their own patron's, at the tier this level reaches.
  if coalesce(jsonb_typeof(confirm_level.picks -> 'garb'), 'null') not in ('array', 'null') then
    raise exception 'The level''s picks don''t fit.';
  end if;
  if jsonb_typeof(confirm_level.picks -> 'garb') = 'array' then
    if jsonb_array_length(confirm_level.picks -> 'garb') > 20
      or jsonb_path_exists(confirm_level.picks -> 'garb', '$[*] ? (@.type() != "string")')
      or exists (
        select 1 from jsonb_array_elements_text(confirm_level.picks -> 'garb') g
        where g !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      )
      -- Each item once (#1729).
      or exists (select 1 from jsonb_array_elements_text(confirm_level.picks -> 'garb') g group by g having count(*) > 1) then
      raise exception 'The level''s picks don''t fit.';
    end if;
    select coalesce(array_agg(g::uuid order by n), '{}') into garb_ids
    from jsonb_array_elements_text(confirm_level.picks -> 'garb') with ordinality as t(g, n);
    if exists (
      select 1 from unnest(garb_ids) as g(id)
      where not exists (
        select 1 from public.library_entries e
        join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = confirm_level.campaign
        where e.id = g.id and e.kind = 'item'
          and exists (select 1 from unnest(private.item_garb_names(confirm_level.campaign, e.id)) n(name) where private.item_in_patron_garb(confirm_level.campaign, n.name))
      )
    ) then
      raise exception 'That item isn''t in this campaign''s setting rules.';
    end if;
    if not private.is_gm(confirm_level.campaign)
      and exists (select 1 from unnest(garb_ids) as g(id) where not private.level_garb_due(hero, confirm_level.class_at, confirm_level.to_level, g.id)) then
      raise exception 'The level''s picks don''t fit.';
    end if;
  end if;
  -- The growth the level gave (#2569): one roll a level, so a list of one text.
  if coalesce(jsonb_typeof(confirm_level.picks -> 'growth'), 'null') <> 'null' and not private.growth_fits(confirm_level.picks -> 'growth') then
    raise exception 'The level''s picks don''t fit.';
  end if;
  -- A training allowed, or done already: a level's Undo leaves its training done (lu-31), and the level taken again keeps
  -- the mentor (#1356). The app sends none then, so the one the undone level had is found (the latest, of several); one
  -- that is sent wins.
  if confirm_level.training is not null then
    select * into trained from public.trainings t where t.id = confirm_level.training for update;
    if trained.id is null or trained.actor_id <> confirm_level.actor or trained.undone or trained.level <> confirm_level.to_level
      or trained.state not in ('allowed', 'done') then
      raise exception 'That training isn''t for this level.';
    end if;
  else
    select t.* into trained from public.trainings t
    join public.level_ups l on l.training_id = t.id and l.actor_id = t.actor_id and l.class_index = confirm_level.class_at and l.undone
    where t.actor_id = confirm_level.actor and t.level = confirm_level.to_level and t.state = 'done' and not t.undone
    order by l.created_at desc, l.id desc
    limit 1 for update of t;
  end if;

  perform set_config('grimoire.levelling', confirm_level.actor::text, true);
  update public.actors a
  set level = a.level + 1,
    classes = jsonb_set(a.classes, array[confirm_level.class_at::text, 'level'], to_jsonb(confirm_level.to_level)),
    hp_max = case when a.hp_max is null then null else a.hp_max + confirm_level.hp_gain end,
    hp_current = case when a.hp_current is null then null else a.hp_current + confirm_level.hp_gain end,
    fields = private.with_growth(
      case when confirm_level.figures = '{}'::jsonb then a.fields else coalesce(a.fields, '{}'::jsonb) || confirm_level.figures end,
      confirm_level.picks -> 'growth'),
    spell_book = a.spell_book || learned,
    creation = case when jsonb_typeof(confirm_level.picks -> 'traitSpells') = 'object' and confirm_level.picks -> 'traitSpells' <> '{}'::jsonb
      then jsonb_set(coalesce(a.creation, '{}'::jsonb), '{traitSpells}',
        coalesce(case when jsonb_typeof(a.creation -> 'traitSpells') = 'object' then a.creation -> 'traitSpells' end, '{}'::jsonb)
          || (confirm_level.picks -> 'traitSpells'))
      else a.creation end,
    expertise = case when jsonb_typeof(confirm_level.picks -> 'expertise') = 'object' then confirm_level.picks -> 'expertise' else a.expertise end
  where a.id = confirm_level.actor;
  -- The character's line the update just wrote (private.log_change, after the row; written in this transaction, and the
  -- character is locked): the proof its Undo rests on.
  select e.id into line from public.events e
  where e.target_table = 'actors' and e.target_id = confirm_level.actor and e.created_at >= now()
    and e.actor_user_id is not distinct from (select auth.uid()) and e.reverts_event_id is null
  order by e.seq desc limit 1;
  insert into public.level_ups (campaign_id, actor_id, class_index, level, hp_roll, hp_gain, picks, mentor_id, mentor_name, training_id, actor_event_id)
  values (confirm_level.campaign, confirm_level.actor, confirm_level.class_at, confirm_level.to_level, confirm_level.hp_roll,
    confirm_level.hp_gain, confirm_level.picks, trained.mentor_id, trained.mentor_name, trained.id, line)
  returning * into found;
  -- The garb: each a line of its own on the character, one of it, found (no cost), in the level's request, so the
  -- level's Undo takes it back (private.undo_body, below). private.copy_item_details fills in the rest from the entry.
  insert into public.inventory_lines (campaign_id, actor_id, library_entry_id, name, how_got, qty)
  select confirm_level.campaign, confirm_level.actor, e.id, e.name, 'found', 1
  from unnest(garb_ids) with ordinality as g(id, n)
  join public.library_entries e on e.id = g.id
  order by g.n;
  if trained.state = 'allowed' then
    update public.trainings t set state = 'done' where t.id = trained.id;
  end if;
  perform set_config('grimoire.levelling', '', true);
  return found;
end;
$$;

-- 2. The load word of a character with coin alone ---------------------------------------------------------------------------

-- As before (20261227000020), and: who holds coin.
create or replace function private.settle_campaign_tiers(campaign uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
begin
  if campaign is null or not exists (select 1 from public.campaigns c where c.id = campaign) then
    return;
  end if;
  -- A character's delete at work is waited for here, before the tick (#2183).
  perform 1 from public.actors a
  where a.campaign_id = campaign
    and (exists (select 1 from public.inventory_lines l where l.actor_id = a.id)
      or exists (select 1 from public.carrier_loads c where c.actor_id = a.id)
      or exists (select 1 from public.purses p where p.actor_id = a.id and p.coins <> '{}'::jsonb))
  order by a.id for key share;
  for actor in
    select a.id from public.actors a
    where a.campaign_id = campaign
      and (exists (select 1 from public.inventory_lines l where l.actor_id = a.id)
        or exists (select 1 from public.carrier_loads c where c.actor_id = a.id)
        or exists (select 1 from public.purses p where p.actor_id = a.id and p.coins <> '{}'::jsonb))
    order by a.id
  loop
    perform private.record_load_tier(actor);
  end loop;
end;
$$;

-- 3. The GM's note after an older add is undone ------------------------------------------------------------------------------

-- What is left of each add of a line, from a walk through the steps in the order of the log. Of each step: its line of the
-- log, what it does ('add', 'take', 'undo'), its count, and `others`: of a take-back, the line of its Undo, when it was
-- undone; of an Undo, the line of the add it undid. A take-back takes from the newest add before it, as the minus of Add
-- item does. Of an add that was undone nothing is left; what its Undo took beyond that comes off the newest add down. A
-- take-back undone since counts as never made; `seen_of_it` counts it all the same, as a GM read it before its Undo.
create function private.adds_left(seqs bigint[], does text[], counts bigint[], others bigint[])
returns table (seq bigint, left_of_it bigint, seen_of_it bigint, undo_seq bigint)
language plpgsql immutable set search_path = '' as $$
declare
  steps integer := coalesce(array_length(seqs, 1), 0);
  -- What each Undo of an add took of which add: the two places in the steps, and how many.
  gone_by integer[] := '{}';
  gone_of integer[] := '{}';
  gone_n bigint[] := '{}';
  -- The walks: one up to each Undo of an add, then one for what is left and one for what was seen.
  stops integer[];
  walks integer;
  up_to integer;
  undone_before bigint;
  of_add integer;
  now_left bigint[];
  final_left bigint[];
  still bigint;
  part bigint;
begin
  select coalesce(array_agg(i order by i), '{}') into stops from generate_series(1, steps) i where does[i] = 'undo';
  walks := cardinality(stops);
  for w in 1 .. walks + 2 loop
    up_to := case when w <= walks then stops[w] - 1 else steps end;
    -- The take-backs undone by then count as never made.
    undone_before := case when w <= walks then seqs[stops[w]] when w = walks + 1 then 9223372036854775807 else 0 end;
    now_left := array_fill(0::bigint, array[steps]);
    for i in 1 .. up_to loop
      if does[i] = 'add' then
        now_left[i] := counts[i];
      elsif does[i] = 'undo' then
        for g in 1 .. cardinality(gone_by) loop
          if gone_by[g] = i then
            now_left[gone_of[g]] := greatest(0, now_left[gone_of[g]] - gone_n[g]);
          end if;
        end loop;
      elsif others[i] is null or others[i] >= undone_before then
        still := counts[i];
        for k in reverse i - 1 .. 1 loop
          exit when still <= 0;
          part := least(still, now_left[k]);
          now_left[k] := now_left[k] - part;
          still := still - part;
        end loop;
      end if;
    end loop;
    if w <= walks then
      of_add := array_position(seqs, others[stops[w]]);
      gone_by := gone_by || stops[w];
      gone_of := gone_of || of_add;
      gone_n := gone_n || now_left[of_add];
      still := counts[stops[w]] - now_left[of_add];
      for k in reverse stops[w] - 1 .. 1 loop
        exit when still <= 0;
        part := least(still, now_left[k]);
        continue when part = 0 or k = of_add;
        gone_by := gone_by || stops[w];
        gone_of := gone_of || k;
        gone_n := gone_n || part;
        still := still - part;
      end loop;
    elsif w = walks + 1 then
      final_left := now_left;
    end if;
  end loop;
  return query
  select seqs[i], final_left[i], least(now_left[i], final_left[i]),
    (select max(others[t]) from generate_series(i, steps) t where does[t] = 'take')
  from generate_series(1, steps) i where does[i] = 'add' order by i;
end;
$$;
revoke execute on function private.adds_left(bigint[], text[], bigint[], bigint[]) from public, anon, authenticated;

-- As before (20270102001360), but what is left of each add is walked. Who may read the note is unchanged
-- (public.added_notes: the GM).
create or replace function private.player_adds(campaign uuid, player uuid, since bigint, through bigint)
returns table (seq bigint, kind text, what text, qty bigint, row_id uuid, actor_id uuid, location_id uuid)
language sql stable security definer set search_path = '' as $$
  with added as materialized (
    select e.* from public.events e
    where e.campaign_id = player_adds.campaign and e.type in ('purse.add', 'character.movePoints')
      and e.actor_user_id = player_adds.player and e.seq > player_adds.since
      and (player_adds.through is null or e.seq <= player_adds.through)
      and e.reverts_event_id is null and not private.event_undone(e.id)
  ), left_unapproved as materialized (
    -- Their own moves of a line off a character that was not approved then, read from the log: it may be approved, or
    -- deleted, since. A line that waited for the GM after its move (before #1825) is not one.
    select m.* from public.events m
    where m.campaign_id = player_adds.campaign and m.target_table = 'inventory_lines'
      and m.actor_user_id = player_adds.player and m.seq > player_adds.since
      and (player_adds.through is null or m.seq <= player_adds.through)
      and m.before ->> 'actor_id' is not null and m.after ? 'actor_id'
      and m.after ->> 'approval' is distinct from 'pending'
      and m.reverts_event_id is null and not private.event_undone(m.id)
      and coalesce(
        (select a.after ->> 'approval' from public.events a
         where a.campaign_id = m.campaign_id and a.target_table = 'actors' and a.target_id = (m.before ->> 'actor_id')::uuid
           and a.seq < m.seq and a.after ? 'approval'
         order by a.seq desc limit 1),
        (select a.before ->> 'approval' from public.events a
         where a.campaign_id = m.campaign_id and a.target_table = 'actors' and a.target_id = (m.before ->> 'actor_id')::uuid
           and a.seq > m.seq and a.before ? 'approval'
         order by a.seq limit 1),
        (select a.approval from public.actors a where a.id = (m.before ->> 'actor_id')::uuid),
        'approved'
      ) <> 'approved'
  ), from_start as materialized (
    -- Lines with an add of theirs from before the last ✕ whose Undo came after it: read from their start, as that Undo
    -- may have taken from newer adds.
    select distinct e.target_id from public.events e
    join public.events r on r.reverts_event_id = e.id and r.seq > player_adds.since
    where player_adds.since > 0 and e.campaign_id = player_adds.campaign and e.type = 'inventory.add'
      and e.target_table = 'inventory_lines' and e.actor_user_id = player_adds.player and e.seq <= player_adds.since
      and e.reverts_event_id is null and private.event_undone(e.id)
  ), line_adds as materialized (
    -- Their adds to lines, up to now: also one after `through`, and one that was undone, as a take-back may be of those.
    -- `undo_seq` and `undo_took`: the Undo that stands, and how many it took.
    select e.seq, e.campaign_id, e.target_id, (e.after ->> 'qty')::bigint - coalesce((e.before ->> 'qty')::bigint, 0) as n,
      u.seq as undo_seq, u.took as undo_took
    from public.events e
    left join lateral (
      select min(r.seq) as seq, sum((r.before ->> 'qty')::bigint - coalesce((r.after ->> 'qty')::bigint, 0))::bigint as took
      from public.events r
      where r.reverts_event_id = e.id and r.target_id = e.target_id and r.before ? 'qty'
        and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id)
    ) u on true
    where e.campaign_id = player_adds.campaign and e.type = 'inventory.add' and e.target_table = 'inventory_lines'
      and e.actor_user_id = player_adds.player and e.reverts_event_id is null
      and (e.seq > player_adds.since or e.target_id in (select f.target_id from from_start f))
      and (
        (e.before is null and e.after ->> 'how_got' = 'found' and e.after ->> 'approval' = 'approved')
        -- A joined count keeps how it was got in its reason (public.join_added_line).
        or (private.is_join_event(e) and coalesce(e.reason, '') not like '%"howGot": "bought"%')
      )
  ), taken as materialized (
    -- What they took back (inventory.takeBack), with the Undo of it that stands. `reopens`: taken back before the GM put
    -- the last note away, and undone after what that note held, so the GM saw the lower count.
    select t.seq, t.campaign_id, t.target_id, (t.before ->> 'qty')::bigint - coalesce((t.after ->> 'qty')::bigint, 0) as n, u.seq as undo_seq,
      coalesce(u.seq > player_adds.since and t.seq < (
        select max(made.seq) from public.added_note_marks k
        join public.events made on made.campaign_id = k.campaign_id and made.target_table = 'added_note_marks' and made.target_id = k.id and made.before is null
        where k.campaign_id = player_adds.campaign and k.player_user_id = player_adds.player and k.through_seq = player_adds.since and not k.undone
      ), false) as reopens
    from public.events t
    left join lateral (
      select r.seq from public.events r
      where r.reverts_event_id = t.id and r.target_id = t.target_id and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id)
      order by r.seq limit 1
    ) u on true
    where t.campaign_id = player_adds.campaign and t.type = 'inventory.takeBack' and t.target_table = 'inventory_lines'
      and t.actor_user_id = player_adds.player and t.reverts_event_id is null and t.before ? 'qty'
      and (t.seq > player_adds.since or u.seq > player_adds.since or t.target_id in (select f.target_id from from_start f))
  ), gm_took as materialized (
    -- On those lines, what the GM took back with the note's own Undo: of the adds up to the last line that note held.
    select k.through_seq as seq, b.campaign_id, (b.reason::jsonb ->> 'of')::uuid as target_id,
      sum((b.before ->> 'qty')::bigint - coalesce((b.after ->> 'qty')::bigint, 0))::bigint as n
    from public.events b
    join public.events made on made.campaign_id = b.campaign_id and made.request_id = b.request_id
      and made.target_table = 'added_note_marks' and made.before is null
    join public.added_note_marks k on k.id = made.target_id and k.player_user_id = player_adds.player
      and k.through_seq <= player_adds.since and not k.undone
    where exists (select 1 from from_start) and b.campaign_id = player_adds.campaign and b.type = 'added.takeBack'
      and b.target_table = 'inventory_lines' and b.before ? 'qty' and b.reverts_event_id is null and not private.event_undone(b.id)
      and (b.reason::jsonb ->> 'of')::uuid in (select f.target_id from from_start f)
    group by k.through_seq, b.campaign_id, b.reason::jsonb ->> 'of'
  ), steps as (
    -- Each add and take-back of a line, as private.adds_left walks them. `other`: the line of a take-back's Undo.
    select e.seq, e.campaign_id, e.target_id, 'add' as does, e.n, null::bigint as other, e.undo_seq, e.undo_took from line_adds e
    union all
    select t.seq, t.campaign_id, t.target_id, 'take', t.n, case when not t.reopens then t.undo_seq end, null, null
    from taken t where t.seq > player_adds.since or t.target_id in (select f.target_id from from_start f)
    union all
    select t.undo_seq, t.campaign_id, t.target_id, 'add', t.n, null, null, null from taken t where t.reopens
    union all
    select g.seq, g.campaign_id, g.target_id, 'take', g.n, null, null, null from gm_took g
  ), placed as (
    select s.seq, s.campaign_id, s.target_id as line_id, line.whole ->> 'name' as name, s.does, s.n, s.other, s.undo_seq, s.undo_took, held.actor_id,
      case when held.actor_id is null then coalesce(moved.was ->> 'location_id', line.whole ->> 'location_id')::uuid end as location_id
    from steps s
    -- The line as it is, or as its last removal kept it.
    cross join lateral (
      select coalesce(
        (select to_jsonb(l) from public.inventory_lines l where l.id = s.target_id),
        (select g.before from public.events g
         where g.campaign_id = s.campaign_id and g.target_table = 'inventory_lines' and g.target_id = s.target_id and g.after is null
         order by g.seq desc limit 1)
      ) as whole
    ) line
    -- Whose it was before it first changed hands after this step.
    left join lateral (
      select m.before as was from public.events m
      where m.campaign_id = s.campaign_id and m.target_table = 'inventory_lines' and m.target_id = s.target_id
        and m.seq > s.seq and m.before ? 'actor_id'
      order by m.seq limit 1
    ) moved on true
    cross join lateral (
      select (case when moved.was is null then line.whole ->> 'actor_id' else moved.was ->> 'actor_id' end)::uuid as actor_id
    ) held
  ), walked as (
    -- An add's Undo is a step of its own, where the add lies. What the GM took stands after the line that note ended with.
    select p.campaign_id, p.line_id, p.name, p.actor_id, p.location_id,
      array_agg(s.seq order by s.seq, s.does = 'take') as seqs, array_agg(s.does order by s.seq, s.does = 'take') as does,
      array_agg(s.n order by s.seq, s.does = 'take') as counts, array_agg(s.other order by s.seq, s.does = 'take') as others
    from placed p
    cross join lateral (
      select p.seq, p.does, p.n, p.other
      union all
      select p.undo_seq, 'undo', p.undo_took, p.seq where p.undo_seq is not null
    ) s
    group by p.campaign_id, p.line_id, p.name, p.actor_id, p.location_id
  ), kept as (
    select l.seq, w.line_id, w.name, w.actor_id, w.location_id, l.left_of_it, l.seen_of_it, l.undo_seq
    from walked w
    cross join lateral private.adds_left(w.seqs, w.does, w.counts, w.others) l
    where l.seq > player_adds.since and l.left_of_it > 0 and (w.actor_id is null or (
      exists (select 1 from public.actors a where a.id = w.actor_id and a.approval = 'approved')
      and not exists (
        select 1 from public.events a
        where a.campaign_id = w.campaign_id and a.target_table = 'actors' and a.target_id = w.actor_id
          and a.after ->> 'approval' = 'approved' and a.seq > l.seq
      )
    ))
  )
  select e.seq, 'coin', c.key, c.value::bigint - coalesce((e.before -> 'coins' ->> c.key)::bigint, 0), p.id, p.actor_id, p.location_id
  from added e
  join public.purses p on p.id = e.target_id
  cross join lateral jsonb_each_text(e.after -> 'coins') c
  where e.type = 'purse.add' and e.target_table = 'purses'
    and c.value::bigint > coalesce((e.before -> 'coins' ->> c.key)::bigint, 0)
  union all
  select e.seq, 'points', k.code, n.points, e.target_id, e.target_id, null::uuid
  from added e
  cross join lateral jsonb_object_keys((e.before -> 'expertise') || (e.after -> 'expertise')) k(code)
  cross join lateral (
    select coalesce((e.after -> 'expertise' ->> k.code)::bigint, 0) - coalesce((e.before -> 'expertise' ->> k.code)::bigint, 0) as points
  ) n
  where e.type = 'character.movePoints' and e.target_table = 'actors' and n.points <> 0
  union all
  -- What an Undo of a take-back brought back stands at the Undo's line: a GM who read before it closes only what they saw.
  select part.seq, 'item', k.name, part.qty, k.line_id, k.actor_id, k.location_id
  from kept k
  cross join lateral (values (k.seq, k.seen_of_it), (k.undo_seq, k.left_of_it - k.seen_of_it)) part(seq, qty)
  where part.qty > 0 and (player_adds.through is null or part.seq <= player_adds.through)
  union all
  -- A one-off they made there, whole or a part split off it, by the move that brought it into play: as many as moved,
  -- and where it landed.
  select m.seq, 'item', line.whole ->> 'name', held.qty, m.target_id, (m.after ->> 'actor_id')::uuid,
    case when m.after ->> 'actor_id' is null then coalesce(m.after ->> 'location_id', line.whole ->> 'location_id')::uuid end
  from left_unapproved m
  cross join lateral (
    select coalesce(
      (select to_jsonb(l) from public.inventory_lines l where l.id = m.target_id),
      (select g.before from public.events g
       where g.campaign_id = m.campaign_id and g.target_table = 'inventory_lines' and g.target_id = m.target_id and g.after is null
       order by g.seq desc limit 1)
    ) as whole
  ) line
  cross join lateral (
    select (q.after ->> 'qty')::bigint as qty from public.events q
    where q.campaign_id = m.campaign_id and q.target_table = 'inventory_lines' and q.target_id = m.target_id
      and q.seq < m.seq and q.after ? 'qty'
    order by q.seq desc limit 1
  ) held
  where exists (
    select 1 from public.events e
    where e.campaign_id = m.campaign_id and e.type = 'inventory.add' and e.target_table = 'inventory_lines'
      and e.actor_user_id = player_adds.player and e.seq < m.seq and e.before is null
      and e.after ->> 'how_got' = 'found' and e.after ->> 'library_entry_id' is null and e.after ->> 'source_pack_id' is null
      and (e.target_id = m.target_id or m.target_id = any (private.line_and_its_parts(m.campaign_id, e.target_id)))
  );
$$;
