-- Keep lit goes (ticket #1132; Francis, decision card 11 Dec 2026 19:20 UTC, "Remove Keep lit for everyone"):
-- no light relights itself. When a light burns out with the clock it stays out, whatever its stored Keep lit value;
-- someone taps Light. A used-up light (a rushlight) still loses the one that burnt; a holder (a lamp) still needs a
-- refill. Nothing else in the burn changes.
-- Replaces private.burn_lights; its newest copy is in 20261030200000_m5_light_refill_sticks.sql (the only other is in
-- 20261030161000_m5_light.sql). The body is that copy with only the relight branch
-- (`if light.keep_lit and light.full_seconds is not null then ... end if;`) taken out; the loop and the `if relit`
-- arm stay as they were (never taken now).
-- Drops nothing; renames nothing; no rows are removed or changed. character_lights.keep_lit, its stored values,
-- public.keep_light_lit and the light.keepLit row in public.logged_commands all stay (hard rule 4: old log lines
-- still read).

create or replace function private.burn_lights(campaign uuid, from_at bigint, to_at bigint) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  light public.character_lights;
  ends bigint;
  next_line uuid;
  relit boolean;
  rounds integer;
begin
  if from_at is null or to_at is null or to_at <= from_at then
    return;
  end if;
  perform set_config('grimoire.event_type', 'light.burnOut', true);
  for light in
    select * from public.character_lights l
    where l.campaign_id = campaign and l.lit_at is not null and l.burn_seconds is not null
      and l.lit_at + l.burn_seconds <= to_at
    order by l.lit_at + l.burn_seconds, l.actor_id
    for update
  loop
    ends := light.lit_at + light.burn_seconds;
    rounds := 0;
    loop
      rounds := rounds + 1;
      relit := false;
      if light.consumed and light.line_id is not null then
        perform private.use_one(light.line_id);
      end if;
      exit when not relit or ends + light.full_seconds > to_at or rounds >= 1000;
      ends := ends + light.full_seconds;
    end loop;
    if relit then
      update public.character_lights l
      set lit_at = ends, burn_seconds = l.full_seconds, line_id = light.line_id, left_seconds = null, out_at = null
      where l.id = light.id;
    else
      update public.character_lights l set lit_at = null, left_seconds = null, out_at = ends where l.id = light.id;
      if not light.consumed and light.fuel_item is not null and light.line_id is not null then
        update public.inventory_lines l set needs_fuel = true where l.id = light.line_id and not l.needs_fuel;
      end if;
    end if;
  end loop;
  perform set_config('grimoire.event_type', '', true);
end;
$$;
