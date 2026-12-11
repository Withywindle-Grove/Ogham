// @vitest-environment jsdom
// The log's Undo of a step's morning reset (#1115; clock-step plan, CS2, ap5-2). A step of time that reaches the morning
// turns the town switches off in its own request, and the log shows the reset as its own line ("Out and about ended,
// morning."). Tapping that line's Undo puts back the whole step, even a Move on that made a visit: the log sends the
// step's clock move (`undoTarget`, src/core/events.ts), since the database refuses a reset picked alone once the step
// made something. Invented places and people only.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { moveOn } from '../modules/expedition/placeMove.ts';
import { startExpedition, toClock } from '../modules/expedition/play.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { LogView } from './LogView.tsx';
import { registry } from './services.ts';

const HOUR = 3600;

afterEach(cleanup);

describe("the log's Undo of a step's morning reset", () => {
  // Purpose (#1115): after a Move on that reached the morning with Out and about today on, tapping Undo on the log's
  // "Out and about ended, morning." line puts back the place, the clock and the switch, and no refusal shows.
  it('puts back a Move on: the place, the clock and the switch', async () => {
    const world = createFakeDb();
    const gmId = world.addPerson('priya@heron.example', 'Priya');
    const campaign = world.addCampaign('The Heron Quay', gmId);
    const gm: CurrentUser = { id: gmId, roles: { [campaign]: 'gm' } };
    world.signInAs(gmId);
    const clockRow = () => world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    const campaignRow = () => world.tables.campaigns.find((c) => c.id === campaign)!;
    Object.assign(clockRow(), { seconds: 14 * HOUR });
    const started = await runCommand(registry, world.db, gm, startExpedition, { campaignId: campaign, mode: 'dungeon', place: 'The Reed Stair' });
    if (!started.ok) throw new Error(started.message);
    world.tables.places.push({
      id: 'place-gallery', campaign_id: campaign, name: 'The Moth Gallery', description: '', version: 1, undone: false, created_by: gmId,
      pack_id: null, pack_entry_id: null, pack_type: null, pack_parent_id: null, pack_key: null, players_name: 'A hall of moths', region_id: null, terrain_id: null, safety: null, town: {},
      created_at: '2026-12-11T10:00:00Z', updated_at: '2026-12-11T10:00:00Z',
    });
    Object.assign(campaignRow(), { out_day: true, active_night: false });
    const here = () => world.tables.group_places.find((g) => g.campaign_id === campaign && g.group_number === 1 && !g.moved_on && !g.undone)?.place_id;
    const before = here();
    const moved = await runCommand(registry, world.db, gm, moveOn, {
      campaignId: campaign, placeId: 'place-gallery', turns: 96, seconds: 16 * HOUR, clock: toClock(clockRow()), way: { by: 'row', name: 'Rowing' }, resetTown: true,
    });
    expect(moved).toMatchObject({ ok: true });
    expect([here(), clockRow().seconds, campaignRow().out_day]).toEqual(['place-gallery', 30 * HOUR, false]);

    const user = userEvent.setup();
    render(
      <ToastHost>
        <LogView db={world.db} user={gm} campaignId={campaign} />
      </ToastHost>,
    );
    await user.click(await screen.findByRole('button', { name: /Out and about ended, morning/ }));
    await user.click(await screen.findByRole('button', { name: /^Undo: .*Out and about ended, morning/ }));

    // What the GM sees: the log's own "Undone." (a refusal would show its words instead).
    expect(await screen.findByText('Undone.')).toBeTruthy();
    await waitFor(() => expect(clockRow().seconds).toBe(14 * HOUR));
    expect([here(), campaignRow().out_day, campaignRow().active_night]).toEqual([before, true, false]);
  });
});
