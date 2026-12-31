// @vitest-environment jsdom
// The log's Undo on the line of the starting coin (#2628). The database writes that line with the approval and refuses an
// Undo of it alone (supabase/tests/fix-2628-starting-coin.test.ts), so the log offers none. Invented names only.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { LogView } from './LogView.tsx';

afterEach(cleanup);

/** The GM's log with one line on Wren's purse, tapped open. */
async function openLine(type: 'character.startingCoin' | 'purse.add', line: RegExp) {
  const fake = createFakeDb();
  const gmId = fake.addPerson('gm@example.test');
  const playerId = fake.addPerson('player@example.test');
  const camp = fake.addCampaign('The Reed Marches', gmId);
  const wren = fake.addCharacter(camp, 'Wren', { ownerId: playerId });
  const purse = { id: 'purse-wren', campaign_id: camp, actor_id: wren, location_id: null, coins: { heron: 125 }, version: 2 };
  fake.tables.purses.push(purse);
  fake.tables.events.push({
    id: 'ev-coin', seq: 801, campaign_id: camp, type, level: 'simple', actor_user_id: gmId, target_table: 'purses', target_id: purse.id,
    before: { ...purse, coins: {} }, after: { ...purse, coins: { heron: 125 } }, fiat: false, reason: null,
    reverts_event_id: null, request_id: 'r-coin', created_at: '2026-12-30T10:00:00Z', group_number: null, audience: 'all',
  });
  fake.signInAs(gmId);
  render(<LogView db={fake.db as unknown as Db} user={{ id: gmId, roles: { [camp]: 'gm' } }} campaignId={camp} />);
  await userEvent.setup().click(await screen.findByRole('button', { name: line }));
  // The line is open: its other action shows.
  await screen.findByRole('button', { name: /^Add a note to: / });
}
const undo = () => screen.queryByRole('button', { name: /^Undo: / });

describe("the log's Undo of the starting coin (#2628)", () => {
  // Purpose: the log never offers an Undo that the database always refuses.
  it('offers none on the starting coin', async () => {
    await openLine('character.startingCoin', /Wren started with 125 heron/);
    expect(undo()).toBeNull();
  });

  // Purpose: only the starting coin's line loses its Undo; coin the GM gave by hand keeps it.
  it('still offers Undo on coin the GM gave', async () => {
    await openLine('purse.add', /125 heron/);
    expect(undo()).toBeTruthy();
  });
});
