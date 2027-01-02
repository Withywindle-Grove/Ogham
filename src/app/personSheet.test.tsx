// @vitest-environment jsdom
// dec5-gaps piece F (#192; G-228, dg-10 to dg-16, dg-19; page 50, approved by Francis 2026-11-28 with findings 1, 5,
// 6): what a person carries, on their sheet, which a tap on their box in the book's words opens on the GM's place page
// (#1671). Seam 2, the parts drawn in a test, on the stand-in database.
// Invented names only (Mother Sedge, Old Harl, Wren, The Customs Shed). In plain words:
//   1. (The old rows of a place, with her Carries line, went with the old place card, #1693.)
//   2. Her sheet (#1673; page 97, 97-G29): the pack's box with no title over it, "Carries", a row a thing with what it
//      does and its note, a sent row saying where, the quiet line for a thing not in the packs (no id, finding 6), "Sent
//      before", "Edit the piece's words", then Fight. A thing's own sheet has no edit row.
//   3. On the place page: her box opens her sheet; a thing's row opens the one Give sheet (#1672); Wren, then Give sends
//      it with the toast "Warden’s lantern sent to Wren." and Undo; her sheet says so; Take it back returns it.
//      Part of a stack leaves the rest with her; a thing given to someone outside the party leaves her list.
//   4. A failed read of the GM's log (#197's review S1): a read that worked before keeps its sends, so nothing is offered
//      twice; with none read before, her sheet says plain words, naming her (dgc-14), and offers no send.
//   5. Piece Q (#228; dgc-5, dgc-6, sb4-12, sb4-13): a "Sent before" line opens that thing's sheet, which says where it
//      went ("Sent to Wren at 4. The Customs Shed, turn 3."); Take it back there returns it to her, her sheet follows,
//      with no toast (page 92 part 2); a refused Take it back gives the error toast.
//   6. FX3-11 (#869; fx3-12, fx3-14, elb-8; 77-I2): Send all, her sheet's one accent, opens the Give sheet and sends all
//      she can give, coin included, in one send with one Undo; one thing at a time still works. A row she can give has the
//      open hand; no other row has.
//   7. #2356: a thing's own row in the book's words, while she holds it, opens a magic thing's own sheet, and any other's
//      details with Give at the foot, with no sheet of hers behind; once given, or with two holders, details with no Give.
import { cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { runCommand } from '../core/commands.ts';
import { giveFind, undoFind } from '../modules/expedition/findSend.ts';
import { carriesUnreadWords, type HeldState } from '../modules/expedition/personHolds.ts';
import type { TurnClock } from '../modules/expedition/placeKnowledge.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace, type GroupPlace } from '../modules/expedition/placePlay.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openFromBox, ScenePlace } from '../testing/scenePlace.tsx';
import { newToasts } from '../testing/toasts.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import type { EntryWords } from './entryWords.ts';
import { SentSheet } from './HoardSheet.tsx';
import { useLinkDetails } from './LinkedNote.tsx';
import { PersonSheetView } from './PersonSheet.tsx';
import { EYES_UNREAD } from './PlaceBook.tsx';
import { useCardLines } from './placeLinesAtHand.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(cleanup);

const SEDGE_WORDS = 'A tall woman in a salt-stiff coat, a lantern on a pole at her side.';
/** What the drawn sheet reads of the pack for her, and where it stands: nothing in it is asked of a database here. */
const SEDGE: EntryWords = {
  entry: { packId: 'pack-reed', kind: 'npc', entryId: 'mother-sedge' },
  name: 'Mother Sedge',
  lead: 'keeper of the shed',
  paragraphs: [SEDGE_WORDS],
  lines: [{ label: 'Wants', text: 'her brother’s boat back.' }, { label: 'Secret', text: 'She waters the ledger ink.' }],
  shown: null,
  uses: null,
  source: null,
  picture: null,
};
const AT = { db: null as never, user: null as never, campaignId: 'camp', group: 1, explain: () => {}, held: null, eyeHeld: null };

describe('2. her sheet, and a thing’s sheet (page 50, findings 1 and 6)', () => {
  const state = (key: string, name: string, note: string | null, sent: HeldState['sent'] = null, qty = 1): HeldState => ({ key, itemId: key, name, qty, note, libraryEntryId: null, sent });
  const nameOf = (id: string) => (id === 'actor-wren' ? 'Wren' : 'someone');

  // Purpose (#1673, 97-G29): her sheet has no title of its own; the pack's box says her name and her words, then Carries
  // with a row a thing (its note, or where it went), the quiet lines and the edit row; with no Send all given, Fight is
  // its one button, plain. A "Sent before" line is a row of its own that opens that thing (dgc-5).
  it('shows the pack’s box, her things, the quiet lines and the edit row, with Fight and no Send all', async () => {
    const onThing = vi.fn();
    const onFight = vi.fn();
    render(
      <PersonSheetView
        at={AT}
        words={SEDGE}
        carries={{
          rows: [
            state('lantern', 'The Hooded Lantern of the Nine Drowned Wardens of Saltwick Quay', 'Carried on a pole', { to: 'actor-wren', placeId: 'shed', eventId: 'e1', seq: 1 }),
            state('oil', 'Oil flask', 'In a crate under the desk', null, 999),
          ],
          before: [{ thing: state('key', 'Iron key', 'On a cord at her neck', { to: 'actor-wren', placeId: 'watch-house', eventId: 'e0', seq: 0 }), line: 'Sent before: Iron key, to Wren, at 6. The Watch House.' }],
          missing: 'One thing Mother Sedge carries isn’t in your packs.',
        }}
        infoOf={() => ({ icon: 'knapsack', about: 'Burns for a watch.' })}
        nameOf={nameOf}
        onThing={onThing}
        onFight={onFight}
        onRetry={() => {}}
        onEdit={() => {}}
        onClose={() => {}}
      />,
    );
    const sheet = screen.getByRole('dialog', { name: 'Mother Sedge' });
    expect(sheet.querySelector('.dialog__title')).toBeNull();
    expect(sheet.querySelector('.entry-box')?.textContent).toBe(`Mother Sedge – keeper of the shed${SEDGE_WORDS}Wants: her brother’s boat back.Secret: She waters the ledger ink.Not in your packs: a stat line for this character.`);
    expect(within(sheet).getByRole('heading', { name: 'Carries' })).toBeTruthy();
    expect(within(sheet).getByText('Sent to Wren.')).toBeTruthy();
    expect(within(sheet).getByText('Oil flask ×999')).toBeTruthy();
    expect(within(sheet).getByText('Burns for a watch.')).toBeTruthy();
    expect(within(sheet).getByText('In a crate under the desk')).toBeTruthy();
    expect(within(sheet).getByText('One thing Mother Sedge carries isn’t in your packs.')).toBeTruthy();
    expect(within(sheet).getByText('Sent before: Iron key, to Wren, at 6. The Watch House.')).toBeTruthy();
    const buttons = within(sheet).getAllByRole('button').map((b) => b.textContent ?? '');
    expect(buttons.slice(-2)).toEqual(["Edit the piece's words", 'Fight']);
    expect(sheet.querySelector('.button-primary, .stacked-button--primary')).toBeNull();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Fight' }));
    expect(onFight).toHaveBeenCalledTimes(1);
    // Both the words and the open hand give it.
    await userEvent.click(within(sheet).getByText('Oil flask ×999'));
    expect(onThing).toHaveBeenCalledWith(expect.objectContaining({ key: 'oil' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Give Oil flask ×999' }));
    expect(onThing).toHaveBeenCalledTimes(2);
    // The "Sent before" line is a button, before the edit row, and opens the thing it names.
    const before = within(sheet).getByRole('button', { name: 'Sent before: Iron key, to Wren, at 6. The Watch House.' });
    await userEvent.click(before);
    expect(onThing).toHaveBeenLastCalledWith(expect.objectContaining({ key: 'key' }));
  });

  // Purpose (#1673): while her things are read the sheet says so; a failed read says so with Try again; a person who
  // never carried anything has no Carries at all, and one no piece names has no edit row.
  it('says while her things are read, says when they can’t be, and draws no Carries for one who has none', async () => {
    const onRetry = vi.fn();
    const view = (carries: 'reading' | 'unread' | null) => <PersonSheetView at={AT} words={SEDGE} carries={carries} infoOf={() => undefined} nameOf={nameOf} onThing={() => {}} onFight={() => {}} onRetry={onRetry} onEdit={null} onClose={() => {}} />;
    const { rerender } = render(view('reading'));
    expect(screen.getByLabelText('Reading what they carry')).toBeTruthy();
    rerender(view('unread'));
    expect(screen.getByText(carriesUnreadWords('Mother Sedge'))).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    rerender(view(null));
    expect(screen.queryByText('Carries')).toBeNull();
    expect(screen.queryByText(/Edit the piece/)).toBeNull();
  });

  // Purpose (sitting C of loop 4, C9; 50-1): once sent, the thing's own sheet says where it went in plain type, its
  // tick kept, never the bold a row's "Sent to …" has; it has no edit row, which her sheet has.
  it('says where a sent thing went in plain type on its own sheet, with no edit row', () => {
    render(<SentSheet title="Warden’s lantern" words="A lantern on a pole" over="Mother Sedge" went="Sent to Wren, turn 6." onTakeBack={() => {}} onClose={() => {}} />);
    const sheet = screen.getByRole('dialog', { name: 'Mother Sedge: Warden’s lantern' });
    const line = within(sheet).getByText('Sent to Wren, turn 6.');
    expect(line.className).toBe('hoard-sent hoard-sent--plain');
    expect(line.querySelector('svg')).not.toBeNull();
    expect(within(sheet).queryByText(/Edit the piece/)).toBeNull();
  });
});

describe('3. from her box on the place page, through the stand-in database', () => {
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
    gm: {
      text: {
        blocks: [
          { title: 'Mother Sedge', box: [{ p: 'She keeps the ledger.' }], tap: { npc: 'mother-sedge' } },
          { title: 'Old Harl', box: [{ p: 'He sleeps through the tide.' }], tap: { npc: 'old-harl' } },
        ],
      },
    },
  };
  const WATCH = {
    id: 'watch-house',
    name: 'The Watch House',
    key: '6',
    type: 'area',
    playerView: { text: 'A stone room with a cold hearth and a bench.', people: [{ npcId: 'mother-sedge', description: SEDGE_WORDS }] },
    gm: { text: { blocks: [{ title: 'Mother Sedge', box: [{ p: 'She waits here for the tide.' }], tap: { npc: 'mother-sedge' } }] } },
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
  const drawn = (row: GroupPlace, turns: TurnClock | null) => (
    <ToastHost>
      <ScenePlace db={world.db} user={gm()} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} expeditionId={String(world.tables.expeditions[0]!.id)} row={row} turns={turns} />
    </ToastHost>
  );
  /** A tap on her box, which opens her sheet. */
  const herBox = () => openFromBox('Open Mother Sedge', 'Mother Sedge');
  /** The place page with her sheet open. */
  async function page(row: GroupPlace, turns: TurnClock | null = null) {
    const view = render(drawn(row, turns));
    await herBox();
    return view;
  }
  /**
   * What her open sheet says she carries, as one line: "Carries: Iron key. Warden’s lantern sent to Wren.", or "Carries
   * nothing now."; '' while it is read. What was sent at another place is on its own "Sent before" line, not here.
   */
  function carries(): string {
    const sheet = screen.queryByRole('dialog', { name: 'Mother Sedge' });
    if (!sheet || within(sheet).queryByLabelText('Reading what they carry')) return '';
    const held = [...sheet.querySelectorAll('.treasure-row__name')].map((name) => name.textContent);
    const sent = [...sheet.querySelectorAll('.list-row')].flatMap((line) => {
      const went = line.querySelector('.hoard-sent')?.textContent;
      return went ? [`${line.querySelector('.list-row__title')?.textContent} ${went.replace(/^S/, 's')}`] : [];
    });
    if (within(sheet).queryByText('Nothing now.')) return 'Carries nothing now.';
    return [held.length > 0 ? `Carries: ${held.join(', ')}.` : '', ...sent].filter(Boolean).join(' ');
  }

  /** On the Give sheet named so: chooses who gets it and taps Give. */
  async function giveTo(title: string, who: string) {
    const sheet = await screen.findByRole('dialog', { name: title });
    await userEvent.click(within(sheet).getByRole('radio', { name: who }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Give' }));
  }
  const toStash = async (title: string) => userEvent.click(within(await screen.findByRole('dialog', { name: title })).getByRole('button', { name: 'Send to party stash' }));

  // Purpose: her box opens her sheet, which says what she carries; Old Harl, who carries nothing, has a sheet with no
  // Carries at all, and his words' edit row.
  it('says what she carries, and no Carries for a person who carries nothing', async () => {
    const { row } = await atShed();
    await page(row);
    await waitFor(() => expect(carries()).toBe('Carries: Warden’s lantern, Iron key.'));
    expect(screen.queryByText(/moon-bell/)).toBeNull();
    await userEvent.click(within(await shedSheet()).getByRole('button', { name: 'Close' }));
    const his = await openFromBox('Open Old Harl', 'Old Harl');
    expect(within(his).queryByText('Carries')).toBeNull();
    expect(within(his).getByRole('button', { name: "Edit the piece's words" })).toBeTruthy();
  });

  // Purpose: a thing's row on her sheet opens the Give sheet; Wren, then Give sends it with the toast and Undo; her sheet
  // says where it went; Take it back returns it, with no toast (page 92 part 2).
  it('sends a thing she carries to Wren, and takes it back', async () => {
    const user = userEvent.setup();
    const { row } =await atShed();
    await page(row);
    const sheet = await shedSheet();
    expect(within(sheet).getByText('One thing Mother Sedge carries isn’t in your packs.')).toBeTruthy();
    await user.click(within(sheet).getByText('Warden’s lantern'));
    expect(within(await screen.findByRole('dialog', { name: 'Give the Warden’s lantern' })).getByText('A lantern on a pole')).toBeTruthy();
    await giveTo('Give the Warden’s lantern', 'Wren');
    expect(await screen.findByText('Warden’s lantern sent to Wren.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Undo/ })).toBeTruthy();
    const back = await shedSheet();
    expect(await within(back).findByText('Sent to Wren.')).toBeTruthy();
    await waitFor(() => expect(carries()).toBe('Carries: Iron key. Warden’s lantern sent to Wren.'));
    expect(world.tables.inventory_lines.some((l) => l.name === 'Warden’s lantern')).toBe(true);
    // Take it back, from the thing's own sheet.
    await user.click(within(back).getByText('Warden’s lantern'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Mother Sedge: Warden’s lantern' })).getByText('Take it back'));
    await waitFor(() => expect(carries()).toBe('Carries: Warden’s lantern, Iron key.'));
    expect(screen.queryByText('Taken back from Wren: Warden’s lantern.')).toBeNull();
    // The give's own toast may still stand (std-49).
    expect(newToasts(['Warden’s lantern sent to Wren.'])).toEqual([]);
  });

  // Purpose (#1672, #1659): of a stack she gives two; the toast counts them, her sheet names what is left and
  // where the two went, and the toast's Undo puts the two back with her.
  it('gives part of a stack, says where it went, and the rest stays with her', async () => {
    const user = userEvent.setup();
    entry('item', 'oil-flask', 'Oil flask', {});
    (world.tables.library_entries.find((e) => e.id === 'entry-mother-sedge')!.data as { holds: unknown[] }).holds = [{ itemId: 'oil-flask', qty: 5 }];
    const { row } = await atShed();
    await page(row);
    await waitFor(() => expect(carries()).toBe('Carries: Oil flask ×5.'));
    await user.click(within(await shedSheet()).getByText('Oil flask ×5'));
    const sheet = await screen.findByRole('dialog', { name: 'Give Oil flask ×5' });
    for (let n = 0; n < 3; n += 1) await user.click(within(sheet).getByRole('button', { name: 'Lower How many' }));
    await giveTo('Give Oil flask ×2', 'Wren');
    expect(await screen.findByText('Oil flask ×2 sent to Wren.')).toBeTruthy();
    await waitFor(() => expect(carries()).toBe('Carries: Oil flask ×3. Oil flask ×2 sent to Wren.'));
    expect(within(await shedSheet()).getByText('Oil flask ×3')).toBeTruthy();
    expect(world.tables.inventory_lines.filter((l) => l.name === 'Oil flask').map((l) => l.qty)).toEqual([2]);
    await user.click(screen.getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(carries()).toBe('Carries: Oil flask ×5.'));
  });

  // Purpose (final review of the Scene, C4 nit 2): each send of a part of a stack has its own line with its count, and can be
  // taken back alone, after its toast is gone; also once nothing of the stack is left with her.
  it('lists each part sent of a stack, and takes one back', async () => {
    const user = userEvent.setup();
    entry('item', 'oil-flask', 'Oil flask', {});
    (world.tables.library_entries.find((e) => e.id === 'entry-mother-sedge')!.data as { holds: unknown[] }).holds = [{ itemId: 'oil-flask', qty: 5 }];
    const { row } = await atShed();
    await page(row);
    await waitFor(() => expect(carries()).toBe('Carries: Oil flask ×5.'));
    const give = async (from: number, qty: number, to: string) => {
      await user.click(within(await shedSheet()).getByText(`Oil flask ×${from}`));
      const sheet = await screen.findByRole('dialog', { name: `Give Oil flask ×${from}` });
      for (let n = from; n > qty; n -= 1) await user.click(within(sheet).getByRole('button', { name: 'Lower How many' }));
      await giveTo(qty > 1 ? `Give Oil flask ×${qty}` : 'Give Oil flask', to);
    };
    await give(5, 2, 'Wren');
    await waitFor(() => expect(carries()).toBe('Carries: Oil flask ×3. Oil flask ×2 sent to Wren.'));
    await give(3, 1, 'Wren');
    await waitFor(() => expect(carries()).toBe('Carries: Oil flask ×2. Oil flask ×2 sent to Wren. Oil flask sent to Wren.'));
    const list = within(within(await shedSheet()).getByRole('group', { name: 'Sent, and the piece' }));
    await user.click(list.getByText('Oil flask ×2'));
    const went = within(await screen.findByRole('dialog', { name: 'Mother Sedge: Oil flask ×2' }));
    await user.click(went.getByText('Take it back'));
    await waitFor(() => expect(carries()).toBe('Carries: Oil flask ×4. Oil flask sent to Wren.'));
    expect(world.tables.inventory_lines.filter((l) => l.name === 'Oil flask').map((l) => l.qty)).toEqual([1]);
    // The rest goes too: the stack is gone, and each of its two sends still has a line of its own.
    await give(4, 4, 'Wren');
    await waitFor(() => expect(carries()).toBe('Oil flask sent to Wren. Oil flask ×4 sent to Wren.'));
  });

  // Purpose (#1879, #1870): neither Give from her sheet, one thing's or Send all's, offers a dead character.
  it('offers her things to no dead character', async () => {
    const user = userEvent.setup();
    const osk = world.addCharacter(campaign, 'Osk', {});
    Object.assign(world.tables.actors.find((a) => a.id === osk)!, { status: 'dead' });
    const { row } = await atShed();
    await page(row);
    await waitFor(() => expect(carries()).toBe('Carries: Warden’s lantern, Iron key.'));
    for (const [tapped, title] of [[() => within(screen.getByRole('dialog', { name: 'Mother Sedge' })).getByText('Iron key'), 'Give the Iron key'], [() => within(screen.getByRole('dialog', { name: 'Mother Sedge' })).getByRole('button', { name: 'Send all' }), 'Give everything']] as const) {
      await shedSheet();
      await user.click(tapped());
      const give = await screen.findByRole('dialog', { name: title });
      expect(within(give).getByRole('radio', { name: 'Wren' })).toBeTruthy();
      expect(within(give).queryByRole('radio', { name: 'Osk' })).toBeNull();
      await user.click(within(give).getByRole('button', { name: 'Close' }));
    }
  });

  // Purpose (#1732): a thing given to someone outside the party leaves her list, since the app tracks it no further; no
  // one's pack gets it; the toast names who has it, and its Undo gives it back to her.
  it('gives a thing to someone outside the party, and Undo gives it back', async () => {
    const user = userEvent.setup();
    const { row } = await atShed();
    await page(row);
    await waitFor(() => expect(carries()).toBe('Carries: Warden’s lantern, Iron key.'));
    await user.click(within(await shedSheet()).getByText('Iron key'));
    const sheet = await screen.findByRole('dialog', { name: 'Give the Iron key' });
    await user.click(within(sheet).getByRole('radio', { name: 'Someone else' }));
    await user.type(within(sheet).getByLabelText('Who or what gets it'), 'Old Marrow');
    await user.click(within(sheet).getByRole('button', { name: 'Give' }));
    expect(await screen.findByText('Gave Iron key away to Old Marrow.')).toBeTruthy();
    await waitFor(() => expect(carries()).toBe('Carries: Warden’s lantern.'));
    expect(within(await shedSheet()).queryByText('Iron key')).toBeNull();
    expect(world.tables.inventory_lines.filter((l) => l.name === 'Iron key')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(carries()).toBe('Carries: Warden’s lantern, Iron key.'));
  });

  // Purpose (FX3-3, #813; fx3-7): on a tablet and the PC, her sheet and the Give sheet open as the centred card, never
  // the Side panel at the right.
  it('opens her sheet and the Give sheet as the centred card on a tablet', async () => {
    const user = userEvent.setup();
    const { row } =await atShed();
    await page(row);
    const centred = (card: HTMLElement) => {
      expect(card.className).toContain('dialog--centred');
      expect(card.className).not.toContain('dialog--side');
    };
    const sheet = await shedSheet();
    centred(sheet);
    await user.click(within(sheet).getByText('Warden’s lantern'));
    centred(await screen.findByRole('dialog', { name: 'Give the Warden’s lantern' }));
  });

  /** The GM's log reads fail from now on while `down` is true (offline, a blip); every other read is as before. */
  function eventsDown() {
    const state = { down: false };
    const failed: unknown = new Proxy({}, { get: (_, key) => (key === 'then' ? (done: (v: unknown) => void) => done({ data: null, error: { message: 'offline' } }) : () => failed) });
    const real = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (state.down && table === 'events' ? failed : real(table as never))) as never);
    return state;
  }

  // Purpose (S1): after a good read showed the lantern sent to Wren, a failed read of the log keeps it sent, so her sheet
  // never offers it a second time.
  it('keeps what was sent when a later read of the log fails', async () => {
    const { row } =await atShed();
    const sent = await runCommand(registry, world.db, gm(), giveFind, { campaignId: campaign, to: world.tables.actors[0]!.id as string, placeId: row.place!.id, things: [{ libraryEntryId: 'entry-wardens-lantern', qty: 1 }], coins: {}, rows: ['held:mother-sedge:wardens-lantern'] });
    expect(sent.ok).toBe(true);
    const down = eventsDown();
    const view = await page(row);
    await waitFor(() => expect(carries()).toBe('Carries: Iron key. Warden’s lantern sent to Wren.'));
    down.down = true;
    const reads = () => vi.mocked(world.db.from).mock.calls.filter(([t]) => t === 'events').length;
    const before = reads();
    view.rerender(drawn({ ...row }, null));
    await waitFor(() => expect(reads()).toBeGreaterThan(before));
    await new Promise((r) => setTimeout(r, 50));
    expect(carries()).toBe('Carries: Iron key. Warden’s lantern sent to Wren.');
  });

  // Purpose (S1, dgc-14): when the log has never been read, her sheet says so in plain words, naming her, with Try again,
  // and offers no send on a guess; once it is read, Try again brings what she carries.
  it('says her things can’t be read when the first read of the log fails', async () => {
    const { row } =await atShed();
    const down = eventsDown();
    down.down = true;
    await page(row);
    const sheet = await shedSheet();
    expect(await within(sheet).findByText("Couldn't read what Mother Sedge carries. Check your connection and try again.")).toBeTruthy();
    expect(within(sheet).queryByRole('button', { name: /^Give |Send all/ })).toBeNull();
    expect(within(sheet).getByRole('button', { name: "Edit the piece's words" })).toBeTruthy();
    down.down = false;
    await userEvent.click(within(sheet).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(carries()).toBe('Carries: Warden’s lantern, Iron key.'));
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
  const herSheet = () => screen.findByRole('dialog', { name: 'Mother Sedge' });

  // Purpose (dgc-5, sb4-13, sb4-12): at another place, a "Sent before" line opens that thing's sheet, which says where it
  // went, the place and the turn; Take it back there returns it to her, her sheet follows, with no toast
  // (page 92 part 2, 92-7: the sheet shows the thing back).
  it('opens a thing sent before from its line, and takes it back from there with no toast', async () => {
    const user = userEvent.setup();
    const { row } =await sentAtShedNowAtWatch();
    await page(row, TURNS);
    await waitFor(() => expect(carries()).toBe('Carries: Iron key.'));
    await user.click(within(await herSheet()).getByRole('button', { name: BEFORE }));
    const one = await screen.findByRole('dialog', { name: 'Mother Sedge: Warden’s lantern' });
    expect(await within(one).findByText('Sent to Wren at 4. The Customs Shed, turn 3.')).toBeTruthy();
    await user.click(within(one).getByText('Take it back'));
    await waitFor(() => expect(world.tables.inventory_lines.some((l) => l.name === 'Warden’s lantern' && !l.undone)).toBe(false));
    await waitFor(() => expect(carries()).toBe('Carries: Warden’s lantern, Iron key.'));
    // No toast (page 92 part 2, 92-7): her sheet shows the lantern back.
    expect(screen.queryByText('Taken back from Wren: Warden’s lantern.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    // Her sheet follows: the lantern a row of hers again, and no line says it was sent before.
    expect(screen.queryByRole('dialog', { name: 'Mother Sedge: Warden’s lantern' })).toBeNull();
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
    const { row } =await sentAtShedNowAtWatch();
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    const move = (seq: number, seconds: number) =>
      world.tables.events.push({ id: `move-${seq}`, seq, campaign_id: campaign, type: 'clock.advance', level: 'verbose', audience: 'all', actor_user_id: gmId, target_table: 'campaign_clocks', target_id: clock.id, before: { seconds: 0 }, after: { seconds }, fiat: false, reason: null, reverts_event_id: null, request_id: `move-request-${seq}`, created_at: '2026-12-01T10:00:00Z' });
    for (let n = 0; n < 1100; n += 1) move(from + n, 6000);
    // The newest move before the send: twenty minutes in, the third turn.
    move(-1, 1200);
    await page(row, TURNS);
    await user.click(await within(await herSheet()).findByRole('button', { name: BEFORE }));
    const one = await screen.findByRole('dialog', { name: 'Mother Sedge: Warden’s lantern' });
    expect(await within(one).findByText('Sent to Wren at 4. The Customs Shed, turn 3.')).toBeTruthy();
  });

  // Purpose: a Take it back the log refuses (Wren's lantern has changed since) gives the error toast with its reason, and
  // her sheet still says it went.
  it('a refused Take it back gives the error toast with its reason', async () => {
    const user = userEvent.setup();
    const { row } =await sentAtShedNowAtWatch();
    world.tables.inventory_lines = [];
    await page(row);
    await waitFor(() => expect(carries()).toBe('Carries: Iron key.'));
    await user.click(within(await herSheet()).getByRole('button', { name: BEFORE }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Mother Sedge: Warden’s lantern' })).getByText('Take it back'));
    expect(await screen.findByText("That's changed since. Undo the later change first.")).toBeTruthy();
    const still = await screen.findByRole('dialog', { name: 'Mother Sedge: Warden’s lantern' });
    expect(within(still).getByText(/^Sent to Wren at 4\. The Customs Shed/)).toBeTruthy();
    await user.click(within(still).getByRole('button', { name: 'Close' }));
    expect(within(await herSheet()).getByRole('button', { name: BEFORE })).toBeTruthy();
    expect(carries()).toBe('Carries: Iron key.');
  });

  /** EB4 (#801): the setting's herons, and Mother Sedge's holds as given (her coin, a priced lump, a thing). */
  function carrying(holds: unknown[]) {
    entry('rulesSet', 'reed-rules', 'Reed rules', { currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }] });
    (world.tables.library_entries.find((e) => e.id === 'entry-mother-sedge')!.data as { holds: unknown[] }).holds = holds;
  }
  const COIN = { text: '240 herons', coins: { heron: 240 }, note: 'In a purse at her belt' };
  const RINGS = { text: 'A string of rings', value: { heron: 160 } };
  const shedSheet = () => screen.findByRole('dialog', { name: 'Mother Sedge' });
  const stashCoins = () => world.tables.purses.find((p) => p.location_id === `location-stash-${campaign}`)?.coins as Record<string, number> | undefined;

  // Purpose (EB4; sdq-1, 74-C1, 74-C3, page 74 finding 11): her coin is a row; sent to the party stash, the built toast
  // says where with Undo, its row leaves her list with focus on the row after it, and
  // no "Take it back" is offered for it; Undo puts it back on her list.
  it('sends her coin to the party stash, and its row leaves her list', async () => {
    const user = userEvent.setup();
    carrying([{ itemId: 'wardens-lantern', note: 'A lantern on a pole' }, COIN, RINGS]);
    const { row } =await atShed();
    await page(row);
    await waitFor(() => expect(carries()).toBe('Carries: Warden’s lantern, 240 herons, A string of rings.'));
    const sheet = await shedSheet();
    expect(within(sheet).getByText('In a purse at her belt')).toBeTruthy();
    expect(within(sheet).getByText('Worth about 160 herons')).toBeTruthy();
    await user.click(within(sheet).getByText('240 herons'));
    await toStash('Give 240 herons');
    expect(await screen.findByText('Put in the party stash: 240 herons.')).toBeTruthy();
    const back = await shedSheet();
    await waitFor(() => expect(within(back).queryByText('240 herons')).toBeNull());
    expect(document.activeElement?.textContent).toContain('A string of rings');
    expect(within(back).queryByText(/Sent to the party stash|Take it back/)).toBeNull();
    await waitFor(() => expect(carries()).toBe('Carries: Warden’s lantern, A string of rings.'));
    expect(stashCoins()?.heron).toBe(240);
    // Undo from the toast puts the coin back on her list.
    await user.click(screen.getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(carries()).toBe('Carries: Warden’s lantern, 240 herons, A string of rings.'));
    expect(stashCoins()?.heron ?? 0).toBe(0);
  });

  // Purpose (EB4, sitting B): a priced lump goes as a thing by its words, never as coin; it stays on her list as "Sent to
  // Wren." and its own sheet offers "Take it back", which returns it.
  it('sends a priced lump to Wren as a thing, and it stays as sent', async () => {
    const user = userEvent.setup();
    carrying([COIN, RINGS]);
    const { row } =await atShed();
    await page(row);
    await waitFor(() => expect(carries()).not.toBe(''));
    await user.click(within(await shedSheet()).getByText('A string of rings'));
    await giveTo('Give a string of rings', 'Wren');
    expect(await screen.findByText('A string of rings sent to Wren.')).toBeTruthy();
    const back = await shedSheet();
    expect(await within(back).findByText('Sent to Wren.')).toBeTruthy();
    expect(world.tables.inventory_lines.some((l) => l.name === 'A string of rings')).toBe(true);
    expect(Object.values((world.tables.purses.find((p) => p.actor_id !== null && p.actor_id !== undefined)?.coins ?? {}) as Record<string, number>).every((n) => n === 0)).toBe(true);
    await waitFor(() => expect(carries()).toBe('Carries: 240 herons. A string of rings sent to Wren.'));
    await user.click(within(back).getByText('A string of rings'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Mother Sedge: A string of rings' })).getByText('Take it back'));
    await waitFor(() => expect(carries()).toBe('Carries: 240 herons, A string of rings.'));
    // Taking it back has no toast (the sheet shows it back); the give's own may still stand (std-49).
    expect(screen.queryByText('Taken back from Wren: A string of rings.')).toBeNull();
    expect(newToasts(['A string of rings sent to Wren.'])).toEqual([]);
  });

  // Purpose (#2097): two magic things on one listed item are two rows. The first, given before the app told them apart (its
  // send names the item), still reads as given; the second is still hers, and goes to Wren under its own words.
  it('gives the second of two magic things on one listed item, and leaves the first as it was', async () => {
    const user = userEvent.setup();
    const magic = (words: string, name: string) => ({ itemId: 'iron-key', text: words, magicItem: { name, text: 'It hums.' } });
    carrying([magic('Green glass key', 'Key of the Slate Mere'), magic('Bone key', 'Heron’s Bill')]);
    const { row } = await atShed();
    await page(row);
    await waitFor(() => expect(carries()).toBe('Carries: Green glass key, Bone key.'));
    await user.click(within(await shedSheet()).getByText('Green glass key'));
    await giveTo('Give the Green glass key', 'Wren');
    await waitFor(() => expect(carries()).toBe('Carries: Bone key. Green glass key sent to Wren.'));
    const sent = () => world.tables.events.flatMap((e) => (typeof e.reason === 'string' ? (e.reason.match(/held:[a-z0-9:-]+/g) ?? []) : []));
    expect(new Set(sent())).toEqual(new Set(['held:mother-sedge:iron-key']));
    await user.click(within(await shedSheet()).getByText('Bone key'));
    await giveTo('Give the Bone key', 'Wren');
    await waitFor(() => expect(carries()).toBe('Green glass key sent to Wren. Bone key sent to Wren.'));
    expect(new Set(sent())).toEqual(new Set(['held:mother-sedge:iron-key', 'held:mother-sedge:holds-2']));
    expect(world.tables.inventory_lines.map((l) => l.name).filter((n) => /key$/.test(String(n)))).toEqual(['Green glass key', 'Bone key']);
    // Her sheet says where it read her things, so each send writes down which magic item it was (#2113).
    const written = world.tables.events.filter((e) => e.type === 'find.give' && e.target_table === 'places').flatMap((e) => (e.after as { items?: { row: string; name: string }[] }).items ?? []);
    expect(written.map((i) => [i.row, i.name])).toEqual([['held:mother-sedge:iron-key', 'Key of the Slate Mere'], ['held:mother-sedge:holds-2', 'Heron’s Bill']]);
  });

  // Purpose (#2073): things in words alone are rows like any other, never "isn't in your packs": a stack shows its count and
  // its worth, two of its five go to Wren and three stay, worth less; a line longer than a name can be goes too, cut to
  // 200 characters, so it never stops Send all.
  it('gives part of a stack in words, and Send all takes a very long line', async () => {
    const user = userEvent.setup();
    const long = `A lock of hair ${'tied with red thread '.repeat(11)}`.trim();
    carrying([{ text: 'Moon stone', qty: 5, value: { heron: 50 }, valueOf: 'each' }, { text: long }]);
    const { row } = await atShed();
    await page(row);
    await waitFor(() => expect(carries()).not.toBe(''));
    const first = await shedSheet();
    expect(within(first).getByText('Worth about 250 herons')).toBeTruthy();
    expect(within(first).queryByText(/carries (isn|aren)’t in your packs/)).toBeNull();
    await user.click(within(first).getByText('Moon stone ×5'));
    const give = await screen.findByRole('dialog', { name: 'Give Moon stone ×5' });
    for (let n = 0; n < 3; n += 1) await user.click(within(give).getByRole('button', { name: 'Lower How many' }));
    await giveTo('Give Moon stone ×2', 'Wren');
    expect(await screen.findByText('Moon stone ×2 sent to Wren.')).toBeTruthy();
    const left = await shedSheet();
    await waitFor(() => expect(within(left).getByText('Moon stone ×3')).toBeTruthy());
    expect(within(left).getByText('Worth about 150 herons')).toBeTruthy();
    await user.click(within(left).getByRole('button', { name: 'Send all' }));
    await giveTo('Give everything', 'Wren');
    await waitFor(() => expect(world.tables.inventory_lines.map((l) => l.name)).toContain(long.slice(0, 200)));
    expect(world.tables.inventory_lines.filter((l) => l.name === 'Moon stone').reduce((n, l) => n + Number(l.qty), 0)).toBe(5);
  });

  // Purpose (#2073): a magic thing in words shows its worth, as its row did before; with no worth, what the magic does.
  it('shows a magic thing in words by its worth, else by what it does', async () => {
    const magicItem = { name: 'Fang of the Reedwife', text: 'It never rusts in water.' };
    carrying([{ text: 'A curved green dagger', value: { heron: 12 }, magicItem }, { text: 'A dull grey ring', magicItem }]);
    const { row } = await atShed();
    await page(row);
    const sheet = await shedSheet();
    const rows = (await within(sheet).findAllByRole('listitem')).map((li) => li.textContent);
    expect(rows.slice(0, 2)).toEqual(['A curved green dagger – Worth about 12 herons', 'A dull grey ring – It never rusts in water.']);
  });

  const COMB = { itemId: 'iron-key', text: 'A shell comb', note: 'In her hair', magicItem: { name: 'Comb of the Tides', noticed: 'It smells of rain.', properties: [{ id: 'calm', lead: 'Calm', text: 'It calms one wave.' }] } };
  const eye = (sheet: HTMLElement, name: string) => within(sheet).findByRole('switch', { name: `Show players: ${name}` });

  // Purpose (final review of the Scene, N13; 97-G31): the words of a magic thing she carries open its own sheet, with its real
  // name, a row and an eye for each property, Give and no Destroy; what is shown there is shown on the line it becomes once
  // given. The ✕ of Give goes back to the item, the item's own back to her.
  it('opens a magic thing on its own sheet, and what is shown goes with it to Wren', async () => {
    const user = userEvent.setup();
    carrying([COMB]);
    const { row } = await atShed();
    await page(row);
    await user.click(await within(await shedSheet()).findByText('A shell comb'));
    const item = await screen.findByRole('dialog', { name: 'Comb of the Tides' });
    expect(within(item).getByText('It smells of rain.')).toBeTruthy();
    expect((await eye(item, 'Name')).getAttribute('aria-checked')).toBe('false');
    await user.click(await eye(item, 'Calm'));
    await waitFor(() => expect(world.tables.magic_row_shows).toHaveLength(1));
    expect([...item.querySelectorAll('.dialog__actions button')].map((b) => b.textContent)).toEqual(['Give']);
    await user.click(within(item).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Comb of the Tides' })).toBeNull();
    await user.click(within(await shedSheet()).getByText('A shell comb'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Comb of the Tides' })).getByRole('button', { name: 'Give' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Give a shell comb' })).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Give a shell comb' })).toBeNull();
    await user.click(within(await screen.findByRole('dialog', { name: 'Comb of the Tides' })).getByRole('button', { name: 'Give' }));
    await giveTo('Give a shell comb', 'Wren');
    // The toast says the plain name, and her sheet is back with nothing over it.
    expect(await screen.findByText('A shell comb sent to Wren.')).toBeTruthy();
    await waitFor(() => expect(carries()).toBe('A shell comb sent to Wren.'));
    expect(screen.queryByRole('dialog', { name: 'Comb of the Tides' })).toBeNull();
    const line = world.tables.inventory_lines.find((l) => l.name === 'A shell comb')!;
    expect(world.tables.magic_items.map((i) => [i.name, i.line_ids])).toEqual([['Comb of the Tides', [line.id]]]);
  });

  // Purpose (#2036): the sheet of a magic coat she carries reads its armour class in the style the campaign chose.
  it('reads a magic coat’s armour class in the style the campaign chose', async () => {
    const user = userEvent.setup();
    carrying([{ itemId: 'iron-key', text: 'A scaled coat', magicItem: { name: 'Coat of the Deep', properties: [{ id: 'dry', lead: 'Dry', text: 'It never soaks.' }] } }]);
    const both = ['ascending', 'descending'].map((id) => ({ id, name: id }));
    world.tables.library_entries.push({ id: 'entry-ac', pack_id: 'pack-reed', kind: 'option', pack_entry_id: 'reed-ac', name: 'Armour class', data: { id: 'reed-ac', name: 'Armour class', default: 'ascending', ruleKey: 'ac-style', choices: both } });
    world.tables.library_entries.find((e) => e.pack_entry_id === 'iron-key')!.data = { category: 'armour', armour: { ac: 5, aac: 14 } };
    world.tables.packs[0]!.kind = 'setting';
    Object.assign(world.tables.campaign_packs[0]!, { option_choices: { 'reed-ac': 'descending' } });
    forgetCampaignSetting();
    const { row } = await atShed();
    await page(row);
    await user.click(await within(await shedSheet()).findByText('A scaled coat'));
    const item = await screen.findByRole('dialog', { name: 'Coat of the Deep' });
    await waitFor(() => expect(item.textContent).toMatch(/Armour class\s*5/));
  });

  // Purpose (#2384): of three combs she holds, how many is picked on their own sheet, which has no Destroy: Give opens at
  // that number, one goes to Wren, and she keeps two.
  it('gives the number picked of a stack she holds', async () => {
    const user = userEvent.setup();
    carrying([{ ...COMB, qty: 3 }]);
    const { row } = await atShed();
    await page(row);
    await user.click(await within(await shedSheet()).findByText(/^A shell comb/));
    const item = within(await screen.findByRole('dialog', { name: 'Comb of the Tides ×3' }));
    await user.clear(item.getByLabelText('How many'));
    await user.type(item.getByLabelText('How many'), '1');
    expect(item.queryByRole('button', { name: /^Destroy/ })).toBeNull();
    await user.click(item.getByRole('button', { name: 'Give 1' }));
    const give = await screen.findByRole('dialog', { name: /^Give a shell comb/i });
    expect(within(give).getByLabelText<HTMLInputElement>('How many').value).toBe('1');
    await user.click(within(give).getByRole('radio', { name: 'Wren' }));
    await user.click(within(give).getByRole('button', { name: 'Give' }));
    await waitFor(() => expect(world.tables.inventory_lines.filter((l) => l.name === 'A shell comb').map((l) => l.qty)).toEqual([1]));
    await user.click(await within(await shedSheet()).findByText(/^A shell comb ×2/));
    expect(within(await screen.findByRole('dialog', { name: 'Comb of the Tides ×2' })).getByRole('button', { name: 'Give 2' })).toBeTruthy();
  });

  // Purpose (N13): the open hand of a magic thing's row still gives it at once, with no sheet between; once it is sent, its
  // line opens where it went.
  it('gives a magic thing at once from its open hand', async () => {
    const user = userEvent.setup();
    carrying([COMB]);
    const { row } = await atShed();
    await page(row);
    await user.click(await within(await shedSheet()).findByRole('button', { name: 'Give A shell comb' }));
    expect(screen.queryByRole('dialog', { name: 'Comb of the Tides' })).toBeNull();
    await giveTo('Give a shell comb', 'Wren');
    await waitFor(() => expect(carries()).toBe('A shell comb sent to Wren.'));
    await user.click(within(await shedSheet()).getByText('A shell comb'));
    expect(within(await screen.findByRole('dialog', { name: 'Mother Sedge: A shell comb' })).getByText('Take it back')).toBeTruthy();
  });

  /** The shed whose words have a row of the comb's own, after hers and Old Harl's, and the comb's own details. */
  async function combRow(): Promise<GroupPlace> {
    const named = (id: string) => world.tables.library_entries.find((e) => e.id === `entry-${id}`)!;
    named('customs-shed').data = { ...SHED, gm: { text: { blocks: [...SHED.gm.text.blocks, { id: 'comb', lead: 'In her hair', text: 'A shell comb.', tap: { item: 'iron-key' } }] } } };
    named('iron-key').data = { description: 'Cold, and too large for the door.' };
    return (await atShed()).row;
  }
  const COMB_ROW = 'Open Iron key';
  /** The comb's details, as a thing nobody holds opens. */
  const details = async () => within(await screen.findByRole('dialog', { name: 'Iron key' })).findByText(/Cold, and too large for the door/);
  const sheetsOpen = () => screen.queryAllByRole('dialog').map((d) => d.getAttribute('aria-label') ?? d.textContent);

  // Purpose (#2356; F43): the row of a magic thing that a person here holds opens the thing's own sheet, with no sheet of
  // the person behind it, by its ✕ too; Give from it sends it, and nothing stays open. Her sheet then no longer has it to
  // give, and the same row opens the thing's details.
  it('gives a magic thing she holds from its own row, and once given the row opens its details', async () => {
    const user = userEvent.setup();
    carrying([COMB]);
    render(drawn(await combRow(), null));
    const item = await openFromBox(COMB_ROW, 'Comb of the Tides');
    expect(sheetsOpen()).toHaveLength(1);
    await user.click(within(item).getByRole('button', { name: 'Close' }));
    expect(sheetsOpen()).toEqual([]);
    await user.click(within(await openFromBox(COMB_ROW, 'Comb of the Tides')).getByRole('button', { name: 'Give' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Give a shell comb' })).getByRole('button', { name: 'Close' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Comb of the Tides' })).getByRole('button', { name: 'Give' }));
    await giveTo('Give a shell comb', 'Wren');
    expect(await screen.findByText('A shell comb sent to Wren.')).toBeTruthy();
    expect(sheetsOpen()).toEqual([]);
    const sheet = await herBox();
    await waitFor(() => expect(carries()).toBe('A shell comb sent to Wren.'));
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));
    // The row says that it is given (#2383).
    await user.click(screen.getByRole('button', { name: `${COMB_ROW}, given` }));
    expect(await details()).toBeTruthy();
    expect(sheetsOpen()).toHaveLength(1);
  });

  // Purpose (#2356): the give from the thing's own row is the one her sheet sends, so Undo on the toast and Undo of that
  // log line leave the same state: the line is gone, her sheet has the comb again and its row gives it again.
  it.each(['the toast', 'the log'])('puts a thing given from its own row back by Undo from %s', async (from) => {
    const user = userEvent.setup();
    carrying([COMB]);
    const row = await combRow();
    const view = render(drawn(row, null));
    await user.click(within(await openFromBox(COMB_ROW, 'Comb of the Tides')).getByRole('button', { name: 'Give' }));
    await giveTo('Give a shell comb', 'Wren');
    await screen.findByText('A shell comb sent to Wren.');
    expect(world.tables.inventory_lines.map((l) => l.name)).toEqual(['A shell comb']);
    if (from === 'the toast') await user.click(await screen.findByRole('button', { name: /Undo/ }));
    else {
      const given = world.tables.events.find((e) => e.type === giveFind.name)!;
      expect(await runCommand(registry, world.db, gm(), undoFind, { campaignId: campaign, eventId: String(given.id) })).toMatchObject({ ok: true });
      // The Scene's log tells the page; here the page is opened again.
      view.unmount();
      render(drawn(row, null));
    }
    await waitFor(() => expect(world.tables.inventory_lines).toEqual([]));
    const item = await openFromBox(COMB_ROW, 'Comb of the Tides');
    await user.click(within(item).getByRole('button', { name: 'Close' }));
    await herBox();
    await waitFor(() => expect(carries()).toBe('Carries: A shell comb.'));
  });

  // Purpose (#2356; Francis, 28 Dec 2026: the details first, with Give at the foot): the row of a thing with no magic of its
  // own opens its details, Give its one accent; the ✕ of the Give sheet goes back to them. Once given nothing stays open,
  // her sheet no longer lists it to give, and the same row opens the details, which say where it went and give one more (#2385).
  it('gives a plain thing she holds from its details, which then say who has it', async () => {
    const user = userEvent.setup();
    carrying([{ itemId: COMB.itemId, text: COMB.text, qty: 2 }]);
    render(drawn(await combRow(), null));
    const open = await openFromBox(COMB_ROW, 'Iron key');
    expect(await details()).toBeTruthy();
    const give = await within(open).findByRole('button', { name: 'Give' });
    expect([...open.querySelectorAll('.button-primary')]).toEqual([give]);
    expect(sheetsOpen()).toHaveLength(1);
    await user.click(give);
    await user.click(within(await screen.findByRole('dialog', { name: /^Give / })).getByRole('button', { name: 'Close' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Iron key' })).getByRole('button', { name: 'Give' }));
    const sheet = await screen.findByRole('dialog', { name: /^Give / });
    await user.click(within(sheet).getByRole('radio', { name: 'Wren' }));
    await user.click(within(sheet).getByRole('button', { name: 'Give' }));
    await waitFor(() => expect(world.tables.inventory_lines).toHaveLength(1));
    await waitFor(() => expect(sheetsOpen()).toEqual([]));
    const hers = await herBox();
    await waitFor(() => expect(carries()).toMatch(/sent to Wren\.$/));
    expect(carries()).not.toContain('Carries:');
    await user.click(within(hers).getByRole('button', { name: 'Close' }));
    // The row says that it is given (#2383).
    await user.click(screen.getByRole('button', { name: `${COMB_ROW}, given` }));
    expect(await details()).toBeTruthy();
    expect(await screen.findByText('Given to Wren')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Give' })).toBeTruthy();
  });

  // Purpose (#2356): a thing two people here hold is no one's to guess, and a person's things that can't be read say nothing
  // of who holds them: each row opens the thing's details, with no Give.
  it.each(['two people hold', 'is held by one whose things can’t be read'])('opens the details, with no Give, of a thing that %s', async (why) => {
    carrying([COMB]);
    if (why === 'two people hold') world.tables.library_entries.find((e) => e.id === 'entry-old-harl')!.data = { id: 'old-harl', holds: [COMB] };
    const row = await combRow();
    if (why.startsWith('is held')) eventsDown().down = true;
    render(drawn(row, null));
    await openFromBox(COMB_ROW, 'Iron key');
    expect(await details()).toBeTruthy();
    expect(sheetsOpen()).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Give' })).toBeNull();
  });

  // Purpose (N13; hard rule 5): when the database reads other words at that row than the sheet has (the pack changed since),
  // the rows stand with no eye, for a tap would show the other words. So they do when it reads no magic item there. Either
  // way the sheet says that the eyes can't be read, and Try again brings them once the row is the same again (#2191).
  it.each([
    ['another item', { ...COMB, magicItem: { ...COMB.magicItem, properties: [{ id: 'calm', lead: 'Calm', text: 'It drowns its holder.' }] } }],
    ['no magic item', { itemId: 'iron-key' }],
  ])('gives no eyes, and says so, when the database reads %s there', async (_, now) => {
    const user = userEvent.setup();
    carrying([COMB]);
    const { row } = await atShed();
    await page(row);
    const words = await within(await shedSheet()).findByText('A shell comb');
    carrying([now]);
    await user.click(words);
    const item = within(await screen.findByRole('dialog', { name: 'Comb of the Tides' }));
    expect(await item.findByText(EYES_UNREAD)).toBeTruthy();
    expect(item.getByText('It calms one wave.', { exact: false })).toBeTruthy();
    expect(item.queryAllByRole('switch')).toEqual([]);
    carrying([COMB]);
    await user.click(item.getByRole('button', { name: 'Try again' }));
    expect(await item.findAllByRole('switch')).toHaveLength(2);
    expect(item.queryByText(EYES_UNREAD)).toBeNull();
  });

  // Purpose (sdq-4, 74-P7, page 74 finding 11): coin that was all she carried, once sent to Wren, leaves "Nothing now."
  // under "Carries" with focus on "Edit the piece's words"; the toast names Wren.
  it('says Nothing now when her coin was all she carried', async () => {
    const user = userEvent.setup();
    carrying([COIN]);
    const { row } =await atShed();
    await page(row);
    await waitFor(() => expect(carries()).toBe('Carries: 240 herons.'));
    await user.click(within(await shedSheet()).getByText('240 herons'));
    await giveTo('Give 240 herons', 'Wren');
    expect(await screen.findByText('Sent to Wren: 240 herons.')).toBeTruthy();
    const back = await shedSheet();
    expect(await within(back).findByText('Nothing now.')).toBeTruthy();
    expect(document.activeElement?.textContent).toContain("Edit the piece's words");
    await waitFor(() => expect(carries()).toBe('Carries nothing now.'));
  });

  // Purpose (#805 review finding 4's ⚑, ruled (a), 9 Dec 2026): her purse holds 2 herons and 7 of a coin the setting
  // doesn't list; sent to Wren, the toast names the 2 herons, her row stays and reads "7 zz" with no "Sent to" line,
  // and focus stays on it; Undo puts the whole purse back.
  it('keeps the coin a send could not carry on her list, reading what is left', async () => {
    const user = userEvent.setup();
    carrying([{ text: 'A strongbox of herons and some rings', coins: { heron: 2, zz: 7 } }]);
    const { row } =await atShed();
    await page(row);
    await waitFor(() => expect(carries()).toBe('Carries: 2 herons, 7 zz.'));
    await user.click(within(await shedSheet()).getByText('2 herons, 7 zz'));
    await giveTo('Give 2 herons', 'Wren');
    expect(await screen.findByText('Sent to Wren: 2 herons.')).toBeTruthy();
    const back = await shedSheet();
    expect(await within(back).findByText('7 zz')).toBeTruthy();
    expect(within(back).queryByText(/Sent to Wren|Nothing now/)).toBeNull();
    await waitFor(() => expect(document.activeElement?.textContent).toContain('7 zz'));
    await waitFor(() => expect(carries()).toBe('Carries: 7 zz.'));
    await user.click(screen.getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(carries()).toBe('Carries: 2 herons, 7 zz.'));
  });

  // Purpose (#805 round 2's ⚑, ruled (a) by Francis, 9 Dec 2026): coin a send can't carry ("7 zz", a key the setting
  // doesn't list) opens a sheet that offers no send and says why, both after a send left it and in a purse of it alone;
  // a purse the setting's coins are in still offers the send.
  it('offers no send for coin the setting has no word for, and says why', async () => {
    const user = userEvent.setup();
    carrying([{ text: 'A strongbox of herons and some rings', coins: { heron: 2, zz: 7 } }]);
    const { row } =await atShed();
    await page(row);
    await waitFor(() => expect(carries()).toBe('Carries: 2 herons, 7 zz.'));
    await user.click(within(await shedSheet()).getByText('2 herons, 7 zz'));
    expect(within(await screen.findByRole('dialog', { name: 'Give 2 herons' })).queryByText(/so it can’t be sent/)).toBeNull();
    await giveTo('Give 2 herons', 'Wren');
    expect(await screen.findByText('Sent to Wren: 2 herons.')).toBeTruthy();
    await user.click(within(await shedSheet()).getByText('7 zz'));
    const left = await screen.findByRole('dialog', { name: 'Mother Sedge: 7 zz' });
    expect(within(left).getByText('The setting has no such coin, so it can’t be sent.')).toBeTruthy();
    expect(within(left).queryByText(/^Give$|Send to party stash|Take it back/)).toBeNull();
  });

  // Purpose (#2048): a coin only a rules set an optional rule switches off lists is no coin of the setting's: no send is
  // offered for it; with the rule on, it is sent as any other.
  it('offers no send for a coin that only a rules set switched off lists, and one when it is on', async () => {
    const onOff = { default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] };
    carrying([{ text: 'A pouch of rings', coins: { ring: 7 } }]);
    entry('option', 'ring-money', 'Ring money', onOff);
    entry('rulesSet', 'ring-rules', 'Ring rules', { option: 'ring-money=on', currency: [{ key: 'ring', label: 'rings', valueInBase: 1 }] });
    const { row } = await atShed();
    const openPouch = async (words: string, title: string) => {
      const user = userEvent.setup();
      await page(row);
      await waitFor(() => expect(carries()).toBe(`Carries: ${words}.`));
      await user.click(within(await shedSheet()).getByText(words));
      return within(await screen.findByRole('dialog', { name: title }));
    };
    const off = await openPouch('7 ring', 'Mother Sedge: 7 ring');
    expect(off.getByText('The setting has no such coin, so it can’t be sent.')).toBeTruthy();
    expect(off.queryByText(/^Give$|Send to party stash/)).toBeNull();
    cleanup();
    Object.assign(world.tables.campaign_packs[0]!, { option_choices: { 'ring-money': 'on' } });
    const on = await openPouch('7 rings', 'Give 7 rings');
    expect(on.queryByText('The setting has no such coin, so it can’t be sent.')).toBeNull();
    expect(on.getByRole('button', { name: 'Give' })).toBeTruthy();
  });

  // Purpose (#2048): the two readers of a linked item's pop-up, the place page's and a note's, word its category by the
  // rules sets in force: by no rules set an optional rule switches off, and by that one again when the rule is on.
  it.each([
    ['the place page', () => useCardLines(world.db, campaign)?.linkDetail ?? null],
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
    const { row } =await atShed();
    await page(row);
    await waitFor(() => expect(carries()).toBe('Carries: 7 zz.'));
    await user.click(within(await shedSheet()).getByText('7 zz'));
    const sheet = await screen.findByRole('dialog', { name: 'Mother Sedge: 7 zz' });
    expect(within(sheet).getByText('The setting has no such coin, so it can’t be sent.')).toBeTruthy();
    expect(within(sheet).queryByText(/^Give$|Send to party stash/)).toBeNull();
  });

  // FX3-11 (#869; fx3-12, fx3-14; page 77, 77-I2). Send all and the give icon.

  // Purpose (fx3-12, 77-I2; #1672): Send all, her sheet's one accent, opens the Give sheet naming everything she carries,
  // with no Someone else (a gift outside is one thing at a time); Wren, then Give sends it all with one toast; her sheet
  // closes; opened again it says where everything went, with no Send all left. The toast's Undo puts everything back on her.
  it('sends everything she carries to Wren with Send all, and Undo puts it back', async () => {
    const user = userEvent.setup();
    const { row } =await atShed();
    await page(row);
    await waitFor(() => expect(carries()).toBe('Carries: Warden’s lantern, Iron key.'));
    const sheet = await shedSheet();
    const all = within(sheet).getByRole('button', { name: 'Send all' });
    expect(all.className).toContain('button-primary');
    expect(sheet.querySelectorAll('.button-primary, .stacked-button--primary')).toHaveLength(1);
    await user.click(all);
    const step = await screen.findByRole('dialog', { name: 'Give everything' });
    expect(within(step).getByText('Warden’s lantern, Iron key.')).toBeTruthy();
    expect(within(step).getByRole('button', { name: 'Send to party stash' })).toBeTruthy();
    expect(within(step).queryByRole('radio', { name: 'Someone else' })).toBeNull();
    await giveTo('Give everything', 'Wren');
    expect(await screen.findByText('Sent to Wren: Warden’s lantern, Iron key.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(world.tables.inventory_lines.filter((l) => ['Warden’s lantern', 'Iron key'].includes(l.name as string))).toHaveLength(2);
    // Undo on the toast, tapped while it stands, puts it back.
    await user.click(screen.getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(world.tables.inventory_lines.filter((l) => ['Warden’s lantern', 'Iron key'].includes(l.name as string) && !l.removed_at)).toHaveLength(0));
    await herBox();
    await waitFor(() => expect(carries()).toBe('Carries: Warden’s lantern, Iron key.'));
    // Sent all again: her sheet then says where everything went, and has no Send all.
    await user.click(within(await shedSheet()).getByRole('button', { name: 'Send all' }));
    await giveTo('Give everything', 'Wren');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await herBox();
    await waitFor(() => expect(carries()).toBe('Warden’s lantern sent to Wren. Iron key sent to Wren.'));
    expect(within(await shedSheet()).queryByRole('button', { name: 'Send all' })).toBeNull();
  });

  // Purpose (fx3-12, elb-8): Send all to the party stash takes her coin with her things, in the one send; a lump goes
  // as a thing; Close on the Give sheet returns to her sheet.
  it('sends her coin with her things when Send all goes to the party stash', async () => {
    const user = userEvent.setup();
    carrying([{ itemId: 'wardens-lantern', note: 'A lantern on a pole' }, COIN, RINGS]);
    const { row } =await atShed();
    await page(row);
    await waitFor(() => expect(carries()).toBe('Carries: Warden’s lantern, 240 herons, A string of rings.'));
    await user.click(within(await shedSheet()).getByRole('button', { name: 'Send all' }));
    const step = await screen.findByRole('dialog', { name: 'Give everything' });
    expect(within(step).getByText('Warden’s lantern, 240 herons, A string of rings.')).toBeTruthy();
    await user.click(within(step).getByRole('button', { name: 'Close' }));
    await user.click(within(await shedSheet()).getByRole('button', { name: 'Send all' }));
    await toStash('Give everything');
    expect(await screen.findByText('Put in the party stash: Warden’s lantern, 240 herons, A string of rings.')).toBeTruthy();
    expect(stashCoins()?.heron).toBe(240);
    await herBox();
    await waitFor(() => expect(carries()).toBe('Warden’s lantern sent to the party stash. A string of rings sent to the party stash.'));
  });

  // Purpose (fx3-12, story 47): one thing at a time still works from its row, and Send all then offers only what is left.
  it('still sends one thing from its row, and Send all then names only what is left', async () => {
    const user = userEvent.setup();
    const { row } =await atShed();
    await page(row);
    await user.click(within(await shedSheet()).getByText('Warden’s lantern'));
    await toStash('Give the Warden’s lantern');
    await screen.findByText('Warden’s lantern sent to the party stash.');
    await waitFor(async () => expect(within(await shedSheet()).getByText('Sent to the party stash.')).toBeTruthy());
    await user.click(within(await shedSheet()).getByRole('button', { name: 'Send all' }));
    expect(within(await screen.findByRole('dialog', { name: 'Give everything' })).getByText('Iron key.')).toBeTruthy();
  });
});

describe('4. the give icon on her sheet’s rows (fx3-14; 77-I2)', () => {
  const state = (key: string, name: string, sent: HeldState['sent'] = null, extra: Partial<HeldState> = {}): HeldState => ({ key, itemId: key, name, qty: 1, note: null, libraryEntryId: null, sent, ...extra });
  const drawn = (rows: HeldState[], before: { thing: HeldState; line: string }[]) => (
    <PersonSheetView at={AT} words={SEDGE} carries={{ rows, before, missing: null }} infoOf={() => undefined} nameOf={() => 'Wren'} onThing={() => {}} onSendAll={() => {}} onFight={() => {}} onRetry={() => {}} onEdit={() => {}} onClose={() => {}} />
  );

  // Purpose (#1673, 97-G29): a thing she still holds has the open hand, Give, beside its words; a sent thing, coin a send
  // can't carry, a "Sent before" line and "Edit the piece's words" have none; Send all shows only with something to give.
  it('puts the open hand on a row she can give, and on no other', () => {
    const sent = state('key', 'Iron key', { to: 'actor-wren', placeId: 'shed', eventId: 'e1', seq: 1 });
    const { rerender } = render(
      drawn(
        [state('lantern', 'Warden’s lantern'), sent, state('zz', '7 zz', null, { treasure: 'coin', coins: {} })],
        [{ thing: state('bell', 'Moon bell', { to: null, placeId: 'watch', eventId: 'e0', seq: 0 }), line: 'Sent before: Moon bell, to the party stash.' }],
      ),
    );
    const sheet = screen.getByRole('dialog', { name: 'Mother Sedge' });
    const gives = () => within(sheet).queryAllByRole('button', { name: /^Give / }).map((b) => b.getAttribute('aria-label'));
    expect(gives()).toEqual(['Give Warden’s lantern']);
    for (const words of [/^Iron key/, /^7 zz/, /^Sent before/, /^Edit the piece's words/]) expect(within(sheet).getByRole('button', { name: words })).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: 'Send all' })).toBeTruthy();
    // Nothing left to give: no Send all (never a disabled button).
    rerender(drawn([sent], []));
    expect(screen.queryByRole('button', { name: 'Send all' })).toBeNull();
  });
});
