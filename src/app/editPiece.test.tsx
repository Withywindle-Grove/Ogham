// @vitest-environment jsdom
// sf-16 (plan dec-scene-feedback; page 44, EP1 and TR1, approved 2026-11-26; ⚑ 7, "Behind the arrow"): Edit piece from
// the GM's place page, on the stand-in database (the old rows of a place went with the old place card, #1693). Invented
// places and words only. In plain words:
//   * the form opens from "Edit the piece's words", the last row of a person's sheet and of Treasure here, which a box of
//     the book's words opens; the box itself never opens the form;
//   * the words first, then Kind, then "Remove this piece", and "Save" alone in the foot, the one accent;
//   * "Kind" unfolds its seven kinds in place, the picked one ticked, and a pick folds them again;
//   * "Remove this piece" takes the piece off with an Undo toast; Save changes it with no toast, says before it who sees a
//     shown piece change, and refuses a piece with no words;
//   * the X with something changed closes and says "Changes dropped.", whose Undo opens the form again with the words as
//     typed; the X with nothing changed only closes.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetPackPlaces, loadGroupPlaces, PIECE_KIND_WORDS, PIECE_KINDS, setPlace, showPiece } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openFromBox, ScenePlace } from '../testing/scenePlace.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;

/** The words of Old Harl's piece, as the pack writes them. */
const SAYS = 'A ferryman asleep on a coil of rope.';
const SHED = {
  id: 'net-shed',
  name: 'The net shed',
  key: '3',
  type: 'area',
  playerView: { text: 'Nets hang to dry over a cold brazier.', people: [{ npcId: 'old-harl', description: SAYS }] },
  hoards: [{ name: 'Crate', text: 'Eight flasks of lamp oil, dry.' }],
  treasure: [{ text: 'Lamp oil', qty: 8, hoard: 'Crate' }],
  gm: {
    text: {
      blocks: [
        { title: 'Old Harl', box: [{ p: 'He sleeps through the tide.' }], tap: { npc: 'old-harl' } },
        { title: 'Crate', box: [{ p: 'It is nailed shut.' }], tap: { hoard: 'Crate' } },
      ],
    },
  },
};

/**
 * The place page at the net shed; `shown`: with Old Harl's piece shown to the party; `newLine`: a hidden line of his that
 * stands first, as an Update leaves the book's new words beside the shown ones; `stored`: changes what is stored before the
 * page is read.
 */
async function page(shown = false, newLine?: string, stored?: () => void) {
  const people = [...(newLine ? [{ npcId: 'old-harl', description: newLine }] : []), ...SHED.playerView.people];
  const shed = { ...SHED, playerView: { ...SHED.playerView, people } };
  const entry = (kind: string, id: string, name: string, data: unknown) => world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-reed', kind, pack_entry_id: id, name, data });
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  entry('location', SHED.id, SHED.name, shed);
  entry('npc', 'old-harl', 'Old Harl', { id: 'old-harl' });
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const trip = started.data!.id;
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: SHED.id, name: SHED.name, data: shed } });
  if (!moved.ok) throw new Error(moved.message);
  const read = async () => (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
  if (shown) {
    const row = await read();
    const done = await runCommand(registry, world.db, gm(), showPiece, { campaignId: campaign, row, piece: row.pieces.find((p) => p.text === SAYS)! });
    if (!done.ok) throw new Error(done.message);
  }
  stored?.();
  render(
    <ToastHost>
      <ScenePlace db={world.db} user={gm()} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} expeditionId={trip} row={await read()} />
    </ToastHost>,
  );
}

const form = (): HTMLElement => screen.getByRole('dialog', { name: 'Edit piece' });
const field = (): HTMLTextAreaElement => within(form()).getByLabelText('What players will see');
const save = () => userEvent.click(within(form()).getByRole('button', { name: 'Save' }));
/** Old Harl's piece as it is stored. */
const his = () => world.tables.place_pieces.find((p) => p.kind === 'person' || p.body === SAYS)!;
const editRow = (sheet: HTMLElement) => userEvent.click(within(sheet).getByRole('button', { name: "Edit the piece's words" }));
/** Edit piece on Old Harl's words, through his box and his sheet. */
const editHim = async () => editRow(await openFromBox('Open Old Harl', 'Old Harl'));
/** The book's new line of Old Harl, and of the crate: hidden, and before the older one. */
const NEW_HARL = 'Old Harl keeps the shed and counts its nets.';
const NEW_CRATE = 'A nailed box that smells of the sea.';
const crateLine = () => world.tables.place_pieces.find((p) => p.lead === 'Crate' && p.body !== NEW_CRATE)!;
const addNewCrate = () => void world.tables.place_pieces.push({ ...crateLine(), id: 'piece-new-crate', body: NEW_CRATE, position: -1 });
/** A line that was shown: `show` says how (hidden again, to another group, on an earlier visit). */
const wasShown = (piece: Record<string, unknown>, show: Record<string, unknown> = { shown: false }) =>
  void world.tables.piece_shows.push({ id: `show-${String(piece.id)}`, campaign_id: campaign, group_place_id: world.tables.group_places[0]!.id, piece_id: piece.id, group_number: 1, shown: true, shown_at: '2026-12-01T10:00:00.000Z', undone: false, ...show });
const wasShownInTown = (piece: Record<string, unknown>) =>
  void world.tables.town_piece_shows.push({ id: `town-show-${String(piece.id)}`, campaign_id: campaign, group_place_id: 'visit-town', piece_id: piece.id, group_number: 1, shown: true, shown_at: '2026-12-01T10:00:00.000Z', undone: false });
/** The tables read, from now on; `town` answers the read of what was shown from a town in its place. */
function watchReads(town?: () => PromiseLike<unknown>) {
  const from = world.db.from.bind(world.db);
  const seen: string[] = [];
  vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
    seen.push(table);
    if (table !== 'town_piece_shows' || !town) return from(table as never);
    const query = { select: () => query, in: () => query, eq: () => town() };
    return query;
  }) as never);
  return seen;
}
/** Edit piece once what was shown before is read: a tap too early says so, and is made again. */
async function editOnceRead(sheet: HTMLElement) {
  await waitFor(async () => {
    if (!screen.queryByRole('dialog', { name: 'Edit piece' })) await editRow(sheet);
    expect(form()).toBeTruthy();
  });
}

/** Edit piece on the crate's words, through its box and Treasure here. */
const editCrate = async () => editRow(await openFromBox('Open the treasure: Crate', 'Treasure here'));

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
});
afterEach(cleanup);

describe('Edit piece behind the edit row (sf-16)', () => {
  // Purpose: a tap on a box never opens the form: a person's opens their sheet, a hoard's opens Treasure here.
  it('a tap on a box never opens the form', async () => {
    await page();
    const him = await openFromBox('Open Old Harl', 'Old Harl');
    expect(screen.queryByRole('dialog', { name: 'Edit piece' })).toBeNull();
    await userEvent.click(within(him).getByRole('button', { name: 'Close' }));
    const crate = await openFromBox('Open the treasure: Crate', 'Treasure here');
    expect(screen.queryByRole('dialog', { name: 'Edit piece' })).toBeNull();
    expect(within(crate).getByRole('button', { name: 'Give 8 lamp oil' })).toBeTruthy();
  });

  // Purpose: the edit row opens Edit piece at once: the words first, Kind, Remove this piece, and Save alone in the foot,
  // the one accent (no Cancel).
  it('the edit row opens the form at once: the words, Kind, Remove this piece, Save alone in the foot', async () => {
    await page();
    await editHim();
    expect(field().value).toBe(SAYS);
    const kind = within(form()).getByRole('button', { name: 'Kind Someone here' });
    const remove = within(form()).getByRole('button', { name: 'Remove this piece' });
    const saves = within(form()).getByRole('button', { name: 'Save' });
    expect(field().compareDocumentPosition(kind) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(kind.compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(kind.querySelector('.edit-piece__mark svg')).not.toBeNull();
    expect(kind.querySelectorAll('svg')).toHaveLength(1);
    const foot = saves.closest('.dialog__actions') as HTMLElement;
    expect(within(foot).getAllByRole('button')).toEqual([saves]);
    expect(form().querySelectorAll('.button-primary, .stacked-button--primary')).toHaveLength(1);
    expect(within(form()).queryByRole('button', { name: 'Cancel' })).toBeNull();
    // His piece is hidden, so nothing says that players see the change.
    expect(within(form()).queryByText(/players see the change/)).toBeNull();
  });

  // Purpose: Treasure here opens the same form from its last row, on the hoard's own words.
  it('Treasure here opens the form from its edit row', async () => {
    await page();
    await editCrate();
    expect(field().value).toContain('Eight flasks of lamp oil, dry.');
    expect(within(form()).getByRole('button', { name: 'Kind Treasure' })).toBeTruthy();
  });

  // Purpose: Kind unfolds its seven kinds in place under its row, the picked one ticked; a pick folds them and is the
  // row's new word; Save stores it with no toast (page 92 part 2, 92-7: the change shows in place).
  it('Kind unfolds its seven kinds in place; a pick folds them; Save keeps it with no toast', async () => {
    await page();
    await editHim();
    const kind = within(form()).getByRole('button', { name: 'Kind Someone here' });
    expect(kind.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(kind);
    expect(kind.getAttribute('aria-expanded')).toBe('true');
    const options = within(form()).getAllByRole('button', { pressed: undefined }).filter((b) => b.classList.contains('edit-piece__option'));
    expect(options.map((o) => o.textContent)).toEqual(PIECE_KINDS.map((k) => PIECE_KIND_WORDS[k]));
    expect(options.filter((o) => o.getAttribute('aria-pressed') === 'true').map((o) => o.textContent)).toEqual(['Someone here']);
    expect(options[2]!.querySelector('svg')).not.toBeNull();
    expect(options[1]!.querySelector('svg')).toBeNull();
    // In place: inside the form, between the Kind row and Remove this piece; no Back.
    expect(kind.compareDocumentPosition(options[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(options[6]!.compareDocumentPosition(within(form()).getByRole('button', { name: 'Remove this piece' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(form()).queryByRole('button', { name: 'Back' })).toBeNull();
    await userEvent.click(within(form()).getByRole('button', { name: 'Clue' }));
    expect(form().querySelector('.edit-piece__option')).toBeNull();
    expect(within(form()).getByRole('button', { name: 'Kind Clue' }).getAttribute('aria-expanded')).toBe('false');
    await save();
    await waitFor(() => expect(his().kind).toBe('clue'));
    expect(screen.queryByRole('dialog', { name: 'Edit piece' })).toBeNull();
    expect(screen.queryByText(`Piece changed: ${SAYS}`)).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
  });

  // Purpose (#2468): of two lines of one person, a hidden one first, the sheet edits the one players see: its words stand in
  // the form, Save changes it, and the hidden line stays as it was.
  it('of a hidden and a shown line of one person, the edit row opens the shown one', async () => {
    const newLine = 'Old Harl keeps the shed and counts its nets.';
    await page(true, newLine);
    await editHim();
    expect(field().value).toBe(SAYS);
    expect(within(form()).getByText('Shown to the party now, players see the change as you save it.')).toBeTruthy();
    await userEvent.clear(field());
    await userEvent.type(field(), 'A ferryman, awake now.');
    await save();
    const lines = () => world.tables.place_pieces.filter((p) => p.kind === 'person').map((p) => p.body);
    await waitFor(() => expect(lines()).toEqual([newLine, 'A ferryman, awake now.']));
  });

  // Purpose (#2673): of two lines of one hoard, a hidden one first, Treasure here edits the one players see, and the hidden
  // line stays as it was.
  it('of a hidden and a shown line of one hoard, the edit row opens the shown one', async () => {
    await page(false, undefined, () => {
      wasShown(crateLine(), { shown: true });
      addNewCrate();
    });
    await editCrate();
    expect(field().value).toBe('Eight flasks of lamp oil, dry.');
    await userEvent.clear(field());
    await userEvent.type(field(), 'Eight flasks, one cracked.');
    await save();
    const lines = () => world.tables.place_pieces.filter((p) => p.lead === 'Crate').map((p) => p.body);
    await waitFor(() => expect(lines()).toEqual(['Eight flasks, one cracked.', NEW_CRATE]));
  });

  // Purpose (#2673): two hidden lines of one hoard, never shown: the first, as before.
  it('of two hidden lines of one hoard, the edit row opens the first', async () => {
    await page(false, undefined, addNewCrate);
    await editOnceRead(await openFromBox('Open the treasure: Crate', 'Treasure here'));
    expect(field().value).toBe(NEW_CRATE);
  });

  // Purpose (#2673): a hoard's two lines give the same treasure: one row in Treasure here, and Send all sends it once.
  it('a hoard of two lines gives its treasure once', async () => {
    await page(false, undefined, () => {
      wasShown(crateLine(), { shown: true });
      addNewCrate();
    });
    const crate = await openFromBox('Open the treasure: Crate', 'Treasure here');
    expect(within(crate).getAllByRole('button', { name: /^Give / })).toHaveLength(1);
    await userEvent.click(within(crate).getByRole('button', { name: 'Give 8 lamp oil' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: /^Give/ })).getByRole('button', { name: /Close|Back/ }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Treasure here' })).getByRole('button', { name: 'Send all to party stash' }));
    await waitFor(() => expect(world.tables.inventory_lines.map((l) => [l.name, l.qty])).toEqual([['Lamp oil', 8]]));
  });

  // Purpose (#2672): neither line is shown now, and the older one was shown at some time: the edit row opens the older one,
  // as an Update counts it: hidden again, shown to another group, on an earlier visit, or from the place's town.
  it.each([
    ['hidden again', () => wasShown(his())],
    ['shown to another group', () => wasShown(his(), { group_place_id: 'visit-other', group_number: 2 })],
    ['shown on an earlier visit', () => wasShown(his(), { group_place_id: 'visit-earlier' })],
    ['shown from its town', () => wasShownInTown(his())],
  ])("the edit row opens a person's older line, %s", async (_how, show) => {
    await page(false, undefined, () => {
      show();
      world.tables.place_pieces.push({ ...his(), id: 'piece-new-harl', body: NEW_HARL, position: -1 });
    });
    await editOnceRead(await openFromBox('Open Old Harl', 'Old Harl'));
    expect(field().value).toBe(SAYS);
  });

  // Purpose (#2672): the same for a hoard's older line; and a show that was undone does not count.
  it("the edit row opens a hoard's older line that was hidden again, not one whose show was undone", async () => {
    await page(false, undefined, () => {
      wasShown(crateLine());
      addNewCrate();
    });
    await editOnceRead(await openFromBox('Open the treasure: Crate', 'Treasure here'));
    expect(field().value).toBe('Eight flasks of lamp oil, dry.');
    await userEvent.click(within(form()).getByRole('button', { name: /Close/ }));
    world.tables.piece_shows[0]!.undone = true;
    await editOnceRead(await openFromBox('Open the treasure: Crate', 'Treasure here'));
    expect(field().value).toBe(NEW_CRATE);
  });

  // Purpose (#2672): a show from the town that was undone does not count: the first line opens.
  it('a show from its town that was undone does not count', async () => {
    await page(false, undefined, () => {
      wasShownInTown(his());
      world.tables.town_piece_shows[0]!.undone = true;
      world.tables.place_pieces.push({ ...his(), id: 'piece-new-harl', body: NEW_HARL, position: -1 });
    });
    await editOnceRead(await openFromBox('Open Old Harl', 'Old Harl'));
    expect(field().value).toBe(NEW_HARL);
  });

  // Purpose (#2672): a shown line of another kind that names the same person does not hide that his two lines are in doubt:
  // the older one still opens.
  it('a shown clue about him leaves his own two lines in doubt', async () => {
    await page(false, undefined, () => {
      const clue = { ...his(), id: 'piece-clue', kind: 'clue', body: 'A coil of rope, still warm.', position: 90 };
      wasShown(his());
      wasShown(clue, { shown: true });
      world.tables.place_pieces.push({ ...his(), id: 'piece-new-harl', body: NEW_HARL, position: -1 }, clue);
    });
    await editOnceRead(await openFromBox('Open Old Harl', 'Old Harl'));
    expect(field().value).toBe(SAYS);
  });

  // Purpose (#2672): a line shown now wins over one shown before, and with it, or with one line, nothing more is read.
  it('a line shown now wins with no further read, and one line needs none', async () => {
    await page(true, NEW_HARL, () => wasShown(world.tables.place_pieces.find((p) => p.body === NEW_HARL)!));
    const seen = watchReads();
    await editHim();
    expect(field().value).toBe(SAYS);
    await userEvent.click(within(form()).getByRole('button', { name: /Close/ }));
    await editCrate();
    expect(field().value).toBe('Eight flasks of lamp oil, dry.');
    expect(seen).not.toContain('town_piece_shows');
  });

  // Purpose (#2672): while what was shown before is read, the edit row says so and the sheet stays; read, the row works.
  it('while it is read, the edit row says that the place is not read yet', async () => {
    let answer: (value: unknown) => void = () => undefined;
    await page(false, NEW_HARL, () => wasShown(world.tables.place_pieces.find((p) => p.body === SAYS)!));
    const seen = watchReads(() => new Promise((done) => (answer = done)));
    const him = await openFromBox('Open Old Harl', 'Old Harl');
    await editRow(him);
    expect(await screen.findByText('The place isn’t read yet')).toBeTruthy();
    // The tap does not start the running read again.
    expect(seen.filter((table) => table === 'town_piece_shows')).toHaveLength(1);
    expect(screen.queryByRole('dialog', { name: 'Edit piece' })).toBeNull();
    answer({ data: [], error: null });
    await editOnceRead(screen.getByRole('dialog', { name: 'Old Harl' }));
    expect(field().value).toBe(SAYS);
  });

  // Purpose (#2672): the read fails: the edit row opens no line, says so, and the tap reads again.
  it('when the read fails, the edit row opens no line and reads again', async () => {
    let fails = true;
    await page(false, NEW_HARL, () => wasShown(world.tables.place_pieces.find((p) => p.body === SAYS)!));
    const seen = watchReads(() => Promise.resolve(fails ? { data: null, error: { message: 'no' } } : { data: [], error: null }));
    const him = await openFromBox('Open Old Harl', 'Old Harl');
    await waitFor(() => expect(seen).toContain('town_piece_shows'));
    await editRow(him);
    expect(await screen.findByText('Try again in a moment.')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Edit piece' })).toBeNull();
    fails = false;
    await editOnceRead(screen.getByRole('dialog', { name: 'Old Harl' }));
    expect(field().value).toBe(SAYS);
  });

  // Purpose (moved from the old card's tests, #1693): a shown piece says before the save who sees the change; Save keeps
  // the new words, and the form opened again reads them.
  it('a shown piece says who sees the change; Save keeps the new words', async () => {
    await page(true);
    await editHim();
    expect(within(form()).getByText('Shown to the party now, players see the change as you save it.')).toBeTruthy();
    await userEvent.clear(field());
    await userEvent.type(field(), 'A ferryman, awake now.');
    await save();
    await waitFor(() => expect(his().body).toBe('A ferryman, awake now.'));
    expect(document.querySelector('.toast')).toBeNull();
    await editHim();
    await waitFor(() => expect(field().value).toBe('A ferryman, awake now.'));
  });

  // Purpose (moved from the old card's tests, #1693): Save with nothing typed says so, keeps the form and the piece.
  it('Save with nothing typed says so and keeps the piece', async () => {
    await page();
    await editHim();
    await userEvent.clear(field());
    await save();
    expect(await screen.findByText('Write what players will see.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Edit piece', hidden: true })).toBeTruthy();
    expect(his().body).toBe(SAYS);
  });

  // Purpose: Remove this piece takes the piece off with an Undo toast, his sheet then has no words to edit, and Undo
  // brings it back.
  it('Remove this piece removes it with an Undo toast', async () => {
    await page();
    await editHim();
    await userEvent.click(within(form()).getByRole('button', { name: 'Remove this piece' }));
    await screen.findByText(`Piece removed: ${SAYS}`);
    expect(screen.queryByRole('dialog', { name: 'Edit piece' })).toBeNull();
    const pieces = async () => (await loadGroupPlaces(world.db, campaign, String(world.tables.expeditions[0]!.id)))!.get(1)!.pieces.map((p) => p.text);
    await waitFor(async () => expect(await pieces()).not.toContain(SAYS));
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await pieces()).toContain(SAYS));
    await editHim();
    expect(field().value).toBe(SAYS);
  });

  // Purpose: the X with words changed closes the form and says "Changes dropped." with Undo; the Undo opens the form
  // again with the words (and kind) as typed; nothing was saved.
  it('the X with words changed: "Changes dropped.", and Undo opens it again as typed', async () => {
    await page();
    await editHim();
    await userEvent.clear(field());
    await userEvent.type(field(), 'A ferryman with a gull on his hat.');
    await userEvent.click(within(form()).getByRole('button', { name: 'Kind Someone here' }));
    await userEvent.click(within(form()).getByRole('button', { name: 'Hazard' }));
    await userEvent.click(within(form()).getByRole('button', { name: /Close/ }));
    expect(screen.queryByRole('dialog', { name: 'Edit piece' })).toBeNull();
    await screen.findByText('Changes dropped.');
    expect([his().kind, his().body]).toEqual(['person', SAYS]);
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(field().value).toBe('A ferryman with a gull on his hat.');
    expect(within(form()).getByRole('button', { name: 'Kind Hazard' })).toBeTruthy();
    // Closed and opened again from his sheet, it starts from the piece's own words: the dropped words were used once.
    await userEvent.click(within(form()).getByRole('button', { name: /Close/ }));
    await screen.findByText('Changes dropped.');
    await editHim();
    expect(field().value).toBe(SAYS);
  });

  // Purpose: "Changes dropped."'s Undo can never put the dropped words over another piece's form: the toast goes as soon
  // as something else opens on the page (a tap elsewhere closes no toast, std-49), and the form keeps the words typed in
  // it (the local review of #120, finding 6).
  it("the toast goes when something else opens, and another piece's form keeps its words", async () => {
    await page();
    await editHim();
    await userEvent.type(field(), ' And gulls.');
    await userEvent.click(within(form()).getByRole('button', { name: /Close/ }));
    await screen.findByText('Changes dropped.');
    const crate = await openFromBox('Open the treasure: Crate', 'Treasure here');
    expect(screen.queryByText('Changes dropped.')).toBeNull();
    await editRow(crate);
    await userEvent.clear(field());
    await userEvent.type(field(), 'A green crate');
    expect(screen.queryByRole('button', { name: 'Undo', hidden: true })).toBeNull();
    expect(field().value).toBe('A green crate');
    expect(within(form()).getByRole('button', { name: 'Kind Treasure' })).toBeTruthy();
  });

  // Purpose: the X with nothing changed only closes: no toast.
  it('the X with nothing changed only closes', async () => {
    await page();
    await editHim();
    await userEvent.click(within(form()).getByRole('button', { name: /Close/ }));
    expect(screen.queryByRole('dialog', { name: 'Edit piece' })).toBeNull();
    expect(screen.queryByText('Changes dropped.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });
});
