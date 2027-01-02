// @vitest-environment jsdom
// The one pop-up of a thing on the new Player tab (#1836; docs/specs/player-tab.md, PLT3; page 99, 99-P18 to P21; page
// 100, 100-P26), as a player uses it on the app's own page: what it says, and what each button does. Its layout is
// tests/layout/thingPopUp.spec.ts's. Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER, type P1Head } from '../testing/layoutP1Character.ts';
import { addLeft, type LeftFlag } from '../testing/layoutPlayerLeft.ts';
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

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

async function open({ head = 'spells', left = 'popup', change, as = 'player' }: { head?: P1Head; left?: LeftFlag | null; change?: () => void; as?: 'player' | 'gm' } = {}) {
  const character = await addP1Character(world, { gm, sam, fenPack, head });
  if (left) addLeft(world, character, left);
  change?.();
  world.signInAs(as === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  }
  await screen.findByRole('region', { name: 'Scores' });
  await waitFor(() => expect(document.querySelector('.player-page .player-left--pins')).not.toBeNull());
  return user;
}

const lineOf = (id: string) => world.tables.inventory_lines.find((l) => l.id === id);
const events = (type: string) => world.tables.events.filter((e) => e.type === type);
type User = ReturnType<typeof userEvent.setup>;

/** Opens the pop-up from the weapon's tile or the thing's row. */
async function openThing(user: User, name: string) {
  const from = [...document.querySelectorAll<HTMLElement>('.player-page :is(.weapon-tile, .hand-row__open)')].find((e) => e.textContent?.includes(name))!;
  await user.click(from);
  return screen.findByRole('dialog', { name });
}
const closed = (name: string) => waitFor(() => expect(screen.queryByRole('dialog', { name })).toBeNull());
const foot = (dialog: HTMLElement) => [...dialog.querySelectorAll('.thing-popup__foot button')].map((b) => b.textContent);
const left = (dialog: HTMLElement) => dialog.querySelector('.thing-popup__left')?.textContent?.trim();
const ownAct = (dialog: HTMLElement) => [...dialog.querySelectorAll('.thing-popup__now button')].map((b) => b.textContent);
const figures = (dialog: HTMLElement) => [...dialog.querySelectorAll('.item-popup__figure')].map((f) => f.textContent);
const accents = (dialog: HTMLElement) => dialog.querySelectorAll('[class*="primary"]').length;

describe('a weapon in the one pop-up (99-P18)', () => {
  // Purpose: the grips, the two rolls with their parts, the qualities with the words the setting gives them, the source,
  // then Put away, Give and Drop; no weight, value or slot, and none of the acts the page took away.
  it('shows the grips, the rolls with their parts, the words and three buttons', async () => {
    const user = await open();
    const dialog = await openThing(user, 'Reed spear');
    const grips = within(within(dialog).getByRole('group', { name: 'Grip' })).getAllByRole('button');
    expect(grips.map((b) => b.textContent)).toEqual(['One hand', 'Two hands, d8']);
    expect(figures(dialog)).toEqual(['d20 +3 to hit', 'd6 damage']);
    expect([...dialog.querySelectorAll('.breakdown__row')].map((r) => r.textContent)).toEqual(['Lantern Warden, level 3+1', 'Muscle 15+2', 'Reed speard6']);
    expect(dialog.textContent).toContain('Light, long and good for eels.');
    expect(dialog.textContent).toContain('Qualities Melee, Brace, Long');
    expect(dialog.textContent).toContain('Brace. Set the butt in the mud');
    expect(dialog.querySelector('.book-source')?.textContent).toContain('p. 33');
    expect(foot(dialog)).toEqual(['Put away', 'Give', 'Drop']);
    expect(accents(dialog)).toBe(0);
    expect(dialog.textContent).not.toMatch(/Weight|Value|Cost|Slot|Put in|Hide from/);
  });

  // Purpose: a weapon that the setting's rules give no die and no bonus has no roll; its pop-up says why, and draws none.
  it('says so when the rules give a weapon no figures', async () => {
    const user = await open({
      change: () => {
        // A one-off of the table's own: no entry of a pack stands behind it to give it a die.
        Object.assign(lineOf('line-p1-spear')!, { source_pack_id: null, source_entry_id: null, item_data: { slot: 'hand', description: 'Light, long and good for eels.' } });
      },
    });
    const dialog = await openThing(user, 'Reed spear');
    expect(within(dialog).getByText('This weapon has no figures in the setting rules.')).toBeTruthy();
    expect(figures(dialog)).toEqual([]);
    expect(foot(dialog)).toEqual(['Put away', 'Give', 'Drop']);
  });

  // Purpose: a bow's range stands on one line: where it starts, how far each band reaches, its unit indoors and outdoors,
  // and each band that changes the roll to hit; a band that changes nothing adds no words.
  it('says a bow’s range and what each band does to the roll', async () => {
    const user = await open({
      change: () => {
        const bow = lineOf('line-left-bow')!;
        const data = bow.item_data as { weapon: Record<string, unknown> };
        const range = { unit: 'feet', wildernessUnit: 'yards', from: 5, bands: [{ name: 'Short', upTo: 160, toHit: 1 }, { name: 'Medium', upTo: 320, toHit: 0 }, { name: 'Long', upTo: 480, toHit: -1 }] };
        bow.item_data = { ...data, weapon: { ...data.weapon, range } };
      },
    });
    const dialog = await openThing(user, 'Heron bow');
    expect(dialog.textContent).toContain('Range 5 to 160, 320 or 480 feet (yards outdoors). Short +1 to hit, Long −1 to hit');
  });

  // Purpose: a tap on the other grip changes the die here and on the page, and the pop-up stays open.
  it('changes the grip, and the damage with it', async () => {
    const user = await open();
    const dialog = await openThing(user, 'Reed spear');
    await user.click(within(dialog).getByRole('button', { name: 'Two hands, d8' }));
    await waitFor(() => expect(figures(dialog)[1]).toBe('d8 damage'));
    expect(within(dialog).getByRole('button', { name: 'Two hands, d8' }).getAttribute('aria-pressed')).toBe('true');
    expect(within(dialog).getByRole('button', { name: 'One hand' }).getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector('.player-page .weapon-tile')!.textContent).toContain('d8');
  });

  // Purpose: a figure in the pop-up is the row's figure.
  it('says the figures its tile says', async () => {
    const user = await open();
    const tile = document.querySelector('.player-page .weapon-tile__rolls')!.textContent!.replace(/\s+/g, '');
    const dialog = await openThing(user, 'Reed spear');
    expect(figures(dialog).join('').replace(/\s+/g, '')).toBe(tile);
  });

  // Purpose: the kinds of arrow are sides of the same switch, each only while some are carried; Fire spends one of the
  // kind in use and closes the pop-up.
  it('switches a bow’s arrows, and fires one of those in use', async () => {
    const user = await open();
    let dialog = await openThing(user, 'Heron bow');
    expect(left(dialog)).toBe('Reed arrows ×18');
    await user.click(within(within(dialog).getByRole('group', { name: 'Quiver' })).getByRole('button', { name: 'Bone arrows' }));
    await waitFor(() => expect(left(dialog)).toBe('Bone arrows ×3'));
    await user.click(within(dialog).getByRole('button', { name: 'Fire one from Heron bow' }));
    await closed('Heron bow');
    expect(lineOf('line-left-bone-arrows')!.qty).toBe(2);
    expect(lineOf('line-left-reed-arrows')!.qty).toBe(18);
    dialog = await openThing(user, 'Heron bow');
    expect(left(dialog)).toBe('Bone arrows ×2');
  });

  // Purpose: with one kind of arrow left there is no choice to draw; with none, no Fire.
  it('draws no switch for one kind of arrow, and no Fire with none', async () => {
    const without = (...ids: string[]) => (world.tables.inventory_lines = world.tables.inventory_lines.filter((l) => !ids.includes(String(l.id))));
    const user = await open({ change: () => without('line-left-bone-arrows') });
    const dialog = await openThing(user, 'Heron bow');
    expect(within(dialog).queryByRole('group', { name: 'Quiver' })).toBeNull();
    expect(ownAct(dialog)).toEqual(['Fire']);
    cleanup();
    world = createFakeDb();
    gm = world.addPerson('priya@lantern.example', 'Priya');
    sam = world.addPerson('sam@lantern.example', 'Sam');
    forgetCampaignSetting();
    const again = await open({ change: () => without('line-left-bone-arrows', 'line-left-reed-arrows') });
    const empty = await openThing(again, 'Heron bow');
    expect(ownAct(empty)).toEqual([]);
    expect(left(empty)).toBeTruthy();
  });

  // Purpose: a weapon in hand with charges uses one from its pop-up (#1835's hand-off).
  it('uses a charge of a weapon in hand, and closes', async () => {
    const user = await open();
    const dialog = await openThing(user, 'Ember rod');
    expect(left(dialog)).toMatch(/4 charges left$/);
    await user.click(within(dialog).getByRole('button', { name: /^Use a charge/ }));
    await closed('Ember rod');
    expect(lineOf('line-left-rod')!.charges_left).toBe(3);
  });

  // Purpose: Put away on a weapon that then leaves the page gives a toast whose Undo puts it back in hand.
  it('puts an unpinned weapon away, with Undo', async () => {
    const user = await open();
    await user.click(within(await openThing(user, 'Ember rod')).getByRole('button', { name: 'Put away Ember rod' }));
    await closed('Ember rod');
    await waitFor(() => expect(lineOf('line-left-rod')!.equipped).toBe(false));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(lineOf('line-left-rod')!.equipped).toBe(true));
  });

  // Purpose: a pinned weapon put away stays on the page as a row, so nothing needs a toast.
  it('puts a pinned weapon away with no toast', async () => {
    const user = await open({ change: () => (lineOf('line-left-rod')!.pinned = true) });
    await user.click(within(await openThing(user, 'Ember rod')).getByRole('button', { name: 'Put away Ember rod' }));
    await waitFor(() => expect([...document.querySelectorAll('.player-page .hand-row__name')].some((n) => n.textContent?.startsWith('Ember rod'))).toBe(true));
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });
});

describe('an item in the one pop-up (99-P21, 100-P26)', () => {
  // Purpose: what is left and the item's own button stand on one line, plain; its words, its source; Give and Drop.
  it('shows a draught’s count beside Drink, its words, Give and Drop, and Drink spends one', async () => {
    const user = await open();
    const dialog = await openThing(user, 'Moss draught');
    expect([left(dialog), ownAct(dialog), foot(dialog), accents(dialog)]).toEqual(['2 left', ['Drink'], ['Give', 'Drop'], 0]);
    expect(dialog.textContent).toContain('The drinker breathes under water for a turn.');
    expect(dialog.querySelector('.book-source')?.textContent).toContain('p. 41');
    expect(dialog.textContent).not.toMatch(/Weight|Value|Cost|Slot|Draught\b/);
    await user.click(within(dialog).getByRole('button', { name: 'Drink Moss draught' }));
    await closed('Moss draught');
    expect(lineOf('line-left-draught')!.qty).toBe(1);
  });

  // Purpose: a wand says its charges and its own figures; Use a charge spends one and closes.
  it('uses a wand’s charge', async () => {
    const user = await open();
    const dialog = await openThing(user, 'Wand of reeds');
    expect([left(dialog), ownAct(dialog)]).toEqual([expect.stringMatching(/3 charges left$/), ['Use a charge']]);
    expect(dialog.textContent).toContain('Range 60 paces');
    await user.click(within(dialog).getByRole('button', { name: /^Use a charge/ }));
    await closed('Wand of reeds');
    expect(lineOf('line-left-wand')!.charges_left).toBe(2);
  });

  // Purpose: an act that can't be done says why, and the pop-up stays open (hard rule 10).
  it('keeps the pop-up open and says why with no charge left', async () => {
    const user = await open({ change: () => (lineOf('line-left-wand')!.charges_left = 0) });
    const dialog = await openThing(user, 'Wand of reeds');
    await user.click(within(dialog).getByRole('button', { name: /^Use a charge/ }));
    await waitFor(() => expect(document.body.textContent).toMatch(/no charges left|None left|is spent|out of charges/i));
    expect(document.body.contains(dialog)).toBe(true);
    expect(events('inventory.useCharge')).toHaveLength(0);
  });

  // Purpose: a use that did not save says so and leaves the pop-up open, with the count as it was.
  it('stays open when the use did not save', async () => {
    const user = await open();
    const dialog = await openThing(user, 'Moss draught');
    world.failTable('inventory_lines', 'Failed to fetch');
    await user.click(within(dialog).getByRole('button', { name: 'Drink Moss draught' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(document.body.contains(dialog)).toBe(true);
    expect(lineOf('line-left-draught')!.qty).toBe(2);
  });

  // Purpose: Wield from the pop-up with a rule against it shows the warning's card over the pop-up; doing it anyway
  // asks which of the things in hand it replaces (#1876), and takes the weapon in hand for the one picked.
  it('warns before it wields, and wields anyway for the one picked', async () => {
    const user = await open();
    const dialog = await openThing(user, 'Eel knife');
    expect(ownAct(dialog)).toEqual(['Wield']);
    await user.click(within(dialog).getByRole('button', { name: 'Wield Eel knife' }));
    const card = await screen.findByRole('button', { name: 'Do it anyway' });
    expect(screen.getAllByRole('dialog')).toHaveLength(2);
    expect(lineOf('line-p1-knife')!.equipped).toBe(false);
    await user.click(card);
    const question = await screen.findByRole('dialog', { name: 'Both hands full. Which do you replace?' });
    expect(lineOf('line-p1-knife')!.equipped).toBe(false);
    await user.click(within(question).getByRole('button', { name: 'Reed spear' }));
    await waitFor(() => expect(lineOf('line-p1-knife')!.equipped).toBe(true));
    expect(lineOf('line-p1-spear')!.equipped).toBe(false);
  });

  // Purpose: Give opens the one Give sheet, not a sheet of its own.
  it('opens the one Give sheet', async () => {
    const user = await open();
    await user.click(within(await openThing(user, 'Moss draught')).getByRole('button', { name: 'Give Moss draught' }));
    await waitFor(() => expect(document.querySelector('.give-sheet, [class*="give-sheet"]')).not.toBeNull());
  });

  // Purpose: Drop asks how many of a stack; of one thing it drops at once, with Undo.
  it('drops a stack by number, and one thing at once', async () => {
    const user = await open();
    await user.click(within(await openThing(user, 'Wand of reeds')).getByRole('button', { name: 'Drop Wand of reeds' }));
    await closed('Wand of reeds');
    expect(await screen.findByRole('button', { name: 'Undo' })).toBeTruthy();
    const before = screen.queryAllByRole('dialog').length;
    await user.click(within(await openThing(user, 'Bog spikes')).getByRole('button', { name: 'Drop Bog spikes' }));
    await waitFor(() => expect(screen.getAllByRole('dialog').length).toBeGreaterThan(before + 1));
    expect(lineOf('line-left-spikes')!.qty).toBe(12);
  });

  // Purpose: the burning light keeps its own rows (91-R5), and its time left stands under its name.
  it('keeps the burning light’s Refill', async () => {
    const user = await open({ left: null });
    await user.click(within(document.querySelector<HTMLElement>('.player-tiles__light')!).getByRole('button', { name: /^Storm lantern/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Storm lantern' });
    expect(left(dialog)).toMatch(/turns/);
    const oil = Number(lineOf('line-p1-oil')!.qty);
    await user.click(within(dialog).getByRole('button', { name: /^Refill/ }));
    await closed('Storm lantern');
    await waitFor(() => expect(lineOf('line-p1-oil')!.qty).toBe(oil - 1));
  });

  /** The burning lantern's pop-up, and its buttons at the top right. */
  const openLantern = async (user: User) => {
    await user.click(within(document.querySelector<HTMLElement>('.player-tiles__light')!).getByRole('button', { name: /^Storm lantern/ }));
    return screen.findByRole('dialog', { name: 'Storm lantern' });
  };
  const head = (dialog: HTMLElement) => [...dialog.querySelectorAll('.dialog__head button')].map((b) => b.getAttribute('aria-label') ?? b.textContent);
  const lanternType = () => world.tables.library_entries.find((e) => e.kind === 'lightType' && e.pack_entry_id === 'storm-lantern')!;

  // Purpose (#2463): the open book stands between the star and the ✕, and opens the book's words over the light's pop-up:
  // bold, a list, the page, and no link; its ✕ goes back to the light's pop-up, with the focus on the book.
  it('opens the book’s words on a light, and closes back to it', async () => {
    const user = await open({ left: 'rule' });
    const dialog = await openLantern(user);
    expect(head(dialog)).toEqual(['Pin to top', 'Storm lantern rule', 'Close']);
    expect(foot(dialog)).toEqual(['Give', 'Drop']);
    expect(dialog.textContent).not.toContain('circle of 30 ft');
    await user.click(within(dialog).getByRole('button', { name: 'Storm lantern rule' }));
    await waitFor(() => expect(screen.getAllByRole('dialog', { name: 'Storm lantern' })).toHaveLength(2));
    const rule = screen.getAllByRole('dialog', { name: 'Storm lantern' }).at(-1)!;
    expect(rule.textContent).toContain('circle of 30 ft');
    expect([...rule.querySelectorAll('b, strong')].map((b) => b.textContent)).toEqual(expect.arrayContaining(['still burns']));
    expect(within(rule).getAllByRole('listitem')).toHaveLength(3);
    expect(rule.textContent).toMatch(/Lantern road extras, p\. 41$/);
    expect(rule.textContent).toContain('One flask of lamp oil burns');
    expect(rule.textContent).not.toMatch(/\[\[|It lights 30 ft/);
    expect(rule.querySelectorAll('a')).toHaveLength(0);
    expect(within(rule).getAllByRole('button')).toHaveLength(1);
    await user.click(within(rule).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1));
    expect(document.activeElement).toBe(within(screen.getByRole('dialog', { name: 'Storm lantern' })).getByRole('button', { name: 'Storm lantern rule' }));
  });

  // Purpose (#2463): a light that does not burn, with a name of its own, opens the words of its kind of light too; a thing
  // that is no light has no book.
  it('opens the same words on a light in the pack', async () => {
    const user = await open({ head: 'unlit', left: 'notes', change: () => void (lanternType().data = { ...(lanternType().data as object), rule: { text: 'It lights 30 ft.', source: 'p. 41' } }) });
    const dialog = await openThing(user, 'Wicker lantern');
    await user.click(within(dialog).getByRole('button', { name: 'Storm lantern rule' }));
    expect((await screen.findByRole('dialog', { name: 'Storm lantern' })).textContent).toContain('It lights 30 ft.Lantern road extras, p. 41');
    await user.keyboard('{Escape}{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(head(await openThing(user, 'Waxed coat'))).toEqual(['Unpin', 'Close']);
  });

  // Purpose (#2463): a pack with no words for the light gives no book.
  it('has no book on a light with no words', async () => {
    const user = await open({ left: null });
    expect(head(await openLantern(user))).toEqual(['Pin to top', 'Close']);
  });

  // Purpose (#2463, hard rule 5): a player's light that is not identified gives no book, whose name and words would say
  // what kind it is; the GM's has it.
  it.each([['player', ['Unpin', 'Close']], ['gm', ['Unpin', 'Storm lantern rule', 'Close']]] as const)('gives the book of an unidentified light to the GM alone (%s)', async (as, buttons) => {
    const user = await open({ as, head: 'unlit', left: 'notes', change: () => {
      lanternType().data = { ...(lanternType().data as object), notes: 'It lights 30 ft.' };
      Object.assign(world.tables.inventory_lines.find((l) => l.name === 'Wicker lantern')!, { identified: false });
    } });
    await user.click([...document.querySelectorAll<HTMLElement>('.player-page .hand-row__open')].find((e) => e.textContent?.includes('Wicker lantern'))!);
    expect(head(await screen.findByRole('dialog'))).toEqual(buttons);
  });

  // Purpose (#2463): a pack with only `notes` shows them as plain words.
  it('opens the notes alone as plain words', async () => {
    const user = await open({ left: null, change: () => void (lanternType().data = { ...(lanternType().data as object), notes: 'It lights 30 ft.' }) });
    await user.click(within(await openLantern(user)).getByRole('button', { name: 'Storm lantern rule' }));
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(2));
    expect(screen.getAllByRole('dialog').at(-1)!.querySelector('p')?.textContent).toBe('It lights 30 ft.');
  });

  // Purpose (#2036): where the setting names both ways, a worn coat's pop-up reads its armour class in the style the
  // campaign chose.
  it('reads a coat’s armour class in the style the campaign chose', async () => {
    const user = await open({
      change: () => {
        for (const e of world.tables.library_entries.filter((row) => row.kind === 'rulesSet')) e.data = { ...(e.data as object), attack: { unarmouredAC: { ascending: 10, descending: 9 } } };
        const both = ['ascending', 'descending'].map((id) => ({ id, name: id }));
        world.tables.library_entries.push({ id: 'entry-ac', pack_id: 'pack-p1-fen', kind: 'option', pack_entry_id: 'fen-ac', name: 'Armour class', data: { id: 'fen-ac', name: 'Armour class', default: 'ascending', ruleKey: 'ac-style', choices: both } });
        world.tables.campaign_packs.find((p) => p.pack_id === 'pack-p1-fen')!.option_choices = { 'fen-ac': 'descending' };
        Object.assign(lineOf('line-p1-coat')!, { name: 'Bog-iron coat', pinned: true, source_entry_id: null, source_pack_id: null, item_data: { slot: 'armour', armour: { ac: 5, aac: 14, type: 'light' } } });
      },
    });
    const dialog = await openThing(user, 'Bog-iron coat');
    expect([...dialog.querySelectorAll('.item-popup__line')].map((l) => l.textContent)).toContain('Armour class 5');
  });

  // Purpose: the GM who opens a character's page has the same pop-up.
  it('is the same for the GM', async () => {
    const user = await open({ as: 'gm' });
    const dialog = await openThing(user, 'Moss draught');
    expect([left(dialog), ownAct(dialog), foot(dialog)]).toEqual(['2 left', ['Drink'], ['Give', 'Drop']]);
  });
});

describe('an ability in the one pop-up (99-P20)', () => {
  // Purpose: an ability's marks stand beside its name, and the line under it says only when the uses come back (#2689).
  it('has its marks beside the name and says when they come back', async () => {
    const user = await open({ left: 'ten' });
    await user.click(within([...document.querySelectorAll<HTMLElement>('.player-page .hand-row')].find((r) => r.textContent?.includes('Heron thoughts'))!).getAllByRole('button')[0]!);
    const dialog = await screen.findByRole('dialog', { name: /^Heron thoughts/ });
    // Six left of eight: past five the marks are counts.
    expect(dialog.querySelector('.dialog__title .embers')?.textContent).toBe('×6×2');
    expect(left(dialog)).toBe('Back each day');
    expect(foot(dialog)).toContain('Use');
  });
});
