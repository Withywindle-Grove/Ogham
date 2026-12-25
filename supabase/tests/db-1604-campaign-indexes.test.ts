// #1604: the reads by campaign, and the log's reads by type and by target, each have an index. Without one the database
// reads the whole table, or all of the campaign's log lines, and no other test fails: the read only gets slower.
// Reads the database's own catalogue. TEST project or a local database only.
//
// Purpose: each of the four indexes is there, on its columns in their order.
import { expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';

const INDEXES = {
  carrier_loads_campaign_idx: 'carrier_loads USING btree (campaign_id)',
  character_play_campaign_idx: 'character_play USING btree (campaign_id)',
  events_campaign_target_idx: 'events USING btree (campaign_id, target_table, target_id, seq)',
  events_campaign_type_idx: 'events USING btree (campaign_id, type, seq DESC)',
};

it('#1604:each read by campaign, by type and by target has its index', () => {
  const names = Object.keys(INDEXES).map((name) => `'${name}'`).join(', ');
  const rows = JSON.parse(runSql(sqlTarget(), `select indexname as name, indexdef as made from pg_indexes where schemaname = 'public' and indexname in (${names})`)) as { name: string; made: string }[];
  const found = Object.fromEntries(rows.map(({ name, made }) => [name, made.replace(/^.* ON public\./, '')]));
  expect(found).toEqual(INDEXES);
});
