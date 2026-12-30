// @vitest-environment jsdom
// The GM's page on the campaign store (#2301, parent #2298): PartyGroups draws the GM's place page from the one read of
// his Scene (public.scene_for_gm, #2300), as a player's page does from theirs.
// Purposes, in plain words:
//   1. Log lines that keep coming while reads are slow do not hold the new place back: it is drawn with the first answer
//      that has it, and no line makes the page start again.
//   2. The new place's name is on the page while the setting's rules are still out.
//   3. The page sends none of its own reads of the place, on the open and after a move.
//   4. A refresh that fails keeps the page and shows Try again, which reads the Scene again; a first read that fails
//      says so; an answer without the pieces (an older copy on the device) draws no place with its eyes shut.
// A day of travel, whose rows are read beside the page, is in travelCard.test.tsx.
// Invented names only.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { encodeEventTag } from '../core/eventTags.ts';
import { addPiece, forgetPackPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { PartyGroups } from './PartyGroups.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  forgetPackPlaces();
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const FERRY = 'The Moth Ferry';
const STAIR = 'The Eel Stair';
const LAMP = 'A green lamp swings over the water.';
const UNREAD = "Couldn't load the party's groups. Check your connection and try again.";
const wait = (ms: number) => act(async () => new Promise((done) => setTimeout(done, ms)));

/** The GM at a ferry made by hand, on a dungeon expedition with Wren. */
async function table() {
  const gm = world.addPerson('ines@marsh.example', 'Ines');
  const sam = world.addPerson('sam@marsh.example', 'Sam');
  const campaign = world.addCampaign('The Reed Fords', gm);
  world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam }));
  world.signInAs(gm);
  const me = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  const tag = encodeEventTag({ type: 'expedition.start', level: 'simple', requestId: crypto.randomUUID() });
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never).setHeader('x-grimoire-command', tag);
  // The GM's other device, whose changes the page hears of.
  const other = { rpc: world.db.rpc.bind(world.db), from: world.db.from.bind(world.db) } as unknown as FakeWorld['db'];
  const run = async <I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I) => {
    const done = await runCommand(registry, other, me, command, input);
    if (!done.ok) throw new Error(done.message);
    return done.value;
  };
  const moveTo = (name: string) => run(setPlace, { campaignId: campaign, group: 1, name });
  await moveTo(STAIR);
  const stair = String(world.tables.places.find((p) => p.name === STAIR)!.id);
  await run(addPiece, { campaignId: campaign, placeId: stair, kind: 'description', text: LAMP });
  await moveTo(FERRY);
  const open = () =>
    render(
      <ToastHost>
        <CampaignLog db={world.db} user={me} campaignId={campaign}>
          <PartyGroups db={world.db} user={me} campaign={{ id: campaign, name: 'The Reed Fords', role: 'gm', line: null }} />
        </CampaignLog>
      </ToastHost>,
    );
  return { campaign, me, moveTo, open };
}

/** The page's own requests from now on, by name; `before` may hold one back or answer in its place. */
function watchReads(before: (name: string) => Promise<unknown> | null = () => null) {
  const names: string[] = [];
  const own = () => (new Error().stack ?? '').includes('fakeDb.ts');
  const later = <Q extends { then: unknown }>(query: Q, name: string): Q => {
    const then = (query.then as (...a: unknown[]) => unknown).bind(query);
    query.then = (done: unknown, failed: unknown) => {
      const held = before(name);
      return held ? held.then((instead) => (instead === undefined ? then(done, failed) : (done as (x: unknown) => unknown)(instead))) : then(done, failed);
    };
    return query;
  };
  const from = world.db.from.bind(world.db) as (t: string) => { select: (c?: string) => { then: unknown } };
  const rpc = world.db.rpc.bind(world.db) as (n: string, a: unknown) => { then: unknown };
  vi.spyOn(world.db, 'from').mockImplementation(((name: string) => {
    const query = from(name);
    if (own()) return query;
    const select = query.select.bind(query);
    query.select = (columns?: string) => {
      names.push(`${name}:${columns ?? '*'}`);
      return later(select(columns), `${name}:${columns ?? '*'}`);
    };
    return query;
  }) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    if (own()) return rpc(name, args);
    names.push(name);
    const query = rpc(name, args);
    const held = before(name);
    return held ? held.then((instead) => instead ?? query) : query;
  }) as never);
  return names;
}
const heading = (name: string) => screen.findByRole('heading', { name }, { timeout: 4000 });

describe("the GM's page on the campaign store (#2301)", () => {
  // Purpose 1.
  it('shows the new place with the first answer that has it, though log lines keep coming and reads are slow', async () => {
    const t = await table();
    t.open();
    await heading(FERRY);
    await wait(600);
    // Every read takes a quarter of a second, and another device writes a line three times in each second.
    watchReads(() => new Promise((done) => setTimeout(done, 250)));
    await act(() => t.moveTo(STAIR));
    let stop = false;
    const lines = (async () => {
      while (!stop) {
        await new Promise((done) => setTimeout(done, 330));
        await world.db.rpc('advance_clock' as never, { campaign: t.campaign, seconds: 60 } as never);
        world.tables.events.push({ ...world.tables.events.at(-1)!, id: `line-${crypto.randomUUID()}`, seq: Number(world.tables.events.at(-1)!.seq) + 1 });
        window.dispatchEvent(new Event('online'));
      }
    })();
    try {
      await waitFor(() => expect(screen.getByRole('heading', { name: STAIR })).toBeTruthy(), { timeout: 1500 });
    } finally {
      stop = true;
      await act(() => lines);
    }
  });

  // Purpose 2.
  it("draws the new place's name while the setting's rules are held back", async () => {
    const t = await table();
    const names = watchReads((name) => (name === 'campaign_rules' ? new Promise(() => undefined) : null));
    t.open();
    await waitFor(() => expect(names).toContain('campaign_rules'));
    await heading(FERRY);
    await act(() => t.moveTo(STAIR));
    await heading(STAIR);
  });

  // Purpose 3.
  it('sends none of its own reads of the place, on the open and after a move', async () => {
    const t = await table();
    const names = watchReads();
    t.open();
    await heading(FERRY);
    await act(() => t.moveTo(STAIR));
    await heading(STAIR);
    await wait(600);
    const own = ['place_notes', 'place_pieces', 'piece_shows', 'groups_meeting', 'group_places:id, campaign_id, expedition_id, group_number, place_id, shown, created_at'];
    expect(names.filter((n) => own.some((o) => n === o || n.startsWith(`${o}:`)))).toEqual([]);
    expect(names.filter((n) => n === 'scene_for_gm').length).toBeGreaterThan(0);
  });

  // Purpose 4.
  it('keeps the page and shows Try again when a refresh fails, and says so when the first read does', async () => {
    const t = await table();
    let broken = false;
    watchReads((name) => (broken && name === 'scene_for_gm' ? Promise.resolve({ data: null, error: { message: 'cut' } }) : null));
    t.open();
    await heading(FERRY);
    broken = true;
    await act(() => t.moveTo(STAIR));
    expect(await screen.findByText(UNREAD, {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByRole('heading', { name: FERRY })).toBeTruthy();
    broken = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    await heading(STAIR);
    expect(screen.queryByText(UNREAD)).toBeNull();
  });

  // Purpose 4.
  it('says it could not load when the first read fails, and Try again reads it', async () => {
    const t = await table();
    let broken = true;
    watchReads((name) => (broken && name === 'scene_for_gm' ? Promise.resolve({ data: null, error: { message: 'cut' } }) : null));
    t.open();
    expect(await screen.findByText(UNREAD, {}, { timeout: 4000 })).toBeTruthy();
    broken = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    await heading(FERRY);
  });

  // Purpose 4.
  it('draws no place from an answer without its pieces', async () => {
    const t = await table();
    const whole = (await world.db.rpc('scene_for_gm' as never, { campaign: t.campaign } as never)) as unknown as { data: { parts: Record<string, unknown> } };
    const { place_pieces: _without, ...parts } = whole.data.parts;
    expect(_without).toBeDefined();
    watchReads((name) => (name === 'scene_for_gm' ? Promise.resolve({ data: { ...whole.data, parts }, error: null }) : null));
    t.open();
    await wait(300);
    expect(screen.queryByRole('heading', { name: FERRY })).toBeNull();
    expect(screen.getByLabelText('Loading the marching order')).toBeTruthy();
  });
});
