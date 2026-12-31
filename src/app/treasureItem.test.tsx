// @vitest-environment jsdom
// A treasure's own sheet at a place (#1674; scene-build SB4, SB9; page 97, 97-G30 and 97-G31, approved 2026-12-21 and
// 22), on the GM's place page and the stand-in database. Invented places and things only. In plain words:
//   * a tap on an item's box in the book's words opens its sheet, with Destroy and Give, while it is still at the place;
//     given or destroyed, or read ahead, the tap only reads the item;
//   * Destroy acts at once, with no question; its toast's Undo puts the thing back; a refusal says why; coin has none;
//   * of two or more, how many is picked on the sheet itself (#2384): Destroy and Give say the number and take it;
//   * a magic item has a row for its name and one for each property, each with an eye; the spark stands before the name
//     once a row is shown; a refused tap puts the eye back and says why; an older pack's magic item has no rows;
//   * the same eyes stand on the GM's sheet of the item once someone carries it, though nothing of it was shown before.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoLatest } from '../core/undo.ts';
import { giveFind } from '../modules/expedition/findSend.ts';
import { destroyTreasure } from '../modules/expedition/hoardUnits.ts';
import { loadShownMagicRows } from '../modules/expedition/magicItemRows.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace, type GroupPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage } from './GmPlacePage.tsx';
import { PackPage } from './packPage/PackPage.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const FACE = 'Green glass dagger';
const SHED = {
  id: 'net-shed',
  name: 'The Net Shed',
  type: 'location',
  gm: {
    text: {
      blocks: [
        { box: [{ p: 'It hums under water.' }], title: 'Tideglass dagger', tap: { item: 'tideglass' } },
        { box: [{ p: 'Under the loose board.' }], title: 'Crate', tap: { hoard: 'Crate' } },
      ],
    },
  },
  hoards: [{ name: 'Crate', text: 'Lamp oil and a few herons.' }],
  treasure: [
    {
      text: FACE,
      itemId: 'tideglass',
      hoard: 'Crate',
      magicItem: {
        name: 'Tideglass dagger',
        noticed: 'Cold to the touch.',
        properties: [
          { id: 'keen', lead: 'Keen', text: '+1 to hit and damage.' },
          { id: 'curse', lead: 'Curse', text: 'Its holder can never swim.' },
        ],
      },
    },
    { text: 'Lamp oil', qty: 8, hoard: 'Crate' },
    { text: '5 herons', coins: { heron: 5 }, hoard: 'Crate' },
    { text: 'Bronze ring', hoard: 'Crate', magicItem: { name: 'Ring of the Drowned Bell', text: 'Its wearer is steadier against harm.' } },
  ],
};
const DAGGER = { id: 'tideglass', name: 'Glass dagger', category: 'gear', description: 'A blade of cloudy green glass.' };
const RULES = { id: 'fen-rules', name: 'Fen rules', currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }] };

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const openCampaign = () => ({ id: campaign, name: 'The Ash Barrows', role: 'gm' as const, line: null });

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  for (const [kind, data] of [['location', SHED], ['item', DAGGER], ['rulesSet', RULES]] as const) {
    world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind, pack_entry_id: data.id, name: data.name, data });
  }
});
afterEach(cleanup);

async function atShed(): Promise<{ trip: string; row: GroupPlace }> {
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } };
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: SHED.id, name: SHED.name, data: SHED } });
  if (!moved.ok) throw new Error(moved.message);
  return { trip: started.data.id, row: (await loadGroupPlaces(world.db, campaign, started.data.id))!.get(1)! };
}

/** The GM's page at the shed, after `before` was done there; answers the place's id. */
async function page(before?: (placeId: string) => Promise<unknown>): Promise<string> {
  const { trip, row } = await atShed();
  await before?.(row.placeId!);
  render(
    <ToastHost>
      <SceneWaitingProvider>
        <GmPlacePage db={world.db} user={gm()} campaign={openCampaign()} expeditionId={trip} group={1} groupLabel={null} row={row} recent={[]} units={TEST_UNITS} callerNow={noCaller} onChanged={vi.fn()} />
      </SceneWaitingProvider>
    </ToastHost>,
  );
  await screen.findByRole('button', { name: 'Open Glass dagger' });
  return row.placeId!;
}
const box = (name: string) => screen.getByRole('button', { name });
const sheet = (name: string | RegExp) => screen.findByRole('dialog', { name });
const button = (within_: HTMLElement, name: string) => within(within_).getByRole('button', { name });
const eye = (within_: HTMLElement, name: string) => within(within_).getByRole('switch', { name: `Show players: ${name}` });
const open = (one: HTMLElement) => one.getAttribute('aria-checked') === 'true';
/** The dagger's sheet, from its box in the book's words, once its eyes are read. */
async function daggerSheet() {
  await waitFor(async () => {
    await userEvent.click(box('Open Glass dagger'));
    expect(screen.queryByRole('dialog', { name: 'Tideglass dagger' })).not.toBeNull();
  });
  const opened = await sheet('Tideglass dagger');
  await within(opened).findByRole('switch', { name: 'Show players: Name' });
  return opened;
}
const gone = () => world.tables.place_units_gone.filter((u) => !u.undone).map((u) => [u.row_key, u.qty, u.name]);
/** The rows' words, as the sheet says them. */
const rows = (opened: HTMLElement) => [...opened.querySelectorAll('.magic-rows__row > p')].map((p) => p.textContent);

const nothing = () => undefined;
/** The GM's own Pack page of one character, as "Whose pack" draws it. */
const packOf = (carrierId: string) => (
  <ToastHost>
    <PackPage db={world.db} user={gm()} campaign={openCampaign()} carrierId={carrierId} stored={undefined} light={null} finds={[]} toNew={false} onToNew={nothing} onPlayer={nothing} stashOpen={false} onStash={nothing} />
  </ToastHost>
);

/** What was asked of the database for a magic item, by its key. */
let asks: string[] = [];
/** The GM's sheet of a thing Wren was sent as the first of the shed's treasure. */
async function carried(things: Parameters<typeof giveFind.run>[2]['things'], name: string) {
  const wren = world.addCharacter(campaign, 'Wren', {});
  const { row } = await atShed();
  const sent = await runCommand(registry, world.db, gm(), giveFind, { campaignId: campaign, to: wren, placeId: row.placeId!, things, coins: {}, rows: [{ key: '0:thing', qty: 1, of: 1 }] });
  if (!sent.ok) throw new Error(sent.message);
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: { item_key?: string }) => unknown;
  asks = [];
  vi.spyOn(world.db, 'rpc').mockImplementation(((called: string, args: { item_key?: string }) => {
    asks.push(`${called} of ${args.item_key ?? 'a line'}`);
    return rpc(called, args);
  }) as never);
  render(packOf(wren));
  await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${name}`) }));
  return sheet(name);
}

describe('who got the last one, as the device keeps it', () => {
  // Purpose: a give of an unidentified thing is remembered as "treasure" from its place and as "untold" from the Pack, and
  // who got it is kept.
  it('keeps an unidentified thing as treasure, then as untold', async () => {
    const stored = (id: string) => world.tables.library_entries.find((e) => e.pack_entry_id === id)!;
    stored('tideglass').data = { ...DAGGER, category: 'magic-blade' };
    stored('fen-rules').data = { ...RULES, itemCategories: [{ id: 'magic-blade', name: 'Magic blades', singular: 'Blade', unidentified: true }] };
    const wren = world.addCharacter(campaign, 'Wren', {});
    world.addCharacter(campaign, 'Ash', {});
    localStorage.clear();
    const giveTo = async (title: string | RegExp, who: string) => {
      const give = await sheet(title);
      await userEvent.click(within(give).getByRole('radio', { name: who }));
      await userEvent.click(button(give, 'Give'));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: title })).toBeNull());
    };
    await page();
    await userEvent.click(button(await daggerSheet(), 'Give'));
    await giveTo('Give the green glass dagger', 'Wren');
    await waitFor(() => expect(world.tables.inventory_lines).toHaveLength(1));
    expect(world.tables.inventory_lines[0]).toMatchObject({ identified: false });
    expect(localStorage.getItem('grimoire.lastPlace')).toContain(wren);
    cleanup();
    render(packOf(wren));
    // The GM's row says the item it truly is.
    await userEvent.click(await screen.findByRole('button', { name: /^Glass dagger/ }));
    await userEvent.click(await screen.findByRole('button', { name: /^Give/ }));
    await giveTo(/^Give the /, 'Ash');
    expect(Object.keys(JSON.parse(localStorage.getItem('grimoire.lastPlace')!) as object).sort()).toEqual(['format', 'give:treasure', 'give:untold']);
  });
});

describe('who is offered', () => {
  // Purpose (#1879, #1870): treasure at a place is offered to no dead character.
  it('offers a thing at a place to no dead character', async () => {
    world.addCharacter(campaign, 'Wren', {});
    const osk = world.addCharacter(campaign, 'Osk', {});
    Object.assign(world.tables.actors.find((a) => a.id === osk)!, { status: 'dead' });
    await page();
    await userEvent.click(button(await daggerSheet(), 'Give'));
    const give = await sheet('Give the green glass dagger');
    expect(within(give).getByRole('radio', { name: 'Wren' })).toBeTruthy();
    expect(within(give).queryByRole('radio', { name: 'Osk' })).toBeNull();
  });
});

describe('Destroy', () => {
  // Purpose (story 26; SB9): the item's sheet opens from its box; one tap on Destroy, with no question, takes the thing
  // from the place; the toast's Undo brings it back. Give keeps the one accent, Destroy at its left.
  it('takes the thing from the place at once, and Undo brings it back', async () => {
    await page();
    const opened = await daggerSheet();
    expect([...opened.querySelectorAll('.dialog__actions button')].map((b) => [b.textContent, b.className])).toEqual([
      ['Destroy', 'button-secondary'],
      ['Give', 'button-primary'],
    ]);
    await userEvent.click(button(opened, 'Destroy'));
    expect(await screen.findByText('Destroyed the green glass dagger.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(gone()).toEqual([['0:thing', 1, FACE]]);
    await userEvent.click(screen.getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(gone()).toEqual([]));
    await userEvent.click(button(await daggerSheet(), 'Destroy'));
    await waitFor(() => expect(gone()).toHaveLength(1));
    // Gone from here: its box only reads it now.
    await userEvent.click(box('Open Glass dagger'));
    expect(within(await sheet('Glass dagger')).queryByRole('button', { name: 'Destroy' })).toBeNull();
  });

  // Purpose: from Treasure here, with the number not touched, Destroy takes all that is left of a stack and goes back to the
  // list; a coin's sheet has the number and no Destroy, for the database destroys no coin.
  it('takes all that is left of a stack, and coin has none', async () => {
    await page((placeId) => runCommand(registry, world.db, gm(), destroyTreasure, { campaignId: campaign, placeId, units: { key: '1:thing', qty: 3, of: 8 }, name: 'Lamp oil' }));
    await waitFor(async () => {
      await userEvent.click(box('Open the treasure: Crate'));
      expect(screen.queryByRole('dialog', { name: 'Treasure here' })).not.toBeNull();
    });
    const list = await sheet('Treasure here');
    await userEvent.click(within(list).getByRole('button', { name: /^5 lamp oil/ }));
    await userEvent.click(button(await sheet('5 lamp oil'), 'Destroy 5'));
    expect(await screen.findByText('Destroyed 5 lamp oil.')).toBeTruthy();
    expect(gone()).toEqual([['1:thing', 3, 'Lamp oil'], ['1:thing', 5, 'Lamp oil']]);
    await waitFor(() => expect(within(list).queryByRole('button', { name: /lamp oil/ })).toBeNull());
    await userEvent.click(within(list).getByRole('button', { name: /^5 herons/ }));
    const coin = await sheet('5 herons');
    expect([...coin.querySelectorAll('.dialog__actions button')].map((b) => b.textContent)).toEqual(['Give 5']);
    await userEvent.click(button(coin, 'Lower How many'));
    expect(button(coin, 'Give 4')).toBeTruthy();
    expect(coin.querySelector('.treasure-item__picked')).toBeNull();
  });

  // Purpose: a box that names the item by the id it had before the pack renamed it still opens the treasure's sheet, not
  // the entry's words alone.
  it('opens from a box that names the item by its old id', async () => {
    const entry = (id: string) => world.tables.library_entries.find((e) => e.pack_entry_id === id)!;
    const [dagger, ...others] = SHED.gm.text.blocks;
    entry(SHED.id).data = { ...SHED, gm: { text: { blocks: [{ ...dagger, tap: { item: 'reed-blade' } }, ...others] } } };
    entry(DAGGER.id).data = { ...DAGGER, replaces: ['reed-blade'] };
    await page();
    expect(button(await daggerSheet(), 'Destroy')).toBeTruthy();
  });

  // Purpose: a thing that another of the GM's devices took first is refused in the database's words, and nothing is
  // written a second time.
  it('says why when the thing went first', async () => {
    const placeId = await page();
    const opened = await daggerSheet();
    await runCommand(registry, world.db, gm(), destroyTreasure, { campaignId: campaign, placeId, units: { key: '0:thing', qty: 1, of: 1 }, name: FACE });
    await userEvent.click(button(opened, 'Destroy'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/left|gone/i);
    expect(gone()).toHaveLength(1);
  });
});

describe('how many, on the sheet itself (#2384)', () => {
  const BEADS = { text: 'Glass beads', qty: 40, value: { heron: 2000 }, hoard: 'Crate' };
  /** The page with these in the crate too, and Treasure here open. */
  async function listWith(...more: Record<string, unknown>[]): Promise<{ list: HTMLElement; placeId: string }> {
    const shed = world.tables.library_entries.find((e) => e.pack_entry_id === SHED.id)!;
    shed.data = { ...SHED, treasure: [...SHED.treasure, ...more] };
    const placeId = await page();
    await waitFor(async () => {
      await userEvent.click(box('Open the treasure: Crate'));
      expect(screen.queryByRole('dialog', { name: 'Treasure here' })).not.toBeNull();
    });
    return { list: await sheet('Treasure here'), placeId };
  }
  const openRow = async (list: HTMLElement, words: RegExp) => userEvent.click(await within(list).findByRole('button', { name: words }));
  const count = (opened: HTMLElement) => within(opened).getByLabelText<HTMLInputElement>('How many');
  const pick = async (opened: HTMLElement, typed: string) => {
    await userEvent.clear(count(opened));
    if (typed) await userEvent.type(count(opened), typed);
  };
  const foot = (opened: HTMLElement) => [...opened.querySelectorAll('.dialog__actions button')].map((b) => b.textContent);
  const worthPicked = (opened: HTMLElement) => opened.querySelector('.treasure-item__picked')?.textContent ?? null;
  const reason = async () => (await screen.findByRole('status')).textContent;

  // Purpose (F37): the number stands on the first give and on the next, at all that is left each time; Give opens the
  // Give sheet at the number picked: 32 of 40, then 3 of 8, leave 5.
  it('gives the number picked, the first time and each later time', async () => {
    world.addCharacter(campaign, 'Wren', {});
    const { list } = await listWith(BEADS);
    for (const [left, give, worth, rest] of [[40, 32, '1,600 herons', 8], [8, 3, '150 herons', 5]] as const) {
      await openRow(list, new RegExp(`^${left} glass beads`));
      const opened = await sheet(`${left} glass beads`);
      expect(within(opened).getByRole('heading', { name: `${left} glass beads` })).toBeTruthy();
      expect(within(opened).getByText(`50 herons each, ${(left * 50).toLocaleString('en')} herons in all`)).toBeTruthy();
      expect([count(opened).value, foot(opened)]).toEqual([String(left), [`Destroy ${left}`, `Give ${left}`]]);
      await pick(opened, String(give));
      expect([worthPicked(opened), foot(opened)]).toEqual([worth, [`Destroy ${give}`, `Give ${give}`]]);
      await userEvent.click(button(opened, `Give ${give}`));
      const giving = await sheet(`Give ${give} glass beads`);
      expect(count(giving).value).toBe(String(give));
      await userEvent.click(within(giving).getByRole('radio', { name: 'Wren' }));
      await userEvent.click(button(giving, 'Give'));
      await within(list).findByRole('button', { name: new RegExp(`^${rest} glass beads`) });
    }
    expect(world.tables.inventory_lines.reduce((sum, l) => sum + Number(l.qty), 0)).toBe(35);
  });

  // Purpose: the hand of a list's row still starts the Give sheet at all, also after a number was picked on the sheet.
  it('starts at all from the hand of the list', async () => {
    const { list } = await listWith(BEADS);
    await openRow(list, /^40 glass beads/);
    const opened = await sheet('40 glass beads');
    await pick(opened, '3');
    await userEvent.click(button(opened, 'Give 3'));
    await userEvent.click(button(await sheet('Give 3 glass beads'), 'Close'));
    // The number picked stands when the Give sheet is closed with nothing given.
    expect(count(opened).value).toBe('3');
    await userEvent.click(button(opened, 'Close'));
    await userEvent.click(within(list).getByRole('button', { name: 'Give 40 glass beads' }));
    expect(count(await sheet('Give 40 glass beads')).value).toBe('40');
  });

  // Purpose (F38): Destroy takes the number picked; its sheet stays open on the rest, at all of it again; the Undo of the
  // toast and the Undo of the log leave the same, all eight.
  it.each(['toast', 'log'] as const)('destroys 3 of 8, and Undo from the %s brings them back', async (way) => {
    const { list } = await listWith();
    await openRow(list, /^8 lamp oil/);
    await pick(await sheet('8 lamp oil'), '3');
    await userEvent.click(button(await sheet('8 lamp oil'), 'Destroy 3'));
    expect(await screen.findByText('Destroyed 3 lamp oil.')).toBeTruthy();
    const rest = await sheet('5 lamp oil');
    expect([count(rest).value, foot(rest)]).toEqual(['5', ['Destroy 5', 'Give 5']]);
    expect(gone()).toEqual([['1:thing', 3, 'Lamp oil']]);
    if (way === 'toast') {
      await userEvent.click(screen.getByRole('button', { name: /Undo/ }));
      expect(count(await sheet('8 lamp oil')).value).toBe('8');
    } else {
      const row = String(world.tables.place_units_gone[0]!.id);
      expect(await undoLatest(registry, world.db, gm(), campaign, destroyTreasure.name, { table: 'place_units_gone', id: row })).toMatchObject({ kind: 'undone' });
    }
    expect(gone()).toEqual([]);
  });

  // Purpose (hard rule 8; hard rule 5): a lot whose price does not divide says no worth for the number, all of it too; no
  // log line, whoever reads it, holds a worth.
  it('says no worth for a number of a lot that does not divide', async () => {
    const { list } = await listWith({ text: 'Odd pearls', qty: 3, value: { heron: 100 }, hoard: 'Crate' });
    await openRow(list, /^3 odd pearls/);
    const opened = await sheet('3 odd pearls');
    expect(within(opened).getByText('100 herons in all')).toBeTruthy();
    expect(worthPicked(opened)).toBeNull();
    await userEvent.click(button(opened, 'Lower How many'));
    expect([count(opened).value, worthPicked(opened)]).toEqual(['2', null]);
    await userEvent.click(button(opened, 'Destroy 2'));
    await waitFor(() => expect(gone()).toHaveLength(1));
    expect(JSON.stringify(world.tables.events.filter((e) => e.type === 'find.destroy'))).not.toMatch(/worth|heron/);
  });

  // Purpose: a number that can't be is refused beside the button with its reason, by Destroy and by Give, and nothing
  // goes; the buttons then say no number.
  it.each([
    ['0', 'Say how many: a whole number, 1 or more.'],
    ['', 'Say how many: a whole number, 1 or more.'],
    ['9', '8 at most.'],
  ])('refuses “%s” of 8 with its reason', async (typed, why) => {
    const { list } = await listWith();
    await openRow(list, /^8 lamp oil/);
    const opened = await sheet('8 lamp oil');
    await pick(opened, typed);
    expect(foot(opened)).toEqual(['Destroy', 'Give']);
    for (const name of ['Destroy', 'Give']) {
      await userEvent.click(button(opened, name));
      expect(await reason()).toContain(why);
      await userEvent.click(opened);
      await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    }
    expect(gone()).toEqual([]);
    expect(screen.queryByRole('dialog', { name: /^Give/ })).toBeNull();
  });

  // Purpose: one thing alone has no number to pick: Destroy and Give as they were.
  it('has no number for one thing', async () => {
    await page();
    const opened = await daggerSheet();
    expect(within(opened).queryByLabelText('How many')).toBeNull();
    expect(foot(opened)).toEqual(['Destroy', 'Give']);
  });

  // Purpose: a stack of a magic item keeps its rows and eyes, with the number under them, and its real name with the count.
  it('stands under a magic item’s rows', async () => {
    const [dagger, ...others] = SHED.treasure;
    const shed = world.tables.library_entries.find((e) => e.pack_entry_id === SHED.id)!;
    shed.data = { ...SHED, treasure: [{ ...dagger, qty: 2 }, ...others] };
    await page();
    await waitFor(async () => {
      await userEvent.click(box('Open Glass dagger'));
      expect(screen.queryByRole('dialog', { name: 'Tideglass dagger ×2' })).not.toBeNull();
    });
    const opened = await sheet('Tideglass dagger ×2');
    expect(await within(opened).findAllByRole('switch')).toHaveLength(3);
    const [magic, number] = ['.magic-rows', '.treasure-item__count'].map((part) => opened.querySelector(part)!);
    expect(magic!.compareDocumentPosition(number!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(foot(opened)).toEqual(['Destroy 2', 'Give 2']);
  });
});

describe('a magic item’s rows', () => {
  // Purpose (97-G31; story 24): the name row, then each property, all shut; the title is the real name, for the GM.
  // One eye shows one row to everyone, and the spark comes; the second tap hides it, and the spark goes. No toast.
  it('shows and hides each row with its eye, the spark once one is shown', async () => {
    await page();
    const opened = await daggerSheet();
    expect(rows(opened)).toEqual([`Name. Tideglass dagger. Until shown, players see green glass dagger.`, 'Keen. +1 to hit and damage.', 'Curse. Its holder can never swim.']);
    expect(within(opened).getByRole('heading').textContent).toBe('Tideglass dagger');
    expect(opened.querySelector('.treasure-item > p')?.textContent).toBe('Cold to the touch.');
    expect(within(opened).getAllByRole('switch').map(open)).toEqual([false, false, false]);
    expect(opened.querySelector('.spark')).toBeNull();
    await userEvent.click(eye(opened, 'Keen'));
    await waitFor(() => expect(world.tables.magic_row_shows).toMatchObject([{ row_id: 'keen', shown: true }]));
    expect(within(opened).getAllByRole('switch').map(open)).toEqual([false, true, false]);
    expect(opened.querySelector('.dialog__title > .spark')).not.toBeNull();
    await userEvent.click(eye(opened, 'Keen'));
    await waitFor(() => expect(world.tables.magic_row_shows).toMatchObject([{ row_id: 'keen', shown: false }]));
    expect(opened.querySelector('.spark')).toBeNull();
    expect(screen.queryByRole('button', { name: /Undo/ })).toBeNull();
  });

  // Purpose (#2113): the page says which version of the pack it read the treasure in, so a send from it writes down which
  // magic item went.
  it('a send from the page writes down which magic item it was', async () => {
    await page();
    await userEvent.click(button(await daggerSheet(), 'Give'));
    await userEvent.click(await screen.findByRole('button', { name: 'Send to party stash' }));
    await waitFor(() => expect(world.tables.inventory_lines).toHaveLength(1));
    const written = world.tables.events.find((e) => e.type === 'find.give' && e.target_table === 'places')!.after;
    expect(written).toMatchObject({ items: [{ row: '0:thing', line: world.tables.inventory_lines[0]!.id, pack: 'pack-reed', name: 'Tideglass dagger', properties: ['keen', 'curse'] }] });
  });

  // Purpose: a refused show puts the eye back and says why (92-T).
  it('puts a refused eye back and says why', async () => {
    await page();
    const opened = await daggerSheet();
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) =>
      name === 'show_magic_row' ? Promise.resolve({ data: null, error: { code: 'P0001', message: "That row isn't in the book any more." } }) : rpc(name, args)) as never);
    await userEvent.click(eye(opened, 'Curse'));
    expect(await screen.findByText("That row isn't in the book any more.")).toBeTruthy();
    expect(open(eye(opened, 'Curse'))).toBe(false);
  });

  // Purpose: the eyes that can't be read say so with Try again, and the words stand meanwhile, with no eye to tap.
  it('says when the eyes can’t be read, and reads them again', async () => {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    let cut = true;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) =>
      name === 'magic_item_rows' && cut ? Promise.resolve({ data: null, error: { code: '', message: 'Failed to fetch' } }) : rpc(name, args)) as never);
    await page();
    await waitFor(async () => {
      await userEvent.click(box('Open Glass dagger'));
      expect(screen.queryByRole('dialog', { name: 'Tideglass dagger' })).not.toBeNull();
    });
    const opened = await sheet('Tideglass dagger');
    const again = await within(opened).findByRole('button', { name: 'Try again' });
    expect(rows(opened)).toHaveLength(3);
    expect(within(opened).queryAllByRole('switch')).toEqual([]);
    cut = false;
    await userEvent.click(again);
    expect(await within(opened).findAllByRole('switch')).toHaveLength(3);
    expect(within(opened).queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  // Purpose (#2191; hard rule 5): the database reads other words at that row than the sheet has (the pack changed since the
  // page was read), or no magic item: no eye stands, for a tap would show the other words, and the sheet says so.
  it.each(['other words', 'no magic item'])('gives no eyes, and says so, when the database reads %s there', async (what) => {
    await page();
    const shed = world.tables.library_entries.find((e) => e.id === 'entry-net-shed')!;
    const [dagger, ...rest] = SHED.treasure;
    const now = what === 'other words' ? { ...dagger, magicItem: { ...dagger!.magicItem, properties: [{ id: 'keen', lead: 'Keen', text: 'It cuts only rope.' }] } } : { text: FACE };
    shed.data = { ...SHED, treasure: [now, ...rest] };
    await waitFor(async () => {
      await userEvent.click(box('Open Glass dagger'));
      expect(screen.queryByRole('dialog', { name: 'Tideglass dagger' })).not.toBeNull();
    });
    const opened = await sheet('Tideglass dagger');
    expect(await within(opened).findByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(rows(opened)).toHaveLength(3);
    expect(within(opened).queryAllByRole('switch')).toEqual([]);
  });

  // Purpose: a magic item of an older pack, with no properties, keeps the sheet it had: its plain name and its words.
  it('an older pack’s magic item has no rows', async () => {
    await page();
    await waitFor(async () => {
      await userEvent.click(box('Open the treasure: Crate'));
      expect(screen.queryByRole('dialog', { name: 'Treasure here' })).not.toBeNull();
    });
    await userEvent.click(within(await sheet('Treasure here')).getByRole('button', { name: /^Bronze ring/ }));
    const opened = await sheet('Bronze ring');
    expect(within(opened).getByRole('heading').textContent).toBe('Bronze ring');
    expect(opened.querySelector('.treasure-item')?.textContent).toBe('Its wearer is steadier against harm.');
    expect(within(opened).queryAllByRole('switch')).toEqual([]);
  });

  // Purpose: "wherever it is and whoever holds it" (SB4): handed out before anything of it was shown, the item has the
  // same rows on the GM's sheet of it in the holder's pack, and an eye there shows the row to its holder.
  // Sent as the Give sheet sends a treasure that names a setting's item: it arrives under the book's plain name, as the
  // place's card has it (#2075), so the name row says that one.
  it('stands on the sheet of the item someone carries', async () => {
    const opened = await carried([{ libraryEntryId: 'entry-tideglass', name: FACE, qty: 1 }], FACE);
    expect(await within(opened).findByRole('switch', { name: 'Show players: Name' })).toBeTruthy();
    expect(rows(opened)).toHaveLength(3);
    expect(rows(opened)[0]).toBe('Name. Tideglass dagger. Until shown, players see green glass dagger.');
    await userEvent.click(eye(opened, 'Name'));
    const line = String(world.tables.inventory_lines[0]!.id);
    await waitFor(async () => expect((await loadShownMagicRows(world.db, campaign))?.get(line)).toEqual({ name: 'Tideglass dagger', properties: [] }));
  });

  // Purpose (review, finding 1; hard rule 5): a pack updated since has another thing in that place of its list: the
  // plain oil someone carries gets no eyes, for a tap would show its players the dagger's name.
  it('gives no eyes when the pack has another thing there now', async () => {
    const opened = await carried([{ name: 'Lamp oil', qty: 1 }], 'Lamp oil');
    await waitFor(() => expect(asks).toContain('magic_item_rows of 0:thing'));
    await new Promise((done) => setTimeout(done, 50));
    expect(within(opened).queryAllByRole('switch')).toEqual([]);
    expect(opened.innerHTML).not.toContain('Tideglass');
  });
});
