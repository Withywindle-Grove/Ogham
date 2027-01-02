// @vitest-environment jsdom
// The arrival in a town on the screens (#2252; docs/specs/town.md, TWN6 and L11; mockups M103 to M105, approved 2026-12-27),
// on the stand-in database. Invented places, people and words only (hard rule 2). In plain words:
//   * before the party is there, a player's device has nothing of the town; then the name for players alone, and none of
//     the pack's own words, also after it closed (L11);
//   * a player's tap closes it on that device alone, and it stays closed there; the GM's answer ends it for all;
//   * a device that opens later, or has an old answer kept, shows no arrival that was answered;
//   * End expedition ends the expedition at the town, from any tab, and its Undo brings the arrival back;
//   * the campaign's first start in a town shows it too, and its End and its Undo work there (#2844);
//   * with a split party it asks first, for the other group comes to the town too (twn-87);
//   * a refused Not now says why, and the arrival stays;
//   * the GM's device makes the players' copy of the picture, once; with none, the skyline stands;
//   * two groups in two towns: the oldest arrival first;
//   * what a person was typing under it is still there after it.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { undoEvent } from '../core/undo.ts';
import { startNight } from '../modules/expedition/groupNights.ts';
import { forgetPackPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { startExpedition } from '../modules/expedition/play.ts';
import { arrivalNotNow } from '../modules/expedition/townArrival.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { lettersOnLine, TownArrival } from './TownArrival.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
const TOLD = 'The Reed Landing';
const NEVER = ['Smugglers Reach', 'reach-town', 'reach-art', 'Oarless', '48213', 'Lamps over black water'];
const FEN = { id: 'fen', name: 'The Pale Fen', type: 'region' };
const TOWN = {
  id: 'reach-town',
  name: 'Smugglers Reach',
  type: 'area',
  parentId: 'fen',
  settlement: { size: 'Oarless village', population: 48213, arrival: 'reach-art' },
  playerView: { name: TOLD },
  gm: { text: { blocks: [{ id: 'water', p: 'Lamps over black water.' }] } },
};
const FORD = { id: 'ford', name: 'Heron Ford', type: 'location', settlement: { size: 'hamlet' } };
const HUT = { id: 'heron-hut', name: 'Heron Hut', type: 'location' };

let world: FakeWorld;
let campaign: string;
let gm: CurrentUser;
let people: Record<'sam' | 'jo', CurrentUser & { actor: string }>;

/** A command by the GM; who is signed in now stays so. */
async function asGm(command: { name: string }, input: unknown) {
  const was = (await world.db.auth.getUser()).data.user?.id;
  world.signInAs(gm.id);
  const done = await runCommand(registry, world.db, gm, command as never, input as never);
  if (was) world.signInAs(was);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
}
const goTo = (place: { id: string; name: string }, group = 1) => asGm(setPlace, { campaignId: campaign, group, name: '', packEntry: { packId: 'pack-reed', packEntryId: place.id, name: place.name, data: place } });
const waitingId = () => String(world.tables.town_arrivals!.find((t) => t.answered_at === null)!.arrival_id);
const notNow = () => asGm(arrivalNotNow, { campaignId: campaign, arrivalId: waitingId() });
const answers = () => world.tables.town_arrivals!.map((t) => t.answered_at !== null);
const underWay = () => world.tables.expeditions.some((e) => e.campaign_id === campaign && e.ended_at === null && !e.undone);

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  forgetPackPlaces();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  URL.createObjectURL = vi.fn(() => 'blob:the-art');
  URL.revokeObjectURL = vi.fn();
  const gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  gm = { id: gmId, roles: { [campaign]: 'gm' } } as CurrentUser;
  const join = (name: string, character: string) => {
    const user = world.addPerson(`${name.toLowerCase()}@lantern.example`, name);
    const actor = world.addCharacter(campaign, character, { ownerId: user });
    world.addMember(campaign, user, 'player', actor);
    return { id: user, roles: { [campaign]: 'player' }, actor } as CurrentUser & { actor: string };
  };
  people = { sam: join('Sam', 'Wren'), jo: join('Jo', 'Ash') };
  world.signInAs(gmId);
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
  for (const data of [FEN, TOWN, FORD, HUT]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
  await world.db.storage.from('pack-files').upload('pack-reed/reach-art', new Blob(['lamps over black water'], { type: 'image/png' }));
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { mode: 'adventure' });
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  await goTo(HUT);
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

/** The arrival over a field, as a screen of the app holds it. */
function open(who: CurrentUser) {
  world.signInAs(who.id);
  return render(
    <ToastHost>
      <TownArrival db={world.db} user={who} campaign={{ id: campaign, role: who === gm ? 'gm' : 'player' }}>
        <input aria-label="Notes" />
      </TownArrival>
    </ToastHost>,
  );
}
const arrival = () => screen.queryByRole('dialog', { name: /The Reed Landing|Smugglers Reach|Heron Ford/ });
const shows = async (name: string) => {
  const found = await screen.findByRole('dialog', { name });
  return within(found);
};
const gone = () => waitFor(() => expect(arrival()).toBeNull());
/** Everything a device holds that a person could look into. */
const onDevice = () => document.documentElement.innerHTML + JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
/** Long enough for a read, had one been on its way. */
const settle = () => act(() => new Promise((done) => setTimeout(done, 400)));

describe('what a player’s device has of the town (L11)', () => {
  // Purpose (L11): nothing of the town before the party is there; then its name for players and the date, and nothing else.
  it('has nothing before, the name for players on arrival, and nothing of the pack’s own words then or after', async () => {
    const { container } = open(people.sam);
    await settle();
    expect(arrival()).toBeNull();
    for (const word of [TOLD, ...NEVER]) expect(onDevice()).not.toContain(word);
    await act(() => goTo(TOWN));
    const found = await shows(TOLD);
    expect(await found.findByText(/^Day 1/)).toBeTruthy();
    expect(found.queryByText('The Pale Fen')).toBeNull();
    for (const word of NEVER) expect(onDevice()).not.toContain(word);
    fireEvent.click(screen.getByRole('dialog', { name: TOLD }));
    await gone();
    expect(container.isConnected).toBe(true);
    for (const word of [TOLD, ...NEVER]) expect(onDevice()).not.toContain(word);
  });
});

describe('who closes it', () => {
  // Purpose (TWN6): a player's tap is their device's alone, and holds when it is opened again; no button of the GM's is there.
  it('closes for one player only by a tap, and stays closed there', async () => {
    await goTo(TOWN);
    const first = open(people.sam);
    const found = await shows(TOLD);
    expect(found.queryByRole('button', { name: /End expedition|Not now/ })).toBeNull();
    fireEvent.click(found.getByRole('heading', { name: TOLD }));
    await gone();
    first.unmount();
    const again = open(people.sam);
    await settle();
    expect(arrival()).toBeNull();
    again.unmount();
    open(people.jo);
    await shows(TOLD);
    expect(answers()).toEqual([false]);
  });

  // Purpose (the last review, 25): a date that could not be read says so; Try again reads it, and closes nothing for a player.
  it('says that the date could not be read, and Try again does not close it', async () => {
    await goTo(TOWN);
    const from = world.db.from.bind(world.db) as unknown as (table: string) => unknown;
    let broken = true;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      if (table !== 'campaigns' || !broken) return from(table);
      const failed = { data: null, error: { message: 'Failed to fetch' } };
      const chain: unknown = new Proxy(() => undefined, { get: (_, key) => (key === 'then' ? (ok: (v: unknown) => unknown) => Promise.resolve(failed).then(ok) : () => chain), apply: () => chain });
      return chain;
    }) as unknown as typeof world.db.from);
    open(people.sam);
    const found = await shows(TOLD);
    expect(await found.findByText('Couldn’t read the date. Check your connection and try again.')).toBeTruthy();
    broken = false;
    fireEvent.click(found.getByRole('button', { name: 'Try again' }));
    expect(await found.findByText(/^Day 1/)).toBeTruthy();
    expect(found.queryByText(/Couldn’t read/)).toBeNull();
    expect(arrival()).not.toBeNull();
  });

  // Purpose (TWN6): the GM's Not now ends it on a player's open device, and the expedition goes on.
  it('ends for a player when the GM answers', async () => {
    await goTo(TOWN);
    open(people.sam);
    await shows(TOLD);
    await act(() => notNow());
    await gone();
    expect(underWay()).toBe(true);
  });

  // Purpose (TWN6): the GM's own screen has the place's own name, its region and the two buttons; Not now takes it away.
  it('shows the GM the two answers, and Not now ends it', async () => {
    await goTo(TOWN);
    open(gm);
    const found = await shows('Smugglers Reach');
    expect(found.getByText('The Pale Fen')).toBeTruthy();
    expect(found.getAllByRole('button').map((b) => b.textContent)).toEqual(['Not now', 'End expedition']);
    // A tap on the picture, and Escape, are no answer.
    fireEvent.click(screen.getByRole('dialog', { name: 'Smugglers Reach' }));
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Smugglers Reach' }), { key: 'Escape' });
    expect(arrival()).toBeTruthy();
    fireEvent.click(found.getByRole('button', { name: 'Not now' }));
    await gone();
    expect(answers()).toEqual([true]);
  });

  // Purpose: a Not now that the database refuses says why at its button, and the arrival stays to be answered.
  it('says why Not now was refused, and stays', async () => {
    await goTo(TOWN);
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (name === 'arrival_not_now' ? Promise.resolve({ data: null, error: { message: 'The lamp went out.', code: 'P0001' } }) : rpc(name, args)) });
    open(gm);
    fireEvent.click((await shows('Smugglers Reach')).getByRole('button', { name: 'Not now' }));
    expect(await screen.findByText('The lamp went out.')).toBeTruthy();
    expect(arrival()).toBeTruthy();
    expect(answers()).toEqual([false]);
  });
});

describe('a device that opens later', () => {
  // Purpose (TWN6): what the device kept from before is not shown, only a fresh answer: an answered arrival never comes back.
  it('shows no arrival from what it kept, and none that was answered', async () => {
    await goTo(TOWN);
    const before = open(people.sam);
    await shows(TOLD);
    before.unmount();
    await notNow();
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    let answer = () => undefined as void;
    const held = new Promise<void>((done) => (answer = done));
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (name.endsWith('_for_players') ? held.then(() => rpc(name, args)) : rpc(name, args)) });
    open(people.sam);
    await settle();
    expect(arrival()).toBeNull();
    answer();
    await settle();
    expect(arrival()).toBeNull();
  });
});

describe('the picture', () => {
  // Purpose (criterion 4): the GM's device shows the pack's picture and makes the players' copy, once; players read the copy.
  it('is the pack’s for the GM and its copy for players', async () => {
    await goTo(TOWN);
    const first = open(gm);
    await shows('Smugglers Reach');
    await waitFor(() => expect(document.querySelector('.arrival__picture')?.getAttribute('src')).toBe('blob:the-art'));
    await waitFor(() => expect(world.tables.town_arrivals![0]!.players_copy).toBeTruthy());
    const copy = String(world.tables.town_arrivals![0]!.players_copy);
    first.unmount();
    const again = open(gm);
    await shows('Smugglers Reach');
    await settle();
    expect(world.tables.assets.filter((a) => a.campaign_id === campaign)).toHaveLength(1);
    again.unmount();
    open(people.sam);
    await shows(TOLD);
    await waitFor(() => expect(document.querySelector('.arrival__picture')?.getAttribute('src')).toContain(copy));
  });

  // Purpose: a copy that could not be tied to the arrival at first is tied a moment later, and is not made twice.
  it('makes the players’ copy again after a fault, once', async () => {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    let faults = 1;
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (name === 'add_arrival_picture' && faults-- > 0 ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : rpc(name, args)) });
    await goTo(TOWN);
    open(gm);
    await shows('Smugglers Reach');
    await waitFor(() => expect(world.tables.town_arrivals![0]!.players_copy).toBeTruthy(), { timeout: 6000 });
    expect(faults).toBeLessThan(0);
    expect(world.tables.assets.filter((a) => a.campaign_id === campaign)).toHaveLength(1);
  }, 10_000);

  // Purpose (TWN6, "No art"): a town with no picture, or one whose picture can't be read, stands on the drawn skyline.
  it('is the skyline where there is none', async () => {
    await goTo(FORD);
    open(gm);
    await shows('Heron Ford');
    await settle();
    expect(document.querySelector('.arrival .skyline')).toBeTruthy();
    expect(document.querySelector('.arrival__picture')).toBeNull();
  });
});

describe('over the page', () => {
  // Purpose (criterion 8): it takes nothing typed away, a letter typed on can't close it, and the field has the keys again.
  it('leaves what a person was typing as it was', async () => {
    open(people.sam);
    const user = userEvent.setup();
    const field = screen.getByLabelText<HTMLInputElement>('Notes');
    await user.type(field, 'Three herrings');
    await act(() => goTo(TOWN));
    await shows(TOLD);
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: TOLD }));
    await user.keyboard(' {Enter}x');
    expect(arrival()).toBeTruthy();
    await user.keyboard('{Escape}');
    await gone();
    expect(field.value).toBe('Three herrings');
    await waitFor(() => expect(document.activeElement).toBe(field));
  });

  // Purpose: what takes the keys under it by itself (a pop-up that opens there) has them only after it: Enter must press
  // no button that nobody sees.
  it('keeps the keys from what opens under it', async () => {
    await goTo(TOWN);
    open(people.sam);
    await shows(TOLD);
    const field = screen.getByLabelText<HTMLInputElement>('Notes');
    act(() => field.focus());
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: TOLD }));
    await userEvent.setup().keyboard('{Escape}');
    await gone();
    await waitFor(() => expect(document.activeElement).toBe(field));
  });

  // Purpose: with the keyboard alone a player reaches a way to close it.
  it('has a Close for the keyboard', async () => {
    await goTo(TOWN);
    open(people.sam);
    await shows(TOLD);
    const user = userEvent.setup();
    await user.tab();
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close');
    await user.keyboard('{Enter}');
    await gone();
  });
});

describe('two groups in two towns', () => {
  // Purpose (criterion 5): the arrival that came first is shown first; the next one stands after its answer.
  it('shows the oldest first, then the next', async () => {
    world.tables.actors.find((a) => a.id === people.jo.actor)!.group_number = 2;
    await goTo(HUT, 2);
    await goTo(TOWN, 1);
    await goTo(FORD, 2);
    world.signInAs(gm.id);
    render(<input aria-label="Notes" />);
    screen.getByLabelText('Notes').focus();
    render(
      <TownArrival db={world.db} user={gm} campaign={{ id: campaign, role: 'gm' }}>
        {null}
      </TownArrival>,
    );
    const first = await shows('Smugglers Reach');
    fireEvent.click(first.getByRole('button', { name: 'Not now' }));
    const second = await shows('Heron Ford');
    expect(screen.queryByRole('dialog', { name: 'Smugglers Reach' })).toBeNull();
    // The keys go back to where they were before the first.
    fireEvent.click(second.getByRole('button', { name: 'Not now' }));
    await gone();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Notes')));
  });
});

describe('End expedition, in the whole app', () => {
  async function openApp() {
    world.signInAs(gm.id);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    return user;
  }

  // Purpose (TWN6): it ends the expedition at this town with its toast, and the Undo brings the expedition and its arrival back.
  it('ends the expedition at the town, and its Undo shows the arrival again', async () => {
    const user = await openApp();
    await screen.findByRole('region', { name: 'Time' });
    await act(() => goTo(TOWN));
    await user.click((await shows('Smugglers Reach')).getByRole('button', { name: 'End expedition' }));
    await gone();
    expect(underWay()).toBe(false);
    const toast = (await screen.findByText(/^Expedition ended\./)).closest<HTMLElement>('.toast')!;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(underWay()).toBe(true));
    await shows('Smugglers Reach');
  });

  /** The campaign's first expedition, just begun in the town: the one of this file's start never was. */
  async function firstStart() {
    for (const trip of world.tables.expeditions) trip.undone = true;
    const town = world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === TOWN.id && !p.undone)!;
    await asGm(startExpedition, { campaignId: campaign, mode: 'wilderness', placeId: town.id });
  }
  /** The start's own line in the log, undone by the GM. */
  const undoStart = async () => {
    const line = world.tables.events.filter((e) => e.campaign_id === campaign && e.type === 'expedition.start').at(-1)!;
    expect(await undoEvent(registry, world.db, gm, campaign, String(line.id), null)).toMatchObject({ ok: true });
  };

  // Purpose (#2844): the campaign's first start in a town shows the GM the arrival. End expedition ends it there with no
  // time gone; the Undo of the end, and then of the start itself, work after the device made the players' picture.
  it('shows at the campaign’s first start in a town; End works there, and both Undos', async () => {
    await goTo(TOWN);
    await firstStart();
    const user = await openApp();
    await waitFor(() => expect(world.tables.town_arrivals!.some((t) => t.players_copy && t.answered_at === null)).toBe(true));
    await user.click((await shows('Smugglers Reach')).getByRole('button', { name: 'End expedition' }));
    await waitFor(() => expect(underWay()).toBe(false));
    expect(asks()).toBeNull();
    const toast = (await screen.findByText(/^Expedition ended\./)).closest<HTMLElement>('.toast')!;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(underWay()).toBe(true));
    await shows('Smugglers Reach');
    await act(() => undoStart());
    expect(underWay()).toBe(false);
    await gone();
  });

  // Purpose (#2844): a party that is split at the first start comes to the town together, so End expedition moves nobody
  // and asks nothing.
  it('asks nothing at the first start of a split party', async () => {
    await split();
    await goTo(TOWN);
    await firstStart();
    const user = await openApp();
    await user.click((await shows('Smugglers Reach')).getByRole('button', { name: 'End expedition' }));
    await waitFor(() => expect(underWay()).toBe(false));
    expect(asks()).toBeNull();
    await gone();
  });

  /** Jo's character goes with Group 2, which stands at the hut. */
  async function split() {
    world.tables.party_groups.push({ id: 'group-2', campaign_id: campaign, number: 2 });
    world.tables.party_group_members.push({ id: people.jo.actor, actor_id: people.jo.actor, campaign_id: campaign, group_number: 2, version: 1 });
    await goTo(HUT, 2);
  }
  /** End expedition on the arrival, tapped; the pop-up that asks. */
  async function endAsks(user: ReturnType<typeof userEvent.setup>) {
    await user.click((await shows('Smugglers Reach')).getByRole('button', { name: 'End expedition' }));
    return within(await screen.findByRole('dialog', { name: 'End expedition?' }));
  }
  const asks = () => screen.queryByRole('dialog', { name: 'End expedition?' });

  // Purpose (twn-87): with a split party it says that the other group comes too, and ends nothing before the answer; Cancel
  // and Escape leave the arrival as it was, with the keys on its button.
  it('asks first when the party is split, and Cancel changes nothing', async () => {
    await split();
    const user = await openApp();
    await act(() => goTo(TOWN));
    const ask = await endAsks(user);
    expect(ask.getByText('The party is split. Group 2 also comes to Smugglers Reach.')).toBeTruthy();
    expect(underWay()).toBe(true);
    await user.click(ask.getByRole('button', { name: 'Cancel' }));
    expect(asks()).toBeNull();
    await endAsks(user);
    await user.keyboard('{Escape}');
    expect(asks()).toBeNull();
    expect(arrival()).toBeTruthy();
    expect(underWay()).toBe(true);
    expect(answers()).toEqual([false]);
    await waitFor(() => expect(document.activeElement?.textContent).toBe('End expedition'));
  });

  // Purpose (twn-87): the answer ends it at the town for both groups, from another tab too, and the Undo puts the other
  // group back where it was.
  it('brings the other group there on the answer, with its Undo', async () => {
    await split();
    const user = await openApp();
    await openTab(user, 'Rules');
    await act(() => goTo(TOWN));
    const standsAt = (group: number) => {
      const newest = world.tables.group_places.filter((v) => v.campaign_id === campaign && v.group_number === group && !v.undone).at(-1)!;
      return world.tables.places.find((p) => p.id === newest.place_id)!.name;
    };
    expect(standsAt(2)).toBe('Heron Hut');
    await user.click((await endAsks(user)).getByRole('button', { name: 'End expedition' }));
    await gone();
    expect(asks()).toBeNull();
    expect(underWay()).toBe(false);
    expect(standsAt(2)).toBe('Smugglers Reach');
    const toast = (await screen.findByText(/^Expedition ended\./)).closest<HTMLElement>('.toast')!;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(underWay()).toBe(true));
    expect(standsAt(2)).toBe('Heron Hut');
  });

  // Purpose (twn-87): what opens under the arrival by itself takes no keys while it asks, nor after Cancel; and the question
  // goes when the groups join up on another device, and does not come back untapped.
  it('keeps the keys while it asks, and stops asking when the groups join up', async () => {
    await split();
    await goTo(TOWN);
    open(gm);
    const user = userEvent.setup();
    const ask = await endAsks(user);
    act(() => screen.getByLabelText('Notes').focus());
    expect(asks()!.contains(document.activeElement)).toBe(true);
    await user.click(ask.getByRole('button', { name: 'Cancel' }));
    expect(document.activeElement?.textContent).toBe('End expedition');
    await endAsks(user);
    const member = world.tables.party_group_members.find((m) => m.actor_id === people.jo.actor)!;
    member.group_number = 1;
    await act(() => goTo(HUT, 2));
    await waitFor(() => expect(asks()).toBeNull());
    member.group_number = 2;
    await act(() => goTo(HUT, 2));
    await settle();
    expect(asks()).toBeNull();
    expect(arrival()).toBeTruthy();
  });

  // Purpose (twn-87): it asks only when the end moves a group: not when the other group stands in that town already.
  it('asks nothing when the other group is in the town already', async () => {
    await split();
    await goTo(TOWN, 2);
    const user = await openApp();
    await user.click((await shows('Smugglers Reach')).getByRole('button', { name: 'Not now' }));
    await gone();
    await act(() => goTo(TOWN));
    await user.click((await shows('Smugglers Reach')).getByRole('button', { name: 'End expedition' }));
    await waitFor(() => expect(underWay()).toBe(false));
    expect(asks()).toBeNull();
  });

  // Purpose (twn-87): one who stayed behind in a town keeps a group's number, but the end moves them nowhere, so it asks
  // nothing for them.
  it('asks nothing for one who stayed behind', async () => {
    await split();
    const hut = world.tables.group_places.find((v) => v.campaign_id === campaign)!.place_id;
    const trip = world.tables.expeditions.find((e) => e.campaign_id === campaign)!;
    const then = '2026-10-18T12:00:00Z';
    world.tables.character_settlements.push({ id: 'stay-jo', campaign_id: campaign, actor_id: people.jo.actor, place_id: hut, spot: null, expedition_id: null, left_by: null, undone: false, created_at: then, updated_at: then, version: 1 });
    trip.who_went = [people.sam.actor];
    const user = await openApp();
    await act(() => goTo(TOWN));
    await user.click((await shows('Smugglers Reach')).getByRole('button', { name: 'End expedition' }));
    await waitFor(() => expect(underWay()).toBe(false));
    expect(asks()).toBeNull();
    expect(world.tables.group_places.filter((v) => v.group_number === 2 && !v.undone).at(-1)!.place_id).toBe(hut);
  });

  // Purpose: a group that sleeps through the night holds the end, as on the Scene, or it gets no morning; also from another
  // tab, where the time strip has read no night yet. The arrival stays and says why, with the hour that the night ends (#2424).
  it('waits for the night of another group, from another tab too', async () => {
    await split();
    await asGm(startNight, { campaignId: campaign, group: 2, endsAt: 30_000 });
    const user = await openApp();
    await openTab(user, 'Rules');
    await act(() => goTo(TOWN));
    await user.click((await endAsks(user)).getByRole('button', { name: 'End expedition' }));
    expect(await screen.findByText(/rests until 08:20\. End the night there first, or put it away\./)).toBeTruthy();
    expect(underWay()).toBe(true);
    expect(arrival()).toBeTruthy();
  });

  // Purpose (the brief, "on any tab"): the arrival stands over the Rules too, and its End goes to the Scene and ends there.
  it('ends it from another tab', async () => {
    const user = await openApp();
    await openTab(user, 'Rules');
    await act(() => goTo(TOWN));
    await user.click((await shows('Smugglers Reach')).getByRole('button', { name: 'End expedition' }));
    await waitFor(() => expect(underWay()).toBe(false));
    await gone();
    expect(await screen.findByText(/^Expedition ended\./)).toBeTruthy();
  });
});

// Purpose: the name's size follows its longest line on three lines at most, and never less than a whole word.
it('counts the letters on the name’s longest line', () => {
  expect(lettersOnLine('Heron')).toBe(5);
  expect(lettersOnLine('The Reed Landing')).toBe(14);
  expect(lettersOnLine('Sallowmere-under-the-Seven-Lanterns, Where the Old Causeway Meets the Lake')).toBe(25);
  expect(lettersOnLine('Oarlessandeverdampening Reach')).toBe(23);
});
