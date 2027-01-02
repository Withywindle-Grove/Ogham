// @vitest-environment jsdom
// The left of the new Player tab (#1835; docs/specs/player-tab.md, PLT3, PLT1), as a player uses it on the app's own page:
// what stands there, what a row says, what its button does, and the player's order. Its layout is
// tests/layout/playerPageLeft.spec.ts's. Invented names only (hard rule 2).
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { updateCampaign } from '../../core/campaignCommands.ts';
import { runCommand } from '../../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { FLARE } from '../../testing/layoutP1Ability.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER, type P1Head } from '../../testing/layoutP1Character.ts';
import { addLeft, ITEM_POWER, TURNING, type LeftFlag } from '../../testing/layoutPlayerLeft.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { ICON_SET } from '../../ui/iconSet.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';
import { createAppRegistry } from '../commandRegistry.ts';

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

let character = '';
async function open({ head = 'spells', left, change, as = 'player' }: { head?: P1Head; left?: LeftFlag; change?: () => void; as?: 'player' | 'gm' } = {}) {
  character = await addP1Character(world, { gm, sam, fenPack, head });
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

const texts = (selector: string) => [...document.querySelectorAll(`.player-page ${selector}`)].map((e) => e.textContent?.replace(/\s+/g, ' ').trim());
const names = () => texts('.hand-row__name').map((n) => n!.split(',')[0]);
const weapons = () => texts('.weapon-tile__name');
const row = (name: string) => [...document.querySelectorAll<HTMLElement>('.player-page .hand-row')].find((r) => r.querySelector('.hand-row__name')?.textContent?.startsWith(name))!;
const line = (name: string) => row(name).querySelector('.hand-row__line')?.textContent;
const tap = (name: string) => within(row(name)).getAllByRole('button')[0]!;
const lineOf = (id: string) => world.tables.inventory_lines.find((l) => l.id === id)!;
const play = () => world.tables.character_play.find((p) => p.actor_id === character)!;

describe('what stands at the left of the new Player tab (#1835)', () => {
  // Purpose: with no weapon in hand and nothing pinned, nothing shows, and no empty heading or gap stands for it.
  it('shows nothing with no weapon in hand and no pin', async () => {
    await open({ head: 'bare' });
    expect([...weapons(), ...names()]).toEqual([]);
    expect(screen.queryByRole('region', { name: 'Weapon in hand' })).toBeNull();
    expect(within(document.querySelector<HTMLElement>('.player-page')!).queryByText('At hand')).toBeNull();
  });

  // Purpose: the weapon in hand shows with no pin; a thing that today's At hand fills in by itself (the unpinned wand,
  // the lit lantern's own line) does not.
  it('shows one weapon in hand, and nothing else that is not pinned', async () => {
    await open({ change: () => {
      play().pins = [];
      lineOf('line-p1-knife').pinned = false;
      world.tables.inventory_lines.push({ ...lineOf('line-p1-knife'), id: 'line-wand', name: 'Fog wand', category: 'wand', item_data: { charges: { initial: '2d4' } }, charges_left: 3 });
    } });
    expect(weapons()).toEqual(['Reed spear']);
    expect(names()).toEqual([]);
  });

  // Purpose: every weapon in hand shows, one hidden from At hand too; a torch held as a weapon is one, a shield is not;
  // a thing both hidden and pinned shows, with no button when there is nothing to do with it.
  it('shows two weapons in hand, a held torch as one, no shield, and a hidden thing that is pinned', async () => {
    await open({ left: 'uses' });
    expect(weapons()).toEqual(['Reed spear', 'Reed torch']);
    expect(texts('.weapon-tile__rolls')[1]).toMatch(/d4 damage/);
    expect(names()).not.toContain('Reed shield');
    expect(names()).toContain('Heron charm');
    expect(within(row('Heron charm')).getAllByRole('button')).toHaveLength(1);
  });

  // Purpose: a pinned weapon in hand is drawn once, as the weapon; worn ready (horns) it is a row.
  it('draws a pinned weapon in hand once', async () => {
    await open({ head: 'arms' });
    expect(weapons()).toEqual(['Reed spear', 'Eel knife', 'Hand axe of the Seven Cairns, twice reforged in barrow-bronze']);
    expect(names()).toEqual(['Bog-ox horns', 'Heron bow']);
  });

  // Purpose: the kinds stand in their order, spells, abilities, items, each with its quiet line; a torch that can't be
  // lit, because another light burns, is gear to hold (Francis, 30 Dec 2026; it said Wield before).
  it('draws the ten pinned things of 99-P2 in order, with their lines and buttons', async () => {
    await open({ left: 'ten' });
    expect(names()).toEqual(['Marsh light', 'Hush', 'Reed whisper', 'Steady flame', 'Heron thoughts', 'Eel knife', 'Wand of reeds', 'Moss draught', 'Reed torch', 'Heron oil']);
    expect(names().map((n) => line(n!))).toEqual([
      'd6 +2 turns, 30 paces', 'Ready', 'Not ready today', 'Back each day', 'Back each day', expect.stringMatching(/^d20 \+\d to hit, d4 damage$/), '3 charges left', '2 left', expect.stringMatching(/d4 damage$/), '1 left',
    ]);
    expect(texts('.hand-row__act')).toEqual(['Cast', 'Cast', 'Cast', 'Use', 'Use', 'Wield', 'Use', 'Drink', 'Hold', 'Use']);
  });

  // Purpose (Francis, 30 Dec 2026): a flask of oil is gear, in hand or pinned: no sword, Hold and not Wield, and its
  // damage is the fire's; a vial that no light burns says plain damage. Each roll has its die before it, a weapon's too.
  it('draws gear that can be thrown as gear, with the die before each roll', async () => {
    await open({ left: 'flask' });
    const paths = (el: Element | null | undefined) => el?.querySelector('path')?.getAttribute('d');
    const flask = ICON_SET['round-bottom-flask'].d;
    const held = [...document.querySelectorAll('.player-page .weapon-tile')].find((t) => t.textContent?.startsWith('Oil flask'));
    expect(paths(held?.querySelector('.weapon-tile__icon'))).toBe(flask);
    expect(held?.textContent).toMatch(/d8 fire damage, if lit/);
    expect(paths(row('Oil flask').querySelector('.hand-row__icon'))).toBe(flask);
    expect(line('Oil flask')).toMatch(/^d20 \+\d to hit, d8 fire damage, if lit$/);
    expect(line('Blessed water')).toMatch(/^d20 \+\d to hit, d8 damage$/);
    expect(['Eel knife', 'Oil flask', 'Blessed water'].map((n) => row(n).querySelector('.hand-row__act')?.textContent?.trim())).toEqual(['Wield', 'Hold', 'Hold']);
    const dice = (el: Element | undefined) => [...(el?.querySelectorAll('.die-glyph') ?? [])].map((g) => g.getAttribute('data-die'));
    expect([dice(held), dice(row('Oil flask')), dice(row('Eel knife')), dice(row('Marsh light'))]).toEqual([['20', '8'], ['20', '8'], ['20', '4'], ['6']]);
    expect(within(row('Oil flask')).getByRole('button', { name: 'Hold Oil flask' })).toBeTruthy();
    const torch = [...document.querySelectorAll('.player-page .weapon-tile')].find((t) => t.textContent?.startsWith('Reed torch'));
    expect(paths(torch?.querySelector('.weapon-tile__icon'))).toBe(ICON_SET.torch.d);
  });

  // Purpose (#2579): the pop-up of a held flask has the flask in the quiet ink of gear, the die before each roll, and
  // names the fire, not the flask, as what does the damage.
  it('says in the pop-up that the fire does the damage', async () => {
    const user = await open({ left: 'flask' });
    await user.click([...document.querySelectorAll<HTMLElement>('.player-page .weapon-tile')].find((t) => t.textContent?.startsWith('Oil flask'))!);
    const popup = await screen.findByRole('dialog');
    const damage = within(popup).getByRole('region', { name: 'Roll 1d8 for fire damage, if lit' });
    expect(damage.textContent).toMatch(/^d8 fire damage, if litFired8$/);
    expect(damage.querySelector('.die-glyph')?.getAttribute('data-die')).toBe('8');
    expect(popup.textContent).not.toMatch(/weapon/i);
  });

  // Purpose: up to five uses are marks, one each; more are one mark and a count. The words say the count aloud.
  it('draws 0, 5, 6 and 28 uses as marks or a count', async () => {
    await open({ left: 'uses' });
    const count = (name: string, mark: string) => row(name).querySelectorAll(mark).length;
    const marks = (name: string) => [count(name, '.embers__ember'), count(name, '.embers__spent'), row(name).querySelector('.hand-row__end')?.textContent?.replace('Use', '').trim()];
    expect(marks('Beacon call')).toEqual([0, 5, '']);
    expect(marks('Eel grip')).toEqual([5, 0, '']);
    expect(marks('Fen whisper')).toEqual([1, 0, '×6']);
    expect(marks('Tide count')).toEqual([1, 0, '×28']);
    expect(tap('Beacon call').textContent).toContain('None of 5 left today');
    expect(tap('Tide count').textContent).toContain('28 of 28 left today');
  });

  // Purpose: the burning light's own line, pinned, is not said twice: its tile has it. Put out, it is a row again.
  it('leaves the pinned burning light to its tile', async () => {
    const user = await open({ change: () => void (lineOf('line-p1-lantern').pinned = true) });
    expect(document.querySelector('.player-tiles__light')?.textContent).toMatch(/Storm lantern/);
    expect(names()).not.toContain('Storm lantern');
    await user.click(screen.getByRole('button', { name: 'Put out Storm lantern' }));
    await waitFor(() => expect(names()).toContain('Storm lantern'));
  });

  // Purpose: the GM's view of the character has the same left.
  it('shows the GM the same weapon and rows', async () => {
    await open({ left: 'ten', as: 'gm' });
    expect(weapons()).toEqual(['Reed spear']);
    expect(names()).toHaveLength(10);
  });
});

describe('what a row does', () => {
  // Purpose: the button does the act at once, by the thing's own command.
  it('casts, uses an ability, uses up an item and wields a weapon from the row', async () => {
    const user = await open({ left: 'ten' });
    await user.click(screen.getByRole('button', { name: 'Cast Hush' }));
    await waitFor(() => expect(play().spells_cast).toMatchObject({ '1:hush': 1 }));
    await user.click(within(row('Heron thoughts')).getByRole('button', { name: 'Use Heron thoughts' }));
    await waitFor(() => expect(play().uses_spent).toMatchObject({ 'Heron thoughts': 3 }));
    await waitFor(() => expect(row('Heron thoughts').querySelector('.hand-row__end')?.textContent).toContain('×5'));
    await user.click(screen.getByRole('button', { name: 'Drink Moss draught' }));
    await waitFor(() => expect(line('Moss draught')).toBe('1 left'));
    await user.click(screen.getByRole('button', { name: 'Wield Eel knife' }));
    await waitFor(() => expect(weapons()).toContain('Eel knife'));
    expect(names()).not.toContain('Eel knife');
  });

  // Purpose: a spell not ready today keeps its row and its button, which says why and casts nothing.
  it('says why a spell that is not ready can’t be cast', async () => {
    const user = await open({ left: 'ten' });
    const before = JSON.stringify(play().spells_cast);
    await user.click(screen.getByRole('button', { name: 'Cast Reed whisper' }));
    expect((await screen.findByText("Can't cast Reed whisper")).closest('.button-tip')).not.toBeNull();
    expect(JSON.stringify(play().spells_cast)).toBe(before);
  });

  // Purpose: an ability with none left says when its uses come back, and spends nothing.
  it('says when an ability’s uses come back when none is left', async () => {
    const user = await open({ left: 'uses' });
    await user.click(within(row('Beacon call')).getByRole('button', { name: 'Use Beacon call' }));
    const why = await waitFor(() => document.querySelector('.button-tip__words') ?? Promise.reject(new Error('no words by the button')));
    expect(why.textContent).toContain('No uses of Beacon call left.');
    expect(why.textContent).toContain('They come back each day.');
    expect(play().uses_spent).toEqual({ 'Beacon call': 5 });
  });

  // Purpose: the turning is its own act: its row's button opens the turning's pop-up, and one row stands for it.
  it('opens the turning from its row, and uses an item’s power', async () => {
    const user = await open({ left: 'uses' });
    expect(names().filter((n) => n === TURNING)).toHaveLength(1);
    await user.click(within(row(ITEM_POWER)).getByRole('button', { name: `Use ${ITEM_POWER}` }));
    await waitFor(() => expect(play().uses_spent).toMatchObject({ [ITEM_POWER]: 1 }));
    await user.click(screen.getByRole('button', { name: `Turn ${TURNING}` }));
    expect(await screen.findByRole('dialog', { name: new RegExp(`^${TURNING}, \\d of \\d left`) })).toBeTruthy();
  });

  // Purpose: a tap on the words opens each kind's own pop-up; the weapon's tile and the light's name too.
  it('opens each thing’s pop-up from its name', async () => {
    const user = await open({ left: 'ten' });
    const opens = async (from: Element, name: string | RegExp) => {
      await user.click(from);
      expect(await screen.findByRole('dialog', { name })).toBeTruthy();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    };
    await opens(tap('Marsh light'), /Marsh light/);
    await opens(tap('Heron thoughts'), /Heron thoughts/);
    await opens(tap('Moss draught'), /Moss draught/);
    await opens(document.querySelector('.player-page .weapon-tile')!, /Reed spear/);
    await opens(within(document.querySelector<HTMLElement>('.player-tiles__light')!).getByRole('button', { name: /^Storm lantern/ }), /Storm lantern/);
  });
});

// Purpose: a pinned ability that cites a table by level shows the table in its pop-up with the row of the character's own
// level marked (#2530); the table it rolls on marks none.
it('marks the character’s level in a pinned ability’s table', async () => {
  const user = await open({ head: 'citedtables' });
  await user.click(tap(FLARE));
  const sheet = await screen.findByRole('dialog', { name: new RegExp(FLARE) });
  expect(within(sheet).getAllByRole('table')).toHaveLength(2);
  expect([...sheet.querySelectorAll('.rule-text__own')].map((el) => el.textContent)).toEqual(['3 to 5, your level20 paces']);
});

// Purpose: when the GM changes only the campaign's own inventory setting, and no thing moves, the left of an open page
// follows it: the campaign counted no load, and once the GM counts coins a give says the taker is over the limit
// (PR 2201's review, PT-8).
it('follows the GM’s inventory setting when nothing else changes', async () => {
  const campaign = () => world.tables.campaigns.find((c) => c.name === P1_CAMPAIGN)!;
  const user = await open({ left: 'ten', change: () => {
    campaign().settings = { encumbrance: { mode: 'none' } };
    lineOf('line-left-oil').weight_coin = 5000;
    world.addCharacter(campaign().id as string, 'Moss', { ownerId: gm, approval: 'approved' });
  } });
  // No give comes before the GM's change: the thing moved would have the settings read again by itself.
  world.signInAs(gm);
  await act(async () => {
    const done = await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaign().id as string]: 'gm' } }, updateCampaign, { campaignId: campaign().id as string, settings: { encumbrance: { mode: 'coin' } } });
    expect(done.ok).toBe(true);
  });
  world.signInAs(sam);
  // The log's own wait before a reload, and the read.
  await act(async () => void (await new Promise((done) => setTimeout(done, 700))));
  await user.click(tap('Heron oil'));
  await user.click(within(await screen.findByRole('dialog', { name: /Heron oil/ })).getByRole('button', { name: /^Give/ }));
  const give = within(await screen.findByRole('dialog', { name: /^Give / }));
  await user.click(give.getByRole('radio', { name: /^Moss/ }));
  await user.click(give.getByRole('button', { name: 'Give' }));
  expect((await screen.findByText('Gave Heron oil to Moss')).closest('.toast')!.textContent).toContain('Over the limit');
});

describe('the player’s own order', () => {
  const pins = () => (play().pins as { key: string }[]).map((p) => p.key);

  /** An arrow key on a row's hidden slider: the way to move it without dragging. */
  const press = async (user: Awaited<ReturnType<typeof open>>, name: string, key: 'ArrowUp' | 'ArrowDown') => {
    act(() => screen.getByRole('slider', { name: `Move ${name}` }).focus());
    await user.keyboard(`{${key}}`);
  };

  // Purpose: the arrow keys move a spell among the spells, and step over a pin that does not show (its spell is gone).
  it('moves a spell down among the spells, over a pin that does not show', async () => {
    const user = await open();
    expect(names().slice(0, 4)).toEqual(['Marsh light', 'The Lady of the Lanterns’ light on drowned stone', 'Hush', 'Reed whisper']);
    await press(user, 'Marsh light', 'ArrowDown');
    await waitFor(() => expect(pins()).toEqual(['gone-spell', 'lady-lanterns', 'marsh-light', 'hush', 'reed-whisper']));
    await waitFor(() => expect(names()[1]).toBe('Marsh light'));
  });

  // Purpose: the arrow keys move an ability among the abilities; the last goes no further down, though items stand under it.
  it('moves an ability up among the abilities only', async () => {
    const user = await open({ left: 'ten' });
    // The last of its kind, with items under it: down changes nothing, at once (a move shows before it is saved).
    const shown = names();
    expect(shown.indexOf('Heron thoughts')).toBeLessThan(shown.length - 1);
    await press(user, 'Heron thoughts', 'ArrowDown');
    expect(names()).toEqual(shown);
    await press(user, 'Heron thoughts', 'ArrowUp');
    await waitFor(() => expect(pins().slice(3)).toEqual(['Heron thoughts', 'Steady flame']));
    expect(names().slice(3, 5)).toEqual(['Heron thoughts', 'Steady flame']);
  });

  // Purpose: the pop-up of a pinned spell and of a pinned ability has no way to move it (#2528): its row in the list has.
  it('has no moves in a pinned one’s pop-up', async () => {
    const user = await open({ left: 'ten' });
    for (const name of ['Hush', 'Heron thoughts']) {
      await user.click(tap(name));
      const sheet = within(await screen.findByRole('dialog', { name: new RegExp(name) }));
      expect(sheet.getByRole('button', { name: 'Unpin' })).toBeTruthy();
      expect(sheet.queryByText('Order')).toBeNull();
      expect(sheet.queryByRole('button', { name: /^Move / })).toBeNull();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  });

  // Purpose: a move that did not save goes back to where it was, and says so.
  it('puts a move back when it did not save', async () => {
    const user = await open({ left: 'ten' });
    world.failTable('character_play', 'Failed to fetch');
    await press(user, 'Hush', 'ArrowUp');
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(pins().slice(0, 2)).toEqual(['marsh-light', 'hush']);
    expect(names().slice(0, 2)).toEqual(['Marsh light', 'Hush']);
  });
});
