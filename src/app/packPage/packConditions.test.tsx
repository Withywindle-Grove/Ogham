// @vitest-environment jsdom
// The conditions of a thing on the new Pack tab (#1877; docs/specs/pack-tab.md, PKT6; page 100, 100-P9 to P11, Q9 to Q11,
// approved 2026-12-22), as a player and the GM use them on the app's own page: the rows in the pop-up with their way back,
// the list with its plus and "Added", a stack's how many, the custom form, and Undo of each. Its layout is
// tests/layout/packConditions.spec.ts's; the commands' rules are the shared scenarios'. Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addPackPage, type PackPageFlag } from '../../testing/layoutPackPage.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../../testing/layoutP1Character.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm = '';
let sam = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=pack');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

type User = ReturnType<typeof userEvent.setup>;
interface Mark {
  id: string;
  name: string;
  custom?: boolean;
  words?: string;
}
const lineOf = (id: string) => world.tables.inventory_lines.find((l) => l.id === `line-pack-${id}`);
const marksOf = (id: string) => (lineOf(id)?.conditions ?? []) as Mark[];
const names = (id: string) => marksOf(id).map((m) => m.name);
const condition = (id: string) => world.tables.library_entries.find((e) => e.id === `condition-${id}`)!;
const rations = () => stacks('Dry rations');
const stacks = (name: string) => world.tables.inventory_lines.filter((l) => l.name === name).map((l) => ({ qty: l.qty, marks: ((l.conditions ?? []) as Mark[]).map((m) => m.name) }));

async function openPage({ flag = 'conditions', change, as = 'player' }: { flag?: PackPageFlag; change?: () => void; as?: 'player' | 'gm' } = {}) {
  const character = await addP1Character(world, { gm, sam, fenPack, head: 'four' });
  addPackPage(world, character, flag);
  change?.();
  world.signInAs(as === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  }
  await openTab(user, 'Pack');
  await waitFor(() => expect(document.querySelector('.pack-page')).not.toBeNull());
  return user;
}

const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const rows = (dialog: HTMLElement) => [...dialog.querySelectorAll('.condition-row')].map(words);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const undo = async (user: User) => user.click(await screen.findByRole('button', { name: 'Undo' }));
const popUp = (name: string) => screen.findByRole('dialog', { name });
const list = () => popUp('Alter condition');

async function openThing(user: User, name: string) {
  await user.click([...document.querySelectorAll<HTMLElement>('.pack-page .thing-row__open')].find((r) => r.textContent?.includes(name))!);
  return popUp(name);
}
async function alter(user: User, name: string) {
  await user.click(within(await openThing(user, name)).getByRole('button', { name: `Alter condition of ${name}` }));
}

describe('the rows in the pop-up (100-P9)', () => {
  // Purpose: each condition is a row over the book's words, with its words and its way back: "Repaired" where the pack
  // names none, "Remove" for a custom one.
  it('shows each condition with its words and its way back', async () => {
    const user = await openPage();
    const dialog = await openThing(user, 'Reed spear');
    expect(rows(dialog)).toEqual(['Bent −1 to hit until a smith straightens it.Repaired', 'Cracked shaft Split near the head after the fall at the weir.Remove']);
    const places = dialog.querySelector('.place-tiles')!;
    expect(dialog.querySelector('.condition-rows')!.compareDocumentPosition(places) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(dialog.querySelectorAll('.condition-row__sign--red')).toHaveLength(0);
  });

  // Purpose: the way back takes the one condition off and the pop-up stays; Undo puts it back.
  it('takes a condition off, with Undo', async () => {
    const user = await openPage();
    const dialog = await openThing(user, 'Reed spear');
    await user.click(button('Repaired: Bent'));
    await waitFor(() => expect(names('spear')).toEqual(['Cracked shaft']));
    await waitFor(() => expect(rows(dialog)).toHaveLength(1));
    expect(screen.getByText('Took Bent off the Reed spear')).toBeTruthy();
    await undo(user);
    await waitFor(() => expect(names('spear').sort()).toEqual(['Bent', 'Cracked shaft']));
    await waitFor(() => expect(rows(dialog)).toHaveLength(2));
    await user.click(button('Remove: Cracked shaft'));
    await waitFor(() => expect(names('spear')).toEqual(['Bent']));
  });

  // Purpose: the pack's own word stands on the way back, and a thing that does not work has a red sign that is also said.
  it('has the pack’s word, and a red sign for what does not work', async () => {
    const user = await openPage({ change: () => (lineOf('spear')!.conditions = [{ id: 'broken', name: 'Broken' }]) });
    const dialog = await openThing(user, 'Reed spear');
    expect(button('Mended: Broken')).toBeTruthy();
    expect(dialog.querySelectorAll('.condition-row__sign--red')).toHaveLength(1);
    expect(rows(dialog)[0]).toContain('The thing does not work.');
  });

  // Purpose: a tap on a condition of the setting opens its whole rule with its source; a custom one opens nothing.
  it('opens the whole rule with its source, and nothing for a custom one', async () => {
    const user = await openPage({ change: () => ((condition('bent').data as Record<string, unknown>).notes = { blocks: [{ p: '−1 to hit.' }, { h: 'Repair' }, { p: 'A smith straightens it.' }] }) });
    const dialog = await openThing(user, 'Reed spear');
    expect(rows(dialog)[0]).toContain('Bent −1 to hit.');
    await user.click(within(dialog).getByRole('button', { name: /^Bent/ }));
    const rule = await popUp('Bent');
    expect(within(rule).getByRole('heading', { name: 'Repair' })).toBeTruthy();
    expect(words(rule.querySelector('.book-source'))).toContain('p. 45');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1));
    expect(within(dialog).queryByRole('button', { name: /^Cracked shaft/ })).toBeNull();
  });

  // Purpose: a condition that the setting no longer has stays on the thing under its name, with a way back and no rule.
  it('keeps a condition that the setting no longer has', async () => {
    const user = await openPage({ change: () => (lineOf('spear')!.conditions = [{ id: 'gone', name: 'Moth-eaten' }]) });
    const dialog = await openThing(user, 'Reed spear');
    expect(rows(dialog)).toEqual(['Moth-eaten Repaired']);
    expect(within(dialog).queryByRole('button', { name: /^Moth-eaten/ })).toBeNull();
    await user.click(button('Repaired: Moth-eaten'));
    await waitFor(() => expect(names('spear')).toEqual([]));
  });

  // Purpose: the book's words of the thing are the same with and without a condition (pkb-30).
  it('never changes the book’s words', async () => {
    const user = await openPage();
    const said = async () => words((await openThing(user, 'Dry rations')).querySelector('.item-popup__line'));
    const before = await said();
    expect(before).toContain('Smoked eel');
    await user.click(button('Alter condition of Dry rations'));
    await user.click(button('Add: Damp'));
    await user.click(await screen.findByRole('button', { name: 'All 3' }));
    await user.click(button('Mark 3'));
    await waitFor(() => expect(names('rations')).toEqual(['Damp']));
    await list();
    await user.keyboard('{Escape}');
    expect(words((await popUp('Dry rations')).querySelector('.item-popup__line'))).toBe(before);
  });
});

describe('the list (100-P10)', () => {
  // Purpose: the list takes the pop-up's place with every condition the setting offers, marks at once, says "Added", and
  // takes it away again; ✕ goes back to the thing.
  it('marks with one tap, and "Added" takes it away', async () => {
    const user = await openPage();
    await alter(user, 'Eel knife');
    const dialog = await list();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect([...dialog.querySelectorAll('.condition-row__name')].map(words)).toEqual(['Bent', 'Broken', 'Damp', 'Rusted']);
    await user.click(button('Add: Broken'));
    await waitFor(() => expect(names('knife')).toEqual(['Broken']));
    await user.click(await screen.findByRole('button', { name: 'Added: Broken. Take it off' }));
    await waitFor(() => expect(names('knife')).toEqual([]));
    await user.click(await screen.findByRole('button', { name: 'Add: Bent' }));
    await waitFor(() => expect(names('knife')).toEqual(['Bent']));
    await user.keyboard('{Escape}');
    expect(rows(await popUp('Eel knife'))).toHaveLength(1);
  });

  // Purpose: the mark's toast has Undo.
  it('undoes a mark', async () => {
    const user = await openPage();
    await alter(user, 'Eel knife');
    await user.click(await screen.findByRole('button', { name: 'Add: Bent' }));
    expect(await screen.findByText('Marked the Eel knife: Bent')).toBeTruthy();
    await undo(user);
    await waitFor(() => expect(names('knife')).toEqual([]));
    expect(await screen.findByRole('button', { name: 'Add: Bent' })).toBeTruthy();
  });

  // Purpose: a condition with a next one keeps its plus beside "Added"; marked again, the next one takes its place.
  it('marks one again, and the next one takes its place', async () => {
    const user = await openPage();
    await alter(user, 'Eel knife');
    await user.click(await screen.findByRole('button', { name: 'Add: Rusted' }));
    await waitFor(() => expect(names('knife')).toEqual(['Rusted']));
    expect(screen.queryByRole('button', { name: 'Add: Bent again' })).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Add: Rusted again' }));
    await waitFor(() => expect(names('knife')).toEqual(['Broken']));
    expect(await screen.findByRole('button', { name: 'Added: Broken. Take it off' })).toBeTruthy();
  });

  // Purpose (hard rule 10): at twenty conditions a plus says why; one that only replaces another still marks.
  it('says why a thing with twenty takes no more', async () => {
    const twenty = [{ id: 'rusted', name: 'Rusted' }, ...Array.from({ length: 19 }, (_, n) => ({ id: `own-${n}`, custom: true, name: `Nick ${n}`, words: '' }))];
    const user = await openPage({ change: () => (lineOf('knife')!.conditions = twenty) });
    await alter(user, 'Eel knife');
    await user.click(await screen.findByRole('button', { name: 'Add: Bent' }));
    expect(await screen.findByText('A thing has 20 conditions at most.')).toBeTruthy();
    expect(marksOf('knife')).toHaveLength(20);
    // A tap on another plus closes the reason and acts at once (#2755): Damp says why too, and Rusted marks.
    await user.click(button('Add: Damp'));
    expect(screen.getAllByText('A thing has 20 conditions at most.')).toHaveLength(1);
    expect(marksOf('knife')).toHaveLength(20);
    await user.click(button('Add: Rusted again'));
    expect(screen.queryByText('A thing has 20 conditions at most.')).toBeNull();
    await waitFor(() => expect(names('knife')[0]).toBe('Broken'));
  });

  // Purpose: a mark that was not saved says so, and the list and the thing stay as they were.
  it('says that a mark was not saved', async () => {
    const user = await openPage();
    await alter(user, 'Eel knife');
    await list();
    vi.spyOn(world.db, 'rpc').mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } } as never);
    await user.click(button('Add: Bent'));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(names('knife')).toEqual([]);
    expect(button('Add: Bent')).toBeTruthy();
  });

  // Purpose: the GM alters a thing on a character's page too.
  it('is the GM’s too', async () => {
    const user = await openPage({ as: 'gm' });
    await alter(user, 'Eel knife');
    await user.click(await screen.findByRole('button', { name: 'Add: Bent' }));
    await waitFor(() => expect(names('knife')).toEqual(['Bent']));
  });
});

describe('a stack', () => {
  // Purpose: a stack asks how many, from one; a part goes to a line of its own, and the pop-up goes with it. The other
  // pearls stay unmarked. Its way back puts it with the others again, and the pop-up is on the stack.
  it('marks one of six, and the pop-up follows it there and back', async () => {
    const user = await openPage();
    const pearls = () => stacks('River pearls');
    await alter(user, 'River pearls');
    await user.click(await screen.findByRole('button', { name: 'Add: Damp' }));
    expect(pearls()).toEqual([{ qty: 6, marks: [] }]);
    await user.click(button('Mark 1'));
    const part = await popUp('River pearls');
    await waitFor(() => expect(rows(part)).toHaveLength(1));
    expect(part.querySelector('output')?.textContent).toBe('1');
    expect(pearls()).toEqual([{ qty: 5, marks: [] }, { qty: 1, marks: ['Damp'] }]);
    await user.click(button('Dried: Damp'));
    await waitFor(() => expect(pearls()).toEqual([{ qty: 6, marks: [] }]));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'River pearls' }).querySelector('output')?.textContent).toBe('6'));
    expect(rows(await popUp('River pearls'))).toEqual([]);
  });

  // Purpose: Undo of a mark on a part puts the part back in its stack.
  it('undoes a mark on a part', async () => {
    const user = await openPage();
    await alter(user, 'Dry rations');
    await user.click(await screen.findByRole('button', { name: 'Add: Damp' }));
    await user.click(button('Mark 1'));
    await waitFor(() => expect(rations()).toHaveLength(2));
    await undo(user);
    await waitFor(() => expect(rations()).toEqual([{ qty: 3, marks: [] }]));
  });

  // Purpose: all of a stack keeps its line, and the list is there again; "Not now" marks nothing.
  it('marks all of them, or none', async () => {
    const user = await openPage();
    await alter(user, 'Dry rations');
    await user.click(await screen.findByRole('button', { name: 'Add: Damp' }));
    await user.click(button('Not now'));
    await user.click(await screen.findByRole('button', { name: 'Add: Damp' }));
    await user.click(button('All 3'));
    await user.click(button('Mark 3'));
    expect(await screen.findByRole('button', { name: 'Added: Damp. Take it off' })).toBeTruthy();
    expect(rations()).toEqual([{ qty: 3, marks: ['Damp'] }]);
  });
});

describe('a custom condition (100-P11)', () => {
  // Purpose: a name and words make a custom condition; Add goes back to the thing, which shows it whole.
  it('adds one with a name and words', async () => {
    const user = await openPage();
    await alter(user, 'Eel knife');
    await user.click(await screen.findByRole('button', { name: 'Custom condition' }));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Loose grip');
    await user.type(screen.getByRole('textbox', { name: 'What changed' }), 'It turns in the hand.');
    await user.click(button('Add'));
    const dialog = await popUp('Eel knife');
    await waitFor(() => expect(rows(dialog)).toEqual(['Loose grip It turns in the hand.Remove']));
    expect(marksOf('knife')).toMatchObject([{ custom: true, name: 'Loose grip', words: 'It turns in the hand.' }]);
  });

  // Purpose: with no name, or too long a one, Add says what to do and saves nothing; what was typed stays.
  it('asks for a name, and keeps to its length', async () => {
    const user = await openPage();
    await alter(user, 'Eel knife');
    await user.click(await screen.findByRole('button', { name: 'Custom condition' }));
    await user.click(button('Add'));
    expect(await screen.findByText('Give the condition a name.')).toBeTruthy();
    const name = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' });
    await user.click(name);
    await user.paste('n'.repeat(61));
    await user.click(button('Add'));
    expect(await screen.findByText('A condition’s name is 60 characters at most.')).toBeTruthy();
    expect(name.value).toHaveLength(61);
    expect(names('knife')).toEqual([]);
  });

  // Purpose: with no condition for things in the setting the form opens at once, and its ✕ goes back to the thing; with a
  // list, its ✕ goes back to the list.
  it('opens at once where the setting has none', async () => {
    const user = await openPage({ flag: 'marks' });
    await alter(user, 'Eel knife');
    await popUp('Custom condition');
    await user.keyboard('{Escape}');
    await popUp('Eel knife');
    cleanup();
    world = createFakeDb();
    gm = world.addPerson('priya@lantern.example', 'Priya');
    sam = world.addPerson('sam@lantern.example', 'Sam');
    forgetCampaignSetting();
    const again = await openPage();
    await alter(again, 'Eel knife');
    await again.click(await screen.findByRole('button', { name: 'Custom condition' }));
    await popUp('Custom condition');
    await again.keyboard('{Escape}');
    await list();
  });

  // Purpose: a stack asks how many here too, and "Not now" keeps what was typed.
  it('asks how many of a stack, and keeps the words', async () => {
    const user = await openPage();
    await alter(user, 'Dry rations');
    await user.click(await screen.findByRole('button', { name: 'Custom condition' }));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Nibbled');
    await user.click(button('Add'));
    await user.click(await screen.findByRole('button', { name: 'Not now' }));
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' }).value).toBe('Nibbled');
    await user.click(button('Add'));
    await user.click(button('Mark 1'));
    await waitFor(() => expect(rations()).toEqual([{ qty: 2, marks: [] }, { qty: 1, marks: ['Nibbled'] }]));
  });
});
