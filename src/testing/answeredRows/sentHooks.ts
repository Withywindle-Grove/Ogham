// The GM ends a sent hook, with the row it answers (#1728; answeredRows.ts): its end. Every name is invented (hard rule 2).
import { endHook } from '../../modules/library/sentHooks.ts';
import { rowCase, type RowCase } from '../answeredRows.ts';

export const SENT_HOOK_ROW_CASES: RowCase[] = [
  rowCase('the GM ends a hook sent to the party', endHook, 'gm', (w) => {
    w.fake.tables.hook_sends.push({
      id: 'send-lanterns', campaign_id: w.campaignId, pack_id: 'pack-weirs', hook_key: 'lanterns', actor_id: null, player_user_id: null, name: 'The dark lanterns', body: 'Three lanterns went dark.', pays: '',
      clock_seconds: 0, undone: false, version: 1, created_by: w.gm.id, created_at: '2026-12-11T18:00:00Z', kind: 'hook',
    });
    return { send: { id: 'send-lanterns', campaignId: w.campaignId } };
  }, { table: 'hook_send_ends' }),
];
