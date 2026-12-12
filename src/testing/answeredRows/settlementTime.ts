// A character's time in a settlement (STL9, #1146; answeredRows.ts): settlement.act answers the time row it made, or the
// request a second visit became; settlement.answerVisit answers the request. Every name is invented (hard rule 2).
import type { CharacterRef } from '../../modules/characters/commands.ts';
import { toRequest } from '../../modules/requests/requests.ts';
import { answerSecondVisit, spendTime } from '../../modules/expedition/settlementTime.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

const AT = '2026-12-12T18:00:00Z';
const DUSK = { start: 0, seconds: 14_400, partId: 'dusk', partName: 'dusk' };
const REED_MARKET = { key: 'reed-market', name: 'the Reed Market' };

/** Wren, just arrived in Mossford with the clock at 0 (no expedition under way, Asynchronous off). */
export function settled(w: RowWorld): CharacterRef {
  w.fake.tables.character_settlements.push({
    id: 'settled-wren', campaign_id: w.campaignId, actor_id: w.wrenId, place_id: 'place-mossford', spot: null, arrived_seconds: 0, expedition_id: null,
    left_by: null, undone: false, version: 1, created_by: w.gm.id, created_at: AT, updated_at: AT,
  });
  return { id: w.wrenId, campaignId: w.campaignId, ownerType: 'user', ownerUserId: w.player.id, approval: 'approved', archived: false };
}

/** Wren's visit to the Reed Market at dusk, already made. */
function visited(w: RowWorld): void {
  w.fake.tables.character_time.push({
    id: 'time-first', campaign_id: w.campaignId, actor_id: w.wrenId, stay_id: 'settled-wren', place_id: 'place-mossford', kind: 'visit', block_start: 0, block_seconds: 14_400,
    part_id: 'dusk', part_name: 'dusk', spot: 'reed-market', spot_name: 'the Reed Market', words: null, request_id: null, undone: false, version: 1, created_by: w.player.id, created_at: AT, updated_at: AT,
  });
}

/** Wren's second visit at dusk, waiting for the GM. */
function asked(w: RowWorld) {
  const row = {
    id: 'request-visit', campaign_id: w.campaignId, expedition_id: null, group_number: null, requester_id: w.player.id, actor_id: w.wrenId, kind: 'askGm', direction: 'playerAsks',
    text: 'Second visit at dusk: the Eel and Lantern', cost_text: '', entry: null, status: 'waiting', answer_kind: 'yesNo', answer: null, answered_at: null, reply: null,
    prompt: { settlementVisit: { stayId: 'settled-wren', placeId: 'place-mossford', spot: 'eel-and-lantern', spotName: 'the Eel and Lantern', partId: 'dusk', partName: 'dusk', blockStart: 0, blockSeconds: 14_400 } },
    undone: false, version: 1, created_by: w.player.id, created_at: AT,
  };
  w.fake.tables.requests.push(row);
  return toRequest(row);
}

export const SETTLEMENT_TIME_ROW_CASES: RowCase[] = [
  rowCase("a player spends Wren's dusk at the Reed Market", spendTime, 'player', (w) => ({ character: settled(w), kind: 'visit' as const, block: DUSK, spot: REED_MARKET }), { table: 'character_time' }),
  rowCase("the GM spends Wren's dusk on a custom action", spendTime, 'gm', (w) => ({ character: settled(w), kind: 'custom' as const, block: DUSK, words: 'Mends the eel nets' }), { table: 'character_time' }),
  rowCase("a player's second visit at dusk goes to the GM", spendTime, 'player', (w) => {
    const character = settled(w);
    visited(w);
    return { character, kind: 'visit' as const, block: DUSK, spot: { key: 'eel-and-lantern', name: 'the Eel and Lantern' } };
  }, { table: 'requests' }),
  rowCase('the GM says Yes to a second visit', answerSecondVisit, 'gm', (w) => {
    settled(w);
    visited(w);
    return { request: asked(w), yes: true };
  }, { table: 'requests' }),
];
