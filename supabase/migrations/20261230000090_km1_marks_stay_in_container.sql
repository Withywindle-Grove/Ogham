-- KM1 (PKT1 of docs/specs/pack-tab.md): a part marked off a stack stays where the stack is. Data and logic only.
--
-- What it changes, plainly: a condition put on part of a stack makes that part a line of its own
-- (public.split_inventory_line), and a split-off line is in no container. So one marked ration left its backpack and lay
-- loose, and did not join the others when its condition ended (public.end_condition looks in the same place). Now the marked
-- part is put in the stack's own container, in the same change as its condition. Nothing else of the function changes.
-- Drops, renames and deletes nothing. Lines marked before this stay where they are.
--
-- builds on: public.mark_condition from 20261230000020_km1_1869_conditions_stored.sql

create or replace function public.mark_condition(
  line uuid, how_many integer, condition_id text default null, custom_name text default null, custom_words text default null,
  seen_version integer default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  repeated record;
  thing public.inventory_lines;
  marked uuid := mark_condition.line;
  offered jsonb;
  adding jsonb;
  now_on jsonb;
  own_name text;
  own_words text;
begin
  select r.done, r.line into repeated from private.request_join_done() r;
  if repeated.done then
    return coalesce(private.made_by_request('inventory_lines'), mark_condition.line);
  end if;
  select l.* into thing from public.inventory_lines l where l.id = mark_condition.line for update;
  if not private.may_mark_thing(thing) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if seen_version is not null and seen_version <> thing.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  if how_many is null or how_many < 1 or how_many > thing.qty then
    raise exception 'How many must be a whole number from 1 to %.', thing.qty;
  end if;
  now_on := thing.conditions;
  if condition_id is not null then
    offered := private.thing_condition(thing.campaign_id, condition_id);
    if offered is null then
      raise exception 'That condition isn''t one for things here.';
    end if;
    adding := offered - 'next';
    if exists (select 1 from jsonb_array_elements(now_on) c where c ->> 'id' = condition_id and not c ? 'custom') then
      -- Marked again: the next one takes its place, once.
      adding := case when offered ->> 'next' <> condition_id then private.thing_condition(thing.campaign_id, offered ->> 'next') - 'next' end;
      if adding is null then
        raise exception 'It has that condition already.';
      end if;
      select coalesce(jsonb_agg(case when c.value ->> 'id' = condition_id and not c.value ? 'custom' then adding else c.value end order by c.at), '[]'::jsonb)
      into now_on
      from jsonb_array_elements(now_on) with ordinality c(value, at)
      where c.value ->> 'id' is distinct from adding ->> 'id' or c.value ? 'custom';
    else
      now_on := now_on || jsonb_build_array(adding);
    end if;
  else
    own_name := private.stock_trim(private.plain_link_text(coalesce(custom_name, '')));
    own_words := private.stock_trim(private.plain_link_text(coalesce(custom_words, '')));
    if char_length(own_name) not between 1 and 60 then
      raise exception 'A condition''s name is 1 to 60 characters.';
    end if;
    if char_length(own_words) > 500 then
      raise exception 'A condition''s words are 500 characters at most.';
    end if;
    now_on := now_on || jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'custom', true, 'name', own_name, 'words', own_words));
  end if;
  if jsonb_array_length(now_on) > 20 then
    raise exception 'A thing has 20 conditions at most.';
  end if;
  if how_many < thing.qty then
    marked := public.split_inventory_line(thing.id, how_many, seen_version);
  end if;
  perform set_config('grimoire.conditions', marked::text, true);
  -- A part split off is in no container: it goes back beside its stack. The whole thing is there already.
  update public.inventory_lines l set conditions = now_on, container_line_id = thing.container_line_id where l.id = marked;
  perform set_config('grimoire.conditions', '', true);
  return marked;
end;
$$;
