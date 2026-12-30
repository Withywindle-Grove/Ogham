// @vitest-environment jsdom
// The caller's ask for a way that is switched off (#2086's second review; sl-1, 81-3 C). The players' own read of the
// ways (`campaign_ways_on`) still gives such a way until its half is built, so the caller can ask for it: the GM's card
// then moves the party, and Move on's own list still leaves the way out. Invented places, rules and people; the
// stand-in database.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadMoveOn } from '../modules/expedition/moveOnWays.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CallerAsks } from './CallerAsks.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { SceneMoveProvider } from './sceneMove.tsx';
import { SceneTime } from './SceneTime.tsx';
import { SceneWaitingProvider, useWaitingPanel } from './sceneWaiting.tsx';
import { WaitingForYou, WaitingPanel } from './WaitingForYou.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => cleanup());

function Page() {
  return useWaitingPanel()?.hosting ? <WaitingPanel /> : null;
}

describe('the caller’s ask for a way of a switched-off part', () => {
  // Purpose: the fault itself. The party stands on the jetty, the chapel's part is off, and the caller has asked for the way to its porch: Move goes there. The list the GM picks from has the islet alone.
  it('is moved by the GM’s Move, though Move on does not offer the way', async () => {
    forgetCampaignSetting();
    sessionStorage.clear();
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    const wren = world.addCharacter(campaign, 'Wren Ashby', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    world.tables.packs.push({ id: 'pack-mere', owner_user_id: gm, campaign_id: null, name: 'Mere Marches', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-12-23T00:00:00Z', extra_meta: { $parts: [{ id: 'chapel', name: 'The Sunken Chapel', kind: 'adventure' }] } });
    world.tables.campaign_packs.push({ id: 'link-mere', campaign_id: campaign, pack_id: 'pack-mere', pack_name: 'Mere Marches', option_choices: {}, overrides: {}, priority: 1 });
    const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
      world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: 'pack-mere', kind, pack_entry_id: id, name, data: { id, name, ...data }, removed: false });
    entry('rulesSet', 'mere-rules', 'Mere rules', { exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], movement: {} }] } });
    entry('location', 'jetty', 'The Jetty', {});
    entry('location', 'islet', 'The Islet', {});
    entry('location', 'porch', 'The Porch', { part: 'chapel' });
    entry('route', 'jetty-islet', 'jetty-islet', { from: 'jetty', to: 'islet', travel: { value: 1, unit: 'turn' } });
    entry('route', 'jetty-porch', 'jetty-porch', { from: 'jetty', to: 'porch', travel: [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }] });
    world.signInAs(gm);
    const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
    if (started.error) throw new Error(started.error.message);
    const expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
    world.tables.places.push({
      id: 'place-jetty', campaign_id: campaign, name: 'The Jetty', description: '', version: 1, undone: false, created_by: gm, pack_id: 'pack-mere', pack_entry_id: 'jetty', pack_type: null, pack_parent_id: null, pack_key: null,
      players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-12-23T00:00:00Z', updated_at: '2026-12-23T00:00:00Z',
    });
    world.tables.group_places.push({ id: 'visit-jetty', campaign_id: campaign, expedition_id: expedition, group_number: 1, place_id: 'place-jetty', shown: true, created_at: new Date(Date.now() - 60000).toISOString(), undone: false, moved_on: false });
    world.tables.requests.push({
      id: 'ask-porch', campaign_id: campaign, expedition_id: expedition, group_number: 1, requester_id: sam, actor_id: wren, kind: 'moveOn', direction: 'playerAsks',
      text: 'Unexplored', cost_text: '', prompt: { to: 'x', place: 'Unexplored', way: 'entry-route-jetty-porch|row', word: 'Rowing', time: '1 turn', by: 'row' }, entry: null, status: 'waiting', answer_kind: 'yesNo', answer: null,
      answered_at: null, reply: null, created_at: '2026-12-23T10:00:00Z', version: 1, undone: false, created_by: sam,
    } as never);
    const db = world.db as unknown as Db;
    const user = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
    const offered = await loadMoveOn(db, campaign, expedition);
    expect([...offered!.farEnds.values()].map((far) => far.name)).toEqual(['The Islet']);

    const line = { id: campaign, name: 'The Ash Barrows', role: 'gm' as const, line: null };
    render(
      <ToastHost>
        <CampaignLog db={db} user={user} campaignId={campaign}>
          <SceneWaitingProvider>
            <SceneMoveProvider>
              <SceneTime db={world.db} user={user} campaign={line} />
              <Page />
              <WaitingForYou db={db} user={user} campaign={line} onChanged={() => undefined} />
              <CallerAsks db={db} user={user} campaignId={campaign} expeditionId={expedition} group={1} onNoTime={() => Promise.reject(new Error('this way has a time'))} />
            </SceneMoveProvider>
          </SceneWaitingProvider>
        </CampaignLog>
      </ToastHost>,
    );
    const card = within(await screen.findByRole('region', { name: 'Wren, the caller: move on' }));
    expect(card.getByText('To The Porch, rowing, 1 turn.')).toBeTruthy();
    await userEvent.click(card.getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(world.tables.place_moves.filter((m) => m.campaign_id === campaign && !m.undone)).toHaveLength(1));
    expect(world.tables.requests.find((r) => r.id === 'ask-porch')!.status).toBe('answered');
  });
});
