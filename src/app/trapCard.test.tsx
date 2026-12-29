// @vitest-environment jsdom
// A trap on entering, now that the old Scene's trap card is gone (scene-build SB18, SB24; #1693): the GM's page on the
// stand-in database, at a room whose trap the old card may have asked about (DT5, #951). Invented places and words only
// (hard rule 2). The pop-up's own tests are trapPopUp.test.tsx. In plain words:
//   * coming in opens nothing, whether or not the old card kept an answer on this visit;
//   * the trap's pop-up says its chance and starts Armed, also where the old card kept "Sprung";
//   * springing it keeps the old answer's row as it was.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { trapKey } from '../modules/expedition/traps.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage } from './GmPlacePage.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetPackPlaces();
  forgetCampaignSetting();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const answers = () => world.tables.check_results.filter((r) => String(r.check_key).startsWith('trap:'));

/** The GM's page at the chapel; `answered`: the old card kept "Sprung" on this visit. */
async function atTheChapel({ answered }: { answered: boolean }) {
  const gmId = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Gull Tower', gmId);
  world.signInAs(gmId);
  const gm = { id: gmId, roles: { [campaign]: 'gm' } } as CurrentUser;
  world.tables.packs.push({ id: 'pack-gull', owner_user_id: gmId, campaign_id: null, name: 'The Gull Tower', version: '0.1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-12-11T00:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 1 });
  const chapel = {
    id: 'chapel',
    name: 'Chapel',
    key: '3',
    type: 'location',
    hazards: [{ name: 'The sinking flagstone', row: 'stone', kind: 'room', chance: { die: 'd8', on: [1, 2, 3] }, on: 'first' }],
    gm: { text: { blocks: [{ id: 'stone', lead: 'The sinking flagstone', text: 'Mud floods in.' }] } },
  };
  world.tables.library_entries.push({ id: 'entry-chapel', pack_id: 'pack-gull', kind: 'location', pack_entry_id: 'chapel', name: 'Chapel', data: chapel });
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'dungeon' });
  if (started.error) throw new Error(started.error.message);
  const trip = (started.data as { id: string }).id;
  const moved = await runCommand(createAppRegistry(), world.db, gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-gull', packEntryId: 'chapel', name: 'Chapel', data: chapel } });
  if (!moved.ok) throw new Error(moved.message);
  const row = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
  if (answered)
    world.tables.check_results.push({ id: 'old-answer', campaign_id: campaign, expedition_id: trip, check_key: trapKey(row.id, 'hazard-0'), name: 'The sinking flagstone', source: 'location', outcome: 'hit', undone: false, created_at: '2026-12-11T12:00:00Z' } as never);
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={gm} campaignId={campaign}>
        <SceneWaitingProvider>
          <GmPlacePage db={world.db} user={gm} campaign={{ id: campaign, name: 'The Gull Tower', role: 'gm', line: null }} expeditionId={trip} group={1} groupLabel={null} row={row} recent={[]} units={TEST_UNITS} callerNow={noCaller} onChanged={() => undefined} />
        </SceneWaitingProvider>
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}

describe('a trap on entering, without the old card', () => {
  // Purpose (SB24, readings on traps 4): coming in asks the GM nothing; the trap starts Armed with its chance, also where
  // the old card kept "Sprung" on this very visit.
  it.each([
    ['with no old answer', false],
    ['with an old "Sprung" kept', true],
  ])('opens nothing by itself, and its pop-up starts Armed: %s', async (_, answered) => {
    const user = await atTheChapel({ answered });
    const name = await screen.findByRole('link', { name: 'Open the trap: The sinking flagstone' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Not sprung' })).toBeNull();
    await user.click(name);
    const dialog = await screen.findByRole('dialog', { name: 'Room trap: The sinking flagstone' });
    expect((await within(dialog).findByRole('button', { pressed: true })).textContent).toBe('Armed');
    expect(dialog.textContent).toContain('Springs on 1–3 on d8');
  });

  // Purpose (SB18, "Stored rows stay"): springing the trap writes its state, and the old answer stays as it was, with no
  // new answer of the old kind beside it.
  it('springs by its state, and leaves the old answer as it was', async () => {
    const user = await atTheChapel({ answered: true });
    const before = structuredClone(answers());
    expect(before).toHaveLength(1);
    await user.click(await screen.findByRole('link', { name: 'Open the trap: The sinking flagstone' }));
    const popUp = within(await screen.findByRole('dialog', { name: 'Room trap: The sinking flagstone' }));
    await popUp.findByRole('button', { pressed: true });
    // For 0.4 s "No one is caught" takes no tap (it may be the second half of the one on Sprung), so the clock is moved on.
    const clock = vi.spyOn(performance, 'now').mockReturnValue(50_000);
    await user.click(popUp.getByRole('button', { name: 'Sprung' }));
    const caught = within(await screen.findByRole('dialog', { name: 'Who is caught?' }));
    const noOne = await caught.findByRole('button', { name: 'No one is caught' });
    clock.mockReturnValue(50_400);
    await user.click(noOne);
    await waitFor(() => expect(world.tables.trap_changes.map((c) => [c.row_id, c.state])).toEqual([['stone', 'sprung']]));
    expect(answers()).toEqual(before);
  });
});
