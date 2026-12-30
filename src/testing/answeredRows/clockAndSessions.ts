// The expedition clock's and the sessions' commands, each with the row it answers (FX3-15 expand part 2, #937;
// answeredRows.ts). Sessions and expeditions answer their own row; a move of the clock answers the campaign's clock;
// Start time, Start downtime and End downtime answer the campaign's row (its settings, or its mode).
import {
  advanceTime,
  advanceTimeBy,
  changeMethod,
  endDowntime,
  endExpedition,
  endExpeditionAt,
  endSession,
  fastTravel,
  leaveBySafePaths,
  nextPartOfDay,
  passDowntime,
  setSessionNumber,
  setStartTime,
  setTime,
  startDowntime,
  startExpedition,
  startSession,
  toClock,
  toExpedition,
  toSession,
} from '../../modules/expedition/play.ts';
import { setDawnAndDusk } from '../../modules/expedition/dawnAndDusk.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

/** The campaign's clock as the screen holds it (made with the campaign, at 0). */
const clockOf = (w: RowWorld) => toClock(w.fake.tables.campaign_clocks.find((c) => c.campaign_id === w.campaignId)!);

/** A session already running (started by the GM), as start_session leaves it. */
const runningSession = (w: RowWorld) => {
  const row = { id: 'session-1', campaign_id: w.campaignId, number: 1, started_at: '2026-12-01T18:00:00Z', ended_at: null, started_by: w.gm.id, ended_by: null, undone: false, version: 1 };
  w.fake.tables.sessions.push(row);
  return toSession(row);
};

/** An expedition under way (or ended, with `ended_at`), and the campaign in Adventure, as start_expedition leaves them. */
const expeditionOf = (w: RowWorld, fields: Record<string, unknown> = {}) => {
  const row = {
    id: 'expedition-1', campaign_id: w.campaignId, session_id: null, mode: 'wading', started_at: 0, ended_at: null, created_at: '2026-12-01T18:00:00Z',
    who_went: [w.wrenId], summary: null, safe_paths: false, ended_safe: null, started_by: w.gm.id, undone: false, version: 1, ...fields,
  };
  w.fake.tables.expeditions.push(row);
  inAdventure(w);
  return toExpedition(row);
};

const inAdventure = (w: RowWorld) => {
  w.fake.tables.campaigns.find((c) => c.id === w.campaignId)!.mode = 'adventure';
};

/** Time units for Start time: a day of 24 hours of 60 minutes. */
const units = { hour: 3600, day: 86400 };

export const CLOCK_AND_SESSION_ROW_CASES: RowCase[] = [
  rowCase('the GM starts a session', startSession, 'gm', (w) => ({ campaignId: w.campaignId }), { table: 'sessions' }),
  rowCase('the GM ends the session', endSession, 'gm', (w) => ({ campaignId: w.campaignId, session: runningSession(w) }), { table: 'sessions' }),
  rowCase("the GM changes the session's number", setSessionNumber, 'gm', (w) => {
    runningSession(w);
    return { campaignId: w.campaignId, number: 4 };
  }, { table: 'sessions' }),
  rowCase('the GM starts an expedition', startExpedition, 'gm', (w) => ({ campaignId: w.campaignId, mode: 'wading' }), { table: 'expeditions' }),
  rowCase('the GM starts an expedition at a named place', startExpedition, 'gm', (w) => ({ campaignId: w.campaignId, mode: 'wading', place: 'The Sunken Mill' }), { table: 'expeditions' }),
  rowCase('the GM travels fast to a place, a day away', fastTravel, 'gm', (w) => {
    w.fake.tables.places.push({ id: 'place-mill', campaign_id: w.campaignId, name: 'The Sunken Mill', undone: false, version: 1, created_at: '2026-12-01T18:00:00Z' });
    return { campaignId: w.campaignId, mode: 'wading', placeId: 'place-mill', travelSeconds: 86400 };
  }, { table: 'expeditions' }),
  rowCase('the GM ends the expedition', endExpedition, 'gm', (w) => ({ campaignId: w.campaignId, expedition: expeditionOf(w) }), { table: 'expeditions' }),
  rowCase('the GM ends the expedition at a place, a day away', endExpeditionAt, 'gm', (w) => ({ campaignId: w.campaignId, expedition: expeditionOf(w), place: 'Reed Cross', transitSeconds: 86400 }), { table: 'expeditions' }),
  rowCase('the GM uses the safe paths out', leaveBySafePaths, 'gm', (w) => ({ campaignId: w.campaignId, expedition: expeditionOf(w) }), { table: 'expeditions' }),
  rowCase('the GM changes the exploration method', changeMethod, 'gm', (w) => ({ campaignId: w.campaignId, expedition: expeditionOf(w), mode: 'rowing' }), { table: 'expeditions' }),
  rowCase("the GM moves the clock on by the mode's step", advanceTime, 'gm', (w) => ({ campaignId: w.campaignId, clock: clockOf(w), seconds: 600 }), { table: 'campaign_clocks' }),
  rowCase('the GM sets the hours of dawn and dusk', setDawnAndDusk, 'gm', (w) => ({ campaignId: w.campaignId, hours: { dawn: 18000, dusk: 72000 } }), { table: 'campaigns' }),
  rowCase('the GM moves on to the next part of the day', nextPartOfDay, 'gm', (w) => ({ campaignId: w.campaignId, clock: clockOf(w), seconds: 21600 }), { table: 'campaign_clocks' }),
  rowCase('the GM advances the clock by an amount', advanceTimeBy, 'gm', (w) => ({ campaignId: w.campaignId, clock: clockOf(w), seconds: 7200 }), { table: 'campaign_clocks' }),
  rowCase('the GM passes a day of downtime', passDowntime, 'gm', (w) => ({ campaignId: w.campaignId, clock: clockOf(w), seconds: 86400 }), { table: 'campaign_clocks' }),
  rowCase('the GM sets the time by hand', setTime, 'gm', (w) => ({ campaignId: w.campaignId, clock: clockOf(w), to: 5400 }), { table: 'campaign_clocks' }),
  rowCase("the GM sets the first day's start time", setStartTime, 'gm', (w) => ({ campaignId: w.campaignId, start: { hour: 7, minute: 30 }, clock: clockOf(w), units }), { table: 'campaigns' }),
  rowCase('the GM starts downtime', startDowntime, 'gm', (w) => {
    inAdventure(w);
    return { campaignId: w.campaignId, refills: {} };
  }, { table: 'campaigns' }),
  rowCase('the GM ends downtime', endDowntime, 'gm', (w) => {
    w.fake.tables.campaigns.find((c) => c.id === w.campaignId)!.mode = 'downtime';
    return { campaignId: w.campaignId };
  }, { table: 'campaigns' }),
];
