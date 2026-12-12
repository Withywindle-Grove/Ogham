// Where a character is (STL3, #1141; answeredRows.ts): End expedition at a place answers the expedition it ended;
// Asynchronous answers the campaign's own row. Every name is invented (hard rule 2).
import { endExpeditionAt, setAsynchronous, toExpedition } from '../../modules/expedition/play.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

const AT = '2026-12-12T18:00:00Z';

/** An expedition under way that Wren went on. */
const underWay = (w: RowWorld) => {
  const row = {
    id: 'expedition-1', campaign_id: w.campaignId, session_id: null, mode: 'delving', started_at: 0, ended_at: null, created_at: AT,
    who_went: [w.wrenId], summary: null, safe_paths: false, ended_safe: null, started_by: w.gm.id, undone: false, version: 1,
  };
  w.fake.tables.expeditions.push(row);
  return toExpedition(row);
};

export const SETTLEMENT_RECORD_ROW_CASES: RowCase[] = [
  rowCase('the GM ends the expedition at a new settlement after a day of travel', endExpeditionAt, 'gm', (w) => ({
    campaignId: w.campaignId, expedition: underWay(w), place: 'Mossford', transitSeconds: 86_400, asynchronous: true,
  }), { table: 'expeditions' }),
  rowCase('the GM ends the expedition at a place already known, the travel skipped', endExpeditionAt, 'gm', (w) => {
    w.fake.tables.places.push({ id: 'place-saltmere', campaign_id: w.campaignId, name: 'Saltmere', undone: false, created_at: AT });
    return { campaignId: w.campaignId, expedition: underWay(w), placeId: 'place-saltmere', transitSeconds: 0 };
  }, { table: 'expeditions' }),
  rowCase('the GM switches Asynchronous on', setAsynchronous, 'gm', (w) => ({ campaignId: w.campaignId, on: true }), { table: 'campaigns' }),
];
