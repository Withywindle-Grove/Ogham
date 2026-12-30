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
 * stands first, as an Update leaves the book's new words beside the shown ones.
 */
async function page(shown = false, newLine?: string) {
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

  // Purpose: "Changes dropped."'s Undo can never put the dropped words over another piece's form: the tap on the way to
  // that form closes the toast (any tap elsewhere, page 92 part 2, ⚑ 9), and the form keeps the words typed in it
  // (the local review of #120, finding 6).
  it("the tap that leads to another piece's form closes the toast, and that form keeps its words", async () => {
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
