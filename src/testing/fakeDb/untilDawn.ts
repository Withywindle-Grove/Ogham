// The stand-in's copy of the trigger `until_dawn` on public.character_statuses and public.status_secrets (#2462): a status
// whose unit is `dawn` ends at the next dawn from now, whatever seconds came with it. Held to the database by
// src/testing/scenarios/endsOrStays.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.next_dawn from 20270102002070_town_2421_weather.sql
// mirrors: private.status_until_dawn from 20270102001000_scene_2462_ends_or_stays.sql
import { readBetweenAdventures } from '../../modules/expedition/betweenAdventures.ts';
import { dawnAndDusk, nextDawn } from '../../modules/expedition/dawnAndDusk.ts';
import { campaignUnits } from '../../modules/expedition/play.ts';

type Row = Record<string, unknown>;

/** Writes the end on a row about to be kept; any other status is left as it is. */
export function endAtDawn(tables: Record<'campaigns' | 'campaign_clocks' | 'campaign_packs' | 'library_entries', Row[]>, row: Row): void {
  if (row.unit !== 'dawn' || row.ends_at == null || row.total_seconds == null) return;
  const began = Number(row.ends_at) - Number(row.total_seconds);
  const settings = (tables.campaigns.find((c) => c.id === row.campaign_id)?.settings ?? null) as Row | null;
  const packs = tables.campaign_packs.filter((cp) => cp.campaign_id === row.campaign_id).map((cp) => cp.pack_id);
  const rulesSets = tables.library_entries.filter((e) => e.kind === 'rulesSet' && packs.includes(e.pack_id)).map((e) => e.data as Row);
  const units = campaignUnits(settings, rulesSets);
  const hours = dawnAndDusk(settings, readBetweenAdventures(rulesSets).time, units);
  row.ends_at = nextDawn(Number(tables.campaign_clocks.find((c) => c.campaign_id === row.campaign_id)?.seconds ?? 0), hours, units);
  row.total_seconds = Number(row.ends_at) - began;
}
