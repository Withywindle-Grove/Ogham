// @vitest-environment jsdom
// The GM's Light tile (GP5 #1389; pp93-1, gpp-12; frames 93-21 to 93-21pb; a raised tile since #1669, 97-G2), seam 1: the
// tile and its pop-up as the Scene page draws them, from what the time strip offers. Invented names only. What it checks, in plain words:
//   * lit, the tile's spoken name counts the lights and its pop-up "Lights in the party" lists each light with its
//     carrier and its turns left, "Last turn" with the warning sign on its last;
//   * with no light it reads "No light in the party", lists the lights put out or burnt out, and says what it means;
//   * a split party: the tile reads the page's group only;
//   * the waiting tag while the move's read is out (gpp-12), and the light types' rule under the rows;
//   * no offer (no expedition, a players' screen): no tile;
//   * the GM's Scene offers it: the strip's own read of the party's lights reaches the tile, and after Next turn the
//     waiting tag stands on it until the read lands.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { encodeEventTag } from '../core/eventTags.ts';
import type { LightGroup } from '../modules/expedition/sceneTop.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { RaisedTiles } from '../ui/RaisedTile.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { LightTile } from './LightTile.tsx';
import { SceneLightOffer, SceneLightProvider, type SceneLight } from './sceneLight.tsx';
import { SceneTime } from './SceneTime.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const LIT: LightGroup = {
  group: 1,
  name: 'Group 1',
  dark: false,
  lights: [
    { name: 'Wren’s reed lamp', light: 'Reed lamp', carrier: 'Wren of the Lantern Wardens', stepsLeft: 22, fraction: 22 / 30, typeId: 'reed-lamp' },
    { name: 'Moss’s rushlight', light: 'Rushlight', carrier: 'Moss', stepsLeft: 1, fraction: 1 / 5, typeId: 'rushlight' },
  ],
  unlit: [{ light: 'Rushlight', carrier: 'Ash', why: 'burnt' }],
};
const DARK: LightGroup = {
  group: 2,
  name: 'Group 2',
  dark: true,
  lights: [],
  unlit: [
    { light: 'Reed lamp', carrier: 'Bram', why: 'out' },
    { light: 'Rushlight', carrier: 'Fen', why: 'burnt' },
  ],
};

function offered(light: Partial<SceneLight> | null, group = 1) {
  const offer: SceneLight | null = light && { groups: [LIT, DARK], stepWord: 'turn', waiting: false, rules: [], links: null, ...light };
  render(
    <SceneLightProvider>
      <SceneLightOffer light={offer} />
      <RaisedTiles label="The party now">
        <LightTile group={group} />
      </RaisedTiles>
    </SceneLightProvider>,
  );
  return userEvent.setup();
}

describe("the GM's Light tile on the place page (GP5 #1389; seam 1)", () => {
  // Purpose (93-21, 93-21p; stories 33, 34, 36, 37, 41; 97-G2): lit, the tile's word is "Light", its spoken name counts the
  // lit lights, and a tap opens "Lights in the party": each light, its carrier and turns left, "Last turn" with the warning sign on its last.
  it('lit: says the count, and lists each light with its carrier and time', async () => {
    const user = offered({});
    const tile = screen.getByRole('button', { name: 'Light: the party has 2 lit lights. Show them' });
    expect(tile.textContent).toBe('Light');
    expect(tile.closest('.light-tile')?.className).toContain('light-tile--lit');
    await user.click(tile);
    const popUp = within(await screen.findByRole('dialog', { name: 'Lights in the party' }));
    const rows = popUp.getAllByRole('listitem').map((r) => r.textContent);
    expect(rows).toEqual(['Reed lampWren of the Lantern Wardens, 22 turns left', 'RushlightMoss,  Last turn', 'RushlightAsh, burnt out']);
    // The last turn in the warning colour, after the warning sign (06 rule 12: never a plain ▲).
    const last = popUp.getByText('Last turn');
    expect(last.className).toBe('light-tile__last');
    expect(last.querySelector('svg.warning-sign')).not.toBeNull();
    expect(popUp.queryByText('No light.')).toBeNull();
  });

  // Purpose (93-21b, 93-21pb; stories 35, 38, 39; gpp-12): with no light the tile is dark, says so, and its pop-up
  // "No light in the party" lists the lights put out or burnt out, then what the dark means (the old Light pop-up's words).
  it('no light: says so, lists why, and what the dark means', async () => {
    const user = offered({}, 2);
    const tile = screen.getByRole('button', { name: 'Light: no light in the party. Show why' });
    expect(tile.closest('.light-tile')?.className).toContain('light-tile--dark');
    await user.click(tile);
    const popUp = within(await screen.findByRole('dialog', { name: 'No light in the party' }));
    expect(popUp.getAllByRole('listitem').map((r) => r.textContent)).toEqual(['Reed lampBram, out', 'RushlightFen, burnt out']);
    expect(popUp.getByText(/Nobody in the group has a light lit/)).toBeTruthy();
  });

  // Purpose (gpp-18): in daylight with nothing lit (not dark by the Scene's rule) the tile takes the quiet look, not the
  // dark one, still says no light, and its pop-up lists the lights out with no darkness words.
  it('daylight, nothing lit: the quiet look, no darkness words', async () => {
    const user = offered({ groups: [{ ...DARK, group: 3, name: 'Group 3', dark: false }] }, 3);
    const tile = screen.getByRole('button', { name: 'Light: no light in the party. Show why' });
    expect(tile.closest('.light-tile')?.className).toContain('light-tile--quiet');
    expect(tile.closest('.light-tile')?.className).not.toContain('light-tile--dark');
    await user.click(tile);
    const popUp = within(await screen.findByRole('dialog', { name: 'No light in the party' }));
    expect(popUp.getAllByRole('listitem').map((r) => r.textContent)).toEqual(['Reed lampBram, out', 'RushlightFen, burnt out']);
    expect(popUp.queryByText('No light.')).toBeNull();
  });

  // Purpose (story 40): a split party, the tile shows only the page's group; the other group's light never lights it.
  it('a split party: each page reads its own group', async () => {
    offered({ groups: [DARK, LIT] }, 2);
    expect(screen.getByRole('button', { name: 'Light: no light in the party. Show why' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /lit light/ })).toBeNull();
  });

  // Purpose (gpp-12): the waiting tag stands on the tile while the move's read is out; the light types' rule follows the rows.
  it('the waiting tag, and the rule under the rows', async () => {
    const user = offered({ waiting: true, rules: [{ label: 'The rule.', text: 'A reed lamp drinks one jar of fen oil.', home: null }] });
    expect(document.querySelector('.light-tile .sync-tag--waiting')?.textContent).toBe('waiting');
    await user.click(screen.getByRole('button', { name: /^Light: / }));
    const popUp = within(await screen.findByRole('dialog', { name: 'Lights in the party' }));
    expect(popUp.getByText('The rule.')).toBeTruthy();
    expect(popUp.getByText(/A reed lamp drinks one jar of fen oil\./)).toBeTruthy();
  });

  // Purpose: no light offered (no expedition, a town's mode, a players' screen): no tile, and the grid takes no room.
  it('nothing offered: no tile', () => {
    offered(null);
    expect(screen.queryByRole('button', { name: /^Light/ })).toBeNull();
    expect(screen.getByRole('group', { name: 'The party now' }).childElementCount).toBe(0);
  });
});

describe("the GM's Scene offers its light to the tile (GP5 #1389; gpp-12)", () => {
  let world: FakeWorld;
  beforeEach(() => {
    world = createFakeDb();
    forgetCampaignSetting();
  });

  /** A GM, two characters in a turn mode (a dark mode), a session and an expedition; Wren's reed lamp lit, Ash's rushlight burnt out. */
  async function table() {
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
    world.tables.character_lights.push({ id: 'light-wren', campaign_id: campaign, actor_id: wren, name: 'Reed lamp', type_id: 'reed-lamp', lit_at: 0, burn_seconds: 30 * 3000, full_seconds: 30 * 3000, warn_seconds: 600, version: 1 });
    world.tables.character_lights.push({ id: 'light-ash', campaign_id: campaign, actor_id: ash, name: 'Rushlight', type_id: 'rushlight', lit_at: null, burn_seconds: null, out_at: 0, version: 1 });
    return { campaign, user: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser };
  }

  // Purpose: the strip's own read of the party's lights reaches the tile: lit by Wren's reed lamp, Ash's burnt-out rushlight
  // listed after it; after Next turn the waiting tag stands on the tile until the move's read lands.
  it('lit from the Scene, with the waiting tag after Next turn', async () => {
    const t = await table();
    render(
      <ToastHost>
        <SceneLightProvider>
          <SceneTime db={world.db} user={t.user} campaign={{ id: t.campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />
          <RaisedTiles>
            <LightTile group={1} />
          </RaisedTiles>
        </SceneLightProvider>
      </ToastHost>,
    );
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: /^Creeping, turn 1/ });
    const tile = await screen.findByRole('button', { name: 'Light: the party has 1 lit light. Show them' });
    await act(async () => new Promise((done) => setTimeout(done, 500)));
    expect(document.querySelector('.light-tile .sync-tag--waiting')).toBeNull();
    await user.click(tile);
    const popUp = within(await screen.findByRole('dialog', { name: 'Lights in the party' }));
    expect(popUp.getAllByRole('listitem').map((r) => r.textContent)).toEqual([expect.stringMatching(/^Reed lampWren, \d+ turns left$/), 'RushlightAsh, burnt out']);
    await user.click(popUp.getByRole('button', { name: 'Close' }));
    // Hold the move's answer: the tag waits on it (DC4).
    const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown>;
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      const call = real(name, args);
      if (name !== 'advance_clock') return call;
      const then = call.then.bind(call);
      return Object.assign(call, { then: (done?: (v: unknown) => unknown, fail?: (e: unknown) => unknown) => held.then(() => then(done, fail)) });
    }) as never);
    await user.click(within(screen.getByRole('region', { name: 'Time' })).getByRole('button', { name: 'Next turn' }));
    await screen.findByRole('heading', { name: /^Creeping, turn 2/ });
    await act(async () => new Promise((done) => setTimeout(done, 1200)));
    expect(document.querySelector('.light-tile .sync-tag--waiting')?.textContent).toBe('waiting');
    release();
    await waitFor(() => expect(document.querySelector('.light-tile .sync-tag--waiting')).toBeNull(), { timeout: 3000 });
  });
});
