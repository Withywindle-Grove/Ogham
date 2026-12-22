-- What a level's confirm checks (#1356, with the three items of its comment of 18 Dec 2026; the ruling "Trust the player",
-- Francis, 22 Dec 2026: the hit points and the picks a player sends stay as sent, only the XP needed is checked).
--   1. public.confirm_level (from LU12a's body, 20261217180000_lu12a_1329_confirm_garb.sql; every refusal kept):
--      * the owner is refused while the character's XP is below the level's start, or a need of the campaign's gates is
--        unmet (private.level_needs_met, the app's levelGateOf); not the GM, nor a level the GM gave;
--      * a training done already is accepted for its own level and character, and found when none is sent, so a level
--        taken again after its Undo keeps the mentor;
--      * a garb item an Update renamed is found by the id its patron still names (private.item_garb_names);
--      * the owner takes only their own patron's garb, at the tier the level reaches (private.level_garb_due).
--   2. private.undo_check_garb (from LU12a's): "touched since" is asked of private.garb_touched, which reads the whole
--      log, not only the lines the person undoing may read, and answers yes or no: the GM's hidden charges on a garb line
--      now stop the owner's Undo, with the same words.
-- Where the database can't tell (no table, a class no attached pack has, a value an option or a patch changes in a way it
-- can't read), it blocks nothing: a level a screen offers is never refused for the database's own doubt.
-- What it changes, plainly. Replaces two functions (same signatures and grants), adds eight. The players' read path of
-- items (private.item_in_patron_garb, private.item_open_in) is not touched. Drops, renames and deletes no data; changes no
-- row, no read rule and no grant on a table.

-- 1. Reading the setting rules ------------------------------------------------------------------------------------------

-- The campaign's copies of the entry an id names: those with that id, else the one entry whose `replaces` names it (an
-- old id two entries claim is neither's; the app's resolveReplaced). Every attached pack's copy.
create function private.entries_named(campaign uuid, of_kind text, ref text) returns setof public.library_entries
language sql stable security definer set search_path = '' as $$
  with named as materialized (
    select e.id, e.pack_entry_id
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id
    where cp.campaign_id = entries_named.campaign and e.kind = entries_named.of_kind
      and (e.pack_entry_id = entries_named.ref or (e.data ? 'replaces' and entries_named.ref = any (private.replaces_of(e.data))))
  )
  select e.*
  from named n
  join public.library_entries e on e.id = n.id
  where n.pack_entry_id = entries_named.ref
    or (not exists (select 1 from named o where o.pack_entry_id = entries_named.ref)
      and (select count(distinct o.pack_entry_id) from named o) = 1);
$$;
revoke execute on function private.entries_named(uuid, text, text) from public, anon, authenticated;

-- Whether a choice or a patch may change this key of an entry: a `byOption` override that names it, or a patch of an
-- attached pack on that kind and key. Its value as stored is then not surely the one in play.
create function private.key_may_move(campaign uuid, of_kind text, data jsonb, key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from jsonb_each(case when jsonb_typeof(key_may_move.data -> 'byOption') = 'object' then key_may_move.data -> 'byOption' else '{}'::jsonb end) o
      where jsonb_typeof(o.value) = 'object' and o.value ? key_may_move.key
    )
    or exists (
      select 1
      from public.campaign_packs cp
      join public.library_entries p on p.pack_id = cp.pack_id and p.kind = 'patch'
      cross join lateral (select private.entry_whole(p.id) as data) w
      cross join lateral unnest(private.patch_paths(w.data)) as t(path)
      where cp.campaign_id = key_may_move.campaign and private.stock_trim(w.data #>> '{match,kind}') = key_may_move.of_kind
        and split_part(split_part(t.path, '.', 1), '[', 1) = key_may_move.key
    );
$$;
revoke execute on function private.key_may_move(uuid, text, jsonb, text) from public, anon, authenticated;

-- Whether an option spec ("mentors", "mentors=on", several by commas: any of them) is on in the campaign (the app's
-- optionSpecOn). Null when the database can't tell: another pack's option, an id two packs have, an option that needs or
-- extends another or sits in a part, or a stored choice the option doesn't list.
create function private.option_spec_on(campaign uuid, spec text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  piece text;
  words text[];
  wanted text;
  copies integer;
  plain boolean;
  chosen text;
  unsure boolean := false;
begin
  foreach piece in array string_to_array(coalesce(option_spec_on.spec, ''), ',') loop
    if piece ~ '^[^=]*:.*=' then
      unsure := true;
      continue;
    end if;
    words := regexp_match(piece, '^([^=:]*)[=:]?(.*)$');
    words[1] := private.stock_trim(words[1]);
    wanted := coalesce(nullif(private.stock_trim(words[2]), ''), 'on');
    select count(*), coalesce(bool_and(not o.data ?| array['requires', 'extends', 'part']
        and (c.choices ->> words[1] is null or o.data -> 'choices' @> jsonb_build_array(jsonb_build_object('id', c.choices ->> words[1])))), true),
      max(c.choices ->> words[1])
    into copies, plain, chosen
    from public.library_entries o
    join private.campaign_choices(option_spec_on.campaign) c on c.pack_id = o.pack_id
    where o.kind = 'option' and o.pack_entry_id = words[1];
    if copies > 1 or not plain then
      unsure := true;
    elsif chosen = wanted then
      return true;
    end if;
  end loop;
  return case when unsure then null else false end;
end;
$$;
revoke execute on function private.option_spec_on(uuid, text) from public, anon, authenticated;

-- 2. The needs ----------------------------------------------------------------------------------------------------------

-- Whether a character's next level is ready, as the app's gate reader (levelGateOf) has it: a level the GM gave has no
-- needs; else the XP the class's table starts the level at, and every gate that holds a level (downtime, training). What
-- the database can't read holds nothing. The XP: the lowest start any attached copy of the class's table gives, since
-- which copy the screen reads depends on the packs' order.
create function private.level_needs_met(hero public.actors, class_at integer, to_level integer) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  class_ref text := hero.classes -> class_at ->> 'classRef';
  xp numeric := case when jsonb_typeof(hero.classes -> class_at -> 'xp') = 'number' then (hero.classes -> class_at ->> 'xp')::numeric else 0 end;
  starts numeric;
  moves boolean;
  in_adventure boolean;
  level_when text;
  sets jsonb;
  level_up jsonb;
  gates jsonb := '[]'::jsonb;
  gate jsonb;
  spec text;
  units jsonb;
  week bigint;
  i integer;
begin
  if exists (
    select 1 from public.given_levels g
    where g.actor_id = hero.id and g.class_index = level_needs_met.class_at and g.level = level_needs_met.to_level and not g.undone
  ) then
    return true;
  end if;

  select min(r.xp), bool_or(private.key_may_move(hero.campaign_id, 'class', c.data, 'xpTableId') or private.key_may_move(hero.campaign_id, 'xpTable', t.data, 'levels'))
  into starts, moves
  from private.entries_named(hero.campaign_id, 'class', class_ref) c
  cross join lateral private.entries_named(hero.campaign_id, 'xpTable', c.data ->> 'xpTableId') t
  left join lateral (
    select (l.value ->> 'xp')::numeric as xp
    from jsonb_array_elements(case when jsonb_typeof(t.data -> 'levels') = 'array' then t.data -> 'levels' else '[]'::jsonb end) with ordinality l(value, n)
    where l.value -> 'level' = to_jsonb(level_needs_met.to_level) and jsonb_typeof(l.value -> 'xp') = 'number'
    order by l.n
    limit 1
  ) r on true;
  if starts is not null and not moves and xp < starts then
    return false;
  end if;

  select c.mode = 'adventure', c.settings ->> 'levelUpWhen' into in_adventure, level_when from public.campaigns c where c.id = hero.campaign_id;
  -- The campaign's own switch: levels in downtime only, whatever the setting rules say.
  if level_when = 'downtime' and in_adventure then
    return false;
  end if;

  -- A rules set that speaks of gates in a way not surely read here (a part, an id two packs have, a hidden section, a
  -- patch, a choice that can't be told): its gates hold nothing.
  if exists (
    select 1
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet'
    cross join lateral (select private.entry_whole(e.id) as data) w
    left join lateral jsonb_each(case when jsonb_typeof(w.data -> 'byOption') = 'object' then w.data -> 'byOption' else '{}'::jsonb end) o
      on jsonb_typeof(o.value) = 'object' and o.value ? 'levelUp'
    where cp.campaign_id = hero.campaign_id
      and (o.key is not null or w.data -> 'levelUp' ?| array['gates', 'when', 'byOption'])
      and (w.data ? 'part'
        or w.data -> 'levelUp' is distinct from e.data -> 'levelUp'
        or w.data -> 'levelUp' ? 'byOption'
        or jsonb_typeof(w.data #> '{levelUp,when}') = 'object'
        or (o.key is not null and (o.key ~ '[,:]' or w.data -> 'byOption' is distinct from e.data -> 'byOption' or private.option_spec_on(hero.campaign_id, o.key) is null))
        or exists (
          select 1 from public.campaign_packs other
          join public.library_entries x on x.pack_id = other.pack_id and x.kind = 'rulesSet' and x.pack_entry_id = e.pack_entry_id
          where other.campaign_id = cp.campaign_id and other.pack_id <> cp.pack_id
        )
        or private.key_may_move(hero.campaign_id, 'rulesSet', '{}'::jsonb, 'levelUp'))
  ) then
    return true;
  end if;

  -- The top rules set that says (the app's levelGatesOf): its gates, or the older `when`.
  sets := private.campaign_rules_sets(hero.campaign_id);
  for i in reverse jsonb_array_length(sets) - 1 .. 0 loop
    level_up := sets -> i -> 'levelUp';
    if jsonb_typeof(level_up -> 'gates') = 'array' then
      gates := level_up -> 'gates';
      exit;
    elsif level_up ->> 'when' in ('downtime', 'anyTime') then
      gates := case when level_up ->> 'when' = 'downtime' then '[{"kind": "time"}]'::jsonb else '[]'::jsonb end;
      exit;
    end if;
  end loop;

  for gate in select g.value from jsonb_array_elements(gates) g loop
    spec := case jsonb_typeof(gate -> 'option')
      when 'array' then (select string_agg(o.value #>> '{}', ',') from jsonb_array_elements(gate -> 'option') o where jsonb_typeof(o.value) = 'string')
      when 'string' then gate ->> 'option' end;
    if private.stock_trim(coalesce(spec, '')) <> '' and private.option_spec_on(hero.campaign_id, spec) is not true then
      continue;
    end if;
    if gate ->> 'kind' = 'time' and in_adventure and level_when is distinct from 'anyTime' then
      return false;
    end if;
    if gate ->> 'kind' = 'requirement' then
      -- Training: done, or allowed and its weeks run on the campaign's clock. A week as the app may count it: the
      -- calendar's, never longer than seven days.
      units := private.campaign_units(hero.campaign_id, sets);
      week := least((units ->> 'week')::bigint, 7 * (units ->> 'day')::bigint);
      if not exists (
        select 1 from public.trainings t
        where t.actor_id = hero.id and t.level = level_needs_met.to_level and not t.undone
          and (t.state = 'done' or (t.state = 'allowed' and private.clock_now(hero.campaign_id) - t.started_clock >= t.weeks * week))
      ) then
        return false;
      end if;
    end if;
  end loop;
  return true;
end;
$$;
revoke execute on function private.level_needs_met(public.actors, integer, integer) from public, anon, authenticated;

-- 3. The garb -----------------------------------------------------------------------------------------------------------

-- The ids a patron may name an item by: its own, and each id it had before an Update that is its alone now. For the
-- level's confirm only: what players may read (private.item_open_in) follows the item's own id, as before.
create function private.item_garb_names(campaign uuid, item uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select array(
    select e.pack_entry_id from public.library_entries e where e.id = item_garb_names.item
    union
    select old.id
    from public.library_entries e
    cross join lateral unnest(private.replaces_of(e.data)) as old(id)
    where e.id = item_garb_names.item
      and exists (select 1 from private.entries_named(item_garb_names.campaign, 'item', old.id) n where n.id = e.id)
  );
$$;
revoke execute on function private.item_garb_names(uuid, uuid) from public, anon, authenticated;

-- The highest spell level a class's progression casts at a level (the app's topSpellLevel over its row's spells a day);
-- 0 with none, null without a progression.
create function private.top_spell_level(progression jsonb, at_level integer) returns integer
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(progression) = 'array' and progression <> '[]'::jsonb then coalesce((
    select max(s.n)::integer
    from (
      select r.value -> 'spellSlots' as slots from jsonb_array_elements(progression) r
      where jsonb_typeof(r.value -> 'level') = 'number' and r.value -> 'level' <= to_jsonb(at_level)
      order by r.value -> 'level' desc
      limit 1
    ) row_at
    cross join lateral jsonb_array_elements(case when jsonb_typeof(row_at.slots) = 'array' then row_at.slots else '[]'::jsonb end) with ordinality s(value, n)
    where jsonb_typeof(s.value) = 'number' and s.value > '0'::jsonb
  ), 0) end;
$$;
revoke execute on function private.top_spell_level(jsonb, integer) from public, anon, authenticated;

-- Whether a garb item is one the character's level brings (lu-27; the app's garbOf): named by the patron on its creation
-- record, in a tier above the spells it cast before the level and within those it casts at it. Any attached copy of the
-- class or the patron that says so is enough, and the tier is not judged where it can't be read (no class entry or
-- progression, a choice, a patch or another hook that may change the spells a day or the garb).
create function private.level_garb_due(hero public.actors, class_at integer, to_level integer, item uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with class_copies as materialized (
    select c.data, private.top_spell_level(c.data -> 'progression', level_garb_due.to_level - 1) as was,
      private.top_spell_level(c.data -> 'progression', level_garb_due.to_level) as now
    from private.entries_named(hero.campaign_id, 'class', hero.classes -> level_garb_due.class_at ->> 'classRef') c
  ), unread as materialized (
    select not exists (select 1 from class_copies)
      or exists (select 1 from class_copies c where c.now is null or private.key_may_move(hero.campaign_id, 'class', c.data, 'progression'))
      or exists (
        select 1 from public.campaign_packs cp
        join public.library_entries h on h.pack_id = cp.pack_id and h.kind = 'hook'
        where cp.campaign_id = hero.campaign_id and h.data ->> 'from' is distinct from 'classProgression'
          and (h.data -> 'target' = '"spellSlots"'::jsonb or h.data -> 'target' @> '["spellSlots"]'::jsonb)
      ) as tier
  )
  select exists (
    select 1
    from private.entries_named(hero.campaign_id, 'patron', private.stock_trim(hero.creation #>> '{patron,id}')) p
    cross join lateral jsonb_array_elements(case when jsonb_typeof(p.data -> 'holyGarb') = 'array' then p.data -> 'holyGarb' else '[]'::jsonb end) tier(value)
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(tier.value -> 'itemIds') = 'array' then tier.value -> 'itemIds' else '[]'::jsonb end) named(id)
    where private.stock_trim(named.id) = any (private.item_garb_names(hero.campaign_id, level_garb_due.item))
      and ((select u.tier from unread u)
        or private.key_may_move(hero.campaign_id, 'patron', p.data, 'holyGarb')
        or exists (select 1 from class_copies c where tier.value -> 'atSpellLevel' > to_jsonb(c.was) and tier.value -> 'atSpellLevel' <= to_jsonb(c.now)))
  );
$$;
revoke execute on function private.level_garb_due(public.actors, integer, integer, uuid) from public, anon, authenticated;

-- 4. The confirm --------------------------------------------------------------------------------------------------------

-- builds on: public.confirm_level from 20261217180000_lu12a_1329_confirm_garb.sql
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
      ) then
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
    fields = case when confirm_level.figures = '{}'::jsonb then a.fields else coalesce(a.fields, '{}'::jsonb) || confirm_level.figures end,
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

-- 5. The Undo -----------------------------------------------------------------------------------------------------------

-- Whether anyone touched a level's garb line since the level made it (bu-2b's test, as LU12a wrote it): a later logged
-- change to it or to its hidden-charges row outside the level's own request, a light pointing at it, something inside it.
-- With the owner's rights, since the GM's own lines are hidden from the player who undoes; the answer is yes or no alone,
-- and anything but the making of a level's garb line reads as touched.
create function private.garb_touched(made_by uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select exists (select 1 from public.character_lights c where c.line_id = change.target_id)
      or exists (select 1 from public.inventory_lines o where o.container_line_id = change.target_id)
      or exists (
        select 1 from public.events e
        where e.campaign_id = change.campaign_id and e.seq > change.seq
          and e.target_table in ('inventory_lines', 'inventory_line_secrets') and e.target_id = change.target_id
          and e.request_id is distinct from change.request_id
      )
      or exists (
        select 1 from public.events e
        where e.campaign_id = change.campaign_id and e.target_table = 'character_lights'
          and (e.before ->> 'line_id' = change.target_id::text or e.after ->> 'line_id' = change.target_id::text)
      )
    from public.events change
    where change.id = garb_touched.made_by and change.type = 'level.confirm' and change.target_table = 'inventory_lines' and change.before is null
  ), true);
$$;
revoke execute on function private.garb_touched(uuid) from public, anon;
grant execute on function private.garb_touched(uuid) to authenticated, service_role;

-- builds on: private.undo_check_garb from 20261217180000_lu12a_1329_confirm_garb.sql
create or replace function private.undo_check_garb(change public.events) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  line public.inventory_lines;
begin
  if exists (select 1 from public.events r where r.reverts_event_id = change.id) then
    raise exception 'That was already undone.';
  end if;
  select * into line from public.inventory_lines l where l.id = change.target_id for update;
  if line.id is null or line.version <> 1 or private.garb_touched(change.id) then
    raise exception 'The garb has been used since. Put it back first.';
  end if;
end;
$$;
