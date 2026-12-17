// The foes on a waiting card, each command with the row it answers (MT-2, #578; answeredRows.ts): a pick answers the
// waiting card; an add its first foe (its Undo marks every foe of the add undone); a foe's hit points and its eye the
// foe. Every name is invented (hard rule 2).
import { toWaitingEncounter } from '../../modules/expedition/encounterPlay.ts';
import { addEncounterFoes, pickEncounterKind, setFoeHp, showFoe, toEncounterFoe } from '../../modules/expedition/encounterFoes.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

const AT = '2026-12-16T18:00:00Z';

/** A waiting card a hit queued, its row picked on the bog table. */
const waiting = (w: RowWorld) => {
  w.fake.tables.check_results.push({
    id: 'check-1', campaign_id: w.campaignId, expedition_id: null, check_key: 'wandering', name: 'Wandering things', source: 'mode', outcome: 'hit', at_seconds: 0,
    modifiers: [], note: null, table_id: 'bog-things', roll: '3', row_text: 'Reed drakes', secret: true, revealed: false, revealed_by_hand: false,
    created_by: w.gm.id, undone: false, version: 1, created_at: AT,
  });
  const row = {
    id: 'waiting-1', campaign_id: w.campaignId, expedition_id: null, check_result_id: 'check-1', watch: null, state: 'waiting', started_at: null, dismissed_at: null,
    kind_stat_block: null, kind_pack: null, kind_row: null, created_by: w.gm.id, undone: false, version: 1, created_at: AT,
  };
  w.fake.tables.waiting_encounters.push(row);
  return toWaitingEncounter(row);
};

/** Mudling 1 on the card, 8 of 8, its eye shut. */
const mudling = (w: RowWorld) => {
  const card = waiting(w);
  const row = {
    id: 'foe-1', campaign_id: w.campaignId, encounter_id: card.id, stat_block_id: 'mudling', pack_id: null, kind_name: 'Mudling', number: 1, hp_max: 8, hp: 8,
    shown: false, undone: false, version: 1, created_by: w.gm.id, created_at: AT, updated_at: AT,
  };
  w.fake.tables.encounter_foes.push(row);
  return toEncounterFoe(row);
};

export const MONSTERS_AT_THE_TABLE_ROW_CASES: RowCase[] = [
  rowCase('the GM picks a kind for the row on a waiting card', pickEncounterKind, 'gm', (w) => ({ campaignId: w.campaignId, encounter: waiting(w), statBlockId: 'reed-drake-grown', packId: null, row: 'bog-things#3' }), { table: 'waiting_encounters' }),
  rowCase('the GM adds two Mudlings on a waiting card', addEncounterFoes, 'gm', (w) => ({ campaignId: w.campaignId, encounterId: waiting(w).id, statBlockId: 'mudling', packId: null, kindName: 'Mudling', maxima: [6, null] }), { table: 'encounter_foes' }),
  rowCase("the GM sets a foe's hit points from the Damage pad", setFoeHp, 'gm', (w) => ({ campaignId: w.campaignId, foe: mudling(w), part: 'current' as const, value: 3 }), { table: 'encounter_foes' }),
  rowCase('the GM shows a foe to the players', showFoe, 'gm', (w) => ({ campaignId: w.campaignId, foe: mudling(w), shown: true }), { table: 'encounter_foes' }),
];
