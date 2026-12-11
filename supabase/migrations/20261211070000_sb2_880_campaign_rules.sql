-- Speed batch SB-2 (#880; spec docs/specs/speed-batch.md, SB-2; hard rule 5): the setting rules in one read. A player's
-- device asked for the campaign's setting rules in a chain of five round trips: the packs (with the GM's exceptions)
-- and the seen stamp; then public.campaign_library a page at a time; then the hidden parts (library_entry_secrets);
-- then public.campaign_calendars. This adds one read function that sends what that chain sent, in one answer.
--   * public.campaign_rules(campaign, held): one JSON object, one key per read of the chain, each that read exactly as
--     the device made it (src/modules/library/campaignPacks.ts), under the reader's own rights (security invoker):
--     every table's read rules decide what the reader gets, as they did for each read on its own, so nothing reaches
--     a reader that the chain did not send them. The three functions of the chain (campaign_exceptions,
--     campaign_library, campaign_calendars) are called as they are (one copy of their rules).
--       links       the campaign's packs as linked, each with its pack's name, kind, meta and stamps (or null where
--                   the reader may not read the pack), as the device's read of campaign_packs embedded them;
--       exceptions  public.campaign_exceptions(campaign);
--       seen_rev    the campaign's seen stamp (campaign_rules_revs), 0 without a row;
--       sent        the packs whose entries this answer carries: every linked pack but those the device holds under
--                   the same content stamp and seen stamp (`held`: [{pack, content_rev, seen_rev}], or none);
--       entries     public.campaign_library(campaign, sent), every page of it, by row id;
--       secrets     the hidden parts (id, data) of those entries this reader may read (library_entry_secrets' own
--                   read rule: the pack's owner and the GM of a campaign using it; nothing for anyone else);
--       calendars   public.campaign_calendars(campaign).
--   * Stable: every part is read from one snapshot, so the stamps and the entries can never be of two moments.
--   * Its database time is SB-3's (#881): nothing is tuned here.
-- Adds one function. No table, column, policy or grant on a table changes; drops, renames and deletes nothing, and
-- writes no stored row. The functions it calls are unchanged and stay (other screens read them).

create function public.campaign_rules(campaign uuid, held jsonb default '[]'::jsonb) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  links jsonb;
  seen bigint;
  sent uuid[];
  entries jsonb := '[]'::jsonb;
  ids uuid[] := '{}';
  page jsonb;
  page_ids uuid[];
  last_id uuid := null;
begin
  -- The packs, as the device's read of campaign_packs with its pack embedded (a pack the reader may not read: null).
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', cp.id, 'campaign_id', cp.campaign_id, 'pack_id', cp.pack_id, 'option_choices', cp.option_choices,
      'priority', cp.priority,
      'packs', case when p.id is null then null else jsonb_build_object(
        'name', p.name, 'version', p.version, 'kind', p.kind, 'campaign_id', p.campaign_id, 'extra_meta', p.extra_meta,
        'content_rev', p.content_rev, 'format_version', p.format_version) end
    ) order by cp.id), '[]'::jsonb)
  into links
  from public.campaign_packs cp
  left join public.packs p on p.id = cp.pack_id
  where cp.campaign_id = campaign;

  select r.seen_rev into seen from public.campaign_rules_revs r where r.campaign_id = campaign;
  seen := coalesce(seen, 0);

  -- Every linked pack but those the device holds under the same stamps (compared as JSON values: a malformed `held`
  -- matches nothing, so the pack is sent).
  select coalesce(array_agg(l.value ->> 'pack_id' order by l.value ->> 'pack_id'), '{}')::uuid[]
  into sent
  from jsonb_array_elements(links) l
  where not exists (
    select 1
    from jsonb_array_elements(case when jsonb_typeof(held) = 'array' then held else '[]'::jsonb end) h
    where h.value -> 'pack' = l.value -> 'pack_id'
      and h.value -> 'content_rev' = coalesce(l.value -> 'packs' -> 'content_rev', '0'::jsonb)
      and h.value -> 'seen_rev' = to_jsonb(seen)
  );

  -- Their entries: public.campaign_library a page at a time (it sends at most 1,000 rows a call), by row id.
  if cardinality(sent) > 0 then
    loop
      select coalesce(jsonb_agg(to_jsonb(l) order by l.id), '[]'::jsonb), coalesce(array_agg(l.id order by l.id), '{}')
      into page, page_ids
      from public.campaign_library(campaign, sent, last_id, 1000) l;
      entries := entries || page;
      ids := ids || page_ids;
      exit when cardinality(page_ids) < 1000;
      last_id := page_ids[cardinality(page_ids)];
    end loop;
  end if;

  return jsonb_build_object(
    'links', links,
    'exceptions', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]'::jsonb) from public.campaign_exceptions(campaign) x),
    'seen_rev', seen,
    'sent', to_jsonb(sent),
    'entries', entries,
    'secrets', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'data', s.data) order by s.id), '[]'::jsonb)
      from public.library_entry_secrets s
      where s.pack_id = any (sent) and s.id = any (ids)),
    'calendars', (select coalesce(jsonb_agg(to_jsonb(c) order by c.id), '[]'::jsonb) from public.campaign_calendars(campaign) c)
  );
end;
$$;
revoke execute on function public.campaign_rules(uuid, jsonb) from public, anon;
grant execute on function public.campaign_rules(uuid, jsonb) to authenticated, service_role;
