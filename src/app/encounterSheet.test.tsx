// @vitest-environment jsdom
// The Encounter tile's sheet and its glow (scene-build SB7, "The tile"; #1678; page 97, frames 97-G11, 97-G12 and 97-G45,
// approved 2026-12-21), clicked through the whole GM's Scene against the stand-in database. Location's own rules are in
// meetAtPlace.test.tsx. Invented rules and names only. In plain words:
//   * the sheet opens on Table each time: the chance and when, over the table in force, with no title drawn;
//   * a row's tap answers the check that is due, else makes a check now, and the encounter waits; its Undo puts back only a
//     check that was due; with no wandering check to make the row is kept as rolled by hand;
//   * the table is the due check's, else the place's own, else the mode's; a due check with no table opens where it waits;
//   * in a split party the row answers its own group's check;
//   * at a place in two regions both regions' tables are offered, none picked for the GM; no player is sent their names (#2434);
//   * a row that leads to another table opens it, with Back;
//   * the table has its own line and the book's bold words (#2368); a row whose encounter was resolved is marked, and no
//     other; it can be tapped again;
//   * Ad-hoc is under construction; while the session is paused a row says why;
//   * the tile glows for an encounter check that is due, and for nothing else.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { undoLatest } from '../core/undo.ts';
import * as encounterPlay from '../modules/expedition/encounterPlay.ts';
import { startEncounter, toWaitingEncounter } from '../modules/expedition/encounterPlay.ts';
import { setPlace } from '../modules/expedition/placePlay.ts';
import * as placeRules from '../modules/expedition/placeRules.ts';
import { startExpedition } from '../testing/depart.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { encounterTile, nextStep } from '../testing/nextStep.ts';
import { openDue, openWaiting } from '../testing/openWaiting.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { REGIONS_UNREAD } from './EncounterTables.tsx';
import { CHECK_HELD } from './sceneMove.tsx';
import { whyNotUndone } from './undoWords.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const WANDER = { id: 'wander', name: 'Wandering things', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] }, onHit: { tableId: 'shallows' } };
/** A second wandering check, not due in the first two turns, on the deeps' table. */
const PROWL = { id: 'prowl', name: 'Prowlers', every: { value: 9, unit: 'turn' }, chance: { die: 'd6', on: [1] }, onHit: { tableId: 'deeps' } };
/** A check of the mode that is no encounter: lamp smoke. */
const SMOKE = { id: 'smoke', name: 'Lamp smoke', every: { value: 1, unit: 'turn' }, chance: { die: 'd6', on: [1] } };

/** The shallows' table: a row of a creature, and one that leads to the deeps'. */
const SHALLOWS: Record<string, unknown> = { die: 'd6', rows: [{ min: 1, max: 3, result: 'Bog lurkers' }, { min: 4, max: 6, result: 'Something deeper', tableId: 'deeps' }] };

/** Invented rules: a creeping mode with these checks, the shallows' table and the deeps', and the regions' tables. */
async function scene(checks: Record<string, unknown>[] = [WANDER], shallows = SHALLOWS, regionalTables: Record<string, unknown> = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    wildEncounters: { regionalTables },
    exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: checks.map((c) => ({ id: c.id, name: c.name, icon: c.id === 'smoke' ? 'light' : 'monster', kind: 'check', checkId: c.id })), checks }] },
  });
  entry('table', 'shallows', 'Shallow things', shallows);
  entry('table', 'deeps', 'Deep things', { die: 'd6', rows: [{ min: 1, max: 6, result: 'Lantern eels' }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Scene');
  await user.click(await screen.findByRole('button', { name: 'Start session' }));
  await screen.findByText('Session 1');
  await startExpedition(user);
  await screen.findByRole('heading', { name: 'Creeping, turn 1' });
  return { user, campaign, gm };
}

type User = Awaited<ReturnType<typeof scene>>['user'];
async function open(user: User) {
  await user.click(await encounterTile());
  return within(await screen.findByRole('dialog', { name: 'Encounter' }));
}
/** A row of the sheet's table. */
const row = (sheet: ReturnType<typeof within>, name: RegExp) => sheet.getByRole('radio', { name });
/** Two turns on: the wandering check comes due. */
async function twoTurns(user: User) {
  await user.click(await nextStep());
  await screen.findByRole('heading', { name: 'Creeping, turn 2' });
  await user.click(await nextStep());
  await screen.findByRole('heading', { name: 'Creeping, turn 3' });
}
/** The party at an invented place of the pack, with this rule of its own. */
async function standAt(campaign: string, id: string, rule: Record<string, unknown>, regionalTables?: Record<string, unknown>) {
  const data = { id, name: id, type: 'location', ...rule };
  world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: 'location', pack_entry_id: id, name: id, data });
  const gm = { id: String(world.tables.campaigns.find((c) => c.id === campaign)!.created_by), roles: { [campaign]: 'gm' } } as CurrentUser;
  const moved = await runCommand(createAppRegistry(), world.db, gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-fen', packEntryId: id, name: id, data }, regionalTables });
  if (!moved.ok) throw new Error(moved.message);
}
const glowing = async () => (await encounterTile()).getAttribute('aria-label') === 'Encounter: a check is due';
const waitingNow = () => world.tables.waiting_encounters.filter((w) => !w.undone && w.state === 'waiting');
/** The checks recorded and not taken back: an encounter whose check is taken back waits no more. */
const checksKept = () => world.tables.check_results.filter((r) => !r.undone).length;

describe('The Encounter tile’s sheet, Table', () => {
  // Purpose (97-G11; #1745): it opens on Table, whichever tab was left open: the chance and when it is rolled over the
  // table in force, no title drawn, and nothing written by opening it.
  it('opens on Table each time, the chance over the table in force', async () => {
    const { user } = await scene();
    const events = world.tables.events.length;
    let sheet = await open(user);
    expect(sheet.getByRole('button', { name: 'Table' }).getAttribute('aria-pressed')).toBe('true');
    expect(sheet.getByText(/1 in 6, every 2 turns\./)).toBeTruthy();
    expect(row(sheet, /Bog lurkers/)).toBeTruthy();
    expect(sheet.queryByRole('heading',{ name: 'Encounter' })).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Ad-hoc' }));
    expect(sheet.getByText('Under construction')).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    sheet = await open(user);
    expect(sheet.getByRole('button', { name: 'Table' }).getAttribute('aria-pressed')).toBe('true');
    expect(world.tables.events).toHaveLength(events);
  });

  // Purpose: with a check due, a row answers that check: the encounter waits, and the tile stops glowing; the toast's Undo
  // takes the encounter back and the check is due again.
  it('answers the check that is due, and Undo puts it back', async () => {
    const { user } = await scene();
    await twoTurns(user);
    await waitFor(async () => expect(await glowing()).toBe(true));
    await user.click(row(await open(user), /Bog lurkers/));
    expect(screen.queryByRole('dialog', { name: 'Encounter' })).toBeNull();
    await waitFor(() => expect(waitingNow()).toHaveLength(1));
    await waitFor(async () => expect(await glowing()).toBe(false));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(checksKept()).toBe(0));
    await waitFor(async () => expect(await glowing()).toBe(true));
  });

  // Purpose: with none due, a row makes the check now: the encounter waits; its Undo takes it back and leaves no check due.
  it('makes a check now with none due, and Undo leaves none due', async () => {
    const { user } = await scene();
    expect(await glowing()).toBe(false);
    const sheet = await open(user);
    // The party has no place yet: Location says so at once, never "Still reading".
    await user.click(sheet.getByRole('button', { name: 'Location' }));
    expect(await sheet.findByText('Nobody to meet here.')).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Table' }));
    await user.click(row(sheet, /Bog lurkers/));
    await waitFor(() => expect(waitingNow()).toHaveLength(1));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(checksKept()).toBe(0));
    expect(await glowing()).toBe(false);
  });

  // Purpose: a row that leads to another table opens it in the sheet, writing nothing; Back returns to the first; the row
  // tapped there is the one kept.
  it('opens the table a row leads to, with Back', async () => {
    const { user } = await scene();
    const sheet = await open(user);
    expect(sheet.queryByRole('button', { name: 'Back' })).toBeNull();
    const events = world.tables.events.length;
    await user.click(row(sheet, /Something deeper/));
    expect(row(sheet, /Lantern eels/)).toBeTruthy();
    expect(world.tables.events).toHaveLength(events);
    await user.click(sheet.getByRole('button', { name: 'Back' }));
    expect(row(sheet, /Bog lurkers/)).toBeTruthy();
    await user.click(row(sheet, /Something deeper/));
    await user.click(row(sheet, /Lantern eels/));
    await waitFor(() => expect(waitingNow()).toHaveLength(1));
    expect(world.tables.check_results.map((r) => String(r.row_text)).join()).toContain('Lantern eels');
  });

  // Purpose: with two wandering checks and none due, the row answers the check that rolls the table picked, not the first.
  it('answers the check whose table was picked', async () => {
    const { user } = await scene([WANDER, PROWL]);
    const sheet = await open(user);
    expect(row(sheet, /Bog lurkers/)).toBeTruthy();
    await user.click(within(sheet.getByRole('group', { name: 'Which table' })).getByRole('button', { name: 'Deep things' }));
    await user.click(row(sheet, /Lantern eels/));
    await waitFor(() => expect(checksKept()).toBe(1));
    expect(JSON.stringify(world.tables.check_results)).toContain('Prowlers');
  });

  // Purpose: the check that is due leads: its table opens, though another check of the mode stands first.
  it('opens on the table of the check that is due', async () => {
    const { user } = await scene([PROWL, WANDER]);
    expect(row(await open(user), /Lantern eels/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await twoTurns(user);
    await waitFor(async () => expect(await glowing()).toBe(true));
    const sheet = await open(user);
    expect(row(sheet, /Bog lurkers/)).toBeTruthy();
    expect(sheet.queryByRole('group', { name: 'Which table' })).toBeNull();
  });

  // Purpose (pf-12b): with none due, a place whose own check names a table shows that one alone, not the mode's.
  it('shows a place’s own table alone', async () => {
    const { user, campaign } = await scene();
    await standAt(campaign, 'quay', { encounterCheck: { name: 'Quay check', when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] }, onHit: { tableId: 'deeps' } } });
    await screen.findByText('quay');
    const sheet = await open(user);
    expect(await sheet.findByRole('radio', { name: /Lantern eels/ })).toBeTruthy();
    expect(sheet.queryByRole('group', { name: 'Which table' })).toBeNull();
  });

  // Purpose: where no wandering check can be made now (one of the day; the clock starts at midnight), the row is kept as rolled by hand: no
  // check and no encounter.
  it('keeps the row as rolled by hand with no wandering check to make', async () => {
    const { user } = await scene([{ ...WANDER, onlyAt: 'day' }]);
    await user.click(row(await open(user), /Bog lurkers/));
    await waitFor(() => expect(world.tables.events.some((e) => e.type === 'tables.readByHand')).toBe(true));
    expect(checksKept()).toBe(0);
    expect(waitingNow()).toHaveLength(0);
  });

  // Purpose: a check that is due and rolls no table has none for the sheet to show, so the tile's tap opens it where it
  // waits, with its Hit; with none due the tile opens its sheet, which says that there is no table.
  it('opens a due check with no table where it waits', async () => {
    const { user } = await scene([{ ...WANDER, onHit: undefined }]);
    expect((await open(user)).getByText('No encounter table here.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await twoTurns(user);
    await waitFor(async () => expect(await glowing()).toBe(true));
    await user.click(await encounterTile());
    expect(within(await screen.findByRole('dialog', { name: /^(Notices|Urgent)$/ })).getByRole('button', { name: /^Hit/ })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Encounter' })).toBeNull();
  });

  // Purpose: in a split party the row answers the check of the group whose page it is; the other group's stays due.
  it('answers its own group’s check in a split party', async () => {
    const { user, campaign, gm } = await scene();
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const jo = world.addPerson('jo@lantern.example', 'Jo');
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    const ash = world.addCharacter(campaign, 'Ash', { ownerId: jo });
    world.addMember(campaign, sam, 'player', wren);
    world.addMember(campaign, jo, 'player', ash);
    cleanup();
    world.signInAs(jo);
    const split = await world.db.rpc('choose_party_group', { actor: ash });
    if (split.error) throw new Error(split.error.message);
    world.signInAs(gm);
    window.history.replaceState(null, '', '/');
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await screen.findByRole('heading', { name: 'Creeping, turn 1' });
    await twoTurns(user);
    await waitFor(async () => expect(await glowing()).toBe(true));
    await user.click(row(await open(user), /Bog lurkers/));
    await waitFor(async () => expect(await glowing()).toBe(false));
    await waitFor(() => expect(checksKept()).toBe(1));
    expect(JSON.stringify(world.tables.check_results)).toContain('Wandering things, Group 1');
    await openWaiting(user, /^Wandering things, Group 2/);
  });

  // Purpose: while the session is paused the sheet reads, and a row says why it can't be taken; nothing is written.
  it('says why from the row while the session is paused', async () => {
    const { user, campaign } = await scene();
    const session = world.tables.sessions.find((s) => s.campaign_id === campaign)!;
    await world.db.rpc('end_session', { campaign, session: String(session.id) });
    cleanup();
    window.history.replaceState(null, '', '/');
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    const sheet = await open(user);
    await user.click(await sheet.findByRole('radio', { name: /Bog lurkers/ }));
    expect(await screen.findByText(CHECK_HELD)).toBeTruthy();
    expect(waitingNow()).toHaveLength(0);
  });
});

describe('A place that lies in two regions (#2434)', () => {
  const REGIONS = { reeds: 'shallows', tarn: 'deeps' };
  const BY_REGION = { ...WANDER, onHit: { regionTables: true } };
  const inRegions = () => scene([BY_REGION], SHALLOWS, REGIONS);
  const BOTH = { encounterCheck: { tableRef: 'pack-fen:shallows', alsoTableRefs: ['pack-fen:deeps'] } };
  const pressed = (sheet: ReturnType<typeof within>) => within(sheet.getByRole('group', { name: 'Which table' })).getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')]);

  // Purpose: with the check due, both regions' tables stand in the row of choices, none picked, no row of either shown
  // and nothing written; the GM picks the second, and its row answers the check.
  it('offers both regions’ tables, and none is picked for the GM', async () => {
    const { user, campaign } = await inRegions();
    await standAt(campaign, 'ford', BOTH, REGIONS);
    expect(world.tables.places.find((p) => p.pack_entry_id === 'ford')!.region_id).toBe('reeds');
    await screen.findByText('ford');
    await twoTurns(user);
    await waitFor(async () => expect(await glowing()).toBe(true));
    const events = world.tables.events.length;
    const sheet = await open(user);
    expect(pressed(sheet)).toEqual([['Shallow things', 'false'], ['Deep things', 'false']]);
    expect(sheet.queryAllByRole('radio')).toHaveLength(0);
    expect(sheet.getByText(/1 in 6, every 2 turns\./)).toBeTruthy();
    expect(world.tables.events).toHaveLength(events);
    await user.click(sheet.getByRole('button', { name: 'Deep things' }));
    expect(pressed(sheet)).toEqual([['Shallow things', 'false'], ['Deep things', 'true']]);
    await user.click(row(sheet, /Lantern eels/));
    await waitFor(() => expect(waitingNow()).toHaveLength(1));
    expect(world.tables.check_results.map((r) => String(r.row_text)).join()).toContain('Lantern eels');
  });

  // Purpose: a row that says "roll on the region's table" says so and opens the table of the region the party is in, and
  // opens nothing while no region is known (#1997).
  it('opens the party’s region’s table from a row that leads to it', async () => {
    const local = { die: 'd6', rows: [{ min: 1, max: 6, result: 'Local folk', next: { regional: true } }] };
    const { user, campaign } = await scene([WANDER], local, REGIONS);
    let sheet = await open(user);
    expect(row(sheet, /^(?!.*opens).*Local folk/)).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await standAt(campaign, 'mere', { encounterCheck: { tableRef: 'pack-fen:deeps' } }, REGIONS);
    await screen.findByText('mere');
    sheet = await open(user);
    await user.click(await sheet.findByRole('radio', { name: /Local folk.*Deep things/ }));
    expect(row(sheet, /Lantern eels/)).toBeTruthy();
    expect(sheet.queryByRole('group', { name: 'Table by terrain' })).toBeNull();
  });

  // Purpose: a place in one region opens on its table, as before; so does the next place the party moves to from one in
  // two regions.
  it('opens on the region’s table at a place in one region', async () => {
    const { user, campaign } = await inRegions();
    await standAt(campaign, 'ford', BOTH, REGIONS);
    await screen.findByText('ford');
    await standAt(campaign, 'weir', { encounterCheck: { tableRef: 'pack-fen:shallows' } }, REGIONS);
    await screen.findByText('weir');
    const sheet = await open(user);
    expect(await sheet.findByRole('radio', { name: /Bog lurkers/ })).toBeTruthy();
    expect(sheet.queryByRole('group', { name: 'Which table' })).toBeNull();
    expect(sheet.queryByText(/Not in your setting rules/)).toBeNull();
  });

  // Purpose: a second table that no pack of the campaign has is named, in the words of the list of tables, and the first
  // region's table is open under it.
  it('names a second table that the setting rules don’t have', async () => {
    const { user, campaign } = await inRegions();
    await standAt(campaign, 'ford', { encounterCheck: { tableRef: 'pack-fen:shallows', alsoTableRefs: ['pack-fen:lost-hills'] } }, REGIONS);
    await screen.findByText('ford');
    const sheet = await open(user);
    expect(await sheet.findByText('Not in your setting rules: lost-hills. Read it from your book.')).toBeTruthy();
    expect(row(sheet, /Bog lurkers/)).toBeTruthy();
  });

  // Purpose: the full list that a Hit on the check's card opens holds both tables, each "this region", and calls neither
  // the likely one.
  it('lists both on a Hit, neither the likely one', async () => {
    const { user, campaign } = await inRegions();
    await standAt(campaign, 'ford', BOTH, REGIONS);
    await screen.findByText('ford');
    await twoTurns(user);
    const card = await waitFor(() => openDue(user, 'Wandering things'));
    await user.click(card.getByRole('button', { name: 'Hit, Wandering things' }));
    const list = within(await screen.findByRole('dialog', { name: 'Wandering things, Hit' }));
    expect(list.getByRole('button', { name: /^Shallow things, this region/ })).toBeTruthy();
    expect(list.getByRole('button', { name: /^Deep things, this region/ })).toBeTruthy();
  });

  // Purpose: while the place's pack entry is still being read, no table opens and none is likely; a check that fell due
  // meanwhile offers both once the place is read.
  it('picks no table while the place is still being read', async () => {
    const { user, campaign } = await inRegions();
    const real = placeRules.loadPlaceChain;
    let read: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (read = resolve));
    vi.spyOn(placeRules, 'loadPlaceChain').mockImplementation(async (...asked) => held.then(() => real(...asked)));
    await standAt(campaign, 'ford', BOTH, REGIONS);
    await screen.findByText('ford');
    await twoTurns(user);
    const sheet = await open(user);
    expect(sheet.getByText('Still reading the encounter tables.')).toBeTruthy();
    expect(sheet.queryAllByRole('radio')).toHaveLength(0);
    await user.click(sheet.getByRole('button', { name: /^Close/ }));
    const card = await waitFor(() => openDue(user, 'Wandering things'));
    await user.click(card.getByRole('button', { name: 'Hit, Wandering things' }));
    const list = within(await screen.findByRole('dialog', { name: 'Wandering things, Hit' }));
    expect(list.getByRole('button', { name: /^Shallow things, this region/ })).toBeTruthy();
    read();
    expect(await list.findByRole('button', { name: /^Deep things, this region/ })).toBeTruthy();
    expect(list.getByRole('button', { name: /^Shallow things, this region/ })).toBeTruthy();
  });

  // Purpose: when the place's pack entry can't be read, the region's table opens with a line that a second may be missing,
  // in the pop-up and in the list a Hit opens.
  it('says when the place could not be read', async () => {
    const { user, campaign } = await inRegions();
    vi.spyOn(placeRules, 'loadPlaceChain').mockResolvedValue(null);
    await standAt(campaign, 'ford', BOTH, REGIONS);
    await screen.findByText('ford');
    await twoTurns(user);
    const sheet = await open(user);
    expect(await sheet.findByText(REGIONS_UNREAD)).toBeTruthy();
    expect(row(sheet, /Bog lurkers/)).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: /^Close/ }));
    const card = await waitFor(() => openDue(user, 'Wandering things'));
    await user.click(card.getByRole('button', { name: 'Hit, Wandering things' }));
    const list = within(await screen.findByRole('dialog', { name: 'Wandering things, Hit' }));
    expect(await list.findByText(REGIONS_UNREAD)).toBeTruthy();
    expect(list.getByRole('button', { name: /^Shallow things, this region/ })).toBeTruthy();
  });

  // Purpose (hard rule 5): with the party there and a row of the second table played, no answer the stand-in gives a
  // player's Scene names either table, by its name, its id or the field that names it; the place itself is among them.
  it('sends no player the names of the tables', async () => {
    const { user, campaign } = await inRegions();
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    await standAt(campaign, 'ford', { ...BOTH, playerView: { text: 'Stones under fast water.' } }, REGIONS);
    await screen.findByText('ford');
    await twoTurns(user);
    const sheet = await open(user);
    await user.click(await sheet.findByRole('button', { name: 'Deep things' }));
    await user.click(row(sheet, /Lantern eels/));
    await waitFor(() => expect(waitingNow()).toHaveLength(1));
    cleanup();
    forgetCampaignSetting();
    world.signInAs(sam);
    window.history.replaceState(null, '', '/');
    const answers: unknown[] = [];
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => PromiseLike<unknown>;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args?: unknown) => {
      const asked = rpc(name, args);
      void Promise.resolve(asked).then((answer) => answers.push([name, answer]));
      return asked;
    }) as never);
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Scene');
    await screen.findByText(/Creeping, turn 3/);
    const kept = (await world.db.from('library_entries').select('*')) as { data: unknown };
    answers.push(kept.data);
    const sent = JSON.stringify(answers);
    expect(sent).toContain('Creeping');
    expect(sent).toContain('ford');
    for (const word of ['alsoTableRefs', 'pack-fen:deeps', 'Deep things', 'Shallow things']) expect(sent, word).not.toContain(word);
  });
});

describe('The rows already resolved, and the book’s marks (#2368)', () => {
  /** 20 rows, one a number; row 11 has a creature in bold. */
  const TWENTY = {
    die: 'd20',
    description: 'Roll 1d20 at each [[mark:i|turn]] of the tide.',
    rows: Array.from({ length: 20 }, (_, i) => ({ min: i + 1, max: i + 1, result: i === 10 ? '[[mark:b|Bog lurkers]] in the weed' : `Omen ${i + 1} of the marsh` })),
  };
  const resolvedRows = () => screen.queryAllByRole('radio', { name: /, resolved$/ }).map((r) => r.textContent);
  const gmOf = (campaign: string, gm: string) => ({ id: gm, roles: { [campaign]: 'gm' } }) as CurrentUser;

  /** Taps the row, and ends its encounter as Resolve encounter does; the card ended. */
  async function play(user: User, campaign: string, gm: string, name: RegExp) {
    await user.click(row(await open(user), name));
    await waitFor(() => expect(waitingNow()).toHaveLength(1));
    const hit = () => world.tables.check_results.find((r) => r.id === waitingNow()[0]!.check_result_id)!;
    await waitFor(() => expect(hit().roll).toBeTruthy());
    const encounter = toWaitingEncounter(waitingNow()[0]!);
    const ended = await runCommand(createAppRegistry(), world.db, gmOf(campaign, gm), startEncounter, { campaignId: campaign, encounter });
    if (!ended.ok) throw new Error(ended.message);
    return encounter;
  }

  // Purpose (F11, F24): over a table of 20 rows stand its title and its own line; its creature is bold; of three rows
  // played and ended, one with its end undone, the two that stand resolved are marked and no other, the one kept with the
  // pack's own id for the table (an older result) too; a resolved row is still a tap, and makes an encounter again.
  it('marks the rows resolved, not the one undone, and each stays a tap', async () => {
    const { user, campaign, gm } = await scene([WANDER], TWENTY);
    await play(user, campaign, gm, /^4 Omen/);
    await play(user, campaign, gm, /Bog lurkers in the weed/);
    const undone = await play(user, campaign, gm, /^17 Omen/);
    const failed = whyNotUndone(await undoLatest(createAppRegistry(), world.db, gmOf(campaign, gm), campaign, 'encounter.start', { table: 'waiting_encounters', id: undone.id }));
    expect(failed).toBeNull();
    const older = world.tables.check_results.find((r) => r.roll === '4')!;
    expect(older.table_id).toBe('entry-shallows');
    older.table_id = 'shallows';

    const sheet = await open(user);
    expect(sheet.getByRole('heading', { name: /Shallow things/ })).toBeTruthy();
    expect(sheet.getByText('turn', { selector: 'i' }).closest('p')!.textContent).toBe('Roll 1d20 at each turn of the tide.');
    expect(sheet.getAllByRole('radio')).toHaveLength(20);
    expect(sheet.getByText('Bog lurkers').tagName).toBe('B');
    await waitFor(() => expect(resolvedRows()).toHaveLength(2));
    expect(resolvedRows().join()).toMatch(/^4 Omen 4 of the marsh.*11 Bog lurkers in the weed/);

    const before = checksKept();
    await user.click(row(sheet, /^4 Omen/));
    await waitFor(() => expect(checksKept()).toBe(before + 1));
  });

  // Purpose: the rows already played are asked for as the sheet opens, never by the page; when the answer is a failure,
  // no row is marked and a row still answers the check.
  it('reads them as the sheet opens, and marks none when the read fails', async () => {
    const { user, campaign, gm } = await scene();
    await play(user, campaign, gm, /Bog lurkers/);
    const loads = vi.spyOn(encounterPlay, 'loadResolvedRows');
    await user.click(await nextStep());
    await screen.findByRole('heading', { name: 'Creeping, turn 2' });
    expect(loads).not.toHaveBeenCalled();
    world.failTable('check_results', 'The marsh ate the line.');
    const sheet = await open(user);
    expect(loads).toHaveBeenCalledTimes(1);
    expect(await loads.mock.results[0]!.value).toBeNull();
    expect(resolvedRows()).toEqual([]);
    world.failTable('check_results', null);
    await user.click(row(sheet, /Bog lurkers/));
    await waitFor(() => expect(waitingNow()).toHaveLength(1));
  });
});

describe('The Encounter tile’s glow', () => {
  // Purpose (SB7): a check that is due but is no encounter does not make the tile glow; the wandering one does.
  it('glows for an encounter check, not for another check', async () => {
    const { user } = await scene([SMOKE]);
    await twoTurns(user);
    await openWaiting(user, /^Lamp smoke/);
    expect(document.querySelector('.raised-tile[aria-label="Encounter: a check is due"]')).toBeNull();
  });

  // Purpose (SB7, the narrowest rule): the setting's check is due by the clock; at a place whose own rule says no
  // encounters the tile does not glow and the sheet shows no chance; at the same place with no rule of its own it does.
  it.each([
    ['no encounters here', { encounterCheck: { none: true } }, false],
    ['no rule of its own', {}, true],
  ])('at a place with %s, a due check glows: %s', async (_name, rule, glows) => {
    const { user, campaign } = await scene();
    await standAt(campaign, 'quay', rule);
    await twoTurns(user);
    await waitFor(async () => expect(await glowing()).toBe(glows));
    const sheet = await open(user);
    expect(sheet.queryByText(/1 in 6/) !== null).toBe(glows);
  });

  // Purpose (SB7, "not while encounters are off"): a check already due stops glowing once the party stands where a rule
  // says no encounters, though it stays on the card; back where there is no such rule, it glows again.
  it('stops glowing for a check already due where encounters are off', async () => {
    const { user, campaign } = await scene();
    await twoTurns(user);
    await waitFor(async () => expect(await glowing()).toBe(true));
    await standAt(campaign, 'quay', { encounterCheck: { none: true } });
    await waitFor(async () => expect(await glowing()).toBe(false));
    await standAt(campaign, 'pier', {});
    await waitFor(async () => expect(await glowing()).toBe(true));
  });
});
