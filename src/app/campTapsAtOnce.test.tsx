// @vitest-environment jsdom
// Review S1 of the device copy loop (PR 908; DC8 #894; pst-2, pst-8; page 71's states, approved 2026-12-06): on a
// player's own Scene, on the campaign store, a camp tap and a marching move show at once and are never held back by the
// one before. Purposes:
//   1. A camp tap shuts its sheet at the tap, and a second camp tap while the first waits is sent after it, not dropped.
//   2. The camp step a tap waits on gets the dashed "waiting" tag after a second (pst-2).
//   3. A camp tap that went back fades its step's line (pst-8).
//   4. A second marching move while the first waits is sent after it, not dropped.
//   5. The marching order a move waits on gets the "waiting" tag after a second.
// Invented rules, items and names only.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { CampEntry } from '../modules/expedition/camp.ts';
import type { CampRow } from '../modules/expedition/campPlay.ts';
import { readExploration } from '../modules/expedition/modes.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampCard } from './CampCard.tsx';
import type { CampaignSetting } from './campaignSetting.ts';
import { campInfo } from './campView.ts';
import { MarchingOrder } from './MarchingOrder.tsx';
import { registerStorePredictions } from './storePredictions.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let unregister: () => void = () => undefined;
beforeEach(() => {
  unregister = registerStorePredictions();
});
afterEach(() => {
  unregister();
  cleanup();
  vi.restoreAllMocks();
});

/** A promise the test settles by hand. */
function deferred<T>() {
  let settle: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => (settle = done));
  return { promise, settle };
}

// The camp card, on a stand-in database (as campCard.test.tsx).
const rules = {
  id: 'reed-rules',
  name: 'Reedwalk rules',
  time: { roundSeconds: 6, turnMinutes: 10, dayHours: 24 },
  exploration: {
    modes: [
      {
        id: 'roam',
        name: 'Roaming',
        step: { value: 1, unit: 'day' },
        procedure: [],
        camp: {
          procedure: [{ id: 'setup', name: 'Pitch camp', icon: 'camp', kind: 'note', note: 'Find dry ground.' }],
          fire: { lightTypeId: 'reed-fire' },
          cooking: { portions: 2, bonus: [] },
        },
      },
    ],
  },
};
const exploration = readExploration([rules]);
const setting = {
  rulesSets: [rules],
  all: [{ kind: 'lightType', packEntryId: 'reed-fire', data: { id: 'reed-fire', name: 'Reed fire', duration: 2, unit: 'hour', fuelItemId: 'bog-wood' } }],
  items: [],
} as unknown as CampaignSetting;
const sam: CurrentUser = { id: 'sam', roles: { camp: 'player' } };
const campaign = { id: 'camp', name: 'The Ash Barrows', role: 'player' as const, line: null };
const camp: CampRow = { id: 'camp-1', campaignId: 'camp', expeditionId: 'exp', group: 1, day: 0, quick: false, fireTypeId: 'reed-fire', fireName: 'Reed fire', fuelItem: 'bog-wood', appliedAt: null, createdBy: 'gm' };
const members = [{ id: 'reed', name: 'Reed the Ferrywarden', ownerUserId: 'sam' }];
const packLines = [{ id: 'wood', campaign_id: 'camp', actor_id: 'reed', location_id: null, name: 'Bog-wood bundle', category: 'gear', stack: 1, qty: 3, item_data: {}, source_entry_id: 'bog-wood', approval: 'approved', version: 1 }];
const cooked: CampEntry = { id: 'cook-reed', campId: 'camp-1', kind: 'cook', actorId: 'reed', qty: 2, seconds: 0, at: 0, lineId: null, foodName: null, foodKind: null, fromPot: false, outcome: null, detail: [], createdBy: null, createdAt: '' };

function table() {
  const chain: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'order', 'limit', 'in']) chain[m] = () => chain;
  chain.maybeSingle = async () => ({ data: null, error: null });
  chain.then = (resolve: (v: unknown) => void) => resolve({ data: packLines, error: null });
  return chain;
}

/** The camp card on the store, its eat answered when the test says; every other request at once. */
function showCamp(eat: Promise<unknown>) {
  const rpc = vi.fn((name: string) => (name === 'eat_at_camp' ? eat : Promise.resolve({ data: { id: `entry-${name}`, camp_id: 'camp-1' }, error: null })));
  const db = { rpc, from: () => table() } as unknown as Db;
  const info = campInfo({ setting, mode: exploration.modes[0]!, modes: exploration.modes, units: campaignUnits(null, [rules]), choices: {}, gm: false })!;
  render(
    <ToastHost>
      <CampCard db={db} user={sam} campaign={campaign} groupLabel={null} info={info} camp={camp} entries={[cooked]} members={members} now={0} hour={3600} onChanged={() => undefined} {...({ atOnce: true } as object)} />
    </ToastHost>,
  );
  return rpc;
}

const stepOf = (name: string) => screen.getByText(name, { selector: '.camp__name' }).closest('li')!;

async function eatFromPot() {
  await userEvent.click(screen.getByRole('button', { name: 'Eat' }));
  const sheet = await screen.findByRole('dialog', { name: 'What does Reed the Ferrywarden eat?' });
  const pot = (await within(sheet).findAllByRole('button')).find((b) => b.classList.contains('camp__food') && b.textContent?.startsWith('A portion from the pot'))!;
  await userEvent.click(pot);
}

describe('camp taps on the store (review S1)', () => {
  it.fails('shuts the sheet at the tap, and sends a second camp tap after the first instead of dropping it', async () => {
    const eat = deferred<unknown>();
    const rpc = showCamp(eat.promise);
    await eatFromPot();
    // Shut at the tap: the answer has not come.
    expect(screen.queryByRole('dialog', { name: 'What does Reed the Ferrywarden eat?' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Add firewood from packs' }));
    const fuel = await screen.findByRole('dialog', { name: 'Add firewood from packs' });
    await userEvent.click(await within(fuel).findByRole('button', { name: 'Put on the fire' }));
    eat.settle({ data: { id: 'meal-reed', camp_id: 'camp-1' }, error: null });
    await waitFor(() => expect(rpc.mock.calls.map(([name]) => name)).toContain('add_camp_fuel'));
  });

  it.fails('tags the step a camp tap waits on "waiting" after a second', async () => {
    const eat = deferred<unknown>();
    showCamp(eat.promise);
    await eatFromPot();
    await waitFor(() => expect(within(stepOf('Eat')).getByText('waiting')).toBeTruthy(), { timeout: 2500 });
  });

  it.fails('fades the step of a camp tap that went back', async () => {
    showCamp(Promise.resolve({ data: null, error: { message: 'The camp has packed up.' } }));
    await eatFromPot();
    await waitFor(() => expect(stepOf('Eat').querySelector('.value-return')).not.toBeNull());
  });
});

// The marching order, on the fake database (as marchingOrder.test.tsx), with set_marching_order held by the test.
let world: FakeWorld;

function marchingTable() {
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const samId = world.addPerson('sam@lantern.example', 'Sam');
  const jo = world.addPerson('jo@lantern.example', 'Jo');
  const campaignId = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaignId, 'Wren', { ownerId: samId });
  const ash = world.addCharacter(campaignId, 'Ash', { ownerId: jo });
  world.addMember(campaignId, samId, 'player', wren);
  world.addMember(campaignId, jo, 'player', ash);
  world.signInAs(samId);
  const user = { id: samId, roles: { [campaignId]: 'player' } } as CurrentUser;
  return { campaignId, user };
}

/** Holds each set_marching_order until `release` is called, in order. */
function holdMoves() {
  const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const gates: (() => void)[] = [];
  const sent: unknown[] = [];
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    const call = real(name, args) as { setHeader?: (...a: unknown[]) => unknown; abortSignal?: (s: AbortSignal) => unknown; then: PromiseLike<unknown>['then'] };
    if (name !== 'set_marching_order') return call;
    sent.push(args);
    const gate = deferred<void>();
    gates.push(() => gate.settle());
    const held = {
      setHeader: (...a: unknown[]) => (call.setHeader?.(...a), held),
      abortSignal: (s: AbortSignal) => (call.abortSignal?.(s), held),
      then: (done?: (v: unknown) => unknown, failed?: (e: unknown) => unknown) => gate.promise.then(() => call).then(done, failed),
    };
    return held;
  }) as never);
  return { sent, release: () => gates.shift()?.() };
}

function showMarching(t: ReturnType<typeof marchingTable>) {
  render(
    <ToastHost>
      <MarchingOrder db={world.db} user={t.user} campaign={{ id: t.campaignId, name: 'The Ash Barrows', role: 'player', line: null }} />
    </ToastHost>,
  );
}

const marchingRows = () =>
  within(screen.getByRole('list', { name: 'Marching order, front to back' }))
    .getAllByRole('listitem')
    .map((row) => within(row).getAllByRole('button').map((b) => b.getAttribute('aria-label')?.split(/[,.]/)[0]));

describe('marching moves on the store (review S1)', () => {
  it.fails('sends a second move after the first instead of dropping it', async () => {
    const t = marchingTable();
    showMarching(t);
    await waitFor(() => expect(marchingRows()).toEqual([['Ash'], ['Wren']]));
    const moves = holdMoves();
    const user = userEvent.setup();
    screen.getByRole('slider', { name: 'Move Wren' }).focus();
    await user.keyboard('{ArrowUp}');
    await waitFor(() => expect(marchingRows()).toEqual([['Wren'], ['Ash']]));
    screen.getByRole('slider', { name: 'Move Wren' }).focus();
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(marchingRows()).toEqual([['Ash'], ['Wren']]));
    moves.release();
    await waitFor(() => expect(moves.sent).toHaveLength(2));
    moves.release();
  });

  it.fails('tags the marching order "waiting" while a move waits a second', async () => {
    const t = marchingTable();
    showMarching(t);
    await waitFor(() => expect(marchingRows()).toEqual([['Ash'], ['Wren']]));
    const moves = holdMoves();
    const user = userEvent.setup();
    screen.getByRole('slider', { name: 'Move Wren' }).focus();
    await user.keyboard('{ArrowUp}');
    const order = screen.getByRole('region', { name: 'Marching order' });
    await waitFor(() => expect(within(order).getByText('waiting')).toBeTruthy(), { timeout: 2500 });
    moves.release();
  });
});
