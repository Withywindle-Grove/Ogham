// @vitest-environment jsdom
// The log's Undo on the line of a character sent to the GM (#2127; Francis, 2026-12-24). The database refuses a player's
// Undo of a first sending (supabase/tests/m4b-draft.test.ts), so the log offers them none; it offers the GM none either
// (Francis, 2026-12-24, #2167). Invented names only (hard rule 2). In plain words:
//   1. The player who sent a new character is offered no Undo on that line, whether it waits for the GM or joined at once.
//   2. They keep Undo on the line of sending a character again.
//   3. The GM is offered no Undo on the first sending's line either.
//   4. The GM keeps Undo on the line of sending a character again.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { LogView } from './LogView.tsx';

afterEach(cleanup);

const LINE = 'sent Wren to the GM|made Wren, who joined the party';

/** The log as the player or the GM reads it, its one sending line tapped open. */
async function openLine(as: 'player' | 'gm', type: 'character.send' | 'character.resubmit', after: 'pending' | 'approved' = 'pending') {
  const fake = createFakeDb();
  const gmId = fake.addPerson('gm@example.test');
  const playerId = fake.addPerson('player@example.test');
  const camp = fake.addCampaign('The Reed Marches', gmId);
  const wren = fake.addCharacter(camp, 'Wren', { ownerId: playerId });
  fake.addMember(camp, playerId, 'player', wren);
  fake.tables.events.push({
    id: 'ev-send', seq: 801, campaign_id: camp, type, level: 'simple', actor_user_id: playerId, target_table: 'actors', target_id: wren,
    before: { approval: type === 'character.send' ? 'draft' : 'rejected' }, after: { approval: after }, fiat: false, reason: null,
    reverts_event_id: null, request_id: 'r-send', created_at: '2026-12-24T10:00:00Z', group_number: null, audience: 'all',
  });
  const id = as === 'gm' ? gmId : playerId;
  fake.signInAs(id);
  render(<LogView db={fake.db as unknown as Db} user={{ id, roles: { [camp]: as } }} campaignId={camp} />);
  await userEvent.setup().click(await screen.findByRole('button', { name: new RegExp(LINE) }));
  // The line is open: its other action shows.
  await screen.findByRole('button', { name: new RegExp(`^Add a note to: .*(${LINE})`) });
}
const undo = () => screen.queryByRole('button', { name: new RegExp(`^Undo: .*(${LINE})`) });

describe("the log's Undo of a character sent to the GM (#2127)", () => {
  // Purpose: the log never offers the player an Undo that the database always refuses.
  it('offers the player none on the first sending', async () => {
    await openLine('player', 'character.send');
    expect(undo()).toBeNull();
  });

  // Purpose: with approval off the first sending joins the party at once; the database refuses that Undo too.
  it('offers the player none when the character joined at once', async () => {
    await openLine('player', 'character.send', 'approved');
    expect(undo()).toBeNull();
  });

  // Purpose: only the first sending loses its Undo; a later one keeps it. The database refuses this one until the
  // migration of #2068 is live.
  it('still offers the player Undo on sending it again', async () => {
    await openLine('player', 'character.resubmit');
    expect(undo()).toBeTruthy();
  });

  // Purpose: one wrong tap would take the character out of the GM's sight, so the GM is offered no Undo either.
  it.each(['pending', 'approved'] as const)('offers the GM none on the first sending (%s)', async (after) => {
    await openLine('gm', 'character.send', after);
    expect(undo()).toBeNull();
  });

  // Purpose: only the first sending loses its Undo; the GM keeps it on a later one.
  it('still offers the GM Undo on sending it again', async () => {
    await openLine('gm', 'character.resubmit');
    expect(undo()).toBeTruthy();
  });
});
