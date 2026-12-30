// @vitest-environment jsdom
// Hidden here (DT3 of docs/specs/dungeon-turn.md; #949; frame 82-3 of december/82, approved 2026-12-10; stories 30 to
// 37). Invented tower, rooms, people and chances (hard rule 2), on the stand-in database.
// What it checks, in plain words:
//   * the GM's pop-up lists the pack's hidden route from the party's place and the place's hazards, with the chance
//     and its die glyph where the pack gives one, each with a bare eye, closed;
//   * it says who searched here and on which turn, from Player Actions, and never a replaced choice or another action;
//   * a tap on a route's eye shows the way to the players through way.reveal with no toast, and a second tap hides it;
//   * a tap on a hazard's eye shows the group the one row of the book that describes it and nothing else (#2346), with no
//     toast; a hazard with no row that one eye can show says why and changes nothing;
//   * a place that hides nothing says so;
//   * outside a dungeon (#1669) the button stands only where the pack hides a way or gives a hazard, or can't be read,
//     and a step of the clock never asks the pack again.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoChange } from '../core/undo.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { HIDDEN_HERE_WORDS } from '../modules/expedition/hiddenHere.ts';
import { hideBookRow, loadShownBookRows, showBookRow } from '../modules/expedition/bookRowShows.ts';
import type { PlayerAction } from '../modules/expedition/playerActions.ts';
import { loadGroupPlaces, type GroupPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Icon } from '../ui/icons.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { GmHiddenHere } from './HiddenHere.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const action = (id: string, name: string, chance: PlayerAction['chance'] = null): PlayerAction => ({ id, name, group: 'Other', text: '', blocks: null, source: null, chance });
const SETTING = [action('search', 'Search', { die: 'd8', on: [1, 2] }), action('hark', 'Hark at a door')];

let world: FakeWorld;
let campaign: string;
let gmId: string;
let pell: string;
let wenna: string;
const db = () => world.db as unknown as Db;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const names = new Map<string, string>();

/** The Gate hall's book text: the flagstone's row among words that players must not get with it. */
const BLOCKS: Record<string, unknown>[] = [
  { id: 'arrive', aloud: true, p: 'Rain drums on the slates.' },
  { id: 'flagstone', lead: 'Flagstone', text: 'One sits lower than the rest.' },
  { p: 'The warden sank it to drown thieves.' },
  { title: 'Danger', box: [{ p: 'An eel waits in the mud.' }, { statLine: 'Mud eel: armour 7', statBlockId: 'mud-eel' }], tap: { fight: ['mud-eel'] }, id: 'eel' },
  { id: 'finds', table: { title: 'In the mud', columns: ['Thing'], rows: [['A boot']] } },
];

/** The tower's Gate hall, a hidden way from it to the Hidden store, and two hazards: one with a row, one without. */
function tower({ hides = true }: { hides?: boolean } = {}) {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Gull Tower', gmId);
  pell = world.addCharacter(campaign, 'Pell', { ownerId: sam });
  wenna = world.addCharacter(campaign, 'Wenna', { ownerId: sam });
  world.addMember(campaign, sam, 'player', pell);
  names.clear();
  names.set(pell, 'Pell').set(wenna, 'Wenna');
  world.tables.packs.push({ id: 'pack-gull', owner_user_id: gmId, campaign_id: null, name: 'The Gull Tower', version: '0.1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-12-11T00:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: 'pack-gull', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  const hazards = hides
    ? [
        { name: 'The sinking flagstone', appearance: 'One flagstone sits low', trigger: 'Stepped on', effect: 'Mud floods in', chance: { die: 'd8', on: [1, 2, 3] }, row: 'flagstone' },
        { name: 'A draught of bad air', trigger: 'Lingering' },
      ]
    : [];
  entry('location', 'gate', 'Gate hall', { key: '1', hazards, gm: { text: { blocks: BLOCKS } } });
  entry('location', 'store', 'Hidden store', { key: '5' });
  entry('location', 'stair', 'Stair hall', { key: '4' });
  entry('route', 'gate-stair', 'gate-stair', { from: 'gate', to: 'stair', travel: { value: 1, unit: 'turn' } });
  if (hides) entry('route', 'gate-store', 'gate-store', { from: 'gate', to: 'store', hidden: true, type: 'secret', notes: 'north wall of 1', travel: { value: 1, unit: 'turn' } });
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  world.tables.places.push({
    id: 'place-gate', campaign_id: campaign, name: '1. Gate hall', description: '', version: 1, undone: false, created_by: gmId, pack_id: 'pack-gull', pack_entry_id: 'gate', pack_type: null, pack_parent_id: null, pack_key: '1',
    players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-12-11T00:00:00Z', updated_at: '2026-12-11T00:00:00Z',
  });
  world.tables.group_places.push({ id: 'visit-gate', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'place-gate', shown: true, moved_on: false, undone: false, created_at: '2026-12-11T12:00:00Z' });
  // The flagstone's look, as the place was made from the pack: a hazard piece, its GM value the hazard's name.
  if (hides) world.tables.place_pieces.push({ id: 'piece-flag', place_id: 'place-gate', campaign_id: campaign, kind: 'hazard', body: 'One flagstone sits low', lead: '', position: 1, gm_value: 'The sinking flagstone', gm_trigger: 'Stepped on', gm_stat_line: '', version: 1, undone: false, created_at: '2026-12-11T00:00:00Z', asset_id: null });
  const line = (id: string, actor: string, seconds: number, actionId: string, closed: string | null) =>
    world.tables.turn_actions.push({ id, campaign_id: campaign, actor_id: actor, group_number: 1, clock_seconds: seconds, place_id: 'place-gate', action_id: actionId, action_name: actionId === 'search' ? 'Search' : 'Hark at a door', words: null, closed, undone: false, version: 1, created_by: sam, created_at: '2026-12-11T12:00:00Z' });
  // Pell searched on turn 12 (ended by the clock); Wenna chose Search then changed her mind; Wenna harked on turn 13.
  line('line-pell', pell, 6600, 'search', 'turn');
  line('line-wenna-search', wenna, 7200, 'search', 'replaced');
  line('line-wenna-hark', wenna, 7200, 'hark', 'turn');
  world.signInAs(gmId);
}

/** A read the server refuses, however it is narrowed. */
const failed: unknown = new Proxy(
  {},
  {
    get: (_, key) =>
      key === 'then' ? (done: (answer: unknown) => void) => done({ data: null, error: { message: 'refused' } }) : () => failed,
  },
);

/** The mode's count at a clock: a turn of ten minutes, the first turn at 0. */
const stepAt = (seconds: number) => `turn ${Math.floor(seconds / 600) + 1}`;

async function draw() {
  const row = (await loadGroupPlaces(db(), campaign, 'trip'))!.get(1) as GroupPlace;
  render(
    <CampaignLog db={db()} user={gm()} campaignId={campaign}>
      <ToastHost>
        <GmHiddenHere db={db()} user={gm()} campaignId={campaign} row={row} setting={SETTING} nameOf={(id) => names.get(id) ?? null} stepAt={stepAt} onChanged={() => {}} />
      </ToastHost>
    </CampaignLog>,
  );
  await userEvent.click(screen.getByRole('button', { name: HIDDEN_HERE_WORDS.open }));
  return screen.findByRole('dialog', { name: /Hidden here/ });
}

/** Holds each `reveal_way` until its gate in the answer is called; with `refuse`, it then answers with those words. */
function holdReveals(refuse?: string): (() => void)[] {
  const gates: (() => void)[] = [];
  const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    if (name !== 'reveal_way') return real(name, args);
    const gate = new Promise<void>((open) => gates.push(open));
    const answer = () => (refuse ? { data: null, error: { code: 'P0001', message: refuse } } : real(name, args));
    const call = { setHeader: () => call, abortSignal: () => call, then: (done?: (v: unknown) => unknown, failed?: (e: unknown) => unknown) => gate.then(answer).then(done, failed) };
    return call;
  }) as never);
  return gates;
}

beforeEach(() => tower());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('what is hidden here (82-3)', () => {
  // Purpose (#1133 B, I2; Francis, 2026-12-17: "eye shut"): the button that opens it is a stacked button with the
  // closed eye at the left of its word, as Knowledge and Rules beside it.
  it('opens from a stacked button with the closed eye', async () => {
    const row = (await loadGroupPlaces(db(), campaign, 'trip'))!.get(1) as GroupPlace;
    render(<GmHiddenHere db={db()} user={gm()} campaignId={campaign} row={row} setting={SETTING} nameOf={(id) => names.get(id) ?? null} stepAt={stepAt} onChanged={() => {}} />);
    const open = await screen.findByRole('button', { name: HIDDEN_HERE_WORDS.open });
    expect(open.classList.contains('stacked-button')).toBe(true);
    expect(open.textContent).toBe(HIDDEN_HERE_WORDS.open);
    const shut = render(<Icon name="eye-shut" />);
    expect(open.querySelector('svg')!.innerHTML).toBe(shut.container.querySelector('svg')!.innerHTML);
  });

  // Purpose (#1745): neither the button's words nor the party's place is said again over the rows; both name the pop-up
  // for a screen reader.
  it('draws no title and no place, and keeps both as its spoken name', async () => {
    const sheet = await draw();
    expect(within(sheet).queryByRole('heading')).toBeNull();
    expect(sheet.querySelector('.dialog__first-row')!.textContent).toBe('');
    expect(sheet.getAttribute('aria-label')).toMatch(/^.+: Hidden here$/);
  });

  // Purpose (stories 30, 31, 33): the GM sees the hidden way with the Search chance and its die glyph, and the hazards
  // with their chance, each with a bare eye, closed; a plain way from here is not listed.
  it('lists the hidden way and the hazards with chances and closed eyes', async () => {
    const sheet = await draw();
    const rows = await within(sheet).findAllByRole('listitem');
    expect(rows.slice(0, 3).map((r) => r.textContent)).toEqual([
      'A secret door, north wall of 1, to 5. Hidden store, 1–2 on d8',
      'The sinking flagstone, Stepped on, Springs on 1–3 on d8',
      'A draught of bad air, Lingering',
    ]);
    expect(rows[0]!.querySelector('.die-glyph--d8')).not.toBeNull();
    const eyes = within(sheet).getAllByRole('switch');
    expect(eyes.map((e) => e.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false']);
    expect(eyes.every((e) => e.className === 'eye-toggle')).toBe(true);
    // Never a dead control: not even the hazard with nothing to show (its tap says why).
    expect(eyes.map((e) => e.getAttribute('aria-disabled'))).toEqual([null, null, null]);
    expect(within(sheet).queryByText(/Stair hall/)).toBeNull();
  });

  // Purpose (story 32): the GM sees who searched here and on which turn, never a choice replaced before the turn ended
  // nor another action.
  it('says who searched here on which turn', async () => {
    const sheet = await draw();
    expect(await within(sheet).findByText('Pell searched here on turn 12.')).toBeTruthy();
    expect(within(sheet).queryByText(/Wenna searched/)).toBeNull();
  });

  // Purpose (stories 34, 35): one tap on the way's eye shows it to the players (way.reveal, the GM's, logged), and a
  // second tap hides it again. No toast (page 92 part 2, 92-6): the eye's wrapper glows once instead.
  it('shows the way to the players with one tap and no toast, and a second tap hides it', async () => {
    const sheet = await draw();
    await userEvent.click(await within(sheet).findByRole('switch', { name: 'Show players: A secret door' }));
    await waitFor(() => expect(world.tables.way_reveals.filter((w) => !w.undone && w.shown === true).map((w) => w.route_entry_id)).toEqual(['gate-store']));
    await waitFor(() => expect(within(sheet).getByRole('switch', { name: 'Show players: A secret door' }).getAttribute('aria-checked')).toBe('true'));
    expect(screen.queryByText('Shown to the players: 5. Hidden store')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    await userEvent.click(within(sheet).getByRole('switch', { name: 'Show players: A secret door' }));
    await waitFor(() => expect(world.tables.way_reveals.filter((w) => !w.undone && w.shown === true)).toEqual([]));
  });

  // Purpose (#2315): with the answer held back the way's eye already stands open, a second tap closes it at once, and the
  // last tap is what the database keeps.
  it('turns the way’s eye at each tap, before the database has answered', async () => {
    const sheet = await draw();
    const eye = await within(sheet).findByRole('switch', { name: 'Show players: A secret door' });
    const asked = holdReveals();
    await userEvent.click(eye);
    expect(eye.getAttribute('aria-checked')).toBe('true');
    await userEvent.click(eye);
    expect(eye.getAttribute('aria-checked')).toBe('false');
    await act(async () => asked.shift()!());
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(eye.getAttribute('aria-checked')).toBe('false');
    await act(async () => asked.shift()!());
    await waitFor(() => expect(world.tables.way_reveals.filter((w) => !w.undone).map((w) => w.shown)).toEqual([false]));
    expect(eye.getAttribute('aria-checked')).toBe('false');
  });

  // Purpose (#2315): a reveal the database refuses closes the way's eye again and says why.
  it('closes the way’s eye again at a refusal and says why', async () => {
    const sheet = await draw();
    const eye = await within(sheet).findByRole('switch', { name: 'Show players: A secret door' });
    const asked = holdReveals('The door is stuck.');
    await userEvent.click(eye);
    expect(eye.getAttribute('aria-checked')).toBe('true');
    await act(async () => asked.shift()!());
    expect(await screen.findByText('The door is stuck.')).toBeTruthy();
    expect(eye.getAttribute('aria-checked')).toBe('false');
  });

  /** All that the player Sam reads of the book's text, as their device gets it. */
  async function playerReads() {
    world.signInAs(String(world.tables.actors.find((a) => a.id === pell)!.owner_user_id));
    const rows = await loadShownBookRows(db(), campaign);
    world.signInAs(gmId);
    return rows!.flatMap((p) => p.rows.map((r) => r.block));
  }
  const flagstoneEye = (sheet: HTMLElement) => within(sheet).findByRole('switch', { name: 'Show players: The sinking flagstone' });

  // Purpose (#2346; Francis, 28 Dec 2026: "The book's row about the trap"; hard rule 5): players read nothing of a hazard
  // before its eye opens, then the one row that describes it and no other word of the place, its name, trigger, effect and
  // old look included; the log's Undo hides it again. No toast.
  it('shows players the row of the book that describes the hazard, and nothing else', async () => {
    const sheet = await draw();
    expect(await playerReads()).toEqual([]);
    await userEvent.click(await flagstoneEye(sheet));
    await waitFor(async () => expect(await playerReads()).toEqual([{ kind: 'lead', lead: 'Flagstone', text: 'One sits lower than the rest.' }]));
    expect(world.tables.piece_shows).toEqual([]);
    expect(document.querySelector('.toast')).toBeNull();
    const show = world.tables.place_row_shows[0]!;
    const line = [...world.tables.events].reverse().find((e) => e.target_table === 'place_row_shows' && e.target_id === show.id)!;
    expect(await runCommand(createAppRegistry(), world.db, gm(), undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gmId })).toMatchObject({ ok: true });
    expect(await playerReads()).toEqual([]);
  });

  // Purpose (#2346): the hazard's eye and its row's own eye on the card are one: a row shown there stands open here, a tap
  // here hides it, and one hidden there is shut when the pop-up opens again.
  it('stands as the row’s own eye stands', async () => {
    const row = { campaignId: campaign, placeId: 'place-gate', group: 1, rowId: 'flagstone' };
    const onCard = (show: boolean) => act(async () => void (await runCommand(createAppRegistry(), world.db, gm(), show ? showBookRow : hideBookRow, row)));
    await onCard(true);
    let sheet = await draw();
    await waitFor(async () => expect((await flagstoneEye(sheet)).getAttribute('aria-checked')).toBe('true'));
    await userEvent.click(await flagstoneEye(sheet));
    await waitFor(async () => expect(await playerReads()).toEqual([]));
    expect((await flagstoneEye(sheet)).getAttribute('aria-checked')).toBe('false');
    await onCard(true);
    await waitFor(async () => expect((await flagstoneEye(sheet)).getAttribute('aria-checked')).toBe('true'));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    await onCard(false);
    await userEvent.click(screen.getByRole('button', { name: HIDDEN_HERE_WORDS.open }));
    sheet = await screen.findByRole('dialog', { name: /Hidden here/ });
    expect((await flagstoneEye(sheet)).getAttribute('aria-checked')).toBe('false');
  });

  // Purpose (#2346, review of PR 2350; #1962): a hazard whose row is a table stands open while players read a row of it,
  // though its own tap shows and hides none: the tap says where, and what players read stays.
  it('stands open while a row of the hazard’s table is shown', async () => {
    const gate = world.tables.library_entries.find((e) => e.pack_entry_id === 'gate')!.data as { hazards: { row?: string }[] };
    gate.hazards[0]!.row = 'finds';
    await act(async () => void (await runCommand(createAppRegistry(), world.db, gm(), showBookRow, { campaignId: campaign, placeId: 'place-gate', group: 1, rowId: 'finds', tableRow: 0 })));
    const read = await playerReads();
    expect(read).toMatchObject([{ kind: 'table', rows: [['A boot']] }]);
    const sheet = await draw();
    expect((await flagstoneEye(sheet)).getAttribute('aria-checked')).toBe('true');
    await userEvent.click(await flagstoneEye(sheet));
    expect(await within(sheet).findByText(HIDDEN_HERE_WORDS.tableRow)).toBeTruthy();
    expect((await flagstoneEye(sheet)).getAttribute('aria-checked')).toBe('true');
    expect(await playerReads()).toEqual(read);
  });

  // Purpose (#2346): an eye never opens where players would read nothing. A hazard with no row, or whose row is a Danger
  // box, a table with nothing shown or no row of the text, says why under it; its eye stays shut and nothing is written.
  it.each([
    ['no row', undefined, HIDDEN_HERE_WORDS.noRow],
    ['a Danger box', 'eel', HIDDEN_HERE_WORDS.noRow],
    ['a table', 'finds', HIDDEN_HERE_WORDS.tableRow],
    ['a row the text has not', 'gone', HIDDEN_HERE_WORDS.noRow],
  ])('keeps the eye shut and says why for a hazard with %s', async (_what, rowId, why) => {
    const gate = world.tables.library_entries.find((e) => e.pack_entry_id === 'gate')!.data as { hazards: { row?: string }[] };
    gate.hazards[0]!.row = rowId;
    const sheet = await draw();
    await userEvent.click(await flagstoneEye(sheet));
    expect(await within(sheet).findByText(why)).toBeTruthy();
    expect((await flagstoneEye(sheet)).getAttribute('aria-checked')).toBe('false');
    expect([world.tables.place_row_shows, world.tables.piece_shows]).toEqual([[], []]);
  });

  // Purpose (#2346): a row whose box holds a stat line alone is one the database refuses: the eye goes back to shut and
  // says why, and players read nothing.
  it('shuts the eye again when the row has no words players may read', async () => {
    const gate = world.tables.library_entries.find((e) => e.pack_entry_id === 'gate')!.data as { gm: { text: { blocks: unknown[] } } };
    gate.gm = { text: { blocks: [{ id: 'flagstone', box: [{ statLine: 'Mud eel: armour 7', statBlockId: 'mud-eel' }] }] } };
    const sheet = await draw();
    await userEvent.click(await flagstoneEye(sheet));
    expect(await screen.findByText('That row has no words players may read.')).toBeTruthy();
    expect((await flagstoneEye(sheet)).getAttribute('aria-checked')).toBe('false');
    expect(await playerReads()).toEqual([]);
  });

  // Purpose (#2346; #1962): while the eyes can't be read no hazard's eye is drawn shut on a guess; the pop-up says so.
  it('says so when it can’t read which rows are shown', async () => {
    const from = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'place_row_shows' ? { select: () => failed } : from(table as never))) as never);
    const sheet = await draw();
    expect(await within(sheet).findByText(HIDDEN_HERE_WORDS.notRead)).toBeTruthy();
    expect(within(sheet).queryByRole('switch')).toBeNull();
  });

  // Purpose (#1962, B7): a way whose hidden mark and type the pack keeps for the GM is a secret door to the GM, never
  // missing, and one tap shows it to the players.
  it('lists a way whose hidden mark the pack keeps for the GM, and shows it', async () => {
    // As the database keeps a `gmOnly` field: in the entry's hidden part, and not in its readable one.
    world.tables.library_entries.find((e) => e.pack_entry_id === 'gate-store')!.data = { id: 'gate-store', name: 'gate-store', from: 'gate', to: 'store', notes: 'north wall of 1', travel: { value: 1, unit: 'turn' } };
    world.tables.library_entry_secrets.push({ id: 'entry-route-gate-store', pack_id: 'pack-gull', data: { gmOnly: ['hidden', 'type'], hidden: true, type: 'secret' } });
    const sheet = await draw();
    expect(await within(sheet).findByText('Pell searched here on turn 12.')).toBeTruthy();
    expect(within(sheet).getAllByRole('listitem')[0]!.textContent).toBe('A secret door, north wall of 1, to 5. Hidden store, 1–2 on d8');
    await userEvent.click(within(sheet).getByRole('switch', { name: 'Show players: A secret door' }));
    await waitFor(() => expect(world.tables.way_reveals.filter((w) => !w.undone && w.shown === true).map((w) => w.route_entry_id)).toEqual(['gate-store']));
  });

  // Purpose (#1962, B7): the place a hidden way leads to is named with its number to the GM, though the pack keeps the
  // number from the players.
  it('names the far place whole when the pack keeps its number for the GM', async () => {
    world.tables.library_entries.find((e) => e.pack_entry_id === 'store')!.data = { id: 'store', name: 'Hidden store' };
    world.tables.library_entry_secrets.push({ id: 'entry-location-store', pack_id: 'pack-gull', data: { gmOnly: ['key'], key: '5' } });
    const sheet = await draw();
    expect(await within(sheet).findByText('Pell searched here on turn 12.')).toBeTruthy();
    expect(within(sheet).getAllByRole('listitem')[0]!.textContent).toBe('A secret door, north wall of 1, to 5. Hidden store, 1–2 on d8');
  });

  // Purpose: a place where the pack hides nothing says so, and still says who searched there.
  it('says when the pack hides nothing here', async () => {
    tower({ hides: false });
    const sheet = await draw();
    expect(await within(sheet).findByText(HIDDEN_HERE_WORDS.nothing)).toBeTruthy();
    expect(within(sheet).getByText('Pell searched here on turn 12.')).toBeTruthy();
  });

  // Purpose (review of #973, nit 3): only this expedition's searches are listed, since its turns are counted from its
  // own start; a search made here on an earlier expedition would read with a wrong turn.
  it('lists only the searches made on this expedition', async () => {
    // Pell's search (6600) was on an earlier expedition, which ended before this one started at 7000.
    world.tables.expeditions.find((e) => e.id === 'trip')!.started_at = 7000;
    world.tables.expeditions.push({ id: 'old-trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: 6900, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
    world.tables.turn_actions.push({ id: 'line-wenna-now', campaign_id: campaign, actor_id: wenna, group_number: 1, clock_seconds: 7800, place_id: 'place-gate', action_id: 'search', action_name: 'Search', words: null, closed: 'turn', undone: false, version: 1, created_by: gmId, created_at: '2026-12-11T12:30:00Z' });
    const sheet = await draw();
    expect(await within(sheet).findByText('Wenna searched here on turn 14.')).toBeTruthy();
    expect(within(sheet).queryByText(/Pell searched/)).toBeNull();
  });
});

describe('Hidden here outside a dungeon (#1669)', () => {
  const settle = () => act(async () => new Promise((done) => setTimeout(done, 50)));
  const button = () => screen.queryByRole('button', { name: HIDDEN_HERE_WORDS.open });

  /** The button as the page draws it in any way of exploring but a dungeon. A new `row` and `stepAt` each time, as a step of the clock gives. */
  async function there() {
    const row = (await loadGroupPlaces(db(), campaign, 'trip'))!.get(1) as GroupPlace;
    return <GmHiddenHere db={db()} user={gm()} campaignId={campaign} row={row} setting={SETTING} nameOf={(id) => names.get(id) ?? null} stepAt={(seconds) => stepAt(seconds)} onlyWhereHidden onChanged={() => {}} />;
  }

  // Purpose: a hidden way alone, and a hazard alone, each bring the button; a place with only plain ways has none.
  it('stands where the pack hides a way or gives a hazard, and nowhere else', async () => {
    tower({ hides: false });
    render(await there());
    await settle();
    expect(button()).toBeNull();
    cleanup();

    tower();
    world.tables.library_entries.find((e) => e.pack_entry_id === 'gate')!.data = { id: 'gate', name: 'Gate hall', key: '1', hazards: [] };
    render(await there());
    await waitFor(() => expect(button()).toBeTruthy());
    cleanup();

    tower();
    world.tables.library_entries = world.tables.library_entries.filter((e) => e.pack_entry_id !== 'gate-store');
    render(await there());
    await waitFor(() => expect(button()).toBeTruthy());
  });

  // Purpose (#1961): a pack may give a hidden way no travel time. It is as hidden as another: the button stands for it
  // alone, the sheet lists it, and its eye shows it to players.
  it('lists a hidden way that has no travel time, and shows it', async () => {
    const entryOf = (id: string) => world.tables.library_entries.find((e) => e.pack_entry_id === id)!;
    entryOf('gate').data = { id: 'gate', name: 'Gate hall', key: '1', hazards: [] };
    delete (entryOf('gate-store').data as Record<string, unknown>).travel;
    render(<ToastHost>{await there()}</ToastHost>);
    await userEvent.click(await screen.findByRole('button', { name: HIDDEN_HERE_WORDS.open }));
    const sheet = await screen.findByRole('dialog', { name: /Hidden here/ });
    const eye = await within(sheet).findByRole('switch', { name: /^Show players: / });
    expect(within(sheet).getAllByRole('listitem').map((r) => r.textContent)).toContain('A secret door, north wall of 1, to 5. Hidden store, 1–2 on d8');
    await userEvent.click(eye);
    await waitFor(() => expect(world.tables.way_reveals).toMatchObject([{ route_entry_id: 'gate-store', shown: true }]));
  });

  // Purpose (#1962, B7): a place whose one hidden way has its mark kept for the GM still brings the button.
  it('stands where the pack keeps the way’s hidden mark for the GM', async () => {
    world.tables.library_entries.find((e) => e.pack_entry_id === 'gate-store')!.data = { id: 'gate-store', name: 'gate-store', from: 'gate', to: 'store', type: 'secret', travel: { value: 1, unit: 'turn' } };
    world.tables.library_entry_secrets.push({ id: 'entry-route-gate-store', pack_id: 'pack-gull', data: { gmOnly: ['hidden'], hidden: true } });
    world.tables.library_entries.find((e) => e.pack_entry_id === 'gate')!.data = { id: 'gate', name: 'Gate hall', key: '1', hazards: [] };
    render(await there());
    await waitFor(() => expect(button()).toBeTruthy());
  });

  // Purpose: when the pack can't be read the button stays, so the GM is never told by its absence that nothing is hidden.
  it('stays when the pack can’t be read', async () => {
    tower({ hides: false });
    const element = await there();
    const from = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'library_entries' ? { select: () => failed } : from(table as never))) as never);
    render(element);
    await waitFor(() => expect(button()).toBeTruthy());
  });

  // Purpose (#1669, "Reads for a Next turn do not go up"): the same place on a later turn is not asked about again.
  it('does not read again when only the clock has moved', async () => {
    const { rerender } = render(await there());
    await waitFor(() => expect(button()).toBeTruthy());
    const later = await there();
    const from = vi.spyOn(world.db, 'from');
    rerender(later);
    await settle();
    expect(from).not.toHaveBeenCalled();
    expect(button()).toBeTruthy();
  });
});
