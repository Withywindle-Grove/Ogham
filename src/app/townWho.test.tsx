// @vitest-environment jsdom
// Who is in an encounter in a town (#2278; docs/specs/town.md, TWN13; mockup M130, approved 2026-12-27), in the whole app
// on the stand-in database. Invented places, tables and creatures only (hard rule 2). In plain words:
//   * between expeditions the GM picks who is in it: those at the place on the page are picked at the start, and nobody
//     picked is refused with the approved words; ✕ starts nothing and records nothing;
//   * from Start an encounter its run opens at the first question, also at a place that is not in the campaign yet;
//   * a row rolled on the town's table, and Fight on a creature of the place, waits as an encounter with those picked;
//   * it waits on through the start of an expedition;
//   * on an expedition nobody is asked, and what is kept is what was kept before.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { forgetPackPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { startExpedition } from '../modules/expedition/play.ts';
import { moveInTown } from '../modules/expedition/townWhere.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { TOWN_WHO_WORDS } from './TownWho.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gm: CurrentUser;
let campaign: string;
let people: Record<'wren' | 'reed' | 'ash', { user: string; actor: string }>;

const TOWN = { id: 'reedmouth', name: 'Reedmouth', type: 'area', settlement: { size: 'small town' }, encounterCheck: { chance: { die: 'd6', on: [1] }, tableId: 'on-the-quay' }, gm: { text: { blocks: [{ id: 'streets', p: 'Mud streets and reed roofs.' }] } } };
const DOCKS = { id: 'docks', name: 'The Eel Docks', key: '2', type: 'location', parentId: 'reedmouth', contents: [{ kind: 'monster', statBlockId: 'dock-thief', count: 2 }], gm: { text: { blocks: [{ id: 'planks', p: 'Wet planks and rope.' }, { id: 'thieves', title: 'Danger', box: [{ p: 'Two thieves wait here.' }, { statLine: 'Dock thief: armour 6.', statBlockId: 'dock-thief' }], tap: { fight: ['dock-thief'] } }] } } };

const entry = (kind: string, data: Record<string, unknown> & { id: string; name: string }) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind, pack_entry_id: data.id, name: data.name, data });
const asGm = async (command: { name: string }, input: unknown) => {
  const done = await runCommand(registry, world.db, gm, command as never, input as never);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
};
const go = (who: (keyof typeof people)[], to: string | null) => asGm(moveInTown, { campaignId: campaign, who: who.map((w) => ({ id: people[w].actor, campaignId: campaign, ownerUserId: people[w].user })), to });

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  forgetPackPlaces();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  const gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  gm = { id: gmId, roles: { [campaign]: 'gm' } } as CurrentUser;
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const jo = world.addPerson('jo@lantern.example', 'Jo');
  const actor = (name: string, user: string) => ({ user, actor: world.addCharacter(campaign, name, { ownerId: user, approval: 'approved' }) });
  people = { wren: actor('Wren', sam), reed: actor('Reed', sam), ash: actor('Ash', jo) };
  world.addMember(campaign, sam, 'player', people.wren.actor);
  world.addMember(campaign, jo, 'player', people.ash.actor);
  world.signInAs(gmId);
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-12-01T00:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
  entry('location', TOWN);
  entry('location', DOCKS);
  entry('rulesSet', { id: 'reed-rules', name: 'Reed rules', betweenAdventures: { checks: [{ id: 'quay', name: 'Trouble on the quay' }] } });
  entry('table', { id: 'on-the-quay', name: 'On the quay', die: 'd4', rows: [{ min: 1, max: 2, result: 'A ferryman who wants his pole back' }, { min: 3, max: 4, result: 'Dock thief', count: '2', statBlockId: 'dock-thief' }] });
  entry('statBlock', { id: 'dock-thief', name: 'Dock thief', description: 'Quick hands, wet boots.' });
});
afterEach(cleanup);

type User = ReturnType<typeof userEvent.setup>;
/** The party in Reedmouth, on an expedition or after it, its GM's page open. */
async function openTown({ trip = false }: { trip?: boolean } = {}): Promise<User> {
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  await world.db.rpc('start_session' as never, { campaign } as never);
  await asGm(setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: TOWN.id, name: TOWN.name, data: TOWN } });
  if (!trip) {
    const on = world.tables.expeditions.find((e) => e.campaign_id === campaign && !e.ended_at && !e.undone)!;
    await world.db.rpc('end_expedition' as never, { expedition: String(on.id), seen_version: Number(on.version) } as never);
    await go(['wren', 'reed'], 'place:docks');
  }
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await screen.findByText('Mud streets and reed roofs.');
  return user;
}
async function readDocks(user: User) {
  await user.click(await screen.findByRole('button', { name: 'Places' }));
  await user.click(await screen.findByRole('button', { name: /The Eel Docks/ }));
  await screen.findByText('Wet planks and rope.');
}
async function encounterPopUp(user: User) {
  await user.click(screen.getByRole('button', { name: /^Encounter(: a check is due)?$/ }));
  return within(await screen.findByRole('dialog', { name: 'Encounter' }));
}
/** Start an encounter, with the two thieves of the docks. */
async function startWithThieves(user: User) {
  await user.click((await encounterPopUp(user)).getByRole('button', { name: 'Start an encounter' }));
  await user.click(await screen.findByRole('checkbox', { name: /Dock thief/ }));
  await user.click(screen.getByRole('button', { name: 'Start encounter' }));
}
const whoSheet = async () => within(await screen.findByRole('dialog', { name: TOWN_WHO_WORDS.title }));
const picked = (sheet: ReturnType<typeof within>) => sheet.getAllByRole('button', { pressed: true }).map((b: HTMLElement) => b.getAttribute('aria-label'));
const waits = () => world.tables.waiting_encounters.filter((w) => !w.undone);

describe('Who is in it?, between expeditions', () => {
  // Purpose (M130; the ticket's docks): those at the place on the page are picked, it is made where the campaign has it not
  // yet, and the run opens at its first question for those picked alone.
  it('picks those at the docks, and opens the run at Surprise', async () => {
    const user = await openTown();
    await readDocks(user);
    expect(world.tables.places.some((p) => p.pack_entry_id === 'docks')).toBe(false);
    await startWithThieves(user);
    const sheet = await whoSheet();
    expect(picked(sheet)).toEqual(['Reed', 'Wren']);
    await user.click(sheet.getByRole('button', { name: 'Reed' }));
    await user.click(sheet.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('dialog', { name: 'Surprise' })).toBeTruthy();
    const docks = world.tables.places.find((p) => p.pack_entry_id === 'docks');
    expect(waits()).toMatchObject([{ who: [people.wren.actor], place_id: docks?.id, expedition_id: null }]);
  });

  // Purpose (M130): on the town's own page those who are at no place of it are picked; nobody is refused; ✕ starts nothing.
  it('refuses nobody, and ✕ starts nothing', async () => {
    const user = await openTown();
    await user.click((await encounterPopUp(user)).getByRole('button', { name: 'Encounters' }));
    await user.click(await screen.findByRole('radio', { name: /Dock thief/ }));
    let sheet = await whoSheet();
    expect(picked(sheet)).toEqual(['Ash']);
    await user.click(sheet.getByRole('button', { name: 'Ash' }));
    await user.click(sheet.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText(TOWN_WHO_WORDS.nobody)).toBeTruthy();
    await user.keyboard('{Escape}');
    sheet = await whoSheet();
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: TOWN_WHO_WORDS.title })).toBeNull());
    expect([waits(), world.tables.check_results]).toEqual([[], []]);
  });

  // Purpose: a row rolled for the town's check waits with those picked, and its panel stands over the page.
  it('queues a row rolled for those picked', async () => {
    const user = await openTown();
    await user.click((await encounterPopUp(user)).getByRole('button', { name: 'Encounters' }));
    await user.click(await screen.findByRole('radio', { name: /Dock thief/ }));
    await user.click((await whoSheet()).getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(waits()).toMatchObject([{ who: [people.ash.actor], expedition_id: null }]));
    expect(world.tables.check_results).toMatchObject([{ outcome: 'hit', secret: true, check_key: expect.stringMatching(/^town:.*:quay$/) as string }]);
    expect(await screen.findByRole('button', { name: /Start encounter/ })).toBeTruthy();
  });

  // Purpose: a Danger box at a place read in the town, and Fight on its creature, ask too; the panel opens over the page with no run.
  it('asks at a Danger box, and at Fight on its creature', async () => {
    const user = await openTown();
    await readDocks(user);
    await user.click(await screen.findByRole('button', { name: 'Open the encounter: Dock thief' }));
    await user.click((await whoSheet()).getByRole('button', { name: 'Close' }));
    await user.click(await screen.findByRole('button', { name: /^Dock thief/ }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Dock thief' })).getByRole('button', { name: 'Fight' }));
    await user.click((await whoSheet()).getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(waits()).toMatchObject([{ who: [people.reed.actor, people.wren.actor] }]));
    expect(await screen.findByRole('button', { name: /Start encounter/ })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Surprise' })).toBeNull();
  });

  // Purpose: it waits until the GM ends it, also when the party sets out meanwhile.
  it('waits on when an expedition starts', async () => {
    const user = await openTown();
    await readDocks(user);
    await startWithThieves(user);
    await user.click((await whoSheet()).getByRole('button', { name: 'Next' }));
    await screen.findByRole('dialog', { name: 'Surprise' });
    cleanup();
    const docks = String(world.tables.places.find((p) => p.pack_entry_id === 'docks')!.id);
    await asGm(startExpedition, { campaignId: campaign, mode: 'dungeon', placeId: docks });
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    expect((await screen.findAllByText(/Dock thief/)).length).toBeGreaterThan(0);
    expect(await screen.findByRole('button', { name: /^(Start encounter|Again)$/ })).toBeTruthy();
  });
});

describe('Who is in it?, on an expedition', () => {
  // Purpose (the ticket: on an expedition nothing changes): nobody is asked, and the encounter is the group's.
  it('asks nobody', async () => {
    const user = await openTown({ trip: true });
    await user.click((await encounterPopUp(user)).getByRole('button', { name: 'Encounters' }));
    await user.click(await screen.findByRole('radio', { name: /Dock thief/ }));
    await waitFor(() => expect(waits()).toHaveLength(1));
    expect(screen.queryByRole('dialog', { name: TOWN_WHO_WORDS.title })).toBeNull();
    expect(waits()[0]!.who ?? null).toBeNull();
    expect(waits()[0]!.expedition_id).not.toBeNull();
  });
});
