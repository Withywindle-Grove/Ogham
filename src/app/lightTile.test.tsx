// @vitest-environment jsdom
// The light on the GM's Scene without a Light tile (#2357; Francis, 29 Dec 2026: the marching order shows the light). The
// strip (SceneTime) says which groups are in darkness and whose lights wait for a move's read; the marching order says
// both. Invented names only. What it checks, in plain words:
//   * no Light tile stands, lit or dark;
//   * a lit light is on its carrier's circle, with its turns left; in darkness every circle's label says "no light";
//   * after Next turn the "waiting" tag stands on the marching order until the move's read lands, and only while a light is lit.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { encodeEventTag } from '../core/eventTags.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { GmNoticesProvider } from './gmNotices.tsx';
import { GmScenePageProvider } from './gmScenePageNow.tsx';
import { PartyGroups } from './PartyGroups.tsx';
import { SceneMoveProvider } from './sceneMove.tsx';
import { SceneTime } from './SceneTime.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

describe("the light on the GM's Scene (#2357)", () => {
  let world: FakeWorld;
  beforeEach(() => {
    world = createFakeDb();
    forgetCampaignSetting();
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  /** The GM's Scene of two characters in a turn mode (a dark mode), a session and an expedition; `lit`: Wren's reed lamp burns, Ash's rushlight burnt out. */
  async function scene(lit: boolean) {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    const ash = world.addCharacter(campaign, 'Ash', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
    world.tables.library_entries.push({
      id: 'entry-fen-rules',
      pack_id: 'pack-fen',
      kind: 'rulesSet',
      pack_entry_id: 'fen-rules',
      name: 'Fen rules',
      data: { id: 'fen-rules', name: 'Fen rules', exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], movement: {} }] } },
    });
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
    world.signInAs(gm);
    const session = await world.db.rpc('start_session', { campaign });
    if (session.error) throw new Error(session.error.message);
    const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' }).setHeader('x-grimoire-command', encodeEventTag({ type: 'expedition.start', level: 'simple', requestId: crypto.randomUUID() }));
    if (started.error) throw new Error(started.error.message);
    if (lit) world.tables.character_lights.push({ id: 'light-wren', campaign_id: campaign, actor_id: wren, name: 'Reed lamp', type_id: 'reed-lamp', lit_at: 0, burn_seconds: 30 * 3000, full_seconds: 30 * 3000, warn_seconds: 600, version: 1 });
    world.tables.character_lights.push({ id: 'light-ash', campaign_id: campaign, actor_id: ash, name: 'Rushlight', type_id: 'rushlight', lit_at: null, burn_seconds: null, out_at: 0, version: 1 });
    const user = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
    const open = { id: campaign, name: 'The Ash Barrows', role: 'gm' as const, line: null };
    render(
      <ToastHost>
        <GmNoticesProvider>
          <SceneMoveProvider>
            <GmScenePageProvider>
              <PartyGroups db={world.db} user={user} campaign={open} lead={<SceneTime db={world.db} user={user} campaign={open} />} />
            </GmScenePageProvider>
          </SceneMoveProvider>
        </GmNoticesProvider>
      </ToastHost>,
    );
    await screen.findByRole('group', { name: 'The party now' });
    return userEvent.setup();
  }

  const marching = () => within(document.querySelector<HTMLElement>('section.marching')!);
  const waitingTag = () => document.querySelector('section.marching .sync-tag--waiting');
  const lightTile = () => screen.queryByRole('button', { name: /^Light/ });
  /** Next turn with the database's answer held back, a second and more later; the return lets the answer through. */
  async function nextTurnHeld(user: ReturnType<typeof userEvent.setup>) {
    const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown>;
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      const call = real(name, args);
      if (name !== 'advance_clock') return call;
      const then = call.then.bind(call);
      return Object.assign(call, { then: (done?: (v: unknown) => unknown, fail?: (e: unknown) => unknown) => held.then(() => then(done, fail)) });
    }) as never);
    await user.click(await screen.findByRole('button', { name: 'Next turn' }));
    await waitFor(() => expect(world.db.rpc).toHaveBeenCalledWith('advance_clock', expect.anything()));
    await act(async () => new Promise((done) => setTimeout(done, 1300)));
    return release;
  }

  // Purpose (#2357): with a lamp lit no Light tile stands; its carrier's circle says the lamp and its time left, and the
  // others are not said to be without light. After Next turn the waiting tag stands on the marching order until the read lands.
  it('lit: on the carrier’s circle, with the waiting tag after Next turn', async () => {
    const user = await scene(true);
    expect(await marching().findByRole('button', { name: /^Wren, Reed lamp lit, \d+ \w+ left/ })).toBeTruthy();
    expect(marching().getByRole('button', { name: /^Ash/ }).getAttribute('aria-label')).not.toContain('no light');
    expect(lightTile()).toBeNull();
    expect(waitingTag()).toBeNull();
    const release = await nextTurnHeld(user);
    expect(waitingTag()?.textContent).toBe('waiting');
    release();
    await waitFor(() => expect(waitingTag()).toBeNull(), { timeout: 3000 });
  });

  // Purpose (#2357): in darkness no Light tile stands and each circle's label says "no light", for the GM as for a player;
  // with nothing lit no light waits, so Next turn brings no tag.
  it('dark: every circle says no light, and nothing waits', async () => {
    const user = await scene(false);
    expect(await marching().findByRole('button', { name: /^Wren, no light/ })).toBeTruthy();
    expect(marching().getByRole('button', { name: /^Ash, no light/ })).toBeTruthy();
    expect(lightTile()).toBeNull();
    const release = await nextTurnHeld(user);
    expect(waitingTag()).toBeNull();
    release();
  });
});
