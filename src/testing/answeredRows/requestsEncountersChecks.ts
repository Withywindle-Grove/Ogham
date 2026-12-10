// The commands of requests, encounters and checks, each with the row it answers (FX3-15 expand part 5, #940;
// answeredRows.ts). A request's commands answer the request's row; a check's, its result (or its dismissal); a waiting
// card's, the card; a step of an encounter's run, the step's answer. Only the commands whose toast offers an Undo
// declare a row: the log's Undo names the event itself (as #866 and #937 did). Every name is invented (hard rule 2).
import { setEncounterWatch, startEncounter, toWaitingEncounter } from '../../modules/expedition/encounterPlay.ts';
import { answerDistance, answerInitiative, answerReaction, answerSurprise, dismissCheck } from '../../modules/expedition/encounterSteps.ts';
import { recordCheck, recordCheckAgain, recordCheckNow, revealCheck, setCheckRoll, toCheckResult } from '../../modules/expedition/reminderPlay.ts';
import { answerRequest, askRequests, sendRequest, toRequest } from '../../modules/requests/requests.ts';
import { chooseStay, replyRequest } from '../../modules/requests/townRequests.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

/** An expedition under way, with Wren on it (as start_expedition leaves it). */
const onExpedition = (w: RowWorld, fields: Record<string, unknown> = {}) => {
  const row = {
    id: 'expedition-1', campaign_id: w.campaignId, session_id: null, mode: 'wading', started_at: 0, ended_at: null, created_at: '2026-12-01T18:00:00Z',
    who_went: [w.wrenId], summary: null, safe_paths: false, ended_safe: null, started_by: w.gm.id, undone: false, version: 1, ...fields,
  };
  w.fake.tables.expeditions.push(row);
  return row;
};

/** The party in a town whose one lodging the GM shows, open (as the town's switches leave it). */
const inTown = (w: RowWorld) => {
  const trip = onExpedition(w);
  w.fake.tables.places.push({
    id: 'place-quay', campaign_id: w.campaignId, name: 'Reedholm', settlement: {}, town: { 'lodging:the eel and lamp': { shown: true, open: true } }, undone: false, version: 1,
  });
  w.fake.tables.group_places.push({ id: 'visit-1', campaign_id: w.campaignId, expedition_id: trip.id, group_number: 1, place_id: 'place-quay', shown: true, moved_on: false, undone: false, created_at: '2026-12-01T18:00:00Z' });
};

/** A request of Wren's, as send_request leaves it, then as the fields say (an answer, a reply). */
const request = (w: RowWorld, fields: Record<string, unknown> = {}) => {
  const row = {
    id: `request-${w.fake.tables.requests.length + 1}`, campaign_id: w.campaignId, expedition_id: null, group_number: null, requester_id: w.player.id, actor_id: w.wrenId,
    kind: 'askGm', direction: 'playerAsks', text: 'Wade across the weir', cost_text: '', prompt: {}, entry: null, status: 'waiting', answer_kind: 'yesNo', answer: null,
    answered_at: null, reply: null, undone: false, version: 1, created_by: w.player.id, created_at: '2026-12-01T18:00:00Z', ...fields,
  };
  w.fake.tables.requests.push(row);
  return toRequest(row);
};

/** A hit of an encounter check, as record_check leaves it (secret, not yet shown). */
const hit = (w: RowWorld, fields: Record<string, unknown> = {}) => {
  const row = {
    id: `check-${w.fake.tables.check_results.length + 1}`, campaign_id: w.campaignId, expedition_id: null, check_key: 'wandering', name: 'Wandering things', source: 'mode',
    outcome: 'hit', at_seconds: 0, modifiers: [], note: null, table_id: null, roll: null, row_text: null, secret: true, revealed: false, revealed_by_hand: false,
    created_by: w.gm.id, undone: false, version: 1, created_at: '2026-12-01T18:00:00Z', ...fields,
  };
  w.fake.tables.check_results.push(row);
  return toCheckResult(row);
};

/** The waiting card a hit queued, as queue_encounter leaves it. */
const waiting = (w: RowWorld) => {
  const result = hit(w);
  const row = {
    id: 'waiting-1', campaign_id: w.campaignId, expedition_id: null, check_result_id: result.id, watch: null, state: 'waiting', started_at: null, dismissed_at: null,
    created_by: w.gm.id, undone: false, version: 1, created_at: '2026-12-01T18:00:00Z',
  };
  w.fake.tables.waiting_encounters.push(row);
  return toWaitingEncounter(row);
};

/** One step of the run on the waiting card. */
const step = (w: RowWorld) => ({ campaignId: w.campaignId, encounterId: waiting(w).id, run: 1, otherName: 'Bog lurkers' });

const check = (outcome: 'hit' | 'miss') => ({ checkKey: 'wandering', name: 'Wandering things', source: 'mode' as const, outcome, modifiers: [], note: null, secret: true });

export const REQUEST_ENCOUNTER_CHECK_ROW_CASES: RowCase[] = [
  // Requests: each answers the request's row.
  rowCase('a player sends the GM a request', sendRequest, 'player', (w) => ({ character: { id: w.wrenId, campaignId: w.campaignId, ownerUserId: w.player.id }, kind: 'askGm' as const, text: 'Wade across the weir', prompt: {} })),
  rowCase('a player picks a lodging from the town’s list', chooseStay, 'player', (w) => {
    inTown(w);
    return { character: { id: w.wrenId, campaignId: w.campaignId, ownerUserId: w.player.id }, stay: { listed: true, key: 'lodging:the eel and lamp', name: 'The Eel and Lamp', rate: '2 sp a night', at: 0, town: 'Reedholm' } };
  }),
  rowCase('the GM answers a request', answerRequest, 'gm', (w) => ({ request: request(w), answer: { kind: 'yesNo' as const, yes: true, turns: 0, note: '' } })),
  rowCase('the GM answers a request with a cost in turns (the clock moves too)', answerRequest, 'gm', (w) => ({ request: request(w), answer: { kind: 'yesNo' as const, yes: true, turns: 1, note: '' }, costText: '1 turn', costSeconds: 600 }), { table: 'requests' }),
  rowCase('a player leaves a priced thing', replyRequest, 'player', (w) => ({
    request: request(w, { kind: 'buy', status: 'answered', answer_kind: 'hitMissChoice', answer: { kind: 'buy', result: 'inStock', price: '2 sp', note: '' } }),
    accept: false,
  })),
  rowCase('a player accepts an offer for a thing (it leaves the pack)', replyRequest, 'player', (w) => {
    const line = w.line(w.wren, { name: 'Otter pelt', qty: 1 });
    return {
      request: request(w, { kind: 'sell', status: 'answered', answer_kind: 'offer', answer: { kind: 'offer', price: '2 sp', note: '' }, prompt: { lineId: line.id, qty: 1 } }),
      accept: true,
      sell: { line, qty: 1, of: 1 },
    };
  }, { table: 'requests' }),
  rowCase('the GM asks each character for an escape roll', askRequests, 'gm', (w) => {
    onExpedition(w);
    return { campaignId: w.campaignId, kind: 'escapeRoll' as const, who: 'each' as const, prompt: {} };
  }),
  rowCase('the GM asks the party for one escape roll', askRequests, 'gm', (w) => {
    onExpedition(w);
    return { campaignId: w.campaignId, kind: 'escapeRoll' as const, who: 'party' as const, prompt: {} };
  }),
  // Checks: each answers the check's result, or its dismissal.
  rowCase('the GM records a check’s hit', recordCheck, 'gm', (w) => ({ campaignId: w.campaignId, record: check('hit') })),
  rowCase('the GM checks again (a check already run this period)', recordCheckAgain, 'gm', (w) => ({ campaignId: w.campaignId, record: check('miss') })),
  rowCase('the GM checks now', recordCheckNow, 'gm', (w) => ({ campaignId: w.campaignId, record: check('hit') })),
  rowCase('the GM taps the row the dice showed for a hit', setCheckRoll, 'gm', (w) => ({ campaignId: w.campaignId, result: hit(w), tableId: 'shallows', roll: '3', rowText: 'Bog lurkers' })),
  rowCase('the GM shows the players a secret result', revealCheck, 'gm', (w) => ({ campaignId: w.campaignId, result: hit(w) })),
  rowCase('the GM dismisses a due encounter check', dismissCheck, 'gm', (w) => ({ campaignId: w.campaignId, checkKey: 'wandering', name: 'Wandering things' })),
  // Encounters: a card's commands answer the card; a step of the run, its answer.
  rowCase('the GM closes the encounter’s card (Done)', startEncounter, 'gm', (w) => ({ campaignId: w.campaignId, encounter: waiting(w) })),
  rowCase('the GM names the watch that was awake', setEncounterWatch, 'gm', (w) => ({ campaignId: w.campaignId, encounter: waiting(w), watch: '2nd watch' })),
  rowCase('the GM answers who was surprised', answerSurprise, 'gm', (w) => ({ ...step(w), answer: 'party' as const })),
  rowCase('the GM answers the distance', answerDistance, 'gm', (w) => ({ ...step(w), distance: 30, unit: 'feet' })),
  rowCase('the GM answers who won initiative', answerInitiative, 'gm', (w) => ({ ...step(w), answer: 'others' as const })),
  rowCase('the GM answers the reaction', answerReaction, 'gm', (w) => ({ ...step(w), result: 'Wary' })),
];
