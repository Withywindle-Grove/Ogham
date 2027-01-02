// @vitest-environment jsdom
// The list "Players still see" (#2083; "The list", ruled by Francis on 23 Dec 2026 with its drawing shown), clicked
// through as a GM would, on the stand-in database. Invented packs, places and people only. In plain words:
//   * the Scene's ⋯ has its line only when players see something that the pack no longer has, as its last item;
//   * the list tells the words as shown, where they are from and which group sees them, each with an open eye; a tap hides
//     it from that group and its row goes; its toast's Undo brings it back; with the last one the list closes;
//   * an old look of a hazard, which no card has an eye for any more (#2364), is in the list too;
//   * a refused hide leaves the row and says why; a second tap while the first is on its way does nothing;
//   * after a row went, the next one's eye has the keyboard;
//   * after an Update, the import's card has the line for that pack, over every campaign of the GM's that uses it, and
//     says whose campaign where there are more; nothing dropped: no line.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { loadStillShown } from '../modules/expedition/stillShown.ts';
import { openTab } from '../testing/playerTabs.ts';
import { newestUndo } from '../testing/toasts.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { stillSeeWords, whereWords, type StillShown } from './StillShown.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

// The read itself, watched, so that a test can wait until the list's last read is in.
vi.mock('../modules/expedition/stillShown.ts', async (original) => {
  const real = await original<typeof import('../modules/expedition/stillShown.ts')>();
  return { ...real, loadStillShown: vi.fn(real.loadStillShown) };
});
/** Every read of the list so far is in, and drawn. */
async function readIn(atLeast = 1) {
  await waitFor(() => expect(vi.mocked(loadStillShown).mock.calls.length).toBeGreaterThanOrEqual(atLeast));
  await act(async () => void (await Promise.all(vi.mocked(loadStillShown).mock.results.map((read) => read.value as Promise<unknown>))));
}

const PACK = 'pack-fen';
const BINS = 'Four bins of black oak, lids nailed down.';
const LAMPS = 'Two lit lamps under low beams.';

let world: FakeWorld;
let gm: string;

beforeEach(() => {
  vi.mocked(loadStillShown).mockClear();
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
  gm = world.addPerson('priya@lantern.example', 'Priya');
  world.signInAs(gm);
  world.tables.packs.push({ id: PACK, owner_user_id: gm, campaign_id: null, name: 'The Black Fen', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', extra_meta: { id: 'black-fen' }, updated_at: '2026-12-20T12:00:00Z' });
  const store = { id: 'store', name: 'The Long Store', type: 'location', gm: { text: { blocks: [{ id: 'dust', p: 'Dust lies thick.' }] } }, gmOnly: ['gm'] };
  world.tables.library_entries.push({ id: 'entry-store', pack_id: PACK, kind: 'location', pack_entry_id: 'store', name: store.name, data: store });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const shownNow = { shown: true, undone: false, replaced: false, shown_at: '2026-12-20T12:00:00Z', created_by: null, carried: false };

/** A campaign of the GM's that uses the pack, its party and Group 2 (Ash), and the Long Store. */
function campaignOf(name: string) {
  const campaign = world.addCampaign(name, gm);
  const [wren, ash] = [world.addCharacter(campaign, 'Wren'), world.addCharacter(campaign, 'Ash')];
  world.tables.campaign_packs.push({ id: `link-${campaign}`, campaign_id: campaign, pack_id: PACK, pack_name: 'The Black Fen', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.party_groups.push({ campaign_id: campaign, number: 1 }, { campaign_id: campaign, number: 2 });
  world.tables.party_group_members.push({ id: `m-${wren}`, campaign_id: campaign, group_number: 1, actor_id: wren }, { id: `m-${ash}`, campaign_id: campaign, group_number: 2, actor_id: ash });
  const place = `store-${campaign}`;
  world.tables.places.push({ id: place, campaign_id: campaign, name: 'The Long Store', pack_id: PACK, pack_entry_id: 'store', undone: false });
  const row = (rowId: string, words: string, group = 1) => {
    const id = crypto.randomUUID();
    world.tables.place_row_shows.push({ id, campaign_id: campaign, place_id: place, group_number: group, row_id: rowId, table_row: null, words: { blocks: [{ p: words }] }, book_order: 1, ...shownNow });
    return id;
  };
  const picture = (kind: string, entryId: string, name: string, alt: string, group = 1) => {
    const id = crypto.randomUUID();
    world.tables.picture_shows.push({ id, campaign_id: campaign, group_number: group, pack_id: PACK, entry_kind: kind, entry_id: entryId, entry_name: name, asset_id: `copy-${id}`, alt, ...shownNow });
    return id;
  };
  return { campaign, row, picture };
}
/** What the pack lost: a row, a picture of the store, and a creature's for Group 2; and a row the pack still has. */
function lost(at: ReturnType<typeof campaignOf>) {
  at.row('dust', 'Dust lies thick.');
  return { bins: at.row('bins', BINS), lamps: at.picture('image', 'lamps', 'The Long Store', LAMPS), lurker: at.picture('statBlock', 'bog-lurker', 'Bog lurker', 'One pale eye.', 2) };
}
const stored = (id: string) => [...world.tables.place_row_shows, ...world.tables.picture_shows].find((s) => s.id === id)!.shown;

async function openScene(name: string) {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(name) }));
  await openTab(user, 'Scene');
  await screen.findByRole('heading', { name: 'No session yet' });
  return user;
}
const LINE = /^Players still see /;
async function openList(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  await user.click(await screen.findByRole('button', { name: LINE }));
  return screen.findByRole('dialog', { name: 'Players still see' });
}
const rows = () => [...document.querySelectorAll('.still-shown .list-row')].map((row) => [row.querySelector('.list-row__title')!.textContent, row.querySelector('.list-row__sub')!.textContent]);
const eye = (words: string) => screen.getByRole('switch', { name: `Players see: ${words}` });

describe('the line in the Scene’s ⋯', () => {
  // Purpose: the line counts only what the pack no longer has, stands last in the menu, and opens the list: the words as
  // shown, where they are from, who sees them, each eye open.
  it('tells how many, and opens the list of them', async () => {
    lost(campaignOf('The Ash Barrows'));
    const user = await openScene('The Ash Barrows');
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    const line = await screen.findByRole('button', { name: 'Players still see 3 things that the pack no longer has' });
    expect([...document.querySelectorAll('.more-menu__panel button')].at(-1)).toBe(line);
    await user.click(line);
    await screen.findByRole('dialog', { name: 'Players still see' });
    expect(rows()).toEqual([
      [BINS, 'Words of the Long Store. The party'],
      [LAMPS, 'A picture of the Long Store. The party'],
      ['Bog lurker', 'A picture. Group 2'],
    ]);
    expect(screen.getAllByRole('switch').map((one) => one.getAttribute('aria-checked'))).toEqual(['true', 'true', 'true']);
  });

  // Purpose: with nothing to hide the menu has no such line, though players see a row that the pack still has.
  it('is not there when the pack still has all that players see', async () => {
    campaignOf('The Ash Barrows').row('dust', 'Dust lies thick.');
    const user = await openScene('The Ash Barrows');
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await readIn();
    expect(screen.queryByRole('button', { name: LINE })).toBeNull();
  });

  // Purpose: the list judges by the place's own pack, as its card does: another pack's place of the same id, first in the
  // setting rules, does not make what the card still draws read as gone.
  it('counts only what was lost, also when another pack has a place of the same id', async () => {
    const at = campaignOf('The Ash Barrows');
    at.row('dust', 'Dust lies thick.');
    at.row('bins', BINS);
    world.tables.packs.push({ ...world.tables.packs[0]!, id: 'pack-reed', name: 'The Reed Coast', extra_meta: { id: 'reed-coast' } });
    world.tables.campaign_packs.push({ ...world.tables.campaign_packs[0]!, id: 'link-reed', pack_id: 'pack-reed', pack_name: 'The Reed Coast', priority: 9 });
    world.tables.library_entries.push({ id: 'entry-reed-store', pack_id: 'pack-reed', kind: 'location', pack_entry_id: 'store', name: 'Reed store', data: { id: 'store', name: 'Reed store', type: 'location' } });
    const user = await openScene('The Ash Barrows');
    await openList(user);
    expect(rows()).toEqual([[BINS, 'Words of the Long Store. The party']]);
  });
});

describe('the list', () => {
  // Purpose: a tap hides the one thing from its own group and its row goes, the next eye takes the keyboard; the toast's
  // Undo shows it again and its row is back; the last one hidden closes the list, and the menu has no line any more.
  it('hides each by its eye, with Undo, and closes with the last', async () => {
    const { bins, lamps, lurker } = lost(campaignOf('The Ash Barrows'));
    const user = await openScene('The Ash Barrows');
    await openList(user);
    await user.click(eye(BINS));
    expect(await screen.findByText('Hidden from the party')).toBeTruthy();
    expect(rows().map(([words]) => words)).toEqual([LAMPS, 'Bog lurker']);
    expect([stored(bins), stored(lamps), stored(lurker)]).toEqual([false, true, true]);
    await waitFor(() => expect(document.activeElement).toBe(eye(LAMPS)));

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(rows().map(([words]) => words)).toEqual([BINS, LAMPS, 'Bog lurker']));
    expect(stored(bins)).toBe(true);

    await user.click(eye('Bog lurker'));
    expect(await screen.findByText('Hidden from Group 2')).toBeTruthy();
    await user.click(eye(BINS));
    await waitFor(() => expect(rows()).toHaveLength(1));
    await user.click(eye(LAMPS));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Players still see' })).toBeNull());
    expect([stored(bins), stored(lamps), stored(lurker)]).toEqual([false, false, false]);

    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await readIn(2);
    expect(screen.queryByRole('button', { name: LINE })).toBeNull();
  });

  // Purpose: on a slow device the next frame can come before the row has gone; the next eye still gets the keyboard, never
  // the eye that leaves.
  it('moves the keyboard to the next eye though the row is still there', async () => {
    lost(campaignOf('The Ash Barrows'));
    const user = await openScene('The Ash Barrows');
    await openList(user);
    const frame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((run) => {
      run(0);
      return 0;
    });
    try {
      await user.click(eye(BINS));
      await waitFor(() => expect(rows()).toHaveLength(2));
      expect(document.activeElement).toBe(eye(LAMPS));
    } finally {
      frame.mockRestore();
    }
  });

  // Purpose: a hide the database refuses leaves its row, its eye open again, and says why; a second tap while the first is
  // on its way sends nothing.
  it('keeps the row and says why when a hide is refused', async () => {
    const { bins } = lost(campaignOf('The Ash Barrows'));
    const user = await openScene('The Ash Barrows');
    await openList(user);
    let answer: () => void = () => {};
    const send = vi.spyOn(world.db, 'rpc').mockImplementation((() => new Promise((done) => (answer = () => done({ data: null, error: { code: 'P0001', message: 'The fen is closed.' } })))) as never);
    await user.click(eye(BINS));
    expect(eye(BINS).getAttribute('aria-checked')).toBe('false');
    await user.click(eye(BINS));
    expect(send.mock.calls.filter(([name]) => (name as string) === 'show_place_row')).toHaveLength(1);
    await act(async () => answer());
    expect(await screen.findByText('The fen is closed.')).toBeTruthy();
    expect(eye(BINS).getAttribute('aria-checked')).toBe('true');
    expect([rows().length, stored(bins)]).toEqual([3, true]);
  });
});

describe('an old look of a hazard (#2364)', () => {
  const LOOK = 'One lid sags in the middle.';
  /** The party in the Long Store, whose hazard's look they were shown before a hazard's row had an eye. */
  function lookShown(at: ReturnType<typeof campaignOf>) {
    Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-store')!.data as object, { hazards: [{ name: 'The rotten lid', appearance: LOOK, trigger: 'Leaned on' }] });
    const when = '2026-12-20T12:00:00Z';
    world.tables.expeditions.push({ id: 'trip', campaign_id: at.campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gm, undone: false, version: 1 });
    world.tables.group_places.push({ id: 'visit', campaign_id: at.campaign, expedition_id: 'trip', group_number: 1, place_id: `store-${at.campaign}`, shown: true, moved_on: false, undone: false, created_at: when });
    world.tables.place_pieces.push({ id: 'piece-lid', place_id: `store-${at.campaign}`, campaign_id: at.campaign, kind: 'hazard', body: LOOK, lead: '', position: 1, gm_value: 'The rotten lid', gm_trigger: 'Leaned on', gm_stat_line: '', version: 1, undone: false, created_at: when });
    world.tables.piece_shows.push({ id: 'show-lid', piece_id: 'piece-lid', group_place_id: 'visit', campaign_id: at.campaign, shown: true, shown_at: when, undone: false, version: 1, created_at: when });
  }

  // Purpose: the look has no eye on any card now that Hidden here is gone. The menu's line counts it with what a pack lost
  // and says "this page", since the pack still has it; a tap hides it, and the toast's Undo brings it back.
  it('is in the list with what the pack lost, and is hidden and brought back there', async () => {
    const at = campaignOf('The Ash Barrows');
    at.row('bins', BINS);
    lookShown(at);
    const user = await openScene('The Ash Barrows');
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(await screen.findByRole('button', { name: 'Players still see 2 things that this page no longer shows' }));
    await screen.findByRole('dialog', { name: 'Players still see' });
    expect(rows()).toEqual([
      [BINS, 'Words of the Long Store. The party'],
      [LOOK, 'Words of the Long Store. The party'],
    ]);
    const shown = () => world.tables.piece_shows.find((s) => s.id === 'show-lid')!.shown;
    await user.click(eye(LOOK));
    expect(await screen.findByText('Hidden from the party')).toBeTruthy();
    expect([rows().map(([words]) => words), shown()]).toEqual([[BINS], false]);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(rows().map(([words]) => words)).toEqual([BINS, LOOK]));
    expect(shown()).toBe(true);
  });
});

describe('the line on the import’s card', () => {
  const update = async (blocks: object[]) => {
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await screen.findByRole('heading', { name: 'Your campaigns' });
    await user.click(screen.getByRole('button', { name: 'Account and device options' }));
    await user.click(screen.getByRole('button', { name: 'Rules library' }));
    await screen.findByRole('heading', { name: 'Rules library' });
    const file = { format: 'tabletop-pack', formatVersion: 4, meta: { id: 'black-fen', name: 'The Black Fen', kind: 'adventure', version: '2' }, locations: [{ id: 'store', name: 'The Long Store', type: 'location', gm: { text: { blocks } } }] };
    await user.upload(screen.getByLabelText('Update The Black Fen from a file'), new File([JSON.stringify(file)], 'black-fen.pack.json'));
    await screen.findByRole('heading', { name: 'Update The Black Fen' });
    await user.click(screen.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }));
    await screen.findByText('The Black Fen was updated.');
    return user;
  };

  // Purpose: the Update that dropped a row says so on its card, over both of the GM's campaigns, each named; the last one
  // hidden closes the list and the line goes; its toast's Undo, after that, brings the line back.
  it('counts what the Update dropped in every campaign, and names the campaign', async () => {
    for (const name of ['The Ash Barrows', 'Reed Coast']) campaignOf(name).row('dust', 'Dust lies thick.');
    const user = await update([{ id: 'nets', p: 'Torn nets.' }]);
    await user.click(await screen.findByRole('button', { name: 'Players still see 2 things that this pack no longer has' }));
    expect(rows()).toEqual([
      ['Dust lies thick.', 'Words of the Long Store. The party. Reed Coast'],
      ['Dust lies thick.', 'Words of the Long Store. The party. The Ash Barrows'],
    ]);
    for (let left = 2; left > 0; left -= 1) {
      await user.click(screen.getAllByRole('switch')[0]!);
      await waitFor(() => expect(screen.queryAllByRole('switch')).toHaveLength(left - 1));
    }
    await waitFor(() => expect(screen.queryByRole('button', { name: LINE })).toBeNull());
    expect(world.tables.place_row_shows.map((s) => s.shown)).toEqual([false, false]);
    // The Update's own Undo stands on the card, and the first hiding's toast behind the last one's (std-49).
    await user.click(newestUndo());
    expect(await screen.findByRole('button', { name: 'Players still see 1 thing that this pack no longer has' })).toBeTruthy();
    expect(world.tables.place_row_shows.filter((s) => s.shown)).toHaveLength(1);
  });

  // Purpose: an Update that keeps all that players see has no line on its card.
  it('is not there when the Update kept it all', async () => {
    campaignOf('The Ash Barrows').row('dust', 'Dust lies thick.');
    await update([{ id: 'dust', p: 'Dust, swept into a corner.' }]);
    await readIn();
    expect(screen.queryByRole('button', { name: LINE })).toBeNull();
  });
});

describe('its words', () => {
  // Purpose: one thing reads as one, a thousand with its comma; a place's "The" is small inside the line.
  it('count and place read as plain words', () => {
    expect([stillSeeWords(1, 'the pack'), stillSeeWords(1000, 'this pack'), stillSeeWords(1, 'this page')]).toEqual([
      'Players still see 1 thing that the pack no longer has',
      'Players still see 1,000 things that this pack no longer has',
      'Players still see 1 thing that this page no longer shows',
    ]);
    const row: StillShown = { showId: 's', campaignId: 'c', group: 3, packId: null, words: 'x', of: 'The Long Store', what: { kind: 'row', placeId: 'p', entryId: null, rowId: 'x', tableRow: null } };
    expect(whereWords(row)).toBe('Words of the Long Store. Group 3');
    // A town's row is open to everyone (#2244).
    expect(whereWords({ ...row, group: 0 })).toBe('Words of the Long Store. All players');
  });
});
