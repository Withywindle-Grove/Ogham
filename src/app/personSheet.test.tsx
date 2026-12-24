// @vitest-environment jsdom
// dec5-gaps piece F (#192; G-228, dg-10 to dg-16, dg-19; page 50, approved by Francis 2026-11-28 with findings 1, 5,
// 6): what a person carries, on the GM's place page. Seam 2, the parts drawn in a test, on the stand-in database.
// Invented names only (Mother Sedge, Old Harl, Wren, The Customs Shed). In plain words:
//   1. Her piece shows her Carries line under no label (fxl-2): after her stat line on a tablet, above it on a phone
//      (finding 5); a person who carries nothing is as today, with no line.
//   2. Her sheet: the place over her name, the piece's words, "Carries", a row a thing with its note, a sent row saying
//      where, the quiet line for a thing not in the packs (no id, finding 6), "Sent before", "Edit the piece's words"
//      last; no "Send all" and no accent (finding 1). A thing's own sheet has no edit row.
//   3. On the place page: her words open her sheet; a thing's row opens its sheet; To a character sends it to Wren with
//      the toast "Warden’s lantern sent to Wren." and Undo; her sheet and her line say so; Take it back returns it.
//   4. A failed read of the GM's log (#197's review S1): a read that worked before keeps its sends, so nothing is offered
//      twice; with none read before, her piece says plain words, naming her (dgc-14), and opens no sheet.
//   5. Piece Q (#228; dgc-5, dgc-6, sb4-12, sb4-13): a "Sent before" line opens that thing's sheet, which says where it
//      went ("Sent to Wren at 4. The Customs Shed, turn 3."); Take it back there returns it to her, her line and her sheet
//      follow, with no toast (page 92 part 2); a refused Take it back gives the error toast.
//   6. FX3-11 (#869; fx3-12, fx3-14, elb-8; 77-I2): Send all, her sheet's one accent, opens the Send step and sends all
//      she can give, coin included, in one send with one Undo; one thing at a time still works; her piece keeps its arrow.
//      A row she can give ends with the give icon; every other row keeps the arrow. (Part 2's preview has no Send all:
//      it is drawn without one.)
import { cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { runCommand } from '../core/commands.ts';
import { giveFind } from '../modules/expedition/findSend.ts';
import { carriesUnreadWords, type HeldState } from '../modules/expedition/personHolds.ts';
import type { TurnClock } from '../modules/expedition/placeKnowledge.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace, type GroupPlace, type Piece } from '../modules/expedition/placePlay.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage } from './GmPlacePage.tsx';
import { FoundThingSheet } from './HoardSheet.tsx';
import { useLinkDetails } from './LinkedNote.tsx';
import { CarriesLine, PersonSheetView } from './PersonSheet.tsx';
import { PieceRow } from './PlaceCard.tsx';
import { useCardLines } from './placeLinesAtHand.ts';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(cleanup);

const SEDGE_WORDS = 'A tall woman in a salt-stiff coat, a lantern on a pole at her side.';
const person = (statLine: string): Piece => ({ id: 'piece-sedge', kind: 'person', text: SEDGE_WORDS, shown: false, shownAt: null, gm: { value: '', trigger: '', statLine }, version: 1 });
const names = { byId: new Map([['npc/mother-sedge', 'Mother Sedge']]), packId: 'pack-reed' };
const linesOf = (item: HTMLElement) => [...item.querySelectorAll('.place-page__piece-words > span')].map((s) => s.textContent);

describe('1. her piece (page 50, finding 5)', () => {
  const line = <CarriesLine lead="Carries:" rest="Warden’s lantern, Iron key." />;

  // Purpose: on a tablet her stat line comes first, then the Carries line, with no label over them (fxl-2).
  it('puts the Carries line after her stat line on a tablet', () => {
    render(<ul><PieceRow page piece={person('NPC: mother-sedge')} names={names} onToggle={() => {}} onEdit={() => {}} onOpen={() => {}} carries={{ line, first: false }} /></ul>);
    expect(linesOf(screen.getByRole('listitem'))).toEqual([SEDGE_WORDS, 'The stat line never shows (NPC: Mother Sedge).', 'Carries: Warden’s lantern, Iron key.']);
    expect(screen.queryByText(/Only you see/)).toBeNull();
  });

  // Purpose: on a phone the Carries line sits above her stat line, with no label over it (fxl-2).
  it('puts the Carries line above her stat line on a phone', () => {
    render(<ul><PieceRow page piece={person('NPC: mother-sedge')} names={names} onToggle={() => {}} onEdit={() => {}} onOpen={() => {}} carries={{ line, first: true }} /></ul>);
    expect(linesOf(screen.getByRole('listitem'))).toEqual([SEDGE_WORDS, 'Carries: Warden’s lantern, Iron key.', 'The stat line never shows (NPC: Mother Sedge).']);
    expect(screen.queryByText(/Only you see/)).toBeNull();
  });

  // Purpose: a person who carries nothing is as today: no label, no line, her arrow opens Edit piece.
  it('leaves a person who carries nothing as today', () => {
    render(<ul><PieceRow page piece={person('NPC: mother-sedge')} names={names} onToggle={() => {}} onEdit={() => {}} carries={null} /></ul>);
    expect(linesOf(screen.getByRole('listitem'))).toEqual([SEDGE_WORDS, 'The stat line never shows (NPC: Mother Sedge).']);
    expect(screen.getByRole('button', { name: `Edit piece: ${SEDGE_WORDS}` })).toBeTruthy();
  });
});

describe('2. her sheet, and a thing’s sheet (page 50, findings 1 and 6)', () => {
  const state = (key: string, name: string, note: string | null, sent: HeldState['sent'] = null, qty = 1): HeldState => ({ key, itemId: key, name, qty, note, libraryEntryId: null, sent });
  const nameOf = (id: string) => (id === 'actor-wren' ? 'Wren' : 'someone');

  // Purpose: her sheet in the find sheet's person's dress: rows with notes or where they went, the quiet lines, the edit
  // row last; no "Send all" and no accent button. A "Sent before" line is a row of its own that opens that thing (dgc-5).
  it('lists her things, the quiet lines and the edit row, with no Send all and no accent', async () => {
    const onThing = vi.fn();
    render(
      <PersonSheetView
        name="Mother Sedge"
        over="4. The Customs Shed"
        words={SEDGE_WORDS}
        rows={[
          state('lantern', 'The Hooded Lantern of the Nine Drowned Wardens of Saltwick Quay', 'Carried on a pole', { to: 'actor-wren', placeId: 'shed', eventId: 'e1', seq: 1 }),
          state('oil', 'Oil flask', 'In a crate under the desk', null, 999),
        ]}
        before={[{ thing: state('key', 'Iron key', 'On a cord at her neck', { to: 'actor-wren', placeId: 'watch-house', eventId: 'e0', seq: 0 }), line: 'Sent before: Iron key, to Wren, at 6. The Watch House.' }]}
        missing="One thing Mother Sedge carries isn’t in your packs."
        nameOf={nameOf}
        onThing={onThing}
        onEdit={() => {}}
        onClose={() => {}}
        preview
      />,
    );
    const sheet = screen.getByRole('group', { name: 'Mother Sedge (preview)' });
    expect(within(sheet).getByText('4. The Customs Shed')).toBeTruthy();
    expect(within(sheet).getByText(SEDGE_WORDS)).toBeTruthy();
    expect(within(sheet).getByText('Carries', { selector: 'p' })).toBeTruthy();
    expect(within(sheet).getByText('Sent to Wren.')).toBeTruthy();
    expect(within(sheet).getByText('Oil flask ×999')).toBeTruthy();
    expect(within(sheet).getByText('In a crate under the desk')).toBeTruthy();
    expect(within(sheet).getByText('One thing Mother Sedge carries isn’t in your packs.')).toBeTruthy();
    expect(within(sheet).getByText('Sent before: Iron key, to Wren, at 6. The Watch House.')).toBeTruthy();
    const buttons = within(sheet).getAllByRole('button').map((b) => b.textContent ?? '');
    expect(buttons.at(-1)).toContain("Edit the piece's words");
    expect(buttons.some((b) => b.includes('Send all'))).toBe(false);
    expect(sheet.querySelector('.button-primary, .stacked-button--primary')).toBeNull();
    await userEvent.click(within(sheet).getByText('Oil flask ×999'));
    expect(onThing).toHaveBeenCalledWith(expect.objectContaining({ key: 'oil' }));
    // The "Sent before" line is a button, before the edit row, and opens the thing it names.
    const before = within(sheet).getByRole('button', { name: 'Sent before: Iron key, to Wren, at 6. The Watch House.' });
    await userEvent.click(before);
    expect(onThing).toHaveBeenLastCalledWith(expect.objectContaining({ key: 'key' }));
  });

  // Purpose: a thing's own sheet (TR1's one thing) has no edit row: her sheet has it.
  it('draws a thing’s sheet with no edit row', () => {
    render(<FoundThingSheet hoard={{ name: 'Warden’s lantern', words: 'A lantern on a pole.', rows: [] }} over="Mother Sedge" went={null} onCharacter={() => {}} onStash={() => {}} onTakeBack={() => {}} onClose={() => {}} preview />);
    const sheet = screen.getByRole('group', { name: 'Warden’s lantern (preview)' });
    expect(within(sheet).getByText('To a character')).toBeTruthy();
    expect(within(sheet).getByText('To the party stash')).toBeTruthy();
    expect(within(sheet).queryByText(/Edit the piece/)).toBeNull();
  });

  // Purpose (sitting C of loop 4, C9; 50-1): once sent, the thing's own sheet says where it went in plain type, its
  // tick kept, never the bold a row's "Sent to …" has.
  it('says where a sent thing went in plain type on its own sheet', () => {
    render(<FoundThingSheet hoard={{ name: 'Warden’s lantern', words: 'A lantern on a pole.', rows: [] }} over="Mother Sedge" went="Sent to Wren, turn 6." onCharacter={() => {}} onStash={() => {}} onTakeBack={() => {}} onClose={() => {}} preview />);
    const line = within(screen.getByRole('group', { name: 'Warden’s lantern (preview)' })).getByText('Sent to Wren, turn 6.');
    expect(line.className).toBe('hoard-sent hoard-sent--plain');
    expect(line.querySelector('svg')).not.toBeNull();
  });
});

describe('3. on the GM’s place page, through the stand-in database', () => {
  const registry = createAppRegistry();
  let world: FakeWorld;
  let gmId: string;
  let campaign: string;
  const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
  const SHED = {
    id: 'customs-shed',
    name: 'The Customs Shed',
    key: '4',
    type: 'area',
    playerView: {
      text: 'A low shed of tarred planks, a brazier, a ledger chained to the desk.',
      people: [{ npcId: 'mother-sedge', description: SEDGE_WORDS }, { npcId: 'old-harl', description: 'A ferryman asleep on a coil of rope.' }],
    },
  };
  const WATCH = {
    id: 'watch-house',
    name: 'The Watch House',
    key: '6',
    type: 'area',
    playerView: { text: 'A stone room with a cold hearth and a bench.', people: [{ npcId: 'mother-sedge', description: SEDGE_WORDS }] },
  };
  /** The expedition's step for the "turn N" words: a turn of ten minutes, the expedition started at the clock's 0. */
  const TURNS: TurnClock = { startedAt: 0, step: { value: 1, unit: 'turn' }, units: { turn: 600, hour: 3600, day: 86400 } };
  const entry = (kind: string, id: string, name: string, data: unknown) => world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-reed', kind, pack_entry_id: id, name, data });

  beforeEach(() => {
    world = createFakeDb();
    gmId = world.addPerson('priya@lantern.example', 'Priya');
    campaign = world.addCampaign('The Ash Barrows', gmId);
    const samId = world.addPerson('sam@lantern.example', 'Sam');
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: samId });
    world.addMember(campaign, samId, 'player', wren);
    world.signInAs(gmId);
    forgetPackPlaces();
    world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
    world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
    entry('location', SHED.id, SHED.name, SHED);
    entry('location', WATCH.id, WATCH.name, WATCH);
    entry('item', 'wardens-lantern', 'Warden’s lantern', {});
    entry('item', 'iron-key', 'Iron key', {});
    entry('npc', 'mother-sedge', 'Mother Sedge', {
      id: 'mother-sedge',
      holds: [{ itemId: 'wardens-lantern', note: 'A lantern on a pole' }, { itemId: 'iron-key', note: 'On a cord at her neck' }, { itemId: 'moon-bell' }],
    });
    entry('npc', 'old-harl', 'Old Harl', { id: 'old-harl' });
  });
  afterEach(cleanup);

  async function atShed(): Promise<{ trip: string; row: GroupPlace }> {
    const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
    const trip = started.data!.id;
    const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: SHED.id, name: SHED.name, data: SHED } });
    if (!moved.ok) throw new Error(moved.message);
    return { trip, row: (await loadGroupPlaces(world.db, campaign, trip))!.get(1)! };
  }
  function page(trip: string, row: GroupPlace, phone = false, turns: TurnClock | null = null) {
    return render(
      <ToastHost>
        <SceneWaitingProvider>
          <GmPlacePage db={world.db} user={gm()} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} expeditionId={trip} group={1} groupLabel={null} row={row} checks={[]} recent={[]} phone={phone} turns={turns} onChanged={() => {}} />
        </SceneWaitingProvider>
      </ToastHost>,
    );
  }

  // Purpose: her piece says what she carries; Old Harl, who carries nothing, is as today.
  it('shows her Carries line, and leaves a person who carries nothing as today', async () => {
    const { trip, row } = await atShed();
    page(trip, row);
    expect(await screen.findByText('Warden’s lantern, Iron key.', { exact: false })).toBeTruthy();
    // Since sf-6b (#205) both hidden pieces carry a detail row (each names a person the pack has); since fxl-2 neither
    // has a label over it; only hers has a Carries line.
    expect(screen.queryByText(/Only you see/)).toBeNull();
    expect(screen.getAllByText(/^Carries/)).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Edit piece: A ferryman asleep on a coil of rope.' })).toBeTruthy();
    expect(screen.queryByText(/moon-bell/)).toBeNull();
  });

  // Purpose: her words open her sheet; a thing's row opens its sheet; To a character sends it to Wren with the toast and
  // Undo; her sheet and her line say where it went; Take it back returns it, with no toast (page 92 part 2). Her piece carries no Give…
  // (fxl-1, ⚑ 5 A: a person who carries things stays as built).
  it('sends a thing she carries to Wren, and takes it back', async () => {
    const user = userEvent.setup();
    const { trip, row } = await atShed();
    const view = page(trip, row);
    await screen.findByText('Warden’s lantern, Iron key.', { exact: false });
    expect(screen.queryByRole('button', { name: /give its things/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: new RegExp(`^${SEDGE_WORDS}`) }));
    const sheet = await screen.findByRole('dialog', { name: '4. The Customs Shed: Mother Sedge' });
    expect(within(sheet).getByText('One thing Mother Sedge carries isn’t in your packs.')).toBeTruthy();
    // Move on is plain while her sheet is open (finding 1, as TR1).
    expect(screen.getByRole('button', { name: 'Move on' }).className).not.toContain('button-primary');
    await user.click(within(sheet).getByText('Warden’s lantern'));
    const one = await screen.findByRole('dialog', { name: 'Mother Sedge: Warden’s lantern' });
    expect(within(one).getByText('A lantern on a pole.')).toBeTruthy();
    await user.click(within(one).getByText('To a character'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Send to' })).getByText('Wren'));
    expect(await screen.findByText('Warden’s lantern sent to Wren.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Undo/ })).toBeTruthy();
    const back = await screen.findByRole('dialog', { name: '4. The Customs Shed: Mother Sedge' });
    expect(await within(back).findByText('Sent to Wren.')).toBeTruthy();
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: Iron key. Warden’s lantern sent to Wren.'));
    expect(world.tables.inventory_lines.some((l) => l.name === 'Warden’s lantern')).toBe(true);
    // Take it back, from the thing's own sheet.
    await user.click(within(back).getByText('Warden’s lantern'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Mother Sedge: Warden’s lantern' })).getByText('Take it back'));
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: Warden’s lantern, Iron key.'));
    expect(screen.queryByText('Taken back from Wren: Warden’s lantern.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
  });

  // Purpose (FX3-3, #813; fx3-7): on a tablet and the PC, her sheet, a thing's sheet and Send to open as the centred
  // card, never the Side panel at the right.
  it('opens her sheet and its steps as the centred card on a tablet', async () => {
    const user = userEvent.setup();
    const { trip, row } = await atShed();
    page(trip, row);
    await screen.findByText('Warden’s lantern, Iron key.', { exact: false });
    const centred = (card: HTMLElement) => {
      expect(card.className).toContain('dialog--centred');
      expect(card.className).not.toContain('dialog--side');
    };
    await user.click(screen.getByRole('button', { name: new RegExp(`^${SEDGE_WORDS}`) }));
    const sheet = await screen.findByRole('dialog', { name: '4. The Customs Shed: Mother Sedge' });
    centred(sheet);
    await user.click(within(sheet).getByText('Warden’s lantern'));
    const one = await screen.findByRole('dialog', { name: 'Mother Sedge: Warden’s lantern' });
    centred(one);
    await user.click(within(one).getByText('To a character'));
    centred(await screen.findByRole('dialog', { name: 'Send to' }));
  });

  /** The GM's log reads fail from now on while `down` is true (offline, a blip); every other read is as before. */
  function eventsDown() {
    const state = { down: false };
    const failed: unknown = new Proxy({}, { get: (_, key) => (key === 'then' ? (done: (v: unknown) => void) => done({ data: null, error: { message: 'offline' } }) : () => failed) });
    const real = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (state.down && table === 'events' ? failed : real(table as never))) as never);
    return state;
  }

  // Purpose (S1): after a good read showed the lantern sent to Wren, a failed read of the log keeps it sent, so her line
  // never reads "warden’s lantern" again and her sheet never offers it a second time.
  it('keeps what was sent when a later read of the log fails', async () => {
    const { trip, row } = await atShed();
    const sent = await runCommand(registry, world.db, gm(), giveFind, { campaignId: campaign, to: world.tables.actors[0]!.id as string, placeId: row.place!.id, things: [{ libraryEntryId: 'entry-wardens-lantern', qty: 1 }], coins: {}, rows: ['held:mother-sedge:wardens-lantern'] });
    expect(sent.ok).toBe(true);
    const down = eventsDown();
    const view = page(trip, row);
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: Iron key. Warden’s lantern sent to Wren.'));
    down.down = true;
    view.rerender(
      <ToastHost>
        <SceneWaitingProvider>
          <GmPlacePage db={world.db} user={gm()} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} expeditionId={trip} group={1} groupLabel={null} row={{ ...row }} checks={[]} recent={[]} onChanged={() => {}} />
        </SceneWaitingProvider>
      </ToastHost>,
    );
    await waitFor(() => expect(vi.mocked(world.db.from).mock.calls.filter(([t]) => t === 'events').length).toBeGreaterThan(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: Iron key. Warden’s lantern sent to Wren.');
  });

  // Purpose (S1, dgc-14): when the log has never been read, her piece says so in plain words, naming her, and her words
  // open no sheet, so no send is offered on a guess.
  it('says her things can’t be read when the first read of the log fails', async () => {
    const { trip, row } = await atShed();
    eventsDown().down = true;
    const view = page(trip, row);
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe("Couldn't read what Mother Sedge carries. Check your connection and try again."));
    expect(carriesUnreadWords('Mother Sedge')).toBe(view.container.querySelector('.person-carries')?.textContent);
    expect(screen.getByRole('button', { name: `Edit piece: ${SEDGE_WORDS}` })).toBeTruthy();
  });

  /**
   * The lantern sent to Wren at the Shed in turn 3 (twenty minutes in), then the party at the Watch House, where Mother
   * Sedge stands too: her sheet there lists the lantern under "Sent before".
   */
  async function sentAtShedNowAtWatch(): Promise<{ trip: string; row: GroupPlace }> {
    const { trip, row: shed } = await atShed();
    world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = 1200;
    const sent = await runCommand(registry, world.db, gm(), giveFind, { campaignId: campaign, to: world.tables.actors[0]!.id as string, placeId: shed.place!.id, things: [{ libraryEntryId: 'entry-wardens-lantern', qty: 1 }], coins: {}, rows: ['held:mother-sedge:wardens-lantern'] });
    if (!sent.ok) throw new Error(sent.message);
    const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: WATCH.id, name: WATCH.name, data: WATCH } });
    if (!moved.ok) throw new Error(moved.message);
    return { trip, row: (await loadGroupPlaces(world.db, campaign, trip))!.get(1)! };
  }
  const BEFORE = 'Sent before: Warden’s lantern, to Wren, at 4. The Customs Shed.';
  const herSheet = () => screen.findByRole('dialog', { name: '6. The Watch House: Mother Sedge' });

  // Purpose (dgc-5, sb4-13, sb4-12): at another place, a "Sent before" line opens that thing's sheet, which says where it
  // went, the place and the turn; Take it back there returns it to her, her line and her sheet follow, with no toast
  // (page 92 part 2, 92-7: the sheet shows the thing back).
  it('opens a thing sent before from its line, and takes it back from there with no toast', async () => {
    const user = userEvent.setup();
    const { trip, row } = await sentAtShedNowAtWatch();
    const view = page(trip, row, false, TURNS);
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: Iron key. Warden’s lantern sent to Wren.'));
    await user.click(screen.getByRole('button', { name: new RegExp(`^${SEDGE_WORDS}`) }));
    await user.click(within(await herSheet()).getByRole('button', { name: BEFORE }));
    const one = await screen.findByRole('dialog', { name: 'Mother Sedge: Warden’s lantern' });
    expect(await within(one).findByText('Sent to Wren at 4. The Customs Shed, turn 3.')).toBeTruthy();
    await user.click(within(one).getByText('Take it back'));
    await waitFor(() => expect(world.tables.inventory_lines.some((l) => l.name === 'Warden’s lantern' && !l.undone)).toBe(false));
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: Warden’s lantern, Iron key.'));
    // No toast (page 92 part 2, 92-7): her sheet and her line show the lantern back.
    expect(screen.queryByText('Taken back from Wren: Warden’s lantern.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    // Her sheet follows: the lantern a row of hers again, and no line says it was sent before.
    await user.click(within(screen.getByRole('dialog', { name: 'Mother Sedge: Warden’s lantern' })).getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: new RegExp(`^${SEDGE_WORDS}`) }));
    const again = await herSheet();
    expect(within(again).getByText('Warden’s lantern', { exact: true })).toBeTruthy();
    expect(within(again).queryByText(BEFORE)).toBeNull();
  });

  // Purpose (#1601): in a campaign whose clock has moved more than 1,000 times, her thing's sheet names the turn of the
  // clock's newest move before the send: with the moves before the send (not the 1,000th's turn), and with them after it
  // (the read goes back to the oldest send of what she carries).
  it.each([
    ['before', -1101],
    ['after', 1_000_000],
  ])('names the turn a thing was sent in, with more than 1,000 moves of the clock %s the send', async (_, from) => {
    const user = userEvent.setup();
    const { trip, row } = await sentAtShedNowAtWatch();
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    const move = (seq: number, seconds: number) =>
      world.tables.events.push({ id: `move-${seq}`, seq, campaign_id: campaign, type: 'clock.advance', level: 'verbose', audience: 'all', actor_user_id: gmId, target_table: 'campaign_clocks', target_id: clock.id, before: { seconds: 0 }, after: { seconds }, fiat: false, reason: null, reverts_event_id: null, request_id: `move-request-${seq}`, created_at: '2026-12-01T10:00:00Z' });
    for (let n = 0; n < 1100; n += 1) move(from + n, 6000);
    // The newest move before the send: twenty minutes in, the third turn.
    move(-1, 1200);
    page(trip, row, false, TURNS);
    await user.click(await screen.findByRole('button', { name: new RegExp(`^${SEDGE_WORDS}`) }));
    await user.click(await within(await herSheet()).findByRole('button', { name: BEFORE }));
    const one = await screen.findByRole('dialog', { name: 'Mother Sedge: Warden’s lantern' });
    expect(await within(one).findByText('Sent to Wren at 4. The Customs Shed, turn 3.')).toBeTruthy();
  });

  // Purpose: a Take it back the log refuses (Wren's lantern has changed since) gives the error toast with its reason, and
  // her line still says it went.
  it('a refused Take it back gives the error toast with its reason', async () => {
    const user = userEvent.setup();
    const { trip, row } = await sentAtShedNowAtWatch();
    world.tables.inventory_lines = [];
    const view = page(trip, row);
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: Iron key. Warden’s lantern sent to Wren.'));
    await user.click(screen.getByRole('button', { name: new RegExp(`^${SEDGE_WORDS}`) }));
    await user.click(within(await herSheet()).getByRole('button', { name: BEFORE }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Mother Sedge: Warden’s lantern' })).getByText('Take it back'));
    expect(await screen.findByText("That's changed since. Undo the later change first.")).toBeTruthy();
    expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: Iron key. Warden’s lantern sent to Wren.');
  });

  /** No piece on the card: one list, so the card's reader isn't handed a new one each draw. */
  const NO_PIECES: Piece[] = [];

  /** EB4 (#801): the setting's herons, and Mother Sedge's holds as given (her coin, a priced lump, a thing). */
  function carrying(holds: unknown[]) {
    entry('rulesSet', 'reed-rules', 'Reed rules', { currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }] });
    (world.tables.library_entries.find((e) => e.id === 'entry-mother-sedge')!.data as { holds: unknown[] }).holds = holds;
  }
  const COIN = { text: '240 herons', coins: { heron: 240 }, note: 'In a purse at her belt' };
  const RINGS = { text: 'A string of rings', value: { heron: 160 } };
  const shedSheet = () => screen.findByRole('dialog', { name: '4. The Customs Shed: Mother Sedge' });
  const stashCoins = () => world.tables.purses.find((p) => p.location_id === `location-stash-${campaign}`)?.coins as Record<string, number> | undefined;

  // Purpose (EB4; sdq-1, 74-C1, 74-C3, page 74 finding 11): her coin is a row; sent to the party stash, the built toast
  // says where with Undo, its row leaves her list with focus on the row after it, her Carries line stops naming it, and
  // no "Take it back" is offered for it; Undo puts it back on her list.
  it('sends her coin to the party stash, and its row leaves her list', async () => {
    const user = userEvent.setup();
    carrying([{ itemId: 'wardens-lantern', note: 'A lantern on a pole' }, COIN, RINGS]);
    const { trip, row } = await atShed();
    const view = page(trip, row);
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: Warden’s lantern, 240 herons, a string of rings.'));
    await user.click(screen.getByRole('button', { name: new RegExp(`^${SEDGE_WORDS}`) }));
    const sheet = await shedSheet();
    expect(within(sheet).getByText('In a purse at her belt')).toBeTruthy();
    expect(within(sheet).getByText('Worth about 160 herons')).toBeTruthy();
    await user.click(within(sheet).getByText('240 herons'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Mother Sedge: 240 herons' })).getByText('To the party stash'));
    expect(await screen.findByText('Put in the party stash: 240 herons.')).toBeTruthy();
    const back = await shedSheet();
    await waitFor(() => expect(within(back).queryByText('240 herons')).toBeNull());
    expect(document.activeElement?.textContent).toContain('A string of rings');
    expect(within(back).queryByText(/Sent to the party stash|Take it back/)).toBeNull();
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: Warden’s lantern, a string of rings.'));
    expect(stashCoins()?.heron).toBe(240);
    // Undo from the toast puts the coin back on her list and in her line.
    await user.click(screen.getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: Warden’s lantern, 240 herons, a string of rings.'));
    expect(stashCoins()?.heron ?? 0).toBe(0);
  });

  // Purpose (EB4, sitting B): a priced lump goes as a thing by its words, never as coin; it stays on her list as "Sent to
  // Wren." and its own sheet offers "Take it back", which returns it.
  it('sends a priced lump to Wren as a thing, and it stays as sent', async () => {
    const user = userEvent.setup();
    carrying([COIN, RINGS]);
    const { trip, row } = await atShed();
    const view = page(trip, row);
    await waitFor(() => expect(view.container.querySelector('.person-carries')).not.toBeNull());
    await user.click(screen.getByRole('button', { name: new RegExp(`^${SEDGE_WORDS}`) }));
    await user.click(within(await shedSheet()).getByText('A string of rings'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Mother Sedge: A string of rings' })).getByText('To a character'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Send to' })).getByText('Wren'));
    expect(await screen.findByText('A string of rings sent to Wren.')).toBeTruthy();
    const back = await shedSheet();
    expect(await within(back).findByText('Sent to Wren.')).toBeTruthy();
    expect(world.tables.inventory_lines.some((l) => l.name === 'A string of rings')).toBe(true);
    expect(Object.values((world.tables.purses.find((p) => p.actor_id !== null && p.actor_id !== undefined)?.coins ?? {}) as Record<string, number>).every((n) => n === 0)).toBe(true);
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: 240 herons. A string of rings sent to Wren.'));
    await user.click(within(back).getByText('A string of rings'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Mother Sedge: A string of rings' })).getByText('Take it back'));
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: 240 herons, a string of rings.'));
    // Taking it back has no toast (the sheet shows it back).
    expect(screen.queryByText('Taken back from Wren: A string of rings.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
  });

  // Purpose (sdq-4, 74-P7, page 74 finding 11): coin that was all she carried, once sent to Wren, leaves "Nothing now."
  // under "Carries" with focus on "Edit the piece's words", her line "Carries nothing now."; the toast names Wren.
  it('says Nothing now when her coin was all she carried', async () => {
    const user = userEvent.setup();
    carrying([COIN]);
    const { trip, row } = await atShed();
    const view = page(trip, row);
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: 240 herons.'));
    await user.click(screen.getByRole('button', { name: new RegExp(`^${SEDGE_WORDS}`) }));
    await user.click(within(await shedSheet()).getByText('240 herons'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Mother Sedge: 240 herons' })).getByText('To a character'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Send to' })).getByText('Wren'));
    expect(await screen.findByText('Sent to Wren: 240 herons.')).toBeTruthy();
    const back = await shedSheet();
    expect(await within(back).findByText('Nothing now.')).toBeTruthy();
    expect(document.activeElement?.textContent).toContain("Edit the piece's words");
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries nothing now.'));
  });

  // Purpose (#805 review finding 4's ⚑, ruled (a), 9 Dec 2026): her purse holds 2 herons and 7 of a coin the setting
  // doesn't list; sent to Wren, the toast names the 2 herons, her row stays and reads "7 zz" with no "Sent to" line,
  // focus stays on it, and her Carries line names it; Undo puts the whole purse back.
  it('keeps the coin a send could not carry on her list, reading what is left', async () => {
    const user = userEvent.setup();
    carrying([{ text: 'A strongbox of herons and some rings', coins: { heron: 2, zz: 7 } }]);
    const { trip, row } = await atShed();
    const view = page(trip, row);
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: 2 herons, 7 zz.'));
    await user.click(screen.getByRole('button', { name: new RegExp(`^${SEDGE_WORDS}`) }));
    await user.click(within(await shedSheet()).getByText('2 herons, 7 zz'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Mother Sedge: 2 herons, 7 zz' })).getByText('To a character'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Send to' })).getByText('Wren'));
    expect(await screen.findByText('Sent to Wren: 2 herons.')).toBeTruthy();
    const back = await shedSheet();
    expect(await within(back).findByText('7 zz')).toBeTruthy();
    expect(within(back).queryByText(/Sent to Wren|Nothing now/)).toBeNull();
    await waitFor(() => expect(document.activeElement?.textContent).toContain('7 zz'));
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: 7 zz.'));
    await user.click(screen.getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: 2 herons, 7 zz.'));
  });

  // Purpose (#805 round 2's ⚑, ruled (a) by Francis, 9 Dec 2026): coin a send can't carry ("7 zz", a key the setting
  // doesn't list) opens a sheet that offers no send and says why, both after a send left it and in a purse of it alone;
  // a purse the setting's coins are in still offers the send.
  it('offers no send for coin the setting has no word for, and says why', async () => {
    const user = userEvent.setup();
    carrying([{ text: 'A strongbox of herons and some rings', coins: { heron: 2, zz: 7 } }]);
    const { trip, row } = await atShed();
    const view = page(trip, row);
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: 2 herons, 7 zz.'));
    await user.click(screen.getByRole('button', { name: new RegExp(`^${SEDGE_WORDS}`) }));
    await user.click(within(await shedSheet()).getByText('2 herons, 7 zz'));
    const whole = await screen.findByRole('dialog', { name: 'Mother Sedge: 2 herons, 7 zz' });
    expect(within(whole).queryByText(/so it can’t be sent/)).toBeNull();
    await user.click(within(whole).getByText('To a character'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Send to' })).getByText('Wren'));
    expect(await screen.findByText('Sent to Wren: 2 herons.')).toBeTruthy();
    await user.click(within(await shedSheet()).getByText('7 zz'));
    const left = await screen.findByRole('dialog', { name: 'Mother Sedge: 7 zz' });
    expect(within(left).getByText('The setting has no such coin, so it can’t be sent.')).toBeTruthy();
    expect(within(left).queryByText(/To a character|To the party stash|Take it back/)).toBeNull();
  });

  // Purpose (#2048): a coin only a rules set an optional rule switches off lists is no coin of the setting's: no send is
  // offered for it; with the rule on, it is sent as any other.
  it('offers no send for a coin that only a rules set switched off lists, and one when it is on', async () => {
    const onOff = { default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] };
    carrying([{ text: 'A pouch of rings', coins: { ring: 7 } }]);
    entry('option', 'ring-money', 'Ring money', onOff);
    entry('rulesSet', 'ring-rules', 'Ring rules', { option: 'ring-money=on', currency: [{ key: 'ring', label: 'rings', valueInBase: 1 }] });
    const { trip, row } = await atShed();
    const openPouch = async (words: string) => {
      const user = userEvent.setup();
      const view = page(trip, row);
      await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe(`Carries: ${words}.`));
      await user.click(screen.getByRole('button', { name: new RegExp(`^${SEDGE_WORDS}`) }));
      await user.click(within(await shedSheet()).getByText(words));
      return within(await screen.findByRole('dialog', { name: `Mother Sedge: ${words}` }));
    };
    const off = await openPouch('7 ring');
    expect(off.getByText('The setting has no such coin, so it can’t be sent.')).toBeTruthy();
    expect(off.queryByText('To a character')).toBeNull();
    cleanup();
    Object.assign(world.tables.campaign_packs[0]!, { option_choices: { 'ring-money': 'on' } });
    const on = await openPouch('7 rings');
    expect(on.queryByText('The setting has no such coin, so it can’t be sent.')).toBeNull();
    expect(on.getByText('To a character')).toBeTruthy();
  });

  // Purpose (#2048): the two readers of a linked item's pop-up, the place page's and a note's, word its category by the
  // rules sets in force: by no rules set an optional rule switches off, and by that one again when the rule is on.
  it.each([
    ['the place page', () => useCardLines(world.db, campaign, NO_PIECES, null)?.linkDetail ?? null],
    ['a note', () => useLinkDetails(world.db, campaign)],
  ])('words an item’s category in %s by a rules set that is on, and not by one switched off', async (_, reader) => {
    // Its name is in its data too, as in every item the reader may know; without it the row reads as a face (#750).
    entry('item', 'reed-knife', 'Reed knife', { name: 'Reed knife', category: 'edge' });
    entry('option', 'fine-cuts', 'Fine cuts', { default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] });
    entry('rulesSet', 'cut-rules', 'Cut rules', { option: 'fine-cuts=on', itemCategories: [{ id: 'edge', name: 'Cutting things' }] });
    const shown = async () => {
      const { result, unmount } = renderHook(reader);
      await waitFor(() => expect(result.current).not.toBeNull());
      const detail = result.current!({ kind: 'item', id: 'reed-knife', packId: '', label: 'knife' } as LinkMark, 'pack-reed');
      unmount();
      expect(detail).not.toBeNull();
      return JSON.stringify(detail!.shown);
    };
    expect(await shown()).not.toContain('Cutting things');
    Object.assign(world.tables.campaign_packs[0]!, { option_choices: { 'fine-cuts': 'on' } });
    expect(await shown()).toContain('Cutting things');
  });

  // Purpose (#805, as the coin with no word above): a purse of nothing but a coin the setting doesn't list offers no send
  // from the start.
  it('offers no send for a purse of coin the setting has no word for alone', async () => {
    const user = userEvent.setup();
    carrying([{ text: 'A pouch of rings', coins: { zz: 7 } }]);
    const { trip, row } = await atShed();
    const view = page(trip, row);
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: 7 zz.'));
    await user.click(screen.getByRole('button', { name: new RegExp(`^${SEDGE_WORDS}`) }));
    await user.click(within(await shedSheet()).getByText('7 zz'));
    const sheet = await screen.findByRole('dialog', { name: 'Mother Sedge: 7 zz' });
    expect(within(sheet).getByText('The setting has no such coin, so it can’t be sent.')).toBeTruthy();
    expect(within(sheet).queryByText(/To a character|To the party stash/)).toBeNull();
  });

  // FX3-11 (#869; fx3-12, fx3-14; page 77, 77-I2). Send all and the give icon.
  const herWords = () => screen.getByRole('button', { name: new RegExp(`^${SEDGE_WORDS}`) });

  // Purpose (fx3-12, 77-I2): Send all, her sheet's one accent, opens the built Send step (To a character, To the party
  // stash) naming everything she carries; To a character, then Wren, sends it all in one send with one toast; her sheet
  // closes, her line says she carries nothing now, and her piece keeps its arrow (no Give…) and still opens her sheet,
  // which has no Send all left. The toast's Undo puts everything back on her.
  it('sends everything she carries to Wren with Send all, and Undo puts it back', async () => {
    const user = userEvent.setup();
    const { trip, row } = await atShed();
    const view = page(trip, row);
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: Warden’s lantern, Iron key.'));
    await user.click(herWords());
    const sheet = await shedSheet();
    const all = within(sheet).getByRole('button', { name: 'Send all' });
    expect(all.className).toContain('button-primary');
    expect(sheet.querySelectorAll('.button-primary, .stacked-button--primary')).toHaveLength(1);
    await user.click(all);
    const step = await screen.findByRole('dialog', { name: 'Mother Sedge: Send' });
    expect(within(step).getByText('Warden’s lantern, Iron key.')).toBeTruthy();
    expect(within(step).getByRole('button', { name: 'To the party stash' })).toBeTruthy();
    await user.click(within(step).getByRole('button', { name: 'To a character' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Send to' })).getByText('Wren'));
    expect(await screen.findByText('Sent to Wren: Warden’s lantern, Iron key.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries nothing now.'));
    expect(world.tables.inventory_lines.filter((l) => ['Warden’s lantern', 'Iron key'].includes(l.name as string))).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /give its things/ })).toBeNull();
    // Undo on the toast, tapped while it stands (any tap elsewhere closes it, page 92 part 2, ⚑ 9), puts it back.
    await user.click(screen.getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: Warden’s lantern, Iron key.'));
    expect(world.tables.inventory_lines.filter((l) => ['Warden’s lantern', 'Iron key'].includes(l.name as string) && !l.removed_at)).toHaveLength(0);
    // Sent all again: her sheet then has no Send all.
    await user.click(herWords());
    await user.click(within(await shedSheet()).getByRole('button', { name: 'Send all' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Mother Sedge: Send' })).getByRole('button', { name: 'To a character' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Send to' })).getByText('Wren'));
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries nothing now.'));
    await user.click(herWords());
    expect(within(await shedSheet()).queryByRole('button', { name: 'Send all' })).toBeNull();
  });

  // Purpose (fx3-12, elb-8): Send all to the party stash takes her coin with her things, in the one send; a lump goes
  // as a thing; Back from the Send step returns to her sheet.
  it('sends her coin with her things when Send all goes to the party stash', async () => {
    const user = userEvent.setup();
    carrying([{ itemId: 'wardens-lantern', note: 'A lantern on a pole' }, COIN, RINGS]);
    const { trip, row } = await atShed();
    const view = page(trip, row);
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries: Warden’s lantern, 240 herons, a string of rings.'));
    await user.click(herWords());
    await user.click(within(await shedSheet()).getByRole('button', { name: 'Send all' }));
    const step = await screen.findByRole('dialog', { name: 'Mother Sedge: Send' });
    expect(within(step).getByText('Warden’s lantern, 240 herons, A string of rings.')).toBeTruthy();
    await user.click(within(step).getByRole('button', { name: 'Back' }));
    await user.click(within(await shedSheet()).getByRole('button', { name: 'Send all' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Mother Sedge: Send' })).getByRole('button', { name: 'To the party stash' }));
    expect(await screen.findByText('Put in the party stash: Warden’s lantern, 240 herons, A string of rings.')).toBeTruthy();
    expect(stashCoins()?.heron).toBe(240);
    await waitFor(() => expect(view.container.querySelector('.person-carries')?.textContent).toBe('Carries nothing now.'));
  });

  // Purpose (fx3-12, story 47): one thing at a time still works from its row, and Send all then offers only what is left.
  it('still sends one thing from its row, and Send all then names only what is left', async () => {
    const user = userEvent.setup();
    const { trip, row } = await atShed();
    page(trip, row);
    await screen.findByText('Warden’s lantern, Iron key.', { exact: false });
    await user.click(herWords());
    await user.click(within(await shedSheet()).getByText('Warden’s lantern'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Mother Sedge: Warden’s lantern' })).getByText('To the party stash'));
    await screen.findByText('Warden’s lantern sent to the party stash.');
    await user.click(within(await shedSheet()).getByRole('button', { name: 'Send all' }));
    expect(within(await screen.findByRole('dialog', { name: 'Mother Sedge: Send' })).getByText('Iron key.')).toBeTruthy();
  });
});

describe('4. the give icon on her sheet’s rows (fx3-14; 77-I2)', () => {
  const state = (key: string, name: string, sent: HeldState['sent'] = null, extra: Partial<HeldState> = {}): HeldState => ({ key, itemId: key, name, qty: 1, note: null, libraryEntryId: null, sent, ...extra });
  const end = (row: HTMLElement) => row.querySelector('.list-row__chevron');

  // Purpose: a thing she still holds ends with the give icon in place of the arrow; a sent thing, coin a send can't carry,
  // a "Sent before" line and "Edit the piece's words" keep the arrow; Send all shows only with an action to run.
  it('ends a row she can give with the give icon, every other row with the arrow', () => {
    const { rerender } = render(
      <PersonSheetView
        name="Mother Sedge"
        words={SEDGE_WORDS}
        rows={[state('lantern', 'Warden’s lantern'), state('key', 'Iron key', { to: 'actor-wren', placeId: 'shed', eventId: 'e1', seq: 1 }), state('zz', '7 zz', null, { treasure: 'coin', coins: {} })]}
        before={[{ thing: state('bell', 'Moon bell', { to: null, placeId: 'watch', eventId: 'e0', seq: 0 }), line: 'Sent before: Moon bell, to the party stash.' }]}
        missing={null}
        nameOf={() => 'Wren'}
        onThing={() => {}}
        onSendAll={() => {}}
        onEdit={() => {}}
        onClose={() => {}}
        preview
      />,
    );
    const sheet = screen.getByRole('group', { name: 'Mother Sedge (preview)' });
    const rowOf = (words: string | RegExp) => within(sheet).getByRole('button', { name: words });
    expect(end(rowOf(/^Warden’s lantern/))?.className).toContain('list-row__chevron--icon');
    expect(end(rowOf(/^Warden’s lantern/))?.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 512 512');
    for (const words of [/^Iron key/, /^7 zz/, /^Sent before/, /^Edit the piece's words/]) expect(end(rowOf(words))?.className).toBe('list-row__chevron');
    expect(within(sheet).getByRole('button', { name: 'Send all' })).toBeTruthy();
    // Nothing left to give: no Send all (never a disabled button).
    rerender(
      <PersonSheetView name="Mother Sedge" words={SEDGE_WORDS} rows={[state('key', 'Iron key', { to: 'actor-wren', placeId: 'shed', eventId: 'e1', seq: 1 })]} before={[]} missing={null} nameOf={() => 'Wren'} onThing={() => {}} onSendAll={() => {}} onEdit={() => {}} onClose={() => {}} preview />,
    );
    expect(screen.queryByRole('button', { name: 'Send all' })).toBeNull();
  });
});
