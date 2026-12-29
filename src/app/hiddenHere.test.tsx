// @vitest-environment jsdom
// Hidden here went (#2364; Francis, 28 Dec 2026, "What goes", list B). Invented tower, rooms and people (hard rule 2), on
// the stand-in database. What it checks, in plain words:
//   * the GM's place page has no such button, nor any of its words, in a dungeon and outside one, at a place where the pack
//     hides a way and gives hazards and where a character searched;
//   * the row of the book that describes a hazard keeps its own eye there, the one that shows it to the players;
//   * the page asks nothing about who searched, about the ways shown or about the hazards by themselves.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Mode } from '../modules/expedition/modes.ts';
import { forgetPackPlaces, loadGroupPlaces } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { GmPlacePage, type DungeonTurnParts } from './GmPlacePage.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const FLAGSTONE = 'One flagstone sits lower than the rest.';
const DELVE = { id: 'delve', name: 'Dungeon', pace: 'turn' } as Mode;
const DUNGEON: DungeonTurnParts = {
  modeName: 'Dungeon',
  step: 'turn 14',
  turnAt: 600 * 13,
  perStep: { formula: 'speed', familiarFormula: null, unit: 'ft' },
  members: [{ id: 'wenna', name: 'Wenna', speed: 120 }],
};

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  forgetPackPlaces();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The party in the Gate hall, which hides a way to a store and has two hazards; Pell searched there on turn 12. */
async function open(exploration: 'dungeon' | 'wilderness') {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Gull Tower', gm);
  const pell = world.addCharacter(campaign, 'Pell', { ownerId: gm });
  world.tables.packs.push({ id: 'pack-gull', owner_user_id: gm, campaign_id: null, name: 'The Gull Tower', version: '0.1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-12-11T00:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: 'pack-gull', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  const hazards = [{ name: 'The sinking flagstone', trigger: 'Stepped on', row: 'flagstone' }, { name: 'A draught of bad air', trigger: 'Lingering' }];
  entry('location', 'gate', 'Gate hall', { key: '1', exploration, hazards, gm: { text: { blocks: [{ id: 'flagstone', p: FLAGSTONE }] } } });
  entry('location', 'store', 'Hidden store', { key: '5' });
  entry('route', 'gate-store', 'gate-store', { from: 'gate', to: 'store', hidden: true, type: 'secret', notes: 'north wall of 1', travel: { value: 1, unit: 'turn' } });
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gm, undone: false, version: 1 });
  world.tables.places.push({
    id: 'place-gate', campaign_id: campaign, name: '1. Gate hall', description: '', version: 1, undone: false, created_by: gm, pack_id: 'pack-gull', pack_entry_id: 'gate', pack_type: null, pack_parent_id: null, pack_key: '1',
    players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-12-11T00:00:00Z', updated_at: '2026-12-11T00:00:00Z',
  });
  world.tables.group_places.push({ id: 'visit-gate', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'place-gate', shown: true, moved_on: false, undone: false, created_at: '2026-12-11T12:00:00Z' });
  world.tables.turn_actions.push({ id: 'line-pell', campaign_id: campaign, actor_id: pell, group_number: 1, clock_seconds: 6600, place_id: 'place-gate', action_id: 'search', action_name: 'Search', words: null, closed: 'turn', undone: false, version: 1 });
  world.signInAs(gm);
  const row = (await loadGroupPlaces(world.db, campaign, 'trip'))!.get(1)!;
  const asked = vi.spyOn(world.db, 'from');
  const user = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={user} campaignId={campaign}>
        <SceneWaitingProvider>
          <GmPlacePage db={world.db} user={user} campaign={{ id: campaign, name: 'The Gull Tower', role: 'gm', line: null }} expeditionId="trip" group={1} groupLabel={null} row={row} recent={[]} mode={DELVE} dungeon={DUNGEON} units={TEST_UNITS} callerNow={noCaller} onChanged={() => undefined} />
        </SceneWaitingProvider>
      </CampaignLog>
    </ToastHost>,
  );
  const words = await screen.findByText(FLAGSTONE);
  return { tablesAsked: () => new Set(asked.mock.calls.map(([table]) => table as string)), words };
}

describe.each(['dungeon', 'wilderness'] as const)('the GM’s place page of a %s, where the pack hides things', (exploration) => {
  // Purpose (#2364): the button, the rows of its pop-up and the lines of who searched are gone from the page, whatever the
  // pack hides at the place.
  it('has no Hidden here and none of its words', async () => {
    await open(exploration);
    expect(screen.queryByRole('button', { name: /hidden/i })).toBeNull();
    for (const gone of [/Hidden here/i, /secret door/i, /searched here/i, /Hidden store/, /Springs on/, /sinking flagstone/, /draught of bad air/]) expect(document.body.textContent).not.toMatch(gone);
  });

  // Purpose (#2364): what the hazard's eye did is done by the eye of its own row on the card: one tap, and players have the row.
  it('shows a hazard by the eye of its own row', async () => {
    const { words } = await open(exploration);
    const card = within(words.closest<HTMLElement>('.place-page__card')!);
    await userEvent.click((await card.findAllByRole('switch'))[0]!);
    await waitFor(() => expect(world.tables.place_row_shows).toMatchObject([{ row_id: 'flagstone', shown: true }]));
  });

  // Purpose (#2364, "asks for no more than before"): the reads that only Hidden here made are gone with it.
  it('asks nothing about who searched', async () => {
    const { tablesAsked } = await open(exploration);
    await new Promise((done) => setTimeout(done, 100));
    expect(tablesAsked()).not.toContain('turn_actions');
  });
});
