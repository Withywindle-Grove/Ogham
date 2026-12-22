// @vitest-environment jsdom
// sf-8 (plan dec-scene-feedback; page 44, TR1 and TR2, approved 2026-11-26): found treasure on the GM's place page, on
// the stand-in database. Invented places and things only. In plain words:
//   * fxl-1 (page 67, 67-2 A): a Treasure piece with something left to give carries "Give" where its arrow stood,
//     which opens its find sheet, a single thing too; its words open nothing; with everything sent its arrow is back
//     and opens where the thing went, with "Take it back"; with nothing to send its arrow opens Edit piece;
//   * one thing: its words, then "To a character" and "To the party stash", at once; "Edit the piece's words" last;
//   * a count: a row a thing, the edit row, then "Send all" at the foot, the sheet's one accent, sending every row left;
//   * a sent piece's sheet says where it went, with "Take it back" (no arrow), which runs the send's Undo once with a
//     toast; refused, the error toast gives the reason;
//   * a magic item goes under its plain name.
//   * FX3-11 (#869; fx3-12, fx3-14; 77-E1, 77-I1): a hoard's rows end with the give icon until sent; a magic item's own
//     piece carries Give for its thing, one send with its Treasure piece's.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { giveFind } from '../modules/expedition/findSend.ts';
import type { TurnClock } from '../modules/expedition/placeKnowledge.ts';
import { advanceTime } from '../modules/expedition/play.ts';
import { addPiece, forgetPackPlaces, loadGroupPlaces, setPlace, type GroupPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage } from './GmPlacePage.tsx';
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

const SHED = {
  id: 'net-shed',
  name: 'The net shed',
  key: '3',
  type: 'area',
  playerView: { text: 'Nets hang to dry over a cold brazier.' },
  hoards: [
    { name: 'Crate', text: 'Eight flasks of lamp oil, dry.' },
    { name: 'Sea chest', text: 'Two moon opals and a keg of iron nails.' },
  ],
  treasure: [
    { text: 'Bronze ring', magicItem: { name: 'Ring of the Drowned Bell', text: 'Its wearer is steadier against harm.', noticed: 'Cold to the touch.' } },
    { text: 'Lamp oil', qty: 8, hoard: 'Crate' },
    { text: 'Moon opal', qty: 2, hoard: 'Sea chest' },
    { text: 'Iron nail', qty: 999, hoard: 'Sea chest' },
  ],
};

async function atShed(): Promise<{ trip: string; row: GroupPlace }> {
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-net-shed', pack_id: 'pack-reed', kind: 'location', pack_entry_id: SHED.id, name: SHED.name, data: SHED });
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const trip = started.data!.id;
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: SHED.id, name: SHED.name, data: SHED } });
  if (!moved.ok) throw new Error(moved.message);
  return { trip, row: (await loadGroupPlaces(world.db, campaign, trip))!.get(1)! };
}

/** The expedition's step for the "turn N" words: a turn of ten minutes, the expedition started at the clock's 0. */
const TURNS: TurnClock = { startedAt: 0, step: { value: 1, unit: 'turn' }, units: { turn: 600, hour: 3600, day: 86400 } };

async function page(turns: TurnClock | null = null, handMade: string | null = null) {
  const { trip, row } = await atShed();
  if (handMade === null) return drawn(trip, row, turns);
  // A Treasure piece the GM wrote by hand: words only, nothing in the pack to send.
  const added = await runCommand(registry, world.db, gm(), addPiece, { campaignId: campaign, placeId: row.placeId!, kind: 'treasure', text: handMade });
  if (!added.ok) throw new Error(added.message);
  await drawn(trip, (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!, turns);
}

/** The page drawn (again) for a trip already set up. */
async function drawn(trip: string, row: GroupPlace, turns: TurnClock | null) {
  render(
    <ToastHost>
      <SceneWaitingProvider>
        <GmPlacePage db={world.db} user={gm()} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} expeditionId={trip} group={1} groupLabel={null} row={row} checks={[]} recent={[]} turns={turns} callerNow={noCaller} onChanged={() => undefined} />
      </SceneWaitingProvider>
    </ToastHost>,
  );
  // The piece opens once the setting is read: Give stands where its arrow stood, or with it sent the arrow (fxl-1).
  await waitFor(() => expect(within(piece('Bronze ring')).queryByRole('button', { name: /^Bronze ring: (give its things|sent\. Open it)$/ })).not.toBeNull());
}

/** A piece's row on the card, by the words it starts with. */
const piece = (words: string): HTMLElement => [...document.querySelectorAll<HTMLElement>('.place-page__piece')].find((li) => li.textContent?.startsWith(words))!;
const sheet = (): HTMLElement => screen.getByRole('dialog');
/** A Treasure piece's Give (fxl-1), by the name its sheet heads with. */
const give = (name: string, words = name): HTMLElement => within(piece(words)).getByRole('button', { name: `${name}: give its things` });
/** A sent Treasure piece's arrow (fxl-1): it opens where the thing went. */
const sentArrow = (name: string, words = name): HTMLElement => within(piece(words)).getByRole('button', { name: `${name}: sent. Open it` });

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
});
afterEach(cleanup);

describe('found treasure (sf-8)', () => {
  // Purpose: a single thing's Give opens its find sheet: where it goes, then the edit row last.
  it("a single thing's Give opens its sheet: To a character, To the party stash, the edit row last", async () => {
    await page();
    await userEvent.click(give('Bronze ring'));
    const rows = within(sheet()).getAllByRole('button').map((b) => b.textContent);
    expect(within(sheet()).getByRole('heading', { name: 'Bronze ring' })).toBeTruthy();
    expect(rows.filter((t) => t && /To a character|To the party stash|Edit the piece's words/.test(t))).toEqual(['To a character', 'To the party stash', "Edit the piece's words"]);
    expect(within(sheet()).queryByRole('button', { name: 'Send all' })).toBeNull();
  });

  // Purpose (fxl-1): a Treasure piece with a thing unsent carries Give (the Stacked button with the open palm, its
  // spoken name naming the piece) and no arrow, and a tap on its words opens nothing.
  it('Give stands where the arrow stood, and the words open nothing', async () => {
    await page();
    const button = give('Bronze ring');
    expect(button.textContent).toBe('Give');
    expect(button.classList.contains('stacked-button')).toBe(true);
    expect(button.classList.contains('button-secondary')).toBe(true);
    expect(button.querySelector('svg')).not.toBeNull();
    expect(piece('Bronze ring').querySelector('.place-page__opens')).toBeNull();
    expect(piece('Bronze ring').querySelector('button.place-page__piece-words')).toBeNull();
    await userEvent.click(piece('Bronze ring').querySelector<HTMLElement>('.place-page__piece-words')!);
    expect(screen.queryByRole('dialog')).toBeNull();
    // The columns: the words, the button, the eye.
    const order = [...piece('Bronze ring').children].map((el) => el.className.split(' ')[0]);
    expect(order).toEqual(['place-page__piece-words', 'button-secondary', 'place-page__eye']);
  });

  // Purpose: a sent piece's sheet says where it went and offers "Take it back", with no arrow; a tap runs the send's
  // Undo once with no toast (page 92 part 2, 92-7: the sheet shows the thing back), and the sheet offers where to send
  // it again. The thing went under its plain name. The send keeps its toast.
  // fxl-1: once sent the piece's arrow is back in Give's place and opens that sheet; taken back, Give is back.
  it('a sent piece says where it went; Take it back undoes the send once, with no toast', async () => {
    await page();
    await userEvent.click(give('Bronze ring'));
    await userEvent.click(within(sheet()).getByRole('button', { name: 'To the party stash' }));
    await screen.findByText('Put in the party stash: bronze ring.');
    expect(world.tables.inventory_lines.map((l) => l.name)).toEqual(['Bronze ring']);
    await waitFor(() => expect(within(piece('Bronze ring')).getByText('In the party stash')).toBeTruthy());
    expect(within(piece('Bronze ring')).queryByRole('button', { name: 'Bronze ring: give its things' })).toBeNull();

    await userEvent.click(sentArrow('Bronze ring'));
    expect(within(sheet()).getByText('In the party stash.')).toBeTruthy();
    const back = within(sheet()).getByRole('button', { name: 'Take it back' });
    expect(back.querySelector('.list-row__chevron, svg[data-chevron]')).toBeNull();
    expect(within(sheet()).queryByRole('button', { name: 'To the party stash' })).toBeNull();
    await userEvent.click(back);
    await waitFor(() => expect(within(sheet()).getByRole('button', { name: 'To the party stash' })).toBeTruthy());
    expect(world.tables.inventory_lines).toHaveLength(0);
    expect(world.tables.events.filter((e) => e.reverts_event_id).length).toBeGreaterThan(0);
    expect(screen.queryByText('Taken back from the party stash: bronze ring.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    await userEvent.click(within(sheet()).getByRole('button', { name: /Close/ }));
    expect(give('Bronze ring')).toBeTruthy();
    expect(piece('Bronze ring').querySelector('.place-page__opens')).toBeNull();
  });

  // Purpose (TR1): in an expedition under way, a sent piece's sheet names the turn it was sent in, "turn 3".
  it('a sent piece names the turn it was sent in', async () => {
    // Twenty minutes in: the third turn of ten minutes.
    world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = 1200;
    await page(TURNS);
    await userEvent.click(give('Bronze ring'));
    await userEvent.click(within(sheet()).getByRole('button', { name: 'To the party stash' }));
    await screen.findByText('Put in the party stash: bronze ring.');
    await waitFor(() => expect(within(piece('Bronze ring')).getByText('In the party stash')).toBeTruthy());
    // The clock moves on two turns after the send: the line still names the turn it was sent in, read from the clock's
    // own changes in the log.
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    const moved = await runCommand(registry, world.db, gm(), advanceTime, { campaignId: campaign, clock: { id: String(clock.id), campaignId: campaign, seconds: 1200, version: Number(clock.version) }, seconds: 1200 });
    expect(moved.ok).toBe(true);
    // Drawn afresh, so the clock is read again (now 2400, with its change in the log).
    const trip = String(world.tables.expeditions[0]!.id);
    cleanup();
    await drawn(trip, (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!, TURNS);
    await userEvent.click(sentArrow('Bronze ring'));
    expect(await within(sheet()).findByText('In the party stash, turn 3.')).toBeTruthy();
  });

  // Purpose (#1601): a piece sent more than 1,000 moves of the clock ago still names the turn it was sent in: the read
  // of the clock's moves goes back to the oldest send from this place.
  it('a piece sent more than 1,000 moves of the clock ago names its turn', async () => {
    const { trip, row } = await atShed();
    const sent = await runCommand(registry, world.db, gm(), giveFind, { campaignId: campaign, to: null, placeId: row.place!.id, things: [{ name: 'Bronze ring', qty: 1 }], coins: {}, rows: ['0:thing'] });
    if (!sent.ok) throw new Error(sent.message);
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    const move = (seq: number, seconds: number) =>
      world.tables.events.push({ id: `move-${seq}`, seq, campaign_id: campaign, type: 'clock.advance', level: 'verbose', audience: 'all', actor_user_id: gmId, target_table: 'campaign_clocks', target_id: clock.id, before: { seconds: 0 }, after: { seconds }, fiat: false, reason: null, reverts_event_id: null, request_id: `move-request-${seq}`, created_at: '2026-12-01T10:00:00Z' });
    // Twenty minutes in at the send, the third turn of ten minutes; then the clock's later moves.
    move(-1, 1200);
    for (let n = 0; n < 1100; n += 1) move(1_000_000 + n, 6000);
    await drawn(trip, row, TURNS);
    await userEvent.click(sentArrow('Bronze ring'));
    expect(await within(sheet()).findByText('In the party stash, turn 3.')).toBeTruthy();
  });

  // Purpose: when the send can't be undone (the thing has changed since), the error toast gives the reason, as every
  // refused command on this page does, and no pop-up opens (sf-27: the refusal pop-up is drawn after 5 Dec).
  it('Take it back refused: the error toast gives the reason, no pop-up', async () => {
    await page();
    await userEvent.click(give('Bronze ring'));
    await userEvent.click(within(sheet()).getByRole('button', { name: 'To the party stash' }));
    await screen.findByText('Put in the party stash: bronze ring.');
    world.tables.inventory_lines = [];
    await waitFor(() => expect(within(piece('Bronze ring')).getByText('In the party stash')).toBeTruthy());
    await userEvent.click(sentArrow('Bronze ring'));
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Take it back' }));
    expect(await screen.findByText("That's changed since. Undo the later change first.")).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: "Can't take it back" })).toBeNull();
  });

  // Purpose: a count's sheet lists a row a thing, then the edit row, then "Send all" at the foot, the sheet's one
  // accent, which sends every row left.
  it('a count: the rows, the edit row, then Send all at the foot, the one accent', async () => {
    await page();
    await userEvent.click(give('Crate'));
    const all = within(sheet()).getByRole('button', { name: 'Send all' });
    const edit = within(sheet()).getByRole('button', { name: "Edit the piece's words" });
    expect(within(sheet()).getByText('Lamp oil ×8')).toBeTruthy();
    expect(edit.compareDocumentPosition(all) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // One list: the edit row stands in the rows' own list, so no second rule (TR1; the local review of #120, finding 4).
    expect(sheet().querySelectorAll('.row-list')).toHaveLength(1);
    expect(edit.closest('.row-list')).toBe(within(sheet()).getByText('Lamp oil ×8').closest('.row-list'));
    expect(all.closest('.dialog__actions')).not.toBeNull();
    expect(sheet().querySelectorAll('.stacked-button--primary, .button-primary')).toHaveLength(1);
    await userEvent.click(all);
    await userEvent.click(within(sheet()).getByRole('button', { name: 'To the party stash' }));
    await screen.findByText('Put in the party stash: 8 lamp oil.');
    expect(world.tables.inventory_lines.map((l) => [l.name, l.qty])).toEqual([['Lamp oil', 8]]);
    // Nothing left (a hoard of 0 left): the arrow is back, and it opens the sheet as it stands once sent.
    await waitFor(() => expect(sentArrow('Crate')).toBeTruthy());
    expect(within(piece('Crate')).queryByRole('button', { name: 'Crate: give its things' })).toBeNull();
    await userEvent.click(sentArrow('Crate'));
    expect(within(sheet()).getByRole('heading', { name: 'Crate' })).toBeTruthy();
    expect(within(sheet()).queryByRole('button', { name: 'Send all' })).toBeNull();
  });

  // Purpose (fxl-1, ⚑ 4 A; fx3-14, 77-E1): a hoard partly sent keeps Give, and inside its sheet each thing's row ends
  // with the give icon where its arrow stood, not a button of its own; once sent, that row keeps its arrow, and so does
  // "Edit the piece's words"; a row of 999 reads "×999".
  it('a hoard partly sent keeps Give, and its rows end with the give icon', async () => {
    await page();
    await userEvent.click(give('Sea chest'));
    const rows = () => within(sheet()).getAllByRole('button').filter((b) => /×/.test(b.textContent ?? ''));
    expect(rows().map((b) => b.textContent)).toEqual(['Moon opal ×2', 'Iron nail ×999']);
    for (const row of rows()) {
      expect(row.querySelector('.list-row__chevron--icon svg')?.getAttribute('viewBox')).toBe('0 0 512 512');
      expect(row.querySelector('.stacked-button')).toBeNull();
    }
    expect(within(sheet()).getByRole('button', { name: "Edit the piece's words" }).querySelector('.list-row__chevron')?.className).toBe('list-row__chevron');
    expect(within(sheet()).queryByRole('button', { name: /give its things/ })).toBeNull();
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Moon opal ×2' }));
    await userEvent.click(within(sheet()).getByRole('button', { name: 'To the party stash' }));
    await screen.findByText(/^Put in the party stash: 2 moon opal/);
    await waitFor(() => expect(within(piece('Sea chest')).getByText('1 of 2 sent')).toBeTruthy());
    await waitFor(() => expect(within(sheet()).getByText('Moon opal ×2').closest('button')?.querySelector('.list-row__chevron')?.className).toBe('list-row__chevron'));
    expect(within(sheet()).getByText('Iron nail ×999').closest('button')?.querySelector('.list-row__chevron--icon')).not.toBeNull();
    await userEvent.click(within(sheet()).getByRole('button', { name: /Close/ }));
    expect(give('Sea chest')).toBeTruthy();
    expect(piece('Sea chest').querySelector('.place-page__opens')).toBeNull();
  });

  // Purpose (fxl-1): a Treasure piece with nothing to send (words only, written by hand) keeps its arrow to Edit piece,
  // with no Give.
  it('a Treasure piece with nothing to send keeps its arrow to Edit piece', async () => {
    const words = 'A loose board, nothing under it.';
    await page(null, words);
    expect(within(piece(words)).queryByRole('button', { name: /give its things/ })).toBeNull();
    await userEvent.click(within(piece(words)).getByRole('button', { name: `Edit piece: ${words}` }));
    expect(screen.getByRole('dialog', { name: 'Edit piece' })).toBeTruthy();
  });
});

describe('a piece that names a thing carries Give (FX3-11, #869; fx3-12; page 77, 77-I1)', () => {
  const LEAD = 'Ring of the Drowned Bell';
  const giveRing = () => give(LEAD);

  // Purpose (fx3-12, 77-I1): the magic item's own piece (the ring's truth, led by its real name) carries Give where its
  // arrow stood, as a Treasure piece does; it opens the find's Give flow for that thing, headed by the real name, the
  // edit row last; To the party stash sends it, the toast with Undo. Both the ring's pieces then show the arrow, as the
  // send is one row; the toast's Undo brings Give back on both.
  it("the magic item's piece gives its thing, one send with the Treasure piece's", async () => {
    await page();
    expect(giveRing().textContent).toBe('Give');
    await userEvent.click(giveRing());
    expect(within(sheet()).getByRole('heading', { name: 'Ring of the Drowned Bell' })).toBeTruthy();
    const rows = within(sheet()).getAllByRole('button').map((b) => b.textContent);
    expect(rows.filter((t) => t && /To a character|To the party stash|Edit the piece's words/.test(t))).toEqual(['To a character', 'To the party stash', "Edit the piece's words"]);
    await userEvent.click(within(sheet()).getByRole('button', { name: 'To the party stash' }));
    await screen.findByText(/^Put in the party stash: bronze ring\./);
    expect(world.tables.inventory_lines.map((l) => [l.name, l.qty])).toEqual([['Bronze ring', 1]]);
    await waitFor(() => expect(sentArrow(LEAD)).toBeTruthy());
    expect(sentArrow('Bronze ring')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(giveRing()).toBeTruthy());
    expect(give('Bronze ring')).toBeTruthy();
    expect(world.tables.inventory_lines).toHaveLength(0);
  });
});

describe('Give opens in the middle (FX3-3, #813; fx3-7; 77-E1)', () => {
  /** The pop-up open now is the centred card (`.dialog--centred`, 440 to 720 px from 700 px), never the Side panel. */
  const centred = () => {
    expect(sheet().className).toContain('dialog--centred');
    expect(sheet().className).not.toContain('dialog--side');
    expect(document.querySelector('.dialog__backdrop--side')).toBeNull();
  };

  // Purpose (fx3-7; 77-E1): on a tablet and the PC, Give and each of its steps (the find's rows, Send, Send to) open
  // as the centred card, as every other pop-up does, never as a panel fixed at the right edge (F-018).
  it('Give and its steps open as the centred card on a tablet', async () => {
    await page();
    await userEvent.click(give('Crate'));
    centred();
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Send all' }));
    expect(within(sheet()).getByRole('button', { name: 'To a character' })).toBeTruthy();
    centred();
    await userEvent.click(within(sheet()).getByRole('button', { name: 'To a character' }));
    expect(await screen.findByRole('dialog', { name: 'Send to' })).toBeTruthy();
    centred();
  });

  // Purpose (fx3-7): a single thing's find sheet opens as the centred card too.
  it("a single thing's sheet opens as the centred card on a tablet", async () => {
    await page();
    await userEvent.click(give('Bronze ring'));
    centred();
  });
});
