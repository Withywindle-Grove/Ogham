// The sandbox copy's SQL (issue #771; the tool is scripts/sandbox-copy.mjs, how it works is in sandbox-copy-lib.mjs):
// the read before the copy, and the one DO block that makes it (the table rules are in sandbox-copy-tables.mjs).

import { COPY_TABLES, HAND_TABLES, OVERRIDES, SCOPES, SKIP_TABLES } from './sandbox-copy-tables.mjs';

export { COPY_TABLES, HAND_TABLES, OVERRIDES, SCOPES, SKIP_TABLES };

/** The first word of the error a dry run ends with, then the counts as JSON. */
export const DRY_RUN_MARK = 'SANDBOX-DRY-RUN';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s'"\\;@]+@[^\s'"\\;@]+$/;

/** Whether a text is a uuid; whether it reads as an email with nothing in it that could end a quoted SQL text. */
export const isUuid = (value) => typeof value === 'string' && UUID.test(value);
export const isEmail = (value) => typeof value === 'string' && EMAIL.test(value);

const sqlArray = (names) => `array[${names.map((name) => `'${name}'`).join(', ')}]::text[]`;
const sqlUuid = (value) => {
  if (!isUuid(value)) throw new Error(`Not an id: ${String(value)}`);
  return `'${value.toLowerCase()}'::uuid`;
};

/** The one read made before the copy: the source, its GM, the sandbox player, its pictures and its homebrew pack. */
export function lookSql(source, player) {
  if (!isUuid(player) && !isEmail(player)) throw new Error('Not an email or a user id.');
  const who = isUuid(player) ? `u.id = ${sqlUuid(player)}` : `lower(u.email) = lower('${player.replaceAll("'", "''")}')`;
  return `select
  (select jsonb_build_object('id', c.id, 'name', c.name) from public.campaigns c where c.id = ${sqlUuid(source)}) as campaign,
  (select m.user_id from public.members m where m.campaign_id = ${sqlUuid(source)} and m.base_role = 'gm') as gm,
  (select u.id from auth.users u join public.profiles p on p.id = u.id where ${who} limit 1) as player,
  coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'path', a.storage_path) order by a.id) from public.assets a where a.campaign_id = ${sqlUuid(source)}), '[]'::jsonb) as assets,
  (select p.id from public.packs p where p.campaign_id = ${sqlUuid(source)}) as homebrew`;
}

/**
 * The copy, one DO block. `preset` gives the new ids of the campaign (key: the source's id), its pictures and its
 * homebrew pack. With `dryRun` it ends by raising DRY_RUN_MARK and the counts, so nothing it wrote is kept.
 */
export function copySql({ source, player, preset, dryRun = false }) {
  const src = sqlUuid(source);
  const target = preset[source.toLowerCase()];
  for (const [from, to] of Object.entries(preset)) {
    sqlUuid(from);
    sqlUuid(to);
  }
  const presetJson = JSON.stringify(preset);
  const uuidRe = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
  const scopes = JSON.stringify(SCOPES).replaceAll("'", "''");
  const overrides = JSON.stringify(OVERRIDES).replaceAll("'", "''");
  return `do $copy$
declare
  src uuid := ${src};
  dst uuid := ${sqlUuid(target)};
  player uuid := ${sqlUuid(player)};
  preset jsonb := '${presetJson}';
  copy_tables text[] := ${sqlArray(COPY_TABLES)};
  hand_tables text[] := ${sqlArray(HAND_TABLES)};
  skip_tables text[] := ${sqlArray(SKIP_TABLES)};
  scopes jsonb := '${scopes}';
  overrides jsonb := '${overrides}';
  dry boolean := ${dryRun ? 'true' : 'false'};
  gm uuid;
  t text;
  found text;
  scope text;
  cols text;
  exprs text;
  n bigint;
  counts jsonb := '{}'::jsonb;
  written text[] := '{}';
  switched text[];
begin
  -- Fail rather than wait long behind a player's write (run it when nobody is playing).
  perform set_config('lock_timeout', '10s', true);

  if not exists (select 1 from public.campaigns c where c.id = src) then
    raise exception 'No campaign has the id %.', src;
  end if;
  if exists (select 1 from public.campaigns c where c.id = dst) then
    raise exception 'A campaign already has the new id %.', dst;
  end if;
  select m.user_id into gm from public.members m where m.campaign_id = src and m.base_role = 'gm';
  if gm is null then
    raise exception 'The campaign has no GM.';
  end if;
  if not exists (select 1 from public.profiles p where p.id = player) then
    raise exception 'The sandbox player has no profile.';
  end if;
  if player = gm then
    raise exception 'The sandbox player can''t be the campaign''s GM.';
  end if;

  -- Every table that holds a campaign's rows, or links to a table the copy copies, must be named, copied or left
  -- out: a table added later stops the copy instead of being left behind without a word.
  select string_agg(c.relname, ', ' order by c.relname) into found
  from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
  where ns.nspname = 'public' and c.relkind in ('r', 'p')
    and (exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'campaign_id' and not a.attisdropped)
      or exists (select 1 from pg_constraint k join pg_class r on r.oid = k.confrelid join pg_namespace rn on rn.oid = r.relnamespace
                 where k.conrelid = c.oid and k.contype = 'f' and rn.nspname = 'public' and r.relname = any (copy_tables || hand_tables)))
    and not c.relname = any (copy_tables || hand_tables || skip_tables);
  if found is not null then
    raise exception 'These tables hold a campaign''s rows and the copy doesn''t know them: %. Add each to the copy or to the tables left out (scripts/sandbox-copy-tables.mjs).', found;
  end if;

  -- The tables written, as the database has them.
  select array_agg(x.name order by x.ord) into written
  from unnest(copy_tables || hand_tables) with ordinality x(name, ord)
  where to_regclass('public.' || quote_ident(x.name)) is not null;

  -- A trigger someone switched off on purpose would be switched on at the end: stop instead.
  select string_agg(distinct c.relname || '.' || tg.tgname, ', ') into found
  from pg_trigger tg join pg_class c on c.oid = tg.tgrelid join pg_namespace ns on ns.oid = c.relnamespace
  where ns.nspname = 'public' and not tg.tgisinternal and tg.tgenabled <> 'O' and c.relname = any (written);
  if found is not null then
    raise exception 'These triggers are already off; the copy would switch them on: %.', found;
  end if;

  -- The owner's ruling (Q1 = A): the copied tables' own triggers are off while the copy is written, in this one
  -- statement, and on again before it ends. Locks are taken in the list's order.
  foreach t in array written loop
    execute format('alter table public.%I disable trigger user', t);
  end loop;

  -- The map: old id to new id; a new id of null means "not copied".
  create temp table sandbox_map (old uuid primary key, new uuid) on commit drop;
  insert into pg_temp.sandbox_map (old, new) select e.key::uuid, e.value::uuid from jsonb_each_text(preset) e;
  -- Every player of the source (and anyone else owning a character there) becomes the sandbox player; the GM stays.
  insert into pg_temp.sandbox_map (old, new)
  select distinct u.id, player from (
    select m.user_id as id from public.members m where m.campaign_id = src and m.base_role <> 'gm'
    union select a.owner_user_id from public.actors a where a.campaign_id = src and a.owner_user_id is not null
  ) u where u.id <> gm
  on conflict (old) do nothing;

  -- The pictures and the homebrew pack get the ids the script chose (it copies their files): any it didn't see stops
  -- the copy.
  if exists (select 1 from public.assets a where a.campaign_id = src and not exists (select 1 from pg_temp.sandbox_map m where m.old = a.id))
    or exists (select 1 from public.packs p where p.campaign_id = src and not exists (select 1 from pg_temp.sandbox_map m where m.old = p.id)) then
    raise exception 'The campaign''s pictures or homebrew changed while the copy started. Run it again.';
  end if;

  create function pg_temp.sandbox_id(v uuid) returns uuid language sql stable as $f$
    select (coalesce((select array[m.new] from pg_temp.sandbox_map m where m.old = v), array[v]))[1]
  $f$;
  create function pg_temp.sandbox_ids(v uuid[]) returns uuid[] language sql stable as $f$
    select case when v is null then null else coalesce(array(
      select x.id from (select pg_temp.sandbox_id(e) as id, min(o) as o from unnest(v) with ordinality u(e, o) group by 1) x
      where x.id is not null order by x.o), '{}') end
  $f$;
  create function pg_temp.sandbox_text(v text) returns text language plpgsql stable as $f$
  declare
    r record;
    done text := v;
  begin
    if v is null or v !~ '${uuidRe}' then
      return v;
    end if;
    for r in
      select distinct m.old, m.new from regexp_matches(v, '${uuidRe}', 'g') g(x)
      join pg_temp.sandbox_map m on m.old = lower(g.x[1])::uuid
      where m.new is not null and m.new <> m.old
    loop
      done := regexp_replace(done, r.old::text, r.new::text, 'gi');
    end loop;
    return done;
  end;
  $f$;

  -- New ids for every copied row that has its own; the campaign's rows that stay behind map to nothing.
  foreach t in array written loop
    if t = 'members' then
      continue;
    end if;
    scope := coalesce(scopes ->> t, 's.campaign_id = $1');
    if exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = t
               and c.column_name = 'id' and c.udt_name = 'uuid' and c.column_default is not null) then
      execute format('insert into pg_temp.sandbox_map (old, new) select s.id, gen_random_uuid() from public.%I s where %s on conflict (old) do nothing', t, scope) using src;
    end if;
  end loop;
  -- Then, once every copied row has its id (a secret row's id is its parent's), the rest map to nothing.
  foreach t in array written loop
    if exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = t and c.column_name = 'id' and c.udt_name = 'uuid')
      and exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = t and c.column_name = 'campaign_id') then
      execute format('insert into pg_temp.sandbox_map (old, new) select s.id, null from public.%I s where s.campaign_id = $1 on conflict (old) do nothing', t) using src;
    end if;
  end loop;
  foreach t in array skip_tables loop
    if to_regclass('public.' || quote_ident(t)) is not null
      and exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = t and c.column_name = 'id' and c.udt_name = 'uuid')
      and exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = t and c.column_name = 'campaign_id') then
      execute format('insert into pg_temp.sandbox_map (old, new) select s.id, null from public.%I s where s.campaign_id = $1 on conflict (old) do nothing', t) using src;
    end if;
  end loop;

  -- The copy, table by table: every column read from the database, each id through the map.
  foreach t in array written loop
    if t = 'members' then
      continue;
    end if;
    scope := coalesce(scopes ->> t, 's.campaign_id = $1');
    select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position),
      string_agg(coalesce(overrides ->> (t || '.' || c.column_name), case c.udt_name
        when 'uuid' then format('pg_temp.sandbox_id(s.%I)', c.column_name)
        when '_uuid' then format('pg_temp.sandbox_ids(s.%I)', c.column_name)
        when 'jsonb' then format('pg_temp.sandbox_text(s.%I::text)::jsonb', c.column_name)
        when 'json' then format('pg_temp.sandbox_text(s.%I::text)::json', c.column_name)
        when 'text' then format('pg_temp.sandbox_text(s.%I)', c.column_name)
        when 'varchar' then format('pg_temp.sandbox_text(s.%I)', c.column_name)
        else format('s.%I', c.column_name) end), ', ' order by c.ordinal_position)
    into cols, exprs
    from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = t and c.is_generated = 'NEVER'
      and coalesce(c.identity_generation, '') <> 'ALWAYS';
    execute format('insert into public.%I (%s) select %s from public.%I s where %s', t, cols, exprs, t, scope) using src, player;
    get diagnostics n = row_count;
    counts := counts || jsonb_build_object(t, n);
  end loop;

  -- The sigil points at a picture, and a picture at its campaign: the campaign was written first, without it.
  update public.campaigns c set sigil_asset_id = pg_temp.sandbox_id(s.sigil_asset_id)
  from public.campaigns s where s.id = src and c.id = dst;

  -- The members: the GM, and the sandbox player, playing the character a player of the source played (theirs first).
  insert into public.members (campaign_id, user_id, base_role, active_actor_id, created_by)
  select dst, m.user_id, 'gm', pg_temp.sandbox_id(m.active_actor_id), m.created_by
  from public.members m where m.campaign_id = src and m.base_role = 'gm';
  insert into public.members (campaign_id, user_id, base_role, active_actor_id, created_by)
  values (dst, player, 'player', pg_temp.sandbox_id((
    select m.active_actor_id from public.members m
    where m.campaign_id = src and m.base_role = 'player' and m.active_actor_id is not null
    order by (m.user_id = player) desc, m.joined_at, m.user_id limit 1)), gm);
  counts := counts || jsonb_build_object('members', 2);

  -- Nothing in the copy may still hold the id of a source row that was copied: one would point back into the source.
  foreach t in array written loop
    scope := case when t = 'members' then 's.campaign_id = $1' else coalesce(scopes ->> t, 's.campaign_id = $1') end;
    execute format('select string_agg(distinct g.x[1], '', '') from public.%I s, regexp_matches(to_jsonb(s)::text, %L, ''g'') g(x)'
      || ' join pg_temp.sandbox_map m on m.old = lower(g.x[1])::uuid where m.new is not null and m.new <> m.old and %s', t, '${uuidRe}', scope)
      into found using dst;
    if found is not null then
      raise exception 'The copy of % still points at the source (%): the copy was taken back.', t, found;
    end if;
  end loop;

  -- The copy's one log line (hard rule 4): "started the campaign <name> (sandbox)", saying which campaign it copies.
  insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, before, after, audience)
  select dst, 'campaign.create', coalesce((select l.level from public.logged_commands l where l.name = 'campaign.create'), 'simple'),
    gm, 'campaigns', dst, null,
    (to_jsonb(c) - 'version') || jsonb_build_object('copied_from', jsonb_build_object('id', s.id, 'name', s.name)), 'all'
  from public.campaigns c, public.campaigns s where c.id = dst and s.id = src;

  -- Deferred foreign keys are checked now: a table with checks still waiting can't have its triggers switched.
  set constraints all immediate;
  foreach t in array written loop
    execute format('alter table public.%I enable trigger user', t);
  end loop;
  select array_agg(distinct c.relname) into switched
  from pg_trigger tg join pg_class c on c.oid = tg.tgrelid join pg_namespace ns on ns.oid = c.relnamespace
  where ns.nspname = 'public' and not tg.tgisinternal and tg.tgenabled <> 'O' and c.relname = any (written);
  if switched is not null then
    raise exception 'Triggers still off after the copy: %.', switched;
  end if;

  drop function pg_temp.sandbox_text(text);
  drop function pg_temp.sandbox_ids(uuid[]);
  drop function pg_temp.sandbox_id(uuid);

  if dry then
    raise exception '${DRY_RUN_MARK} %', counts;
  end if;
end;
$copy$;
`;
}

