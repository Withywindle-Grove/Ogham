-- #1668 (docs/specs/scene-build.md, SB3, "A trap's reveal follows the new eye"; hard rule 5): players learn a trap's
-- answer (Sprung / Not sprung, a check result keyed `trap:<visit>:hazard-<n>`, #951) only when the GM has shown the row
-- of the book's text that describes that trap (public.place_row_shows, #1657) to their own group. Data and logic only.
--
-- A pack ties a hazard to its row with the optional field `row` (07 §2, "A hazard's `row`"). The database copies that
-- `row` when the answer is recorded, so a later pack update that moves the hazards, or two hazards with one name, change
-- nothing. The four rules of #1193 stay: a show on any visit to the place counts; hiding the row later changes nothing;
-- Undo of the show hides the answer again; a trap with nothing to show players stays the GM's. A pack's `public` mark
-- makes no show, so it tells nothing.
--
-- What it changes, plainly.
--   1. public.trap_answer_rows (new): the row each trap's answer is about, copied by the database, the GM's alone to
--      read. Not a column of check_results: a revealed answer and its log line are read whole, and players never get a
--      row's id (#1657). Not logged, no Undo: it goes with its answer.
--   2. private.keep_trap_row (new, a trigger on check_results): copies the row when the answer is recorded.
--   3. private.trap_row_shown (new): whether a row was shown to the reader's group. #1796 asks it for its own lines.
--   4. private.trap_revealed: an answer with a row follows the shows of that row alone. An answer without one (every
--      answer recorded before this, and a hazard with no `row`) follows #1193's rule on the old shows, to the whole
--      campaign, by a piece that stands.
-- The rules that ask private.trap_revealed (the policy of check_results, private.event_readable, private.event_revealed,
-- the notes') are not touched. It only adds: no stored row changes, nothing is dropped, renamed or deleted.
--
-- builds on: private.trap_revealed from 20261222131000_fix_1193_trap_answer_hidden.sql

-- 1. The row an answer is about ------------------------------------------------------------------------------------------

create table public.trap_answer_rows (
  check_result_id uuid primary key references public.check_results (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The row's id in the pack's book text, as public.place_row_shows keeps it.
  row_id text not null check (row_id ~ '^[a-z0-9-]+$'),
  created_at timestamptz not null default now()
);
create index trap_answer_rows_campaign on public.trap_answer_rows (campaign_id);

alter table public.trap_answer_rows enable row level security;
revoke all on public.trap_answer_rows from anon, authenticated;
grant select on public.trap_answer_rows to authenticated;
grant select, insert, update, delete on public.trap_answer_rows to service_role;
create policy "trap answer rows: the GM reads" on public.trap_answer_rows
  for select to authenticated using (private.is_gm(campaign_id));

create trigger refuse_when_retired before insert or update or delete on public.trap_answer_rows
  for each row execute function private.refuse_when_retired();
create constraint trigger tick_campaign after insert or update or delete on public.trap_answer_rows
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- 2. Copied when the answer is recorded ----------------------------------------------------------------------------------

-- The hazard is the one the key counts, as src/modules/expedition/hazards.ts lists them: an entry named by its name, its
-- trigger or its effect, one with none of them left out. Its name must be the answer's too (as the trap card says it,
-- with the place's map key), so a device that still holds an older version of the pack ties no answer to another trap's
-- row. No row, or one that can't be a row's id: nothing is kept. It never stops an answer.
create function private.keep_trap_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  kept text;
begin
  select case when jsonb_typeof(h.hazard -> 'row') = 'string' then private.stock_trim(h.hazard ->> 'row') end into kept
  from public.group_places v
  join public.places p on p.id = v.place_id and p.campaign_id = new.campaign_id
  cross join lateral private.location_now(p.pack_id, p.pack_entry_id) e
  cross join lateral (
    select l.hazard, l.named, row_number() over (order by l.ord) - 1 as n
    from (
      select x.value as hazard, x.ord, coalesce(
        nullif(case when jsonb_typeof(x.value -> 'name') = 'string' then private.stock_trim(x.value ->> 'name') end, ''),
        nullif(case when jsonb_typeof(x.value -> 'trigger') = 'string' then private.stock_trim(x.value ->> 'trigger') end, ''),
        nullif(case when jsonb_typeof(x.value -> 'effect') = 'string' then private.stock_trim(x.value ->> 'effect') end, '')) as named
      from jsonb_array_elements(case when jsonb_typeof(e.data -> 'hazards') = 'array' then e.data -> 'hazards' else '[]'::jsonb end) with ordinality x(value, ord)
      where jsonb_typeof(x.value) = 'object'
    ) l
    where l.named is not null
  ) h
  where v.campaign_id = new.campaign_id and v.id::text = split_part(new.check_key, ':', 2)
    and 'hazard-' || h.n = split_part(new.check_key, ':', 3)
    and private.stock_trim(new.name) = h.named || coalesce(' in ' || nullif(private.stock_trim(p.pack_key), ''), '');
  if kept ~ '^[a-z0-9-]+$' then
    insert into public.trap_answer_rows (check_result_id, campaign_id, row_id) values (new.id, new.campaign_id, kept);
  end if;
  return null;
end;
$$;
revoke execute on function private.keep_trap_row() from public, anon, authenticated;
create trigger keep_trap_row after insert on public.check_results
  for each row when (new.check_key like 'trap:%') execute function private.keep_trap_row();

-- 3. Whether a row was shown to the reader ---------------------------------------------------------------------------------

-- A member: to a group they are in now, whose record it is. `shown` false is a hide, which changes nothing; `undone` is
-- an Undo, and `replaced` an earlier group's of that number: neither counts. The GM, or nobody signed in (the sandbox
-- copy, which asks whether any player reads a line): to any group.
create function private.trap_row_shown(campaign uuid, place uuid, book_row text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.place_row_shows s
    where s.campaign_id = campaign and s.place_id = place and s.row_id = book_row and not s.undone and not s.replaced
      and ((select auth.uid()) is null or private.is_gm(campaign) or private.in_my_group(campaign, s.group_number))
  );
$$;
revoke execute on function private.trap_row_shown(uuid, uuid, text) from public, anon;
grant execute on function private.trap_row_shown(uuid, uuid, text) to authenticated, service_role;

-- 4. Whether a trap is revealed to the reader --------------------------------------------------------------------------------

-- The key's visit gives the place, and the key and the name the answers. Were two answers ever to share both, each must
-- be revealed: what is asked can't tell them apart. A key that names no visit or no answer of this campaign finds
-- nothing: the GM's. For an answer with no row, #1193's rule: a hazard piece of that place whose name, with the place's
-- map key as the trap card adds it, is the answer's name, and that still stands.
create or replace function private.trap_revealed(campaign uuid, key text, trap_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(bool_and(
    case when k.row_id is not null then private.trap_row_shown(campaign, pl.id, k.row_id)
    else exists (
      select 1
      from public.place_pieces p
      join public.piece_shows s on s.piece_id = p.id and s.campaign_id = campaign and not s.undone
      where p.place_id = pl.id and p.campaign_id = campaign and p.kind = 'hazard' and not p.undone
        and private.stock_trim(p.gm_value) <> ''
        and private.stock_trim(trap_name) = private.stock_trim(p.gm_value) || coalesce(' in ' || nullif(private.stock_trim(pl.pack_key), ''), '')
    ) end), false)
  from public.group_places v
  join public.places pl on pl.id = v.place_id and pl.campaign_id = campaign
  join public.check_results r on r.campaign_id = campaign and r.check_key = key and r.name = trap_name
  left join public.trap_answer_rows k on k.check_result_id = r.id
  where v.campaign_id = campaign and v.id::text = split_part(key, ':', 2);
$$;
