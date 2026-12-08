-- Perf P4 (#728; spec docs/specs/performance-store.md, The read functions and Moving the screens; rulings pa-1, pa-5,
-- pa-7, pa-9; sitting B ⚑ 4, ⚑ 6, ⚑ 14, ⚑ 17): the Player tab reads the campaign store. Its character sheet, its vitals
-- and At hand read what public.scene_for_players already sends (the play row, the lines, the stashes, the characters by
-- name, the lights: read once, for every tab) and, from this one new read, what only the Player tab reads.
--   1. One private part function per table read moved, each its read as the screen made it (the same table, columns and
--      filters), under the reader's own rights (security invoker): a player gets the rows their read rules give them and
--      nothing more. Each returns its rows as a JSON array ([] when none). The screen reads its own character only, so
--      the character's own parts (the sheet, its alignment, its sheet changes) are the reader's own characters': the
--      screen picks its one from them, as its read by id did. Not here, on purpose: the setting rules and the campaign's
--      settings column (outside, pa-9), the portrait's file (a picture, ⚑ 14: its id is in the sheet), the secret table
--      inventory_line_secrets (a player's read of it gets no row: its read rule is the GM's alone), and the log.
--   2. public.player_tab_for_players(campaign, as_player): the role, the tick it was read at and those parts, refused
--      with P1's plain marker (⚑ 6) exactly as public.scene_for_players refuses. Someone named (the GM's view as a
--      player) gets no part: they would be the GM's own rows (⚑ 17).
-- Adds functions only. No table, column, policy or grant on a table changes; drops, renames and deletes nothing, and
-- writes no stored row.
-- builds on (calls, replaces nothing): public.campaign_ticks from 20261206234000_perf_723_ticks_and_scene_read.sql.

-- 1. The part functions ----------------------------------------------------------------------------------------------

-- loadCharacterSheet (src/core/characterSheet.ts): the sheet's columns, for each of the reader's own characters.
create function private.player_tab_part_sheets(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'campaign_id', a.campaign_id, 'owner_type', a.owner_type, 'owner_user_id', a.owner_user_id,
    'approval', a.approval, 'status', a.status, 'name', a.name, 'level', a.level, 'hp_current', a.hp_current,
    'hp_max', a.hp_max, 'backstory', a.backstory, 'notes', a.notes, 'fields', a.fields,
    'portrait_asset_id', a.portrait_asset_id, 'company_id', a.company_id, 'classes', a.classes, 'race_ref', a.race_ref,
    'creation', a.creation, 'weapon_skills', a.weapon_skills, 'expertise', a.expertise, 'spell_book', a.spell_book,
    'edited_fields', a.edited_fields, 'bonus_hp', a.bonus_hp, 'bonus_hp_source', a.bonus_hp_source,
    'bonus_hp_until_rest', a.bonus_hp_until_rest, 'bonus_hp_ends_at', a.bonus_hp_ends_at
  ) order by a.name), '[]'::jsonb)
  from public.actors a
  where a.campaign_id = campaign and a.kind = 'pc' and a.owner_user_id = (select auth.uid());
$$;

-- loadCharacterSheet's alignment (loadAlignments, src/core/alignments.ts): each of the reader's own characters'.
create function private.player_tab_part_alignments(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('actor_id', x.actor_id, 'alignment', x.alignment)), '[]'::jsonb)
  from public.character_alignments x
  join public.actors a on a.id = x.actor_id
  where x.campaign_id = campaign and a.kind = 'pc' and a.owner_user_id = (select auth.uid());
$$;

-- loadFieldDefinitions (src/modules/characters/fields.ts): the campaign's character fields, in the GM's order.
create function private.player_tab_part_field_definitions(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', f.id, 'campaign_id', f.campaign_id, 'key', f.key, 'label', f.label, 'type', f.type, 'choices', f.choices,
    'field_group', f.field_group, 'sort_order', f.sort_order, 'show_on_card', f.show_on_card, 'hidden', f.hidden,
    'created_at', f.created_at, 'fill', f.fill, 'required', f.required, 'from_list', f.from_list
  ) order by f.sort_order, f.created_at), '[]'::jsonb)
  from public.field_definitions f where f.campaign_id = campaign and f.applies_to = 'pc';
$$;

-- loadCompanies (src/core/companies.ts): the campaign's companies (the sheet names its character's).
create function private.player_tab_part_companies(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name), '[]'::jsonb)
  from public.companies c where c.campaign_id = campaign;
$$;

-- loadSheetChanges (src/modules/characters/sheetChanges.ts) for one character: its changes not undone, newest first,
-- the newest 100 of each of the reader's own characters.
create function private.player_tab_part_sheet_changes(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) - 'n' order by r.actor_id, r.created_at desc, r.n), '[]'::jsonb)
  from (
    select s.id, s.campaign_id, s.actor_id, s.requester_id, s.field, s.label, s.from_value, s.to_value, s.status,
      s.reason, s.answered_at, s.created_at, s.version,
      row_number() over (partition by s.actor_id order by s.created_at desc) as n
    from public.sheet_changes s
    join public.actors a on a.id = s.actor_id
    where s.campaign_id = campaign and not s.undone and a.kind = 'pc' and a.owner_user_id = (select auth.uid())
  ) r
  where r.n <= 100;
$$;

-- loadTreasureSwitches (src/modules/inventory/treasureSwitch.ts): each character's Carrying treasure switch (At hand
-- and the sheet's Pack load read their character's; the Pack's stash screen reads a taker's).
create function private.player_tab_part_treasure_switches(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'carrying_treasure', a.carrying_treasure)), '[]'::jsonb)
  from public.actors a where a.campaign_id = campaign;
$$;

-- Each is called by the read function under the reader's rights, so the reader runs it; anon never.
do $$
declare
  part text;
begin
  foreach part in array array[
    'player_tab_part_sheets', 'player_tab_part_alignments', 'player_tab_part_field_definitions', 'player_tab_part_companies',
    'player_tab_part_sheet_changes', 'player_tab_part_treasure_switches'
  ] loop
    execute format('revoke execute on function private.%I(uuid) from public, anon', part);
    execute format('grant execute on function private.%I(uuid) to authenticated, service_role', part);
  end loop;
end;
$$;

-- 2. The read function -----------------------------------------------------------------------------------------------

-- Refuses as public.scene_for_players does (20261207083500_perf_727_shared_reader_parts.sql), with the same marker.
create function public.player_tab_for_players(campaign uuid, as_player uuid default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  -- A player naming themselves reads as themselves: nobody named.
  reader uuid := case when as_player = me then null else as_player end;
  my_role text;
begin
  select m.base_role into my_role from public.members m where m.campaign_id = campaign and m.user_id = me;
  -- Refused (⚑ 6): someone outside the campaign; anyone but its GM naming a player; the GM naming someone not in it.
  if my_role is null
    or (reader is not null and (
      my_role <> 'gm'
      or not exists (select 1 from public.members m where m.campaign_id = campaign and m.user_id = reader)
    )) then
    return jsonb_build_object('refused', true);
  end if;
  -- One statement: the tick and every part are read from the same snapshot.
  return jsonb_build_object(
    'role', my_role,
    'as_player', reader,
    'tick', coalesce((select t.tick from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'parts', case when reader is not null then '{}'::jsonb else jsonb_build_object(
      'sheets', private.player_tab_part_sheets(campaign),
      'alignments', private.player_tab_part_alignments(campaign),
      'field_definitions', private.player_tab_part_field_definitions(campaign),
      'companies', private.player_tab_part_companies(campaign),
      'sheet_changes', private.player_tab_part_sheet_changes(campaign),
      'treasure_switches', private.player_tab_part_treasure_switches(campaign)
    ) end
  );
end;
$$;

revoke execute on function public.player_tab_for_players(uuid, uuid) from public, anon;
grant execute on function public.player_tab_for_players(uuid, uuid) to authenticated, service_role;
