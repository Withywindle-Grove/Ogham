// @vitest-environment jsdom
// The log's Undo on the lines of the GM's old reminders (#2176; Francis, 2026-12-24: "Remove that Undo"). The new Scene
// has no screen that can stop a reminder, so no Undo in the log starts one. Invented words only (hard rule 2). In plain
// words, the GM is offered:
//   1. No Undo on a line that stopped a reminder, by hand or by undoing its start.
//   2. No Undo on a line that undid the making of a reminder.
//   3. Undo as before on a line that started a reminder, made one, or changed its words.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { LogView } from './LogView.tsx';

afterEach(cleanup);

/** The GM's log with one reminder line, tapped open. */
async function openLine(type: string, before: Record<string, unknown> | null, after: Record<string, unknown>) {
  const fake = createFakeDb();
  const gmId = fake.addPerson('gm@example.test');
  const camp = fake.addCampaign('The Reed Marches', gmId);
  fake.tables.events.push({
    id: 'ev-reminder', seq: 801, campaign_id: camp, type, level: 'simple', actor_user_id: gmId, target_table: 'reminders', target_id: 'reminder-1',
    before, after, fiat: false, reason: null, reverts_event_id: type === 'event.undo' ? 'ev-older' : null, request_id: 'r-reminder',
    created_at: '2026-12-24T10:00:00Z', group_number: null, audience: 'gm',
  });
  fake.signInAs(gmId);
  render(<LogView db={fake.db as unknown as Db} user={{ id: gmId, roles: { [camp]: 'gm' } }} campaignId={camp} />);
  await userEvent.setup().click(await screen.findByRole('button', { name: /reminder/ }));
  // The line is open: its other action shows.
  await screen.findByRole('button', { name: /^Add a note to: .*reminder/ });
}
const undo = () => screen.queryByRole('button', { name: /^Undo: / });

describe("the log's Undo of an old reminder's lines (#2176)", () => {
  // Purpose: one tap in the log never starts a reminder that no screen can stop.
  it.each([
    ['stopped by hand', 'reminder.edit', { active: true }, { active: false }],
    ['stopped by undoing its start', 'event.undo', { active: true }, { active: false }],
    ['whose making was undone', 'event.undo', { undone: false }, { undone: true }],
  ])('offers none on the line of a reminder %s', async (_what, type, before, after) => {
    await openLine(type, before, after);
    expect(undo()).toBeNull();
  });

  // Purpose: only the lines whose Undo would start a reminder lose it; the others keep it, and two of them stop one.
  it.each([
    ['started again', 'reminder.edit', { active: false }, { active: true }],
    ['made', 'reminder.add', null, { label: 'Check the lamps', active: true, undone: false }],
    ['given new words', 'reminder.edit', { label: 'Check the lamps' }, { label: 'Trim the wicks' }],
  ])('still offers Undo on the line of a reminder %s', async (_what, type, before, after) => {
    await openLine(type, before, after);
    expect(undo()).toBeTruthy();
  });
});
