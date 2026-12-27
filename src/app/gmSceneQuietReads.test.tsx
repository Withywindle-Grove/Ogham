// @vitest-environment jsdom
// The other parts of the GM's Scene stop reading again what they have (#2304, parent #2298): the marching order takes
// the groups, the marchers, the lights and the clock from his Scene's one read (public.scene_for_gm); the marching
// orders, the campaign's settings and its name are read again only after a line about their own table; and who carries
// what is read only while a thing waits for him.
// Purposes, in plain words:
//   1. After his Next turn, and after another device's reminder, none of those reads is sent, and the parts still show.
//   2. A line about a read's own table brings it, from another device: the marching order, the settings, the name.
//   3. Coming back to the app brings each of them.
//   4. A change of the caller on the page shows at once: the settings do not wait for the line.
// The feet walked this turn on the big map (the turn tile) are in gmTurnTile.test.tsx, and what waits for him, with who
// carries it, in waitingFeeders.test.tsx and pickBase.test.tsx. Invented names only.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { encodeEventTag } from '../core/eventTags.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignHeading } from './CampaignHeading.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { PartyGroups } from './PartyGroups.tsx';
import { SceneTime } from './SceneTime.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';
import { WaitingForYou } from './WaitingForYou.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  sessionStorage.clear();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const ORDERS = 'marching_orders:*';
const SETTINGS = 'campaigns:settings';
const NAME = 'campaigns:name, sigil_asset_id';
/** The marching order's other reads, now in the Scene's one read, and who carries what. */
const GONE = [
  'party_group_members:actor_id, group_number',
  'actors:id, campaign_id, name, kind, owner_user_id, approval, status, level, hp_current, hp_max, classes, portrait_asset_id, bonus_hp, bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at',
  'character_lights:*',
  'campaign_clocks:seconds',
];

// Past the log's short wait (400 ms) and what is read after it.
const settle = () => act(async () => new Promise((done) => setTimeout(done, 700)));
/** A change made by another device: its request id is none of this page's own. */
const other = (type: string) => encodeEventTag({ type, level: 'simple', requestId: crypto.randomUUID() });

/** Every table the page reads from now on, with its columns (not the stand-in's own reads). */
function countReads() {
  const from = world.db.from.bind(world.db) as (table: string) => { select: (columns?: string) => unknown };
  const names: string[] = [];
  vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
    const query = from(table);
    if ((new Error().stack ?? '').includes('fakeDb.ts')) return query;
    const select = query.select.bind(query);
    query.select = (columns?: string) => {
      names.push(`${table}:${columns ?? '*'}`);
      return select(columns);
    };
    return query;
  }) as never);
  return { of: (name: string) => names.filter((n) => n === name).length, clear: () => names.splice(0) };
}

/** The GM's Scene as the app puts it together, on an expedition with Wren and Ash. */
async function open() {
  const gm = world.addPerson('ines@marsh.example', 'Ines');
  const sam = world.addPerson('sam@marsh.example', 'Sam');
  const campaign = world.addCampaign('The Reed Fords', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash');
  world.addMember(campaign, sam, 'player', wren);
  world.signInAs(gm);
  await world.db.rpc('start_session', { campaign });
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never).setHeader('x-grimoire-command', other('expedition.start'));
  const me = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  const it = { id: campaign, name: 'The Reed Fords', role: 'gm' as const, line: null };
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={me} campaignId={campaign}>
        <SceneWaitingProvider>
          <CampaignHeading db={world.db} user={me} campaign={it} editable titleClassName="" />
          <PartyGroups db={world.db} user={me} campaign={it} lead={<SceneTime db={world.db} user={me} campaign={it} />} />
          <WaitingForYou db={world.db} user={me} campaign={it} onChanged={() => undefined} />
        </SceneWaitingProvider>
      </CampaignLog>
    </ToastHost>,
  );
  await screen.findByRole('button', { name: 'Next turn' });
  await settle();
  const reads = countReads();
  // A plain change of a row: its line has no request id, so it is none of this page's own.
  const change = (table: string, values: Record<string, unknown>, id: string) =>
    act(async () => {
      const done = await (world.db.from(table as never) as unknown as { update: (v: unknown) => { eq: (c: string, i: string) => Promise<{ error: unknown }> } }).update(values).eq('id', id);
      expect(done.error).toBeNull();
    });
  const remind = () =>
    act(async () => void (await world.db.rpc('add_reminder' as never, { campaign, label: 'Marsh bells', kind: 'check', encounter_check: false, every_value: 2, every_unit: 'turn', is_public: false, chance: { die: 'd6', on: [1] } } as never).setHeader('x-grimoire-command', other('reminder.add'))));
  return { campaign, wren, ash, reads, change, remind, user: userEvent.setup() };
}

describe("the other parts of the GM's Scene read only what changed (#2304)", () => {
  // Purpose 1.
  it('after Next turn and after another device’s reminder, sends none of those reads', async () => {
    const t = await open();
    const sent = () => [ORDERS, SETTINGS, NAME, 'locations:*', ...GONE].filter((name) => t.reads.of(name) > 0);
    await t.user.click(screen.getByRole('button', { name: 'Next turn' }));
    await settle();
    expect(sent()).toEqual([]);
    await t.remind();
    await settle();
    expect(sent()).toEqual([]);
    expect(screen.getByRole('button', { name: /^Wren/ })).toBeTruthy();
  });

  // Purpose 2.
  it('reads the settings and the name again after another device’s change of the campaign, and shows the name', async () => {
    const t = await open();
    await t.change('campaigns', { name: 'The Salt Fords' }, t.campaign);
    expect(await screen.findByText('The Salt Fords', {}, { timeout: 3000 })).toBeTruthy();
    expect(t.reads.of(NAME)).toBeGreaterThan(0);
    expect(t.reads.of(SETTINGS)).toBeGreaterThan(0);
  });

  // Purpose 2.
  it('reads the marching orders again after another device’s change of one', async () => {
    const t = await open();
    const order = world.tables.marching_orders.find((o) => o.campaign_id === t.campaign);
    await act(async () => {
      const set = await world.db.rpc('set_marching_order' as never, { campaign: t.campaign, new_rows: [[t.ash], [t.wren]], seen_version: Number(order?.version ?? 1), party_group: 1 } as never).setHeader('x-grimoire-command', other('marching.set'));
      expect(set.error).toBeNull();
    });
    await waitFor(() => expect(t.reads.of(ORDERS)).toBeGreaterThan(0), { timeout: 3000 });
    const people = () => screen.getAllByRole('button', { name: /^(Wren|Ash)/ }).map((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').slice(0, 3));
    await waitFor(() => expect(people().slice(0, 2)).toEqual(['Ash', 'Wre']));
  });

  // Purpose 3.
  it('reads each of them again on coming back to the app', async () => {
    const t = await open();
    act(() => void window.dispatchEvent(new Event('online')));
    await settle();
    for (const name of [ORDERS, SETTINGS, NAME]) expect({ name, read: t.reads.of(name) > 0 }).toEqual({ name, read: true });
  });

  // Purpose 4.
  it('shows a new caller as soon as the command has answered', async () => {
    const t = await open();
    await t.user.click(screen.getByRole('button', { name: 'Caller: No caller' }));
    await t.user.click(screen.getByRole('button', { name: 'Elect caller' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Elect caller' }));
    await t.user.click(sheet.getByRole('button', { name: 'Ash' }));
    // Well before a line of the log could bring it (400 ms).
    await waitFor(() => expect(screen.getByRole('button', { name: /^Caller: Ash/ })).toBeTruthy(), { timeout: 300 });
  });
});
