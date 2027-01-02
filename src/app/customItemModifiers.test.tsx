// @vitest-environment jsdom
// Modifiers and qualities on the custom item's form (#2229, part B; docs/specs/pack-tab.md, PKT13; page 100, 100-P33 to
// P36, Q33 to Q36), as a player and the GM use them on the app's own page. What is stored is the shared scenarios'
// (madeModifiers.scenario.ts); the arithmetic of each figure is ownModifierFigures.test.ts's; the layout is
// tests/layout/customItemModifiers.spec.ts's. Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addPackPage, type PackPageFlag } from '../testing/layoutPackPage.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm = '';
let sam = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player&new=pack');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const linesNamed = (name: string) => world.tables.inventory_lines.filter((l) => l.name === name);
const rulesData = () => world.tables.library_entries.find((e) => e.pack_id === 'pack-p1-fen' && e.kind === 'rulesSet')!.data as Record<string, unknown>;

/** The Pack page, in a setting with two modifiers for things (Bronze, Silvered) and the fixture's two qualities. */
async function openPage({ flag = '1', change, as = 'player' }: { flag?: PackPageFlag; change?: () => void; as?: 'player' | 'gm' } = {}): Promise<User> {
  const character = await addP1Character(world, { gm, sam, fenPack, head: 'four' });
  addPackPage(world, character, flag);
  for (const [id, name] of [['bronze', 'Bronze'], ['silvered', 'Silvered']] as const) {
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-p1-fen', kind: 'condition', pack_entry_id: id, name, data: { id, name, appliesTo: 'item', notes: `${name} all through.` } });
  }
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

const dialog = (name: string) => within(screen.getByRole('dialog', { name }));
const form = () => dialog('Custom item');
const row = (name: 'Modifiers' | 'Qualities') => within(form().getByRole('group', { name }));
const chips = (name: 'Modifiers' | 'Qualities') => row(name).getAllByRole('button').map((b) => words(b)).filter(Boolean);
const pressed = () => row('Modifiers').getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => words(b));

async function openForm(user: User, name = 'Eel hook', type = 'Weapon') {
  await user.click(await screen.findByRole('button', { name: 'Add item' }));
  await user.click(within(await screen.findByRole('dialog', { name: 'Add item' })).getByRole('button', { name: 'Custom item' }));
  await screen.findByRole('dialog', { name: 'Custom item' });
  await user.type(form().getByLabelText('Name'), name);
  await user.click(form().getByRole('button', { name: type }));
}

/** Writes a modifier of one's own: its name, its words and the figure in each box. */
async function writeModifier(user: User, name: string, effects: Record<string, string> = {}, does = '') {
  await user.click(row('Modifiers').getByRole('button', { name: 'Add a modifier' }));
  const own = dialog('Your own modifier');
  await user.type(own.getByLabelText('Name'), name);
  if (does) await user.type(own.getByLabelText('What it does'), does);
  for (const [box, text] of Object.entries(effects)) {
    await user.clear(own.getByLabelText(box));
    await user.type(own.getByLabelText(box), text);
  }
  await user.click(own.getByRole('button', { name: 'Add' }));
}
async function addIt(user: User) {
  await user.click(form().getByRole('button', { name: 'Add' }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Custom item' })).toBeNull());
}
async function openThing(user: User, name: string) {
  const at = await waitFor(() => {
    const found = [...document.querySelectorAll<HTMLElement>('.pack-page .thing-row__open')].find((r) => r.textContent?.includes(name));
    if (!found) throw new Error(`${name} is not on the page`);
    return found;
  });
  await user.click(at);
  return screen.findByRole('dialog', { name: new RegExp(name) });
}
const toast = async (text: RegExp) => (await screen.findByText(text)).closest<HTMLElement>('.toast')!;

describe('the Modifiers row (100-P33)', () => {
  // Purpose: the setting's modifiers stand there by name, off; a tap puts one on and a second takes it off; the thing
  // carries the one that is on, and no other.
  it('offers the setting’s modifiers, and keeps the one that is on', async () => {
    const user = await openPage();
    await openForm(user);
    expect(chips('Modifiers')).toEqual(['Bronze', 'Silvered']);
    expect(pressed()).toEqual([]);
    await user.click(row('Modifiers').getByRole('button', { name: 'Bronze' }));
    await user.click(row('Modifiers').getByRole('button', { name: 'Silvered' }));
    await user.click(row('Modifiers').getByRole('button', { name: 'Bronze' }));
    expect(pressed()).toEqual(['Silvered']);
    await addIt(user);
    expect(linesNamed('Eel hook')).toMatchObject([{ conditions: [{ id: 'silvered', name: 'Silvered' }] }]);
  });

  // Purpose: one's own modifier comes back to the form as a chip that is on; switched off, its chip stays, so that its
  // words are not lost, and the thing is made without it.
  it('one’s own stays as a chip when it is switched off, and is not on the thing', async () => {
    const user = await openPage();
    await openForm(user);
    await writeModifier(user, 'Tide-forged', { Attack: '1' });
    expect(screen.queryByRole('dialog', { name: 'Your own modifier' })).toBeNull();
    expect(chips('Modifiers')).toEqual(['Bronze', 'Silvered', 'Tide-forged']);
    expect(pressed()).toEqual(['Tide-forged']);
    await user.click(row('Modifiers').getByRole('button', { name: 'Tide-forged' }));
    expect(chips('Modifiers')).toContain('Tide-forged');
    expect(pressed()).toEqual([]);
    await addIt(user);
    expect(linesNamed('Eel hook')).toHaveLength(1);
    expect(linesNamed('Eel hook')[0]!.conditions ?? []).toEqual([]);
  });

  // Purpose: at twenty modifiers the plus and a chip that is off stay buttons, say the limit, and put nothing on.
  it('at twenty, says that twenty is the most', async () => {
    const many = Array.from({ length: 21 }, (_, n) => `Mark ${n + 1}`);
    const user = await openPage({
      change: () => many.forEach((name, n) => world.tables.library_entries.push({ id: `entry-mark-${n}`, pack_id: 'pack-p1-fen', kind: 'condition', pack_entry_id: `mark-${n}`, name, data: { id: `mark-${n}`, name, appliesTo: 'item', notes: '' } })),
    });
    await openForm(user);
    for (const name of many) await user.click(row('Modifiers').getByRole('button', { name }));
    expect(await screen.findByText('A thing has 20 modifiers at most.')).toBeTruthy();
    expect(pressed()).toHaveLength(20);
    expect(pressed()).not.toContain('Mark 21');
    // One tap on the plus puts the chip's words away and says them from the plus (#2755).
    await user.click(row('Modifiers').getByRole('button', { name: 'Add a modifier' }));
    expect(await screen.findByText('A thing has 20 modifiers at most.')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Your own modifier' })).toBeNull();
  });
});

describe('Your own modifier (100-P34)', () => {
  // Purpose: each box opens on "changes nothing", its − and + step by one with the sign shown, and stop at the limit; the
  // value is a factor and never goes under one.
  it('steps each figure with its sign, and stops at the limits', async () => {
    const user = await openPage();
    await openForm(user);
    await user.click(row('Modifiers').getByRole('button', { name: 'Add a modifier' }));
    const own = dialog('Your own modifier');
    const box = (name: string) => (own.getByLabelText(name) as HTMLInputElement).value;
    expect(['Attack', 'Damage', 'Armour class', 'Weight', 'Value'].map(box)).toEqual(['0', '0', '0', '0', '×1']);
    await user.click(own.getByRole('button', { name: 'Raise Attack' }));
    await user.click(own.getByRole('button', { name: 'Lower Damage' }));
    await user.click(own.getByRole('button', { name: 'Raise Value' }));
    expect(['Attack', 'Damage', 'Value'].map(box)).toEqual(['+1', '−1', '×2']);
    await user.click(own.getByRole('button', { name: 'Lower Value' }));
    await user.click(own.getByRole('button', { name: 'Lower Value' }));
    expect(box('Value')).toBe('×1');
    await user.clear(own.getByLabelText('Attack'));
    await user.type(own.getByLabelText('Attack'), '99');
    await user.click(own.getByRole('button', { name: 'Raise Attack' }));
    expect(box('Attack')).toBe('+99');
  });

  // Purpose: with no name, a figure that is no whole number or past its limit, or a name the row has already, Add stays a
  // button, says what is wrong, and the pop-up stays open.
  it('says what is wrong, and stays open', async () => {
    const user = await openPage();
    await openForm(user);
    await user.click(row('Modifiers').getByRole('button', { name: 'Add a modifier' }));
    const own = dialog('Your own modifier');
    const add = own.getByRole('button', { name: 'Add' });
    await user.click(add);
    expect(await screen.findByText('Give the modifier a name.')).toBeTruthy();
    await user.type(own.getByLabelText('Name'), 'bronze');
    await user.click(add);
    expect(await screen.findByText('“bronze” is there already. Give this one another name.')).toBeTruthy();
    await user.type(own.getByLabelText('Name'), ' tip');
    for (const wrong of ['a lot', '100']) {
      await user.clear(own.getByLabelText('Attack'));
      await user.type(own.getByLabelText('Attack'), wrong);
      await user.click(add);
      expect(await screen.findByText('Attack must be a whole number, −99 to 99.')).toBeTruthy();
    }
    expect(screen.getByRole('dialog', { name: 'Your own modifier' })).toBeTruthy();
    expect(chips('Modifiers')).toEqual(['Bronze', 'Silvered']);
  });

  // Purpose: a campaign that does not track the load has no Weight to change.
  it('has no Weight where the load is not tracked', async () => {
    const user = await openPage({ flag: 'none' });
    await openForm(user);
    await user.click(row('Modifiers').getByRole('button', { name: 'Add a modifier' }));
    expect(dialog('Your own modifier').queryByLabelText('Weight')).toBeNull();
    expect(dialog('Your own modifier').getByLabelText('Value')).toBeTruthy();
  });
});

describe('what a made thing’s modifier changes', () => {
  // Purpose: attack, damage, load and value change at once, and each says the modifier's name. Each line here fails if the
  // effect is only stored.
  it('attack, damage, load and value, at once and by the modifier’s name', async () => {
    const user = await openPage();
    const load = () => Number(/, ([\d,]+) of/.exec(document.querySelector('.pack-load')!.getAttribute('aria-label')!)![1]!.replace(',', ''));
    const before = load();
    await openForm(user);
    await user.type(form().getByLabelText('Damage'), 'd4');
    await user.type(form().getByLabelText(/^Value/), '2');
    await writeModifier(user, 'Tide-forged', { Attack: '+2', Damage: '-1', Weight: '6', Value: '×3' }, 'It never rusts.');
    await addIt(user);
    // Weight 1, and 6 more.
    await waitFor(() => expect(load()).toBe(before + 7));
    const thing = await openThing(user, 'Eel hook');
    const figures = [...thing.querySelectorAll('.item-popup__figure')].map(words);
    const parts = [...thing.querySelectorAll('.breakdown__row')].map(words);
    // The warden's +1, then +2 more.
    expect(figures).toEqual(['d20 +3 to hit', 'd4 −1 damage']);
    expect(parts.filter((p) => p.startsWith('Tide-forged'))).toEqual(['Tide-forged+2', 'Tide-forged−1']);
    expect(words(thing)).toContain('Weight 7, Tide-forged +6');
    expect(words(thing)).toContain('Value 6 Silver, Tide-forged ×3');
    expect(words(thing)).toContain('It never rusts.');
  });

  // Purpose: a stack says the weight of each and the change, and a thing whose modifiers change no weight says none.
  it('says a stack’s weight for each, and no weight that nothing changed', async () => {
    const user = await openPage();
    await openForm(user, 'Tarred stake', 'Gear');
    await user.click(form().getByRole('button', { name: 'Raise How many' }));
    await writeModifier(user, 'Soaked', { Weight: '2' });
    await addIt(user);
    expect(words(await openThing(user, 'Tarred stake'))).toContain('Weight 3 each, Soaked +2');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await openForm(user, 'Dry stake', 'Gear');
    await writeModifier(user, 'Gilded', { Damage: '1' });
    await addIt(user);
    expect(words(await openThing(user, 'Dry stake'))).not.toMatch(/Weight/);
  });

  // Purpose: a thing made with a plus on armour class changes the figure on the Player tab as soon as it is in hand, with a
  // line by the modifier's name. With empty hands a made weapon goes in hand by itself.
  it('armour class, on the Player tab, by the modifier’s name', async () => {
    const user = await openPage({ flag: 'bare' });
    const armour = async () => {
      await openTab(user, 'Player');
      const tile = await screen.findByRole('button', { name: /^(Armour|AC)/ });
      return tile;
    };
    const figure = (tile: HTMLElement) => Number(/\d+/.exec(words(tile))![0]);
    const before = figure(await armour());
    await openTab(user, 'Pack');
    await openForm(user, 'Reed parrying stick');
    await writeModifier(user, 'Warded', { 'Armour class': '3' });
    await addIt(user);
    expect(linesNamed('Reed parrying stick')).toMatchObject([{ equipped: true }]);
    await armour();
    await waitFor(() => expect(Math.abs(figure(screen.getByRole('button', { name: /^(Armour|AC)/ })) - before)).toBe(3));
    await user.click(await armour());
    expect(words(screen.getAllByRole('dialog').at(-1))).toMatch(/Warded/);
  });
});

describe('the Qualities row and its list (100-P36)', () => {
  // Purpose: the plus opens the setting's qualities with their words; a plus becomes "Added", which takes it off again; the
  // form shows each as a chip whose ✕ takes it off; the thing keeps the setting's by name alone.
  it('puts on and takes off the setting’s, and the thing’s pop-up says its words', async () => {
    const user = await openPage();
    await openForm(user);
    await user.click(row('Qualities').getByRole('button', { name: 'Add a quality' }));
    const list = dialog('Qualities');
    expect(list.getByText('Used hand to hand.')).toBeTruthy();
    await user.click(list.getByRole('button', { name: 'Add: Melee' }));
    await user.click(list.getByRole('button', { name: 'Add: Missile' }));
    await user.click(list.getByRole('button', { name: 'Added: Missile. Take it off' }));
    await user.click(list.getByRole('button', { name: 'Add: Two-handed' }));
    await user.click(list.getByRole('button', { name: 'Close' }));
    expect(chips('Qualities')).toEqual(['Melee', 'Two-handed']);
    await user.click(row('Qualities').getByRole('button', { name: 'Take off: Two-handed' }));
    expect(chips('Qualities')).toEqual(['Melee']);
    await addIt(user);
    expect(JSON.stringify(linesNamed('Eel hook')[0]!.item_data)).toContain('Melee');
    expect(JSON.stringify(linesNamed('Eel hook')[0]!.item_data)).not.toMatch(/Missile|Two-handed|hand to hand/);
    expect(words(await openThing(user, 'Eel hook'))).toContain('Melee. Used hand to hand.');
  });

  // Purpose: "Custom quality" at the foot of the list writes one's own, with a name and words and no figures; both come out
  // on the thing's pop-up; its name can't be one the thing or the list has already.
  it('writes one’s own, and the thing’s pop-up says its name and words', async () => {
    const user = await openPage();
    await openForm(user);
    await user.click(row('Qualities').getByRole('button', { name: 'Add a quality' }));
    await user.click(dialog('Qualities').getByRole('button', { name: 'Custom quality' }));
    const own = dialog('Your own quality');
    expect(own.queryByLabelText('Attack')).toBeNull();
    await user.click(own.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('Give the quality a name.')).toBeTruthy();
    await user.type(own.getByLabelText('Name'), 'Snags nets');
    await user.type(own.getByLabelText('What it does'), 'The barb holds a net.');
    await user.click(own.getByRole('button', { name: 'Add' }));
    expect(chips('Qualities')).toEqual(['Snags nets']);
    await addIt(user);
    expect(words(await openThing(user, 'Eel hook'))).toContain('Snags nets. The barb holds a net.');
  });

  // Purpose: where the setting names no quality there is no empty list: the plus goes straight to one's own.
  it('goes straight to one’s own where the setting names none', async () => {
    const user = await openPage({ change: () => void delete rulesData().itemQualities });
    await openForm(user, 'Net float', 'Gear');
    await user.click(row('Qualities').getByRole('button', { name: 'Add a quality' }));
    expect(screen.getByRole('dialog', { name: 'Your own quality' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Qualities' })).toBeNull();
  });
});

describe('Copy a list item (#2229)', () => {
  // Purpose: a list item's qualities and modifiers come into the form, one's own with its words and figures, and go on to
  // the thing that is made.
  it('fills in the modifiers and the qualities', async () => {
    const mine = { custom: true, name: 'Keen', words: 'Sharp.', effects: { attack: 1 } };
    const user = await openPage({
      change: () =>
        world.tables.library_entries.push({ id: 'entry-gaff', pack_id: 'pack-p1-fen', kind: 'item', pack_entry_id: 'gaff', name: 'Long gaff', data: { id: 'gaff', name: 'Long gaff', category: 'weapon', weightCoin: 9, weapon: { damage: 'd6', qualities: ['Melee'] }, modifiers: [{ id: 'bronze', name: 'Bronze' }, mine] } }),
    });
    await openForm(user);
    await user.click(form().getByRole('button', { name: 'Copy a list item' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Copy from an item in the lists' })).getByRole('button', { name: 'Copy Long gaff' }));
    await screen.findByRole('dialog', { name: 'Custom item' });
    expect(chips('Modifiers')).toEqual(['Bronze', 'Silvered', 'Keen']);
    expect(pressed()).toEqual(['Bronze', 'Keen']);
    expect(chips('Qualities')).toEqual(['Melee']);
    await addIt(user);
    expect(linesNamed('Long gaff')).toMatchObject([{ conditions: [{ id: 'bronze' }, { name: 'Keen', words: 'Sharp.', effects: { attack: 1 } }] }]);
  });
});

describe('the toast and its Undo (#2229)', () => {
  // Purpose: one tap on Undo takes the player's new thing away, with its modifiers. The log keeps
  // it as a take-back, which the GM's note counts (#2690; the note itself: addedNotes.scenario.ts).
  it('takes the thing away with its modifiers', async () => {
    const user = await openPage();
    await openForm(user);
    await writeModifier(user, 'Tide-forged', { Weight: '6' });
    await addIt(user);
    expect(linesNamed('Eel hook')).toHaveLength(1);
    await user.click(within(await toast(/added Eel hook/)).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(linesNamed('Eel hook')).toHaveLength(0));
    await waitFor(() => expect(document.querySelector('.pack-page')!.textContent).not.toContain('Eel hook'));
    expect(world.tables.events.at(-1)).toMatchObject({ type: 'inventory.takeBack', after: null });
  });

  // Purpose: the GM's form ends with the same toast. Its Undo takes the thing away and leaves the homebrew entry, which
  // keeps the modifiers and the qualities; the toast speaks of the character alone and claims nothing about the lists.
  it('the GM’s Undo takes the thing away; the homebrew entry stays, with its modifiers and qualities', async () => {
    const user = await openPage({ as: 'gm' });
    await openForm(user);
    await writeModifier(user, 'Tide-forged', { Attack: '1' }, 'It never rusts.');
    await user.click(row('Qualities').getByRole('button', { name: 'Add a quality' }));
    await user.click(dialog('Qualities').getByRole('button', { name: 'Add: Melee' }));
    await user.click(dialog('Qualities').getByRole('button', { name: 'Close' }));
    await addIt(user);
    const said = await toast(/added Eel hook/);
    expect(said.textContent).not.toMatch(/homebrew|list/i);
    await user.click(within(said).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(linesNamed('Eel hook')).toHaveLength(0));
    const brewed = world.tables.library_entries.find((e) => e.name === 'Eel hook')!;
    expect(brewed.data).toMatchObject({ modifiers: [{ custom: true, name: 'Tide-forged', words: 'It never rusts.', effects: { attack: 1 } }] });
    expect(JSON.stringify(brewed.data)).toContain('Melee');
  });
});
