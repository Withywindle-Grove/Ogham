// Move on in a town, with the row it answers (#2245; answeredRows.ts): the character's new row. Every name is invented
// (hard rule 2).
import { moveInTown } from '../../modules/expedition/townWhere.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

/** Wren in Moth Market, where the last expedition ended; players can name its yard. */
function inMothMarket(w: RowWorld) {
  const t = w.fake.tables;
  const at = '2026-12-28T12:00:00Z';
  t.places.push({ id: 'place-market', campaign_id: w.campaignId, name: 'Moth Market', pack_id: null, pack_entry_id: null, players_name: '', safety: 'safe', settlement: null, town: { yard: { name: 'The Tar Yard', kind: 'other', shown: true, open: true } }, key_shown: false, common_shut: false, undone: false, version: 1, created_at: at });
  t.expeditions.push({ id: 'expedition-1', campaign_id: w.campaignId, session_id: null, mode: 'wading', started_at: 0, ended_at: 600, who_went: [w.wrenId], summary: null, started_by: w.gm.id, undone: false, version: 1, created_at: at });
  t.group_places.push({ id: 'visit-1', campaign_id: w.campaignId, expedition_id: 'expedition-1', group_number: 1, place_id: 'place-market', shown: false, moved_on: false, undone: false, created_at: at });
  return { campaignId: w.campaignId, who: [{ id: w.wrenId, campaignId: w.campaignId, ownerUserId: w.player.id }], to: 'yard' };
}

export const TOWN_WHERE_ROW_CASES: RowCase[] = [
  rowCase('a player moves their character in a town', moveInTown, 'player', inMothMarket, { table: 'character_settlements' }),
  rowCase('the GM moves a character in a town', moveInTown, 'gm', inMothMarket, { table: 'character_settlements' }),
];
