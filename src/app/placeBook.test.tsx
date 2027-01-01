// @vitest-environment jsdom
// The GM's place card in the book's own words, with an eye on each row (#1671; docs/specs/scene-build.md, SB3; page 97,
// 97-G1 and 97-H2, approved 2026-12-21): the whole GM page on the stand-in database. Invented places, people and words
// only (hard rule 2). In plain words:
//   * a long fact shows whole, to its last words (pfs-3);
//   * a name the pack links opens what it names (#2355), over its row's own tap; one that nothing answers is words;
//   * a heading folds what stands under it (sfm-1, #2038; page 102, 102-G1): shut at first, at each place anew; a shut
//     one says how many of its rows players see;
//   * an eye shows its row to the group on the page at once and is stored; a second tap hides it; no toast; a refused
//     show goes back and says why; the log's Undo closes it; two quick taps end as the last one; an eye of a table's row
//     names the row by the pack's own count; a failed read says so and can be tried again; a danger box has no eye;
//   * a box and the stat line in it are two buttons side by side, neither inside the other;
//   * a box's tap: a danger box starts its encounter, a person's opens her sheet, an item's its entry, a rule's asks who
//     it caught (whoSlipped.test.tsx), a hoard's Treasure here, and Move on is plain while her sheet or Treasure here is
//     open; what no pack has says so; reading between expeditions, a danger box says why it starts nothing;
//   * a table's tap opens its rows (#1675; 97-G34), and a row's tap does one thing: starts the encounter it names, opens
//     the table it leads to, or keeps the row as rolled by hand, with Undo.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { showBookRow } from '../modules/expedition/bookRowShows.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { BOOK_UNREAD, GmPlacePage, NOT_UNDER_WAY } from './GmPlacePage.tsx';
import { EYES_UNREAD } from './PlaceBook.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
  forgetCampaignSetting();
});
afterEach(cleanup);

const LAST_WORDS = 'and the last of the eels is counted at dawn.';
const LONG_FACT = `${'The weir keeper writes down every eel. '.repeat(40)}Then the gate is shut ${LAST_WORDS}`;
const STAT_LINE = 'Bog lurker (2): armour 6, 2 hit dice, claw 1d6.';
const SHED = {
  id: 'eel-shed',
  name: 'The Eel Shed',
  key: '4',
  type: 'location',
  playerView: { text: 'A long shed over the water.', people: [{ description: 'A tall woman in a salt-stiff coat.', npcId: 'mother-sedge' }] },
  hoards: [{ name: 'Tar barrel', text: 'Two moon opals under the tar.' }],
  treasure: [{ text: 'Moon opal', qty: 2, hoard: 'Tar barrel' }],
  rules: [{ id: 'cold-water', name: 'Cold water', text: 'A character in the water is cold at once.' }],
  gm: {
    text: {
      blocks: [
        { id: 'arrive', aloud: true, p: 'Eels turn in the dark water.' },
        { id: 'keeper', lead: 'Keeper', text: 'She answers to [[npc:mother-sedge|Mother Sedge]].' },
        { id: 'count', p: LONG_FACT },
        { id: 'never', title: 'Danger', box: [{ p: 'Lurkers rise under the boards.' }, { statLine: STAT_LINE, statBlockId: 'bog-lurker' }], tap: { fight: ['bog-lurker'] } },
        { title: 'Mother Sedge', box: [{ p: 'She knows the tides.' }], tap: { npc: 'mother-sedge' } },
        { title: 'Iron key', box: [{ p: 'It hangs by the door.' }], tap: { item: 'iron-key' } },
        { title: 'Cold water', box: [{ p: 'The boards are slick.' }], tap: { rule: 'cold-water' } },
        { title: 'Tar barrel', box: [{ p: 'It is heavier than tar.' }], tap: { hoard: 'Tar barrel' } },
        { title: 'Lost bell', box: [{ p: 'No pack has it.' }], tap: { item: 'lost-bell' } },
        { id: 'drift', tableRef: 'eel-drift' },
      ],
    },
  },
};
const DRIFT = { id: 'eel-drift', name: 'What drifts by', die: 'd6', rows: [{ min: 1, max: 2, result: 'Rope' }, { note: 'No result here.' }, { min: 3, max: 6, result: 'A drowned bell' }] };

/** The party (or a second group) at the shed; `data` its pack entry. */
async function atShed(data: Record<string, unknown> & { id: string; name: string } = SHED, group = 1) {
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, id: string, name: string, more: Record<string, unknown>) => world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-reed', kind, pack_entry_id: id, name, data: { id, name, ...more } });
  entry('location', data.id, data.name, data);
  entry('table', DRIFT.id, DRIFT.name, DRIFT);
  entry('statBlock', 'bog-lurker', 'Bog lurker', { description: 'A grey shape under the duckweed.', fields: { armour: '6', 'hit dice': '2' } });
  entry('npc', 'mother-sedge', 'Mother Sedge', { role: 'the weir keeper', holds: [{ itemId: 'iron-key', note: 'On a cord' }] });
  entry('item', 'iron-key', 'Iron key', { description: 'Cold, and too large for the door.' });
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const trip = started.data!.id;
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group, name: '', packEntry: { packId: 'pack-reed', packEntryId: data.id, name: data.name, data } });
  if (!moved.ok) throw new Error(moved.message);
  return { trip, group, row: (await loadGroupPlaces(world.db, campaign, trip))!.get(group)! };
}

function drawn({ trip, group, row }: Awaited<ReturnType<typeof atShed>>, between = false) {
  return (
    <ToastHost>
      <CampaignLog db={world.db} user={gm()} campaignId={campaign}>
        <SceneWaitingProvider>
          <GmPlacePage db={world.db} user={gm()} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} expeditionId={between ? null : trip} group={group} groupLabel={group === 1 ? null : `Group ${group}`} row={row} recent={[]} units={TEST_UNITS} callerNow={noCaller} onChanged={() => undefined} />
        </SceneWaitingProvider>
      </CampaignLog>
    </ToastHost>
  );
}
function page(there: Awaited<ReturnType<typeof atShed>>, between = false) {
  render(drawn(there, between));
  return userEvent.setup();
}

const words = () => document.querySelector<HTMLElement>('.book-rows')!;
const eye = (name: string | RegExp) => screen.findByRole('switch', { name: typeof name === 'string' ? `Show players: ${name}` : name });
const isOpen = (el: HTMLElement) => el.getAttribute('aria-checked') === 'true';
/** The rows shown now, as stored: the group, the row, a table's row. */
const shown = () => world.tables.place_row_shows.filter((s) => s.shown === true && !s.undone).map((s) => [s.group_number, s.row_id, s.table_row ?? null]);

describe('the book’s words on the card', () => {
  // Purpose (pfs-3): a fact longer than 1,000 characters is read from the stored book text, to its last words, and the
  // place made from the pack has no GM notes, though a clue's GM fact is as long.
  it('shows a fact of over 1,000 characters whole, and none of it is in the notes', async () => {
    page(await atShed({ ...SHED, clues: [{ text: 'A tally of eels.', source: LONG_FACT }] }));
    expect(LONG_FACT.length).toBeGreaterThan(1000);
    expect(world.tables.place_notes.map((n) => [n.traps, n.puzzles, n.encounters, n.treasure, n.doors].join(''))).toEqual(['']);
    expect((await screen.findByText(new RegExp(LAST_WORDS))).textContent).toBe(LONG_FACT);
  });

  // Purpose (#2355): a person the pack links in a sentence opens their sheet from their name there, by a tap and by Enter,
  // and the pack's own mark is never printed.
  it('opens the person a linked name is of', async () => {
    const user = page(await atShed());
    const name = await screen.findByRole('link', { name: 'Mother Sedge' });
    expect(name.closest('strong, button')).toBeNull();
    expect(words().textContent).not.toContain('[[');
    await user.click(name);
    const sheet = await screen.findByRole('dialog', { name: 'Mother Sedge' });
    await user.click(within(sheet).getByRole('button', { name: /Close/ }));
    name.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: 'Mother Sedge' })).toBeTruthy();
  });

  /** The shed with these rows alone, and a second place of the pack beside it. */
  const linked = (...blocks: Record<string, unknown>[]) => {
    world.tables.library_entries.push({ id: 'entry-old-weir', pack_id: 'pack-reed', kind: 'location', pack_entry_id: 'old-weir', name: 'The Old Weir', data: { id: 'old-weir', name: 'The Old Weir', type: 'location', gm: { text: { blocks: [{ p: 'Back to [[place:eel-shed|the shed]].' }] } } } });
    return atShed({ ...SHED, gm: { text: { blocks } } });
  };

  // Purpose (#2355): in a row whose tap opens the treasure, the tap on a linked creature opens its stat block and leaves
  // the treasure shut; the row's own tap still opens the treasure.
  it('opens a creature linked in a treasure’s row, and the row still opens the treasure', async () => {
    const user = page(await linked({ id: 'barrel', lead: 'Barrel', text: 'Guarded by a [[statBlock:bog-lurker|grey lurker]].', tap: { hoard: 'Tar barrel' } }));
    await user.click(await screen.findByRole('link', { name: 'grey lurker' }));
    const sheet = await screen.findByRole('dialog', { name: 'Bog lurker' });
    expect(screen.queryByRole('dialog', { name: 'Treasure here' })).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: /Close/ }));
    await waitFor(async () => {
      await user.click(screen.getByRole('button', { name: 'Open the treasure: Tar barrel' }));
      expect(screen.getByRole('dialog', { name: 'Treasure here' })).toBeTruthy();
    });
  });

  // Purpose (#2355): a linked place opens its page read ahead, and nobody moves; a link there to the party's own place
  // goes back to the Scene, as Back to the Scene does.
  it('reads a linked place ahead without moving the party', async () => {
    const user = page(await linked({ p: 'A path leads to [[place:old-weir|the weir]].' }));
    const visits = world.tables.group_places.length;
    await user.click(await screen.findByRole('link', { name: 'the weir' }));
    const card = await screen.findByRole('region', { name: 'Reading ahead: The Old Weir' });
    expect(within(card).getByRole('button', { name: 'Back to the Scene' })).toBeTruthy();
    expect(world.tables.group_places).toHaveLength(visits);
    await user.click(await within(card).findByRole('link', { name: 'the shed' }));
    expect(await screen.findByRole('link', { name: 'the weir' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back to the Scene' })).toBeNull();
    expect(world.tables.group_places).toHaveLength(visits);
  });

  // Purpose (#2355): a linked thing opens its details and a linked table its rows, one in a cell of a written table too.
  it('opens a linked thing and a linked table', async () => {
    const user = page(await linked({ p: 'Roll on [[table:eel-drift|the drift]].' }, { table: { title: 'On the hook', die: 'd4', columns: ['', 'Find'], rows: [['1–4', 'An [[item:iron-key|iron key]]']] } }));
    await user.click(await screen.findByRole('link', { name: 'iron key' }));
    const entry = await screen.findByRole('dialog');
    expect(within(entry).getByText(/Cold, and too large for the door/)).toBeTruthy();
    await user.click(within(entry).getByRole('button', { name: /Close/ }));
    await user.click(screen.getByRole('link', { name: 'the drift' }));
    expect(within(await screen.findByRole('dialog')).getByText('A drowned bell')).toBeTruthy();
  });

  // Purpose (#2355, #2373): a linked rule opens its panel's words from the GM's card, one the pack keeps for the GM too.
  it('opens the panel of a linked rule', async () => {
    const there = await linked({ p: 'The boards end in [[rule:cold-water|cold water]].' });
    world.tables.library_entries.push({ id: 'entry-cold-water', pack_id: 'pack-reed', kind: 'gmReferencePanel', pack_entry_id: 'cold-water', name: 'Cold water', data: { id: 'cold-water', title: 'Cold water', gmOnly: true, entries: [{ text: 'Whoever falls in shivers until dawn.' }] } });
    const user = page(there);
    await user.click(await screen.findByRole('link', { name: 'cold water' }));
    expect(within(await screen.findByRole('dialog', { name: 'Cold water' })).getByText('Whoever falls in shivers until dawn.')).toBeTruthy();
  });

  // Purpose (#2355): a link that nothing answers is plain words with no tap and no mark of a name: a thing no pack has, a
  // rule that no pack here holds a panel of, and the place the card itself is of.
  it('leaves a link that nothing answers as words', async () => {
    page(await linked({ p: 'The [[item:lost-bell|lost bell]], [[rule:cold-water|cold water]], [[place:eel-shed|this shed]], and [[npc:mother-sedge|the keeper]].' }));
    await screen.findByRole('link', { name: 'the keeper' });
    expect(within(words()).getAllByRole('link')).toHaveLength(1);
    expect(words().querySelector('.book-rows__name')).toBeNull();
    expect(words().textContent).toContain('The lost bell, cold water, this shed, and the keeper.');
  });

  // Purpose: a place whose pack entry can't be read says so with Try again, and the try reads it.
  it('says a failed read, and Try again reads the words', async () => {
    const there = await atShed();
    const kept = world.tables.library_entries.splice(0);
    const user = page(there);
    expect(await screen.findByText(BOOK_UNREAD)).toBeTruthy();
    world.tables.library_entries.push(...kept);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Eels turn in the dark water.')).toBeTruthy();
  });
});

describe('a heading folds its section', () => {
  const LOFT = {
    id: 'net-loft',
    name: 'The Net Loft',
    gm: {
      text: {
        blocks: [
          { id: 'beams', aloud: true, p: 'Low beams, hung with old nets.' },
          { h: 'Drifting lamps' },
          { id: 'lamps', p: 'Two lamps drift under the beams.' },
          { id: 'touching', lead: 'Touching a lamp', text: 'It goes out.' },
          { h: 'Salt bins' },
          { id: 'bins', p: 'Four bins of black oak.' },
          { id: 'drift', tableRef: 'eel-drift' },
          { h: 'Nothing more' },
          { source: 'pp. 6-7' },
        ],
      },
    },
  };
  const heading = (name: RegExp) => screen.findByRole('button', { name });
  const openNow = () => screen.getAllByRole('button', { expanded: true }).filter((b) => words().contains(b)).map((b) => b.textContent);

  // Purpose (sfm-1 and its reading 1): the GM meets a long room as its headings. What stands above the first heading and
  // the book's page are in sight; a heading with nothing under it is no button; a tap opens its section alone, and the
  // next tap shuts it.
  it('starts shut, opens on a tap and shuts on the next', async () => {
    const user = page(await atShed(LOFT));
    expect(await screen.findByText('Low beams, hung with old nets.')).toBeTruthy();
    expect(screen.getByText('pp. 6-7')).toBeTruthy();
    expect(within(words()).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Drifting lamps', 'Salt bins', 'Nothing more']);
    expect(screen.queryByText('Two lamps drift under the beams.')).toBeNull();
    expect(screen.queryByText('Four bins of black oak.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Nothing more' })).toBeNull();
    const lamps = await heading(/^Drifting lamps/);
    expect(lamps.getAttribute('aria-expanded')).toBe('false');
    await user.click(lamps);
    expect(lamps.getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById(lamps.getAttribute('aria-controls')!)!.textContent).toContain('Two lamps drift under the beams.');
    expect(screen.queryByText('Four bins of black oak.')).toBeNull();
    await user.click(lamps);
    expect(lamps.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Two lamps drift under the beams.')).toBeNull();
  });

  // Purpose (sfm-1, reading 2): nothing is shown to players without the GM seeing that it is: a shut heading says how
  // many of its rows they see, a table's rows counted too; an open one says nothing, its eyes do.
  it('says on a shut heading how many of its rows players see', async () => {
    const user = page(await atShed(LOFT));
    const bins = await heading(/^Salt bins/);
    expect(bins.textContent).toBe('Salt bins');
    await user.click(bins);
    await user.click(await eye('Four bins of black oak.'));
    await user.click(await eye(/A drowned bell/));
    await waitFor(() => expect(shown()).toEqual([[1, 'bins', null], [1, 'drift', 2]]));
    expect(bins.textContent).toBe('Salt bins');
    await user.click(bins);
    expect(bins.textContent).toBe('Salt bins 2 shown');
    expect((await heading(/^Drifting lamps/)).textContent).toBe('Drifting lamps');
  });

  // Purpose: a section opened in one place is not open in the next: another place starts with every section shut.
  it('starts shut again at another place', async () => {
    const there = await atShed(LOFT);
    const { rerender } = render(drawn(there));
    const user = userEvent.setup();
    await user.click(await heading(/^Salt bins/));
    expect(openNow()).toEqual(['Salt bins']);
    const cellar = { ...LOFT, id: 'net-cellar', name: 'The Net Cellar' };
    world.tables.library_entries.push({ id: 'entry-net-cellar', pack_id: 'pack-reed', kind: 'location', pack_entry_id: cellar.id, name: cellar.name, data: cellar });
    const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: cellar.id, name: cellar.name, data: cellar } });
    expect(moved.ok).toBe(true);
    rerender(drawn({ ...there, row: (await loadGroupPlaces(world.db, campaign, there.trip))!.get(1)! }));
    expect(await screen.findByRole('heading', { name: 'The Net Cellar' })).toBeTruthy();
    expect((await heading(/^Salt bins/)).getAttribute('aria-expanded')).toBe('false');
  });

  // Purpose (reading 1): two groups at one pack place are two pages: what the GM opened for one is shut for the other.
  it('starts shut for the other group at the same place', async () => {
    const there = await atShed(LOFT);
    const { rerender } = render(drawn(there));
    const user = userEvent.setup();
    await user.click(await heading(/^Salt bins/));
    expect(openNow()).toEqual(['Salt bins']);
    const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 2, name: '', packEntry: { packId: 'pack-reed', packEntryId: LOFT.id, name: LOFT.name, data: LOFT } });
    expect(moved.ok).toBe(true);
    rerender(drawn({ ...there, group: 2, row: (await loadGroupPlaces(world.db, campaign, there.trip))!.get(2)! }));
    await waitFor(async () => expect((await heading(/^Salt bins/)).getAttribute('aria-expanded')).toBe('false'));
  });

  // Purpose (reading 2, hard rule 5): a number that may be wrong is never said. Before the eyes are read a shut heading
  // says nothing, not even "0"; a later read that fails keeps the last good count.
  it('says no count before the eyes are read, and keeps the last good one', async () => {
    const there = await atShed(LOFT);
    const show = (rowId: string) => runCommand(registry, world.db, gm(), showBookRow, { campaignId: campaign, placeId: there.row.place!.id, group: 1, rowId });
    expect((await show('bins')).ok).toBe(true);
    world.failTable('place_row_shows', 'The connection dropped.');
    const user = page(there);
    expect(await screen.findByText(EYES_UNREAD)).toBeTruthy();
    expect((await heading(/^Salt bins/)).textContent).toBe('Salt bins');
    world.failTable('place_row_shows', null);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(async () => expect((await heading(/^Salt bins/)).textContent).toBe('Salt bins 1 shown'));
    world.failTable('place_row_shows', 'The connection dropped.');
    // Another device's show: its log line asks for the eyes again.
    await act(async () => void (await show('lamps')));
    expect(await screen.findByText(EYES_UNREAD)).toBeTruthy();
    expect((await heading(/^Salt bins/)).textContent).toBe('Salt bins 1 shown');
  });

  // Purpose (reading 2): players still read a table's row that they were shown when the pack that has the table is taken
  // away; the heading counts it, though the card draws no table and no eye.
  it('counts the shown row of a table that no pack has now', async () => {
    const there = await atShed(LOFT);
    expect((await runCommand(registry, world.db, gm(), showBookRow, { campaignId: campaign, placeId: there.row.place!.id, group: 1, rowId: 'drift', tableRow: 2 })).ok).toBe(true);
    world.tables.library_entries = world.tables.library_entries.filter((entry) => entry.pack_entry_id !== DRIFT.id);
    page(there);
    await waitFor(async () => expect((await heading(/^Salt bins/)).textContent).toBe('Salt bins 1 shown'));
  });
});

describe('the eye on each row', () => {
  // Purpose: one tap shows the row to the group at once, before the answer, with no toast; a second tap hides it.
  it('shows the row at once, and hides it again', async () => {
    const user = page(await atShed());
    const keeper = await eye('Keeper');
    expect(isOpen(keeper)).toBe(false);
    let answer: () => void = () => undefined;
    const rpc = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementationOnce(((name: never, args: never) => new Promise<void>((go) => (answer = go)).then(() => rpc(name, args))) as never);
    await user.click(keeper);
    expect(isOpen(keeper)).toBe(true);
    expect(shown()).toEqual([]);
    await act(async () => answer());
    await waitFor(() => expect(shown()).toEqual([[1, 'keeper', null]]));
    expect(isOpen(keeper)).toBe(true);
    expect(document.querySelector('.toast')).toBeNull();
    expect(isOpen(await eye('Eels turn in the dark water.'))).toBe(false);
    await user.click(keeper);
    await waitFor(() => expect(shown()).toEqual([]));
    expect(isOpen(keeper)).toBe(false);
  });

  // Purpose: a row shown before is open when the page is drawn: the eyes are the stored ones.
  it('opens the eye of a row shown before', async () => {
    const there = await atShed();
    await runCommand(registry, world.db, gm(), showBookRow, { campaignId: campaign, placeId: there.row.place!.id, group: 1, rowId: 'keeper' });
    page(there);
    expect(isOpen(await eye('Keeper'))).toBe(true);
    expect(isOpen(await eye('Eels turn in the dark water.'))).toBe(false);
  });

  // Purpose: a refused show goes back and gives the database's reason; nothing is stored.
  it('goes back and says why when the show is refused', async () => {
    const user = page(await atShed());
    const keeper = await eye('Keeper');
    vi.spyOn(world.db, 'rpc').mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'That row isn’t in the book’s text any more.' } } as never);
    await user.click(keeper);
    expect(await screen.findByText('That row isn’t in the book’s text any more.')).toBeTruthy();
    expect(isOpen(await eye('Keeper'))).toBe(false);
    expect(shown()).toEqual([]);
  });

  // Purpose (92-6): with no toast, the log keeps the Undo; the eye on the open page follows it.
  it('closes when the log’s Undo takes the show back', async () => {
    const user = page(await atShed());
    await user.click(await eye('Keeper'));
    await waitFor(() => expect(shown()).toHaveLength(1));
    const line = [...world.tables.events].reverse().find((e) => e.target_table === 'place_row_shows')!;
    await act(async () => {
      const undone = await runCommand(registry, world.db, gm(), undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gmId });
      expect(undone.ok).toBe(true);
    });
    await waitFor(async () => expect(isOpen(await eye('Keeper'))).toBe(false));
  });

  // Purpose: a second tap before the first one's answer is not lost: the row ends as the last tap says.
  it('ends as the last of two quick taps', async () => {
    const user = page(await atShed());
    const keeper = await eye('Keeper');
    await user.dblClick(keeper);
    await waitFor(() => expect(world.tables.place_row_shows.map((s) => s.shown)).toEqual([false]));
    expect(isOpen(keeper)).toBe(false);
  });

  // Purpose (hand-off of #1657): a table's row is shown by its number in the pack's own list, the row the app can't
  // read counted: the bell is row 2, not 1.
  it('shows the table’s row that was tapped', async () => {
    const user = page(await atShed());
    expect(await screen.findByText('A drowned bell')).toBeTruthy();
    await user.click(await eye(/A drowned bell$/));
    await waitFor(() => expect(shown()).toEqual([[1, 'drift', 2]]));
    expect(isOpen(await eye(/A drowned bell$/))).toBe(true);
    expect(isOpen(await eye(/Rope$/))).toBe(false);
  });

  // Purpose: in a split party the eye is the group's whose page this is.
  it('shows to the group on the page', async () => {
    const user = page(await atShed(SHED, 2));
    await user.click(await eye('Keeper'));
    await waitFor(() => expect(shown()).toEqual([[2, 'keeper', null]]));
  });

  // Purpose (hard rule 5): a danger box is never shown, even with an id, and even where its fight is badly written.
  it('gives a danger box no eye', async () => {
    const badly = { ...SHED, gm: { text: { blocks: [...SHED.gm.text.blocks, { id: 'badly', title: 'Hidden danger', box: [{ p: 'Something waits.' }], tap: { fight: [] } }] } } };
    page(await atShed(badly));
    await eye('Keeper');
    expect(within(words()).getByText('Hidden danger', { exact: false })).toBeTruthy();
    expect(within(words()).queryByRole('switch', { name: /danger/i })).toBeNull();
  });

  // Purpose: a failed read of the eyes says so: an eye that may be wrong never looks sure. Try again reads them.
  it('says a failed read of the eyes, and Try again reads them', async () => {
    const there = await atShed();
    await runCommand(registry, world.db, gm(), showBookRow, { campaignId: campaign, placeId: there.row.place!.id, group: 1, rowId: 'keeper' });
    const from = world.db.from.bind(world.db);
    let down = true;
    vi.spyOn(world.db, 'from').mockImplementation(((table: never) => {
      const read = from(table);
      if (table !== 'place_row_shows' || !down) return read;
      const failing = { eq: () => failing, in: () => failing, order: () => failing, then: (go: (value: unknown) => unknown) => Promise.resolve({ data: null, error: { message: 'down' } }).then(go) };
      return { select: () => failing };
    }) as never);
    const user = page(there);
    expect(await screen.findByText(EYES_UNREAD)).toBeTruthy();
    down = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(async () => expect(isOpen(await eye('Keeper'))).toBe(true));
    expect(screen.queryByText(EYES_UNREAD)).toBeNull();
  });
});

describe('a box’s tap', () => {
  // Purpose: the box and its stat line are two real buttons, side by side in the page's structure: a button inside a
  // button is lost to a keyboard and a screen reader. The stat line opens its creature, the box starts the encounter.
  it('a danger box and its stat line are two buttons, neither inside the other', async () => {
    const user = page(await atShed());
    const start = await screen.findByRole('button', { name: 'Open the encounter: Bog lurker' });
    const stats = screen.getByRole('button', { name: STAT_LINE });
    expect(start.contains(stats) || stats.contains(start)).toBe(false);
    expect(start.closest('.book-rows__box')).toBe(stats.closest('.book-rows__box'));
    expect(words().querySelectorAll('button button, a button, button a')).toHaveLength(0);
    await user.click(stats);
    expect(within(await screen.findByRole('dialog')).getByText(/A grey shape under the duckweed/)).toBeTruthy();
    expect(world.tables.waiting_encounters).toHaveLength(0);
  });

  // Purpose (#2486; Francis, 2026-12-29): the stat line has the encounter card's look: the labels its stat block names, its
  // name and its die are marked, and every word stands as the pack prints it.
  it('a stat line marks its name, the labels its stat block names and its die, and keeps its words', async () => {
    page(await atShed());
    const stats = await screen.findByRole('button', { name: STAT_LINE });
    expect(stats.textContent).toBe(STAT_LINE);
    expect([...stats.querySelectorAll('.stat-block__label')].map((l) => l.textContent)).toEqual(['armour', 'hit dice']);
    expect([...stats.querySelectorAll('.book-rows__entry')].map((l) => l.textContent)).toEqual(['Bog lurker (2):']);
    expect(stats.querySelectorAll('.stat-block__die .die-glyph')).toHaveLength(1);
  });

  // Purpose: a danger box's tap makes the encounter with the creatures it names, at this place.
  it('a danger box starts its encounter', async () => {
    const user = page(await atShed());
    await user.click(await screen.findByRole('button', { name: 'Open the encounter: Bog lurker' }));
    await waitFor(() => expect(world.tables.waiting_encounters).toHaveLength(1));
    expect(JSON.stringify(world.tables.waiting_encounters[0])).toContain('bog-lurker');
  });

  // Purpose: a person's box opens her own sheet, with what she carries, not only her entry's words; the sheet holds the
  // accent, so Move on is plain until it closes (page 50, finding 1).
  it('a person’s box opens her sheet, and Move on is plain while it is open', async () => {
    const user = page(await atShed());
    const moveOn = () => screen.getByRole('button', { name: 'Move on', hidden: true });
    const box = await screen.findByRole('button', { name: 'Open Mother Sedge' });
    expect(moveOn().className).toContain('raised-tile--accent');
    await user.click(box);
    const sheet = await screen.findByRole('dialog', { name: 'Mother Sedge' });
    expect(await within(sheet).findByText('Iron key')).toBeTruthy();
    expect(moveOn().className).not.toContain('raised-tile--accent');
    await user.click(within(sheet).getByRole('button', { name: /Close/ }));
    expect(moveOn().className).toContain('raised-tile--accent');
  });

  // Purpose: an item's box opens its entry; a rule's box asks who it caught, by the rule's own name where the pack gives
  // no question (#1912).
  it('an item’s box opens its entry, a rule’s box asks who it caught', async () => {
    const user = page(await atShed());
    await user.click(await screen.findByRole('button', { name: 'Open Iron key' }));
    const entry = await screen.findByRole('dialog');
    expect(within(entry).getByText(/Cold, and too large for the door/)).toBeTruthy();
    await user.click(within(entry).getByRole('button', { name: /Close/ }));
    await user.click(screen.getByRole('button', { name: 'Open the rule: Cold water' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Cold water' }));
    expect(await sheet.findByText('Nobody is in this group.')).toBeTruthy();
  });

  // Purpose: a hoard's box opens Treasure here (#1672), which holds the accent, so Move on is plain until it closes (page
  // 44, TR1's note; the local review of #120, finding 3).
  it('a hoard’s box opens Treasure here, and Move on is plain while it is open', async () => {
    const user = page(await atShed());
    const moveOn = () => screen.getByRole('button', { name: 'Move on', hidden: true });
    const barrel = await screen.findByRole('button', { name: 'Open the treasure: Tar barrel' });
    expect(moveOn().className).toContain('raised-tile--accent');
    // The find is read after the words.
    await waitFor(async () => {
      await user.click(barrel);
      expect(screen.getByRole('dialog', { name: 'Treasure here' })).toBeTruthy();
    });
    const sheet = screen.getByRole('dialog', { name: 'Treasure here' });
    expect(within(sheet).getByRole('button', { name: 'Give 2 moon opal' })).toBeTruthy();
    expect(moveOn().className).not.toContain('raised-tile--accent');
    await user.click(within(sheet).getByRole('button', { name: /Close/ }));
    expect(moveOn().className).toContain('raised-tile--accent');
  });

  // Purpose (#2382): a point under a lead opens the treasure it names, and the lead above it opens nothing. Its eye is a
  // button of its own beside the tap: it shows the point's words alone, and what players are sent holds nothing of the tap.
  it('a point of a list opens its treasure or its item, with its eye beside it', async () => {
    const blocks = [
      { id: 'tent', lead: 'Tent', text: 'Patched with sailcloth.' },
      { id: 'flap', list: ['The flap is tied shut.'] },
      { id: 'inside', list: ['Inside: a barrel that smells of tar.'], tap: { hoard: 'Tar barrel' } },
      { id: 'peg', list: ['On the peg: a key.'], tap: { item: 'iron-key' } },
    ];
    const user = page(await atShed({ ...SHED, gm: { text: { blocks } } }));
    const inside = await screen.findByRole('button', { name: 'Open the treasure: Tar barrel' });
    // The open hand after the last word stands behind a space (#2383).
    expect(inside.closest('.book-rows__row')!.textContent.trim()).toBe('Inside: a barrel that smells of tar.');
    expect(document.querySelectorAll('.book-rows__tap')).toHaveLength(2);
    expect(words().querySelectorAll('button button')).toHaveLength(0);

    const shows = await eye('Inside: a barrel that smells of…');
    await user.click(shows);
    await waitFor(() => expect(shown()).toEqual([[1, 'inside', null]]));
    expect(isOpen(shows)).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(world.tables.place_row_shows[0]!.words).toEqual({ blocks: [{ list: ['Inside: a barrel that smells of tar.'] }] });

    // The find is read after the words.
    await waitFor(async () => {
      await user.click(inside);
      expect(screen.getByRole('dialog', { name: 'Treasure here' })).toBeTruthy();
    });
    await user.click(within(screen.getByRole('dialog', { name: 'Treasure here' })).getByRole('button', { name: /Close/ }));
    await user.click(screen.getByRole('button', { name: 'Open Iron key' }));
    expect(within(await screen.findByRole('dialog')).getByText(/Cold, and too large for the door/)).toBeTruthy();
  });

  // Purpose (hard rule 10): a box that names what no attached pack has still answers its tap.
  it('says when no pack has what the box names', async () => {
    const user = page(await atShed());
    await user.click(await screen.findByRole('button', { name: 'Open Lost bell' }));
    expect(await screen.findByText('That isn’t in your packs.')).toBeTruthy();
  });

  // Purpose: between expeditions a danger box starts nothing and says why.
  it('between expeditions, a danger box says why it starts nothing', async () => {
    const user = page(await atShed(), true);
    await user.click(await screen.findByRole('button', { name: 'Open the encounter: Bog lurker' }));
    expect(await screen.findByText(NOT_UNDER_WAY.title)).toBeTruthy();
    expect(world.tables.waiting_encounters).toHaveLength(0);
  });
});

describe('a table’s tap', () => {
  const NET = {
    ...DRIFT,
    rows: [
      { min: 1, max: 2, result: 'Rope' },
      { min: 3, max: 3, result: 'Two lurkers, hungry', statBlockId: 'bog-lurker', count: '2' },
      { min: 4, max: 4, result: 'Something from the deep', tableId: 'the-deep' },
      { min: 5, max: 5, result: 'A thing no pack has', statBlockId: 'pale-eel' },
      { min: 6, max: 6, result: 'A lurker and what it drags', statBlockIds: ['bog-lurker', { statBlockId: 'pale-eel', count: '1d4' }] },
    ],
  };
  const DEEP = { id: 'the-deep', name: 'The deep', die: 'd4', rows: [{ min: 1, max: 4, result: 'A cold bell' }] };
  /** At the shed, with the table and the one a row of it opens. */
  async function byTheNet(between = false) {
    const there = await atShed();
    const drift = world.tables.library_entries.find((e) => e.id === 'entry-eel-drift')!;
    drift.data = NET;
    world.tables.library_entries.push({ ...drift, id: 'entry-the-deep', pack_entry_id: DEEP.id, name: DEEP.name, data: DEEP });
    const user = page(there, between);
    await user.click(await screen.findByRole('button', { name: 'Open the table: What drifts by' }));
    return user;
  }
  const rows = (name = 'What drifts by') => screen.findByRole('dialog', { name });
  const row = async (name: RegExp, table?: string) => within(await rows(table)).getByRole('radio', { name });
  const reads = () => world.tables.table_reads.map((r) => [r.table_id, r.roll, r.row_text, r.undone]);

  // Purpose (97-G34): the pop-up holds the die, the table's name once and its rows, with no line that says to roll; the
  // eyes stay buttons of their own on the card, none inside the table's tap.
  it('opens the table’s rows, headed by the die and the name alone', async () => {
    await byTheNet();
    const sheet = await rows();
    expect(within(sheet).getAllByRole('radio')).toHaveLength(5);
    expect(within(sheet).getAllByText('What drifts by')).toHaveLength(1);
    expect(within(sheet).getByRole('heading').textContent).toBe('d6What drifts by');
    expect(sheet.textContent).not.toMatch(/Roll/);
    expect(words().querySelectorAll('button button')).toHaveLength(0);
  });

  // Purpose: a plain row's tap is kept once, by the row's own numbers, and closes the pop-up; the toast says the row
  // and its Undo takes the reading back.
  it('keeps a plain row as rolled by hand, and Undo takes it back', async () => {
    const user = await byTheNet();
    await user.dblClick(await row(/Rope/));
    await waitFor(() => expect(reads()).toEqual([['eel-drift', '1–2', 'What drifts by: Rope', false]]));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByText('1–2: Rope')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(reads()[0]![3]).toBe(true));
    expect(world.tables.waiting_encounters).toHaveLength(0);
  });

  // Purpose: a row that names a creature starts the encounter with its number, and is not kept as a plain row too.
  it('starts the encounter of a row that names a creature', async () => {
    const user = await byTheNet();
    await user.click(await row(/Two lurkers/));
    await waitFor(() => expect(world.tables.waiting_encounters).toHaveLength(1));
    expect(world.tables.waiting_encounters[0]!.pieces).toMatchObject([{ statBlockId: 'bog-lurker', count: 2 }]);
    expect(reads()).toEqual([]);
  });

  // Purpose: of several creatures, those the packs have are met; the row says which one they lack.
  it('meets the creatures the packs have, and says which are missing', async () => {
    const user = await byTheNet();
    const both = await row(/A lurker and what it drags/);
    expect(both.textContent).toContain('Not in your packs: Pale eel');
    await user.click(both);
    await waitFor(() => expect(world.tables.waiting_encounters).toHaveLength(1));
    expect(world.tables.waiting_encounters[0]!.pieces).toMatchObject([{ statBlockId: 'bog-lurker' }]);
    expect(JSON.stringify(world.tables.waiting_encounters[0])).not.toContain('pale-eel');
  });

  // Purpose (hard rule 10): a row whose one creature no pack has says so, and the rows stay open.
  it('says when no pack has the row’s creature', async () => {
    const user = await byTheNet();
    await user.click(await row(/A thing no pack has/));
    expect(await screen.findByText('That isn’t in your packs.')).toBeTruthy();
    expect(world.tables.waiting_encounters).toHaveLength(0);
    expect(reads()).toEqual([]);
  });

  // Purpose: a row that leads on opens its table and writes nothing; Back returns; the last row is kept with its way.
  it('opens the table a row leads to, with Back, and keeps the last row', async () => {
    const user = await byTheNet();
    await user.click(await row(/Something from the deep/));
    const deep = await rows('The deep');
    expect(reads()).toEqual([]);
    await user.click(within(deep).getByRole('button', { name: 'Back' }));
    await user.click(await row(/Something from the deep/));
    await user.click(await row(/A cold bell/, 'The deep'));
    await waitFor(() => expect(reads()).toEqual([['the-deep', '1–4', 'What drifts by › The deep: A cold bell', false]]));
  });

  // Purpose: a refused reading says why and leaves the rows open, so the GM can tap again.
  it('says why when a row is refused, with the rows still open', async () => {
    const user = await byTheNet();
    vi.spyOn(world.db, 'rpc').mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'Tap the row the dice showed.' } } as never);
    await user.click(await row(/Rope/));
    expect(await screen.findByText('Tap the row the dice showed.')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Rope/, hidden: true })).toBeTruthy();
    expect(reads()).toEqual([]);
  });

  // Purpose: between expeditions a creature's row says why it starts nothing, and a plain row is still kept.
  it('between expeditions, starts no encounter and still keeps a plain row', async () => {
    const user = await byTheNet(true);
    await user.click(await row(/Two lurkers/));
    expect(await screen.findByText(NOT_UNDER_WAY.title)).toBeTruthy();
    expect(world.tables.waiting_encounters).toHaveLength(0);
    await user.keyboard('{Escape}');
    await user.click(await row(/Rope/));
    await waitFor(() => expect(reads()).toHaveLength(1));
  });
});
