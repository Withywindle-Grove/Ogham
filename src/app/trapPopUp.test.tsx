// @vitest-environment jsdom
// The trap's pop-up and "Who is caught?" (#1697; docs/specs/scene-build.md, SB24 and SB25; page 97, 97-G70 to 97-G75 and
// 97-G79, approved 2026-12-22): the whole GM page on the stand-in database, from the name in the place's text. Invented
// places, people and words only (hard rule 2). In plain words:
//   * nothing opens when the party comes in; the trap's name opens it, beside the row's own tap where it has one;
//   * the pop-up says the kind, the row's words, the chance only while it is armed, and the state; its eye is the row's;
//   * each tap of SB24's table does what the table says, once, with an Undo;
//   * "Who is caught?" takes hit points and puts effects on at Apply, or catches no one; the ✕ changes nothing;
//   * a refusal, a place read ahead, between expeditions and a failed read each say why.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { disarmTrap, rearmTrap, springTrap } from '../modules/expedition/trapState.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage, NOT_HERE, NOT_UNDER_WAY } from './GmPlacePage.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
let placeId: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const ids: Record<string, string> = {};

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.addMember(campaign, sam, 'player');
  world.signInAs(gmId);
  forgetPackPlaces();
  forgetCampaignSetting();
  for (const [name, kind] of [['Mutt', 'animal'], ['Tam', 'hireling'], ['Wren', 'pc'], ['Ash', 'pc']] as const) {
    ids[name] = world.addCharacter(campaign, name, { ownerId: sam, approval: 'approved' });
    Object.assign(world.tables.actors.find((a) => a.id === ids[name])!, { kind, hp_current: 9, hp_max: 9 });
  }
});
afterEach(cleanup);

const HAZARDS = [
  { name: 'Loose planks', row: 'planks', kind: 'room', chance: { die: 'd6', on: [1, 2] } },
  { name: 'Iron box', row: 'box', kind: 'treasure' },
  { name: 'A soft step', row: 'step' },
  { name: 'The wire', row: 'wire', kind: 'room' },
  { name: 'The gate', row: 'gate', kind: 'room' },
  { name: 'The rung', row: 'rung' },
  { name: 'Bad air', effect: 'The lamp burns low.' },
];
const BLOCKS = [
  { id: 'planks', lead: 'Loose planks', text: 'The third plank tips under a step.' },
  { list: ['The planks on either side are sound.'] },
  { id: 'box', title: 'Iron box', box: [{ p: 'A needle waits in the clasp.' }], tap: { item: 'box-of-iron' } },
  { id: 'step', p: 'The lowest step gives under a boot.' },
  { id: 'wire', table: { title: 'What the wire drops', die: 'd2', columns: ['d2', ''], rows: [['1', 'A net'], ['2', 'A bucket of eels']] } },
  { id: 'air', lead: 'Bad air', text: 'The lamp burns low.' },
  { id: 'gate', h: 'The sluice gate' },
  { id: 'rung', lead: 'Weak rung', text: 'It turns under a foot.' },
];
const rowOf = (name: string) => world.tables.actors.find((a) => a.id === ids[name])!;
const statuses = () => world.tables.character_statuses.filter((s) => !s.undone).map((s) => [Object.keys(ids).find((n) => ids[n] === s.actor_id), s.name, s.total_seconds]);
const changes = () => world.tables.trap_changes.filter((c) => !c.undone).map((c) => [c.row_id, c.state]);
const alerts = () => world.tables.trap_alerts;

/** The GM's page at the jetty; `between`: no expedition under way; `rules`: the pack has a rule on traps. */
async function atTheJetty({ between = false, rules = true } = {}) {
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, id: string, name: string, more: Record<string, unknown>) => {
    const data = { id, name, ...more };
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-reed', kind, pack_entry_id: id, name, data });
    return data;
  };
  const place = (id: string, name: string, key: string) => entry('location', id, name, { type: 'location', key, parentId: 'long-weir', hazards: HAZARDS, gm: { text: { blocks: BLOCKS } } });
  entry('location', 'long-weir', 'The Long Weir', { type: 'area' });
  const jetty = place('jetty', 'The Jetty', '1');
  place('sluice', 'The Sluice', '2');
  entry('item', 'box-of-iron', 'Box of iron', { description: 'Rusted shut.' });
  entry('condition', 'on-fire', 'On fire', { notes: 'It hurts.' });
  entry('condition', 'soaked', 'Soaked', { notes: 'Wet through.' });
  entry('condition', 'numb', 'Numb', { duration: { value: 1, unit: 'rest' } });
  entry('condition', 'dazed', 'Dazed', { duration: { value: 1, unit: 'rest' }, durationHidden: true });
  entry('condition', 'hexed', 'Hexed', { duration: { value: 1, unit: 'rest' }, gmOnly: ['duration'] });
  entry('gmReferencePanel', 'dark', 'In the dark', { title: 'In the dark', rulesFor: 'adventuring', entries: [{ heading: 'Light', text: 'A torch burns down.' }] });
  if (rules) entry('gmReferencePanel', 'traps', 'Traps', { title: 'Traps', rulesFor: 'adventuring', entries: [{ heading: 'Finding one', text: 'Prod the floor first.' }] });
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const trip = started.data!.id;
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: 'jetty', name: 'The Jetty', data: jetty } });
  if (!moved.ok) throw new Error(moved.message);
  const row = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
  placeId = row.place!.id;
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={gm()} campaignId={campaign}>
        <SceneWaitingProvider>
          <GmPlacePage db={world.db} user={gm()} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} expeditionId={between ? null : trip} group={1} groupLabel={null} row={row} recent={[]} units={TEST_UNITS} callerNow={noCaller} onChanged={() => undefined} />
        </SceneWaitingProvider>
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}
type User = Awaited<ReturnType<typeof atTheJetty>>;

const name = (of = 'Loose planks') => screen.findByRole('link', { name: `Open the trap: ${of}` });
const at = async (dialog: string | RegExp) => within(await screen.findByRole('dialog', { name: dialog }));
/** The trap's pop-up open, its state read. */
async function opened(user: User) {
  await user.click(await name());
  const popUp = await at('Room trap: Loose planks');
  await popUp.findByRole('button', { pressed: true });
  return popUp;
}
/** The row of its states: one is pressed, the state it is in. */
const states = (popUp: Awaited<ReturnType<typeof at>>) => within(popUp.getByRole('group', { name: 'The trap' })).getAllByRole('button');
const now = (popUp: Awaited<ReturnType<typeof at>>) => popUp.getByRole('button', { pressed: true }).textContent;
const tap = async (user: User, popUp: Awaited<ReturnType<typeof at>>, state: string) => user.click(popUp.getByRole('button', { name: state }));
/** "Who is caught?" open from the armed trap, its people read. */
async function asked(user: User) {
  await tap(user, await opened(user), 'Sprung');
  const sheet = await at('Who is caught?');
  await sheet.findByRole('button', { name: 'Ash' });
  return sheet;
}
const inTrap = () => ({ campaignId: campaign, placeId, rowId: 'planks' });
/** The trap changed by the GM on another device before the page opens it. */
async function before(...commands: ('spring' | 'disarm' | 'rearm')[]) {
  for (const c of commands) {
    const done = c === 'spring' ? await runCommand(registry, world.db, gm(), springTrap, { ...inTrap(), people: [] }) : await runCommand(registry, world.db, gm(), c === 'disarm' ? disarmTrap : rearmTrap, inTrap());
    if (!done.ok) throw new Error(done.message);
  }
}

describe('a trap in the place’s text (97-G70)', () => {
  // Purpose (Francis: "Springing traps is manual by gm, not automatic."): the party's arrival opens nothing; each trap's
  // name is a tap, a danger with no row is words, and the text says neither a kind nor a state.
  it('opens nothing by itself, and its name is a tap', async () => {
    await atTheJetty();
    await name();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getAllByRole('link').map((l) => l.getAttribute('aria-label'))).toEqual(['Open the trap: Loose planks', 'Open the trap: Iron box', 'Open the trap: The sluice gate']);
    expect(screen.getByText(/Bad air/)).toBeTruthy();
    const card = document.querySelector('.book-rows')!.textContent;
    for (const word of ['Room trap', 'Treasure trap', 'Armed']) expect(card).not.toContain(word);
  });

  // Purpose (reading 1): a trap on a box that opens something: the name opens the trap, the rest of the box its own.
  it('stands beside the row’s own tap', async () => {
    const user = await atTheJetty();
    await user.click(await name('Iron box'));
    await user.click((await at('Treasure trap: Iron box')).getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Open Box of iron' }));
    expect(await screen.findByRole('dialog', { name: /Box of iron/ })).toBeTruthy();
  });

  // Purpose: a row that begins with no name is one tap as a whole; a trap the pack marks no kind for is "Trap".
  it('is the whole row where no name begins it', async () => {
    const user = await atTheJetty();
    await user.click(await screen.findByRole('button', { name: /^Open the trap: The lowest step/ }));
    expect((await at('Trap: A soft step')).getByText('Trap')).toBeTruthy();
  });
});

describe('a trap whose row is a heading', () => {
  // Purpose (SB24 with #2038): a heading folds what stands under it, so a trap's heading has two taps: its name opens the
  // trap and folds nothing, its chevron folds and opens nothing. A trap inside a fold opens from there.
  it('is opened by the heading’s name; the chevron folds', async () => {
    const user = await atTheJetty();
    const chevron = await screen.findByRole('button', { name: 'What stands under The sluice gate' });
    await user.click(await name('The sluice gate'));
    const popUp = await at('Room trap: The gate');
    // What the heading folds is what describes the trap.
    expect(popUp.getByText(/It turns under a foot/)).toBeTruthy();
    await user.click(popUp.getByRole('button', { name: 'Close' }));
    expect(chevron.getAttribute('aria-expanded')).toBe('false');
    await user.click(chevron);
    expect(chevron.getAttribute('aria-expanded')).toBe('true');
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(await name('Weak rung'));
    expect(await at('Trap: The rung')).toBeTruthy();
  });
});

describe('a trap whose row is a table', () => {
  // Purpose (SB24, "a row with no name is a tap as a whole"): the table is the tap, and the pop-up shows its rows. Players
  // are shown a table row by row, by the eyes in the text, so the pop-up has no eye: it could only say a wrong thing.
  it('is opened by the table as a whole, and shows its rows', async () => {
    const user = await atTheJetty();
    await user.click(await screen.findByRole('button', { name: 'Open the trap: What the wire drops' }));
    const popUp = await at('Room trap: The wire');
    expect(popUp.getByText('A net')).toBeTruthy();
    expect(popUp.getByText('A bucket of eels')).toBeTruthy();
    expect(popUp.queryByRole('switch')).toBeNull();
    await user.click(popUp.getByRole('button', { name: 'Close' }));
    // The one of a row in words has its eye.
    expect((await opened(user)).getByRole('switch', { name: 'Show players: Loose planks' })).toBeTruthy();
  });
});

describe('the trap’s pop-up (97-G71 to 97-G74)', () => {
  // Purpose (97-G71): the kind, the row's words with what stands under it, the chance on its low faces, and Armed marked
  // among the three states, though nothing was ever written of this trap.
  it('says the kind, the whole words, the chance and the state', async () => {
    const popUp = await opened(await atTheJetty());
    expect(popUp.getByText('Room trap')).toBeTruthy();
    expect(popUp.getByText(/The third plank tips under a step/)).toBeTruthy();
    expect(popUp.getByText('The planks on either side are sound.')).toBeTruthy();
    expect(popUp.getByText('1–2').closest('p')!.textContent).toBe('Springs on 1–2 on d6');
    expect(states(popUp).map((b) => b.textContent)).toEqual(['Armed', 'Disarmed', 'Sprung']);
    expect(now(popUp)).toBe('Armed');
  });

  // Purpose (keyboard): focus starts on the state it is in, never on the eye, where an Enter held from the trap's name
  // would show the row; Tab moves to the next state without choosing it.
  it('starts on its state, and Tab moves without choosing', async () => {
    const user = await atTheJetty();
    const popUp = await opened(user);
    const on = () => document.activeElement?.textContent;
    expect(on()).toBe('Armed');
    await user.keyboard('{Enter}');
    await user.tab();
    expect(on()).toBe('Disarmed');
    await user.tab();
    expect(on()).toBe('Sprung');
    expect([now(popUp), changes(), world.tables.place_row_shows]).toEqual(['Armed', [], []]);
  });

  // Purpose: the chance is the trap's own: a trap with none has no such line.
  it('says no chance where the pack gives none', async () => {
    const user = await atTheJetty();
    await user.click(await name('Iron box'));
    const popUp = await at('Treasure trap: Iron box');
    expect((await popUp.findByRole('button', { pressed: true })).textContent).toBe('Armed');
    expect(popUp.queryByText(/Springs on/)).toBeNull();
  });

  // Purpose (SB3, "one store"): the pop-up's eye is the row's own: a tap in the pop-up opens the row's eye in the text.
  it('has the row’s own eye', async () => {
    const user = await atTheJetty();
    const popUp = await opened(user);
    await user.click(popUp.getByRole('switch', { name: 'Show players: Loose planks' }));
    await waitFor(() => expect(popUp.getByRole('switch').getAttribute('aria-checked')).toBe('true'));
    await waitFor(() => expect(world.tables.place_row_shows).toHaveLength(1));
    await user.click(popUp.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('switch', { name: 'Show players: Loose planks' }).getAttribute('aria-checked')).toBe('true');
    expect(changes()).toEqual([]);
  });

  // Purpose (SB24): the open book is one tap to the pack's rule on traps, not to the reader's first page; a pack with no
  // such rule has no open book.
  it('opens the rule on traps, where the pack has one', async () => {
    const user = await atTheJetty();
    const popUp = await opened(user);
    await user.click(await popUp.findByRole('button', { name: 'Trap rules' }));
    expect((await at('Adventure')).getByText('Prod the floor first.')).toBeTruthy();
  });
  it('has no open book where the pack has no rule on traps', async () => {
    const popUp = await opened(await atTheJetty({ rules: false }));
    await waitFor(() => expect(popUp.getByRole('switch')).toBeTruthy());
    expect(popUp.queryByRole('button', { name: 'Trap rules' })).toBeNull();
  });
});

describe('each tap on a state (SB24’s table)', () => {
  // Purpose: Armed to Disarmed is one change however fast the taps, the pop-up closes at once (reading 12), and the
  // toast's Undo arms the trap again.
  it('Armed to Disarmed disarms it and closes; Undo takes it back', async () => {
    const user = await atTheJetty();
    const popUp = await opened(user);
    await user.dblClick(popUp.getByRole('button', { name: 'Disarmed' }));
    expect(await screen.findByText('Disarmed: Loose planks')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(changes()).toEqual([['planks', 'disarmed']]);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(changes()).toEqual([]));
    expect(now(await opened(user))).toBe('Armed');
  });

  // Purpose: opened again after its change, the pop-up has the new state, and no chance: a disarmed trap doesn't spring.
  it('opened again it has the new state, and no chance', async () => {
    const user = await atTheJetty();
    await tap(user, await opened(user), 'Disarmed');
    await screen.findByText('Disarmed: Loose planks');
    const again = await opened(user);
    await waitFor(() => expect(now(again)).toBe('Disarmed'));
    expect(again.queryByText(/Springs on/)).toBeNull();
  });

  // Purpose: a disarmed trap is armed again by its tap; it can't spring first, and the tap says so (reading 13).
  it('Disarmed to Armed arms it; Disarmed to Sprung says to arm it first', async () => {
    const user = await atTheJetty();
    await before('disarm');
    const popUp = await opened(user);
    await waitFor(() => expect(now(popUp)).toBe('Disarmed'));
    await tap(user, popUp, 'Sprung');
    expect(await screen.findByText('Arm the trap first')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Who is caught?' })).toBeNull();
    // The next tap closes the words, wherever it falls (92-8).
    await user.click(popUp.getByText('Room trap'));
    await tap(user, popUp, 'Armed');
    expect(await screen.findByText('Armed: Loose planks')).toBeTruthy();
    expect(changes().at(-1)).toEqual(['planks', 'armed']);
  });

  // Purpose: a sprung trap goes to either of the other two at once.
  it.each([['Armed', 'armed'], ['Disarmed', 'disarmed']])('Sprung to %s', async (word, state) => {
    const user = await atTheJetty();
    await before('spring');
    const popUp = await opened(user);
    await waitFor(() => expect(now(popUp)).toBe('Sprung'));
    await tap(user, popUp, word);
    await screen.findByText(`${word}: Loose planks`);
    expect(changes().at(-1)).toEqual(['planks', state]);
  });

  // Purpose: a slow answer closes its own trap's pop-up, never the one opened since.
  it('a late answer leaves the next trap’s pop-up open', async () => {
    const user = await atTheJetty();
    const popUp = await opened(user);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((open) => (release = open));
    const real = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((fn: string, args: never) => (fn === 'change_trap' ? gate.then(() => real(fn as never, args)) : real(fn as never, args))) as never);
    await tap(user, popUp, 'Disarmed');
    await user.click(popUp.getByRole('button', { name: 'Close' }));
    await user.click(await name('Iron box'));
    await at('Treasure trap: Iron box');
    release();
    await screen.findByText('Disarmed: Loose planks');
    expect(screen.getByRole('dialog', { name: 'Treasure trap: Iron box' })).toBeTruthy();
  });

  // Purpose: a tap on the state it is in, and the ✕, write nothing; only the ✕ closes.
  it('the state it is in does nothing, and the ✕ changes nothing', async () => {
    const user = await atTheJetty();
    const popUp = await opened(user);
    await tap(user, popUp, 'Armed');
    expect(now(popUp)).toBe('Armed');
    await user.click(popUp.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(changes()).toEqual([]);
  });

  // Purpose: the trap was changed on another device a moment ago: the refusal says the database's words, and the pop-up stays.
  it('a refused change says why, and the pop-up stays', async () => {
    const user = await atTheJetty();
    const popUp = await opened(user);
    await before('disarm');
    await tap(user, popUp, 'Disarmed');
    expect(await screen.findByText('That trap is disarmed already.')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Room trap: Loose planks', hidden: true })).toBeTruthy();
  });
});

describe('"Who is caught?" (97-G75)', () => {
  // Purpose: characters first, then the hireling and the animal; the button names who is picked, and says when it is
  // nobody. The trap's words stand above them.
  it('asks it of everyone in the group', async () => {
    const user = await atTheJetty();
    const sheet = await asked(user);
    expect(sheet.getByText(/The third plank tips under a step/)).toBeTruthy();
    expect(within(sheet.getByRole('list', { name: 'Who was here' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['AAsh', 'WWren', 'TTam', 'MMutt']);
    expect(sheet.getByRole('button', { name: 'No one is caught' })).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Ash' }));
    await user.click(sheet.getByRole('button', { name: 'Mutt' }));
    expect(sheet.getByRole('button', { name: 'Apply to Ash and Mutt' })).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Ash' }));
    expect(sheet.getByRole('button', { name: 'Apply to Mutt' })).toBeTruthy();
  });

  // Purpose: nothing is written before Apply; then one spring does all of it: the hit points, the effect with its time,
  // the alerts and the state, once however fast the taps. The toast's Undo takes all of it back.
  it('applies the hit points and the effects once, and one Undo takes all of it back', async () => {
    const user = await atTheJetty();
    const sheet = await asked(user);
    await user.click(sheet.getByRole('button', { name: 'Ash' }));
    await user.click(sheet.getByRole('button', { name: 'More hit points Ash loses' }));
    await user.click(sheet.getByRole('button', { name: 'Wren' }));
    await user.click(sheet.getByRole('button', { name: 'Add an effect to Wren' }));
    const list = await at('Add an effect to Wren');
    for (let i = 0; i < 3; i++) await user.click(list.getByRole('button', { name: /^More/ }));
    await user.click(list.getByRole('button', { name: 'Add On fire' }));
    expect(await sheet.findByRole('button', { name: /^Remove On fire, 3\sturns$/ })).toBeTruthy();
    expect([changes(), statuses(), rowOf('Ash').hp_current]).toEqual([[], [], 9]);
    await user.dblClick(sheet.getByRole('button', { name: 'Apply to Ash and Wren' }));
    expect(await screen.findByText('Loose planks caught Ash and Wren.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(changes()).toEqual([['planks', 'sprung']]);
    expect([rowOf('Ash').hp_current, rowOf('Wren').hp_current, rowOf('Tam').hp_current]).toEqual([8, 9, 9]);
    expect(statuses()).toEqual([['Wren', 'On fire', 1800]]);
    expect(alerts()).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(changes()).toEqual([]));
    expect([rowOf('Ash').hp_current, statuses()]).toEqual([9, []]);
  });

  // Purpose (reading 3): with nobody picked the trap is sprung all the same, and no one has an alert. On a phone the button
  // comes up under the finger that tapped Sprung, so a second tap there at once does nothing; a moment later it does.
  it('No one is caught springs the trap alone, and not by the second half of a double tap', async () => {
    const user = await atTheJetty();
    const popUp = await opened(user);
    const clock = vi.spyOn(performance, 'now').mockReturnValue(50_000);
    await tap(user, popUp, 'Sprung');
    const sheet = await at('Who is caught?');
    await user.click(await sheet.findByRole('button', { name: 'No one is caught' }));
    clock.mockReturnValue(50_399);
    await user.click(sheet.getByRole('button', { name: 'No one is caught' }));
    clock.mockReturnValue(50_400);
    expect([changes(), screen.queryByText(/was sprung/)]).toEqual([[], null]);
    await user.click(sheet.getByRole('button', { name: 'No one is caught' }));
    clock.mockRestore();
    expect(await screen.findByText('Loose planks was sprung. It caught no one.')).toBeTruthy();
    expect([changes(), alerts()]).toEqual([[['planks', 'sprung']], []]);
  });

  // Purpose: the ✕ goes back to the trap as it was: still armed, nothing written, whoever was picked.
  it('the ✕ changes nothing', async () => {
    const user = await atTheJetty();
    const sheet = await asked(user);
    await user.click(sheet.getByRole('button', { name: 'Ash' }));
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    expect(now(await at('Room trap: Loose planks'))).toBe('Armed');
    expect(changes()).toEqual([]);
  });

  // Purpose (gms-5, 97-G79): typed words are the list's first row and go only on the player's alert; nothing stays on the
  // character. A hireling has no player to alert, so typed words give no such row.
  it('typed words go on the player’s alert alone', async () => {
    const user = await atTheJetty();
    const sheet = await asked(user);
    await user.click(sheet.getByRole('button', { name: 'Ash' }));
    await user.click(sheet.getByRole('button', { name: 'Add an effect to Ash' }));
    const list = await at('Add an effect to Ash');
    await user.type(list.getByRole('searchbox'), 'Save vs fire');
    const rows = within(list.getByRole('list', { name: 'Statuses' })).getAllByRole('button');
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual(['Write “Save vs fire” on the player’s alert', 'Add On fire']);
    expect(rows[0]!.textContent).toContain('Only on the player’s alert.');
    await user.click(rows[0]!);
    expect(await sheet.findByRole('button', { name: 'Remove Save vs fire' })).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Tam' }));
    await user.click(sheet.getByRole('button', { name: 'Add an effect to Tam' }));
    const other = await at('Add an effect to Tam');
    await user.type(other.getByRole('searchbox'), 'Save vs fire');
    expect(other.queryByText('Only on the player’s alert.')).toBeNull();
    await user.click(other.getByRole('button', { name: 'Close' }));
    await user.click(sheet.getByRole('button', { name: 'Apply to Ash and Tam' }));
    await waitFor(() => expect(alerts()).toHaveLength(1));
    expect(alerts()[0]!.effects).toEqual([{ words: 'Save vs fire' }]);
    expect(statuses()).toEqual([]);
  });

  // Purpose (#1954): an effect until a rest is put on to end there, with no warning. No rest ends one whose length the
  // pack keeps from players, nor any on an animal: the toast names those, and those alone.
  it('puts an effect on until a rest, and says which ones a rest won’t end', async () => {
    const user = await atTheJetty();
    const spring = async (names: string[], condition: string) => {
      const sheet = await asked(user);
      for (const who of names) {
        await user.click(sheet.getByRole('button', { name: who }));
        await user.click(sheet.getByRole('button', { name: `Add an effect to ${who}` }));
        await user.click((await at(`Add an effect to ${who}`)).getByRole('button', { name: `Add ${condition}` }));
      }
      await user.click(sheet.getByRole('button', { name: /^Apply to/ }));
      await screen.findByText(/caught|was sprung/);
    };
    const until = () => world.tables.character_statuses.filter((s) => !s.undone).map((s) => [Object.keys(ids).find((n) => ids[n] === s.actor_id), s.name, s.until_rest]);
    await spring(['Ash'], 'Numb');
    expect(until()).toEqual([['Ash', 'Numb', true]]);
    expect(screen.queryByText(/won’t end/)).toBeNull();
    await before('rearm');
    await spring(['Wren', 'Mutt'], 'Numb');
    expect(await screen.findByText('Numb won’t end on Mutt at a rest. Take it off then.')).toBeTruthy();
    await before('rearm');
    await spring(['Wren'], 'Dazed');
    expect(await screen.findByText('Dazed won’t end at a rest by itself. Take it off then.')).toBeTruthy();
    expect(until()).toContainEqual(['Wren', 'Dazed', false]);
    await before('rearm');
    await spring(['Ash'], 'Hexed');
    expect(await screen.findByText('Hexed won’t end at a rest by itself. Take it off then.')).toBeTruthy();
  });

  // Purpose: a tag's ✕ takes the effect off before Apply; the same condition twice on one person says why instead.
  it('takes a tag off, and refuses the same effect twice', async () => {
    const user = await atTheJetty();
    const sheet = await asked(user);
    await user.click(sheet.getByRole('button', { name: 'Ash' }));
    const add = async (condition: string) => {
      await user.click(sheet.getByRole('button', { name: 'Add an effect to Ash' }));
      const list = await at('Add an effect to Ash');
      await user.click(list.getByRole('button', { name: `Add ${condition}` }));
      return list;
    };
    await add('Soaked');
    await add('Numb');
    const list = await add('Soaked');
    expect(await screen.findByText('Soaked is on Ash already')).toBeTruthy();
    await user.click(list.getByRole('button', { name: 'Close' }));
    await user.click(sheet.getByRole('button', { name: 'Remove Soaked' }));
    await user.click(sheet.getByRole('button', { name: 'Apply to Ash' }));
    await waitFor(() => expect(statuses()).toEqual([['Ash', 'Numb', null]]));
  });

  // Purpose (SB25): Custom works here as on the Player tab: the condition is kept in the campaign, and waits as a tag.
  it('keeps a custom effect in the campaign and puts it on at Apply', async () => {
    const user = await atTheJetty();
    const sheet = await asked(user);
    await user.click(sheet.getByRole('button', { name: 'Ash' }));
    await user.click(sheet.getByRole('button', { name: 'Add an effect to Ash' }));
    const list = await at('Add an effect to Ash');
    await user.click(list.getByRole('button', { name: 'Custom' }));
    const form = await at('A custom status for Ash');
    await user.type(form.getByRole('textbox', { name: 'Name' }), 'Itching');
    await user.click(form.getByRole('button', { name: 'Add Itching' }));
    expect(await sheet.findByRole('button', { name: 'Remove Itching' })).toBeTruthy();
    expect(statuses()).toEqual([]);
    await user.click(sheet.getByRole('button', { name: 'Apply to Ash' }));
    await waitFor(() => expect(statuses()).toEqual([['Ash', 'Itching', null]]));
  });

  // Purpose: a refusal says the database's words, writes nothing, and keeps the picks for another try.
  it('says why when the spring is refused, with the picks kept', async () => {
    const user = await atTheJetty();
    Object.assign(rowOf('Ash'), { hp_current: null, hp_max: null });
    const sheet = await asked(user);
    await user.click(sheet.getByRole('button', { name: 'Ash' }));
    await user.click(sheet.getByRole('button', { name: 'More hit points Ash loses' }));
    await user.click(sheet.getByRole('button', { name: 'Apply to Ash' }));
    expect(await screen.findByText(/Ash has no hit points written down/)).toBeTruthy();
    expect(sheet.getByRole('button', { name: 'Ash', hidden: true }).getAttribute('aria-pressed')).toBe('true');
    expect(changes()).toEqual([]);
  });

  // Purpose: who is in the group can't be read: the sheet says so, and Try again reads them.
  it('says a failed read, and Try again reads the group', async () => {
    const user = await atTheJetty();
    const popUp = await opened(user);
    world.failTable('party_group_members', 'offline');
    await tap(user, popUp, 'Sprung');
    const sheet = await at('Who is caught?');
    expect(await sheet.findByText('The party couldn’t load.')).toBeTruthy();
    world.failTable('party_group_members', null);
    await user.click(sheet.getByRole('button', { name: 'Try again' }));
    expect(await sheet.findByRole('button', { name: 'Ash' })).toBeTruthy();
  });
});

describe('where no trap can change (hard rule 10)', () => {
  // Purpose: between expeditions the words and the state are there to read, and a tap says why nothing changes.
  it('between expeditions a tap says why', async () => {
    const user = await atTheJetty({ between: true });
    const popUp = await opened(user);
    await tap(user, popUp, 'Sprung');
    expect(await screen.findByText(NOT_UNDER_WAY.title)).toBeTruthy();
    expect(changes()).toEqual([]);
  });

  // Purpose: at a place read ahead the state is not known, so none is marked, and each tap says that the party isn't there.
  it('at a place read ahead no state is marked, and a tap says why', async () => {
    const user = await atTheJetty();
    await user.click(await screen.findByRole('button', { name: /The Long Weir/ }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /The Sluice/ }));
    const ahead = await screen.findByRole('region', { name: 'Reading ahead: 2. The Sluice' });
    await user.click(await within(ahead).findByRole('link', { name: 'Open the trap: Loose planks' }));
    const popUp = await at('Room trap: Loose planks');
    expect(popUp.getByText(/The third plank tips/)).toBeTruthy();
    expect(popUp.queryByRole('button', { pressed: true })).toBeNull();
    await tap(user, popUp, 'Armed');
    expect(await screen.findByText(NOT_HERE.title)).toBeTruthy();
    expect(changes()).toEqual([]);
  });
});
