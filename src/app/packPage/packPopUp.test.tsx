// @vitest-environment jsdom
// The one pop-up of a thing on the new Pack tab (#1875; docs/specs/pack-tab.md, PKT5; page 100, 100-P5 to P8, P26, P27,
// approved 2026-12-22), as a player and the GM use it on the app's own page: the places, a stack's − and +, a bag's Empty,
// the thing's own act, and the GM's rows. Its layout is tests/layout/packPopUp.spec.ts's. Invented names only (hard rule 2).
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
import type { CharacterLightView } from '../LightSection.tsx';
import { ICON_SET } from '../../ui/iconSet.ts';
import { ToastHost } from '../../ui/ToastHost.tsx';
import { PackPage } from './PackPage.tsx';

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

const lineOf = (id: string) => world.tables.inventory_lines.find((l) => l.id === `line-pack-${id}`)!;

async function openPage({ flag = '1', change, as = 'player' }: { flag?: PackPageFlag; change?: (character: string) => void; as?: 'player' | 'gm' } = {}) {
  const character = await addP1Character(world, { gm, sam, fenPack, head: flag === 'armour' ? 'armour' : 'four' });
  addPackPage(world, character, flag);
  change?.(character);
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
type User = ReturnType<typeof userEvent.setup>;

async function openThing(user: User, name: string) {
  const row = [...document.querySelectorAll<HTMLElement>('.pack-page .thing-row__open')].find((r) => r.textContent?.includes(name))!;
  await user.click(row);
  return screen.findByRole('dialog', { name: new RegExp(name) });
}
async function openBag(user: User, name: string) {
  await user.click(screen.getByRole('button', { name: new RegExp(`^${name}( holds|$)`) }));
  return screen.findByRole('dialog', { name });
}
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const texts = (dialog: HTMLElement, selector: string) => [...dialog.querySelectorAll(selector)].map(words);
const places = (dialog: HTMLElement) => texts(dialog, '.place-tile');
const here = (dialog: HTMLElement) => texts(dialog, '.place-tile[aria-current="true"]');
const left = (dialog: HTMLElement) => words(dialog.querySelector('.thing-popup__left'));
const tile = (dialog: HTMLElement, name: string) => within(within(dialog).getByRole('group', { name: /^Move .* to$/ })).getByRole('button', { name });
const foot = (dialog: HTMLElement) => texts(dialog, '.thing-popup__foot button');
const undo = async (user: User) => user.click(await screen.findByRole('button', { name: 'Undo' }));

describe('where a thing can go (100-P5, P6)', () => {
  // Purpose: the places stand in one order, the one it is in marked; the foot has Alter condition, Give and Drop, and
  // no Wield, which the place In hand does.
  it('shows each place once, and marks the one it is in', async () => {
    const user = await openPage();
    const dialog = await openThing(user, 'Eel knife');
    expect(places(dialog)).toEqual(['In hand', 'Loose', 'Backpack', 'Belt pouch', 'Sack']);
    expect(here(dialog)).toEqual(['Loose']);
    expect(foot(dialog)).toEqual(['Alter condition', 'Give', 'Drop']);
    expect(within(dialog).queryByRole('button', { name: /Wield|Put away|Move to/ })).toBeNull();
    expect(dialog.querySelector('.book-source')?.textContent).toContain('p. 41');
  });

  // Purpose: one tap moves the whole stack and closes the pop-up; Undo puts it back where it was.
  it('moves the whole stack with one tap, with Undo', async () => {
    const user = await openPage();
    await user.click(tile(await openThing(user, 'Dry rations'), 'Sack'));
    await closed();
    await waitFor(() => expect(lineOf('rations')).toMatchObject({ qty: 3, container_line_id: 'line-pack-sack' }));
    await undo(user);
    await waitFor(() => expect(lineOf('rations')).toMatchObject({ qty: 3, container_line_id: 'line-pack-backpack' }));
  });

  // Purpose: worn, in hand and loose are places too: a tap on each moves the thing there, with Undo.
  it('takes a thing off and puts it on, with Undo each time', async () => {
    const user = await openPage();
    await user.click(tile(await openThing(user, 'Quilted coat'), 'Loose'));
    await closed();
    await waitFor(() => expect(lineOf('coat').equipped).toBe(false));
    await undo(user);
    await waitFor(() => expect(lineOf('coat').equipped).toBe(true));
    await user.click(tile(await openThing(user, 'Reed spear'), 'Loose'));
    await closed();
    await waitFor(() => expect(lineOf('spear').equipped).toBe(false));
    await user.click(tile(await openThing(user, 'Reed spear'), 'In hand'));
    await waitFor(() => expect(lineOf('spear').equipped).toBe(true));
  });

  // Purpose (100-P7; pkb-5, pkb-7): with a spear and a lit lantern in hand, In hand asks which one goes. The ✕, Escape and
  // a tap outside close the question alone and change nothing.
  it('asks which one goes when both hands are full, and changes nothing until it is answered', async () => {
    const user = await openPage();
    const dialog = await openThing(user, 'Eel knife');
    const inHand = () => ['spear', 'knife'].map((id) => lineOf(id).equipped);
    const ask = async () => {
      await user.click(tile(dialog, 'In hand'));
      return screen.findByRole('dialog', { name: 'Both hands full. Which do you replace?' });
    };
    const gone = () => waitFor(() => expect(screen.getAllByRole('dialog')).toEqual([dialog]));
    const question = await ask();
    expect(texts(question, '.button-ask__answer')).toEqual(['Reed spear', 'Storm lantern']);
    await user.click(within(question).getByRole('button', { name: 'Close' }));
    await gone();
    await ask();
    await user.keyboard('{Escape}');
    await gone();
    expect(document.activeElement).toBe(tile(dialog, 'In hand'));
    await user.click((await ask()).parentElement!);
    await gone();
    expect(inHand()).toEqual([true, false]);
  });

  // Purpose (100-P7): a tap on one puts the knife in hand and that one loose, in one change; one Undo puts both back.
  it('replaces the one picked, with one Undo', async () => {
    const user = await openPage();
    const lantern = world.tables.inventory_lines.find((l) => l.name === 'Storm lantern')!;
    const state = () => [lineOf('spear'), lineOf('knife'), lantern].map((l) => world.tables.inventory_lines.find((now) => now.id === l.id)!.equipped);
    await user.click(tile(await openThing(user, 'Eel knife'), 'In hand'));
    await user.click(await screen.findByRole('button', { name: 'Storm lantern' }));
    await closed();
    expect(await screen.findByText('Eel knife in hand; Storm lantern put away')).toBeTruthy();
    expect(state()).toEqual([true, true, false]);
    expect(lantern.container_line_id).toBeNull();
    await undo(user);
    await waitFor(() => expect(state()).toEqual([true, false, true]));
  });

  // Purpose (the spec's table): a thing for both hands asks nothing and puts all that is in hand loose; a thing that
  // fills both hands goes by itself.
  it('puts all in hand loose for a thing that needs both hands, and that thing for the next', async () => {
    const user = await openPage({ flag: 'marks' });
    const inHand = () => world.tables.inventory_lines.filter((l) => l.equipped && (l.item_data as { slot?: string }).slot === 'hand').map((l) => l.name);
    await user.click(tile(await openThing(user, 'Heron bow'), 'In hand'));
    await closed();
    await waitFor(() => expect(inHand()).toEqual(['Heron bow']));
    await user.click(tile(await openThing(user, 'Eel knife'), 'In hand'));
    await closed();
    await waitFor(() => expect(inHand()).toEqual(['Eel knife']));
  });

  // Purpose: the place it is in now does nothing but close or stay; nothing moves and nothing is logged.
  it('moves nothing when the place it is in is tapped', async () => {
    const user = await openPage();
    const before = world.tables.events.length;
    await user.click(tile(await openThing(user, 'Dry rations'), 'Backpack'));
    expect(lineOf('rations').container_line_id).toBe('line-pack-backpack');
    expect(world.tables.events).toHaveLength(before);
  });

  // Purpose (hard rule 10; 100-P6): a full bag looks unavailable and stays a button; its tap says why, moves nothing and
  // leaves the pop-up open.
  it('says why a full bag takes nothing', async () => {
    const user = await openPage({ flag: 'full' });
    const dialog = await openThing(user, 'Dry rations');
    expect(texts(dialog, '.place-tile[aria-disabled="true"]')).toEqual(['Belt pouch']);
    expect(dialog.querySelectorAll('[disabled]')).toHaveLength(0);
    await user.click(tile(dialog, 'Belt pouch'));
    expect(await screen.findByText('The Belt pouch is full.')).toBeTruthy();
    expect(screen.getByText('Make room in it first.')).toBeTruthy();
    expect(document.body.contains(dialog)).toBe(true);
    expect(lineOf('rations').container_line_id).toBe('line-pack-backpack');
  });

  // Purpose: a move that did not save says so, and the thing stays.
  it('keeps the thing where it is when the move did not save', async () => {
    const user = await openPage();
    const dialog = await openThing(user, 'Dry rations');
    world.failTable('inventory_lines', 'Failed to fetch');
    await user.click(tile(dialog, 'Sack'));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(lineOf('rations').container_line_id).toBe('line-pack-backpack');
  });
});

describe('a stack’s − and + (100-P8)', () => {
  // Purpose: + and − change the count in place, with what one weighs; the pop-up stays open.
  it('changes the count and stays open', async () => {
    const user = await openPage();
    const dialog = await openThing(user, 'Dry rations');
    expect(left(dialog)).toBe('left, weight 5 each');
    await user.click(within(dialog).getByRole('button', { name: 'More Dry rations' }));
    await waitFor(() => expect(lineOf('rations').qty).toBe(4));
    await waitFor(() => expect(dialog.querySelector('output')?.textContent).toBe('4'));
    await user.click(within(dialog).getByRole('button', { name: 'Less Dry rations' }));
    await waitFor(() => expect(lineOf('rations').qty).toBe(3));
    expect(document.body.contains(dialog)).toBe(true);
  });

  // Purpose: at one, − says what to do instead, and the count stays one.
  it('stops at one, and says why', async () => {
    const user = await openPage({ flag: 'full', change: () => (lineOf('weights').qty = 1) });
    const dialog = await openThing(user, 'Lead weights');
    await user.click(within(dialog).getByRole('button', { name: 'Less Lead weights' }));
    expect(await screen.findByText('One is the fewest.')).toBeTruthy();
    expect(lineOf('weights').qty).toBe(1);
  });

  // Purpose: a single thing that is no stack has no − and +, and a thing with no weight says none.
  it('is on a stack alone', async () => {
    const user = await openPage({ flag: 'long' });
    expect((await openThing(user, 'Eel knife')).querySelector('.stepper')).toBeNull();
    await user.keyboard('{Escape}');
    await closed();
    expect(left(await openThing(user, 'Rushlights'))).not.toMatch(/weight|NaN|0 each/);
  });
});

describe('a thing’s own act (100-P8, P26)', () => {
  // Purpose: a wand uses a charge from the line under its name, by a button with the wand's own icon (100-P26), and the
  // pop-up closes.
  it('uses a charge of a wand', async () => {
    const user = await openPage();
    const dialog = await openThing(user, 'Wand of reeds');
    expect(left(dialog)).toMatch(/3 charges left$/);
    const use = within(dialog).getByRole('button', { name: /^Use a charge/ });
    expect(use.querySelector('path')!.getAttribute('d')).toBe(ICON_SET['crystal-wand'].d);
    await user.click(use);
    await closed();
    expect(lineOf('wand').charges_left).toBe(2);
  });

  // Purpose: a thing with charges that is no wand keeps the pointing hand on Use a charge (ic-3), not the wand's icon.
  it('keeps the hand on a charge of a thing that is no wand', async () => {
    const user = await openPage({ change: () => (lineOf('wand').category = 'gear') });
    const use = within(await openThing(user, 'Wand of reeds')).getByRole('button', { name: /^Use a charge/ });
    expect(use.querySelector('path')!.getAttribute('d')).toBe(ICON_SET.pointing.d);
  });

  // Purpose (pt-29): the other kind in a quiver has "Use these", and the bow then fires it; the kind in use has none.
  it('has the bow use the other arrows', async () => {
    const user = await openPage({ flag: 'marks' });
    const bone = await openThing(user, 'Bone arrows');
    await user.click(within(bone).getByRole('button', { name: 'Use these Bone arrows' }));
    await waitFor(() => expect([...document.querySelectorAll('.pack-page .thing-row')].filter((r) => /in use/i.test(r.textContent)).map((r) => words(r.querySelector('.thing-row__name')))).toEqual(['Bone arrows ×4']));
  });
});

describe('a bag (100-P27)', () => {
  // Purpose: a bag says what it holds and what it weighs empty, has Loose among its places and no other bag, and no list.
  it('says what it holds and its own weight, and may go loose', async () => {
    const user = await openPage();
    const dialog = await openBag(user, 'Backpack');
    expect(left(dialog)).toBe('holds 58 of 380');
    expect(dialog.textContent).toMatch(/Weight 20, empty/);
    expect(places(dialog)).toEqual(['In hand', 'Loose']);
    expect(dialog.querySelectorAll('.thing-row')).toHaveLength(0);
  });

  // Purpose: past its most, the fill is marked.
  it('marks a bag past its most', async () => {
    const user = await openPage({ flag: 'long' });
    const dialog = await openBag(user, 'Backpack');
    expect(texts(dialog, '.item-popup__holds--over')).toEqual(['holds 430 of 380']);
  });

  // Purpose: Empty puts every thing loose with one tap, and one Undo puts them all back.
  it('empties a bag, with Undo', async () => {
    const user = await openPage();
    const inside = () => world.tables.inventory_lines.filter((l) => l.container_line_id === 'line-pack-backpack').length;
    expect(inside()).toBe(4);
    await user.click(within(await openBag(user, 'Backpack')).getByRole('button', { name: 'Empty Backpack' }));
    await closed();
    await waitFor(() => expect(inside()).toBe(0));
    await undo(user);
    await waitFor(() => expect(inside()).toBe(4));
  });

  // Purpose (hard rule 10): Empty on an empty bag stays a button that says why.
  it('says that nothing is in an empty bag', async () => {
    const user = await openPage();
    const dialog = await openBag(user, 'Sack');
    await user.click(within(dialog).getByRole('button', { name: 'Empty Sack' }));
    expect(await screen.findByText('Nothing is in it.')).toBeTruthy();
    expect(document.body.contains(dialog)).toBe(true);
  });
});

describe('how the campaign counts the load', () => {
  // Purpose: slots say slots; a campaign that tracks no load says no weight in any pop-up.
  it('says slots, or nothing', async () => {
    const user = await openPage({ flag: 'slots' });
    expect(left(await openThing(user, 'Dry rations'))).toMatch(/^left, slots? /);
    cleanup();
    world = createFakeDb();
    gm = world.addPerson('priya@lantern.example', 'Priya');
    sam = world.addPerson('sam@lantern.example', 'Sam');
    forgetCampaignSetting();
    const again = await openPage({ flag: 'none' });
    expect(left(await openThing(again, 'Dry rations'))).toBe('left');
    await again.keyboard('{Escape}');
    await closed();
    expect((await openBag(again, 'Backpack')).textContent).not.toMatch(/weight|slots/i);
  });
});

describe('Give and Drop (PKT5)', () => {
  const wren = (character: string) => {
    const own = world.tables.actors.find((a) => a.id === character)!;
    world.tables.actors.push({ ...own, id: 'actor-wren', name: 'Wren', status: 'active' });
  };

  // Purpose: the Give sheet takes the pop-up's place, and closing it goes back to the page.
  it('gives from the one Give sheet, in the pop-up’s place', async () => {
    const user = await openPage({ change: wren });
    await user.click(within(await openThing(user, 'Eel knife')).getByRole('button', { name: 'Give Eel knife' }));
    const give = await screen.findByRole('dialog', { name: 'Give the Eel knife' });
    expect(within(give).getByText('Wren')).toBeTruthy();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    await user.keyboard('{Escape}');
    await closed();
    expect(lineOf('knife').actor_id).not.toBe('actor-wren');
  });

  // Purpose: one thing drops at once with Undo; a stack asks how many first.
  it('drops one thing at once, and asks how many of a stack', async () => {
    const user = await openPage();
    await user.click(within(await openThing(user, 'Waterskin')).getByRole('button', { name: 'Drop Waterskin' }));
    await closed();
    await undo(user);
    await waitFor(() => expect(lineOf('waterskin')).toBeTruthy());
    await user.click(within(await openThing(user, 'Dry rations')).getByRole('button', { name: 'Drop Dry rations' }));
    await waitFor(() => expect(document.querySelector('.place-tiles')).toBeNull());
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(lineOf('rations').qty).toBe(3);
  });
});

describe('the GM’s rows', () => {
  const beforePlaces = (dialog: HTMLElement, row: Element) => Boolean(row.compareDocumentPosition(dialog.querySelector('.place-tiles')!) & Node.DOCUMENT_POSITION_FOLLOWING);

  // Purpose: the GM who opens a character's page has what players see between the words and the places; it opens its form.
  it('keeps what players see over the places', async () => {
    const user = await openPage({ as: 'gm', flag: 'marks' });
    const stick = await openThing(user, 'Pale stick');
    const edit = within(stick).getByRole('button', { name: /^Edit what players see/ });
    expect(beforePlaces(stick, edit)).toBe(true);
    await user.click(edit);
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(2));
  });

  // Purpose: on the GM's own way in ("Whose pack", which #1874 opens on this page) the GM recharges, and saves a thing as
  // the campaign's own, from rows between the words and the places. The page is mounted here as that way in mounts it.
  it('keeps Recharge and Add to campaign homebrew over the places', async () => {
    const character = await addP1Character(world, { gm, sam, fenPack, head: 'four' });
    addPackPage(world, character, '1');
    world.signInAs(gm);
    const { id, name } = world.tables.campaigns.find((c) => c.name === P1_CAMPAIGN)! as { id: string; name: string };
    const user = userEvent.setup();
    render(
      <ToastHost>
        <PackPage
          db={world.db}
          user={{ id: gm, roles: { [id]: 'gm' } }}
          campaign={{ id, name, role: 'gm', line: null }}
          carrierId={character}
          stored={undefined}
          light={{ light: null, now: 0, options: [], lines: [] } as unknown as CharacterLightView}
          finds={[]}
          toNew={false}
          onToNew={() => undefined}
          onPlayer={() => undefined}
          stashOpen={false}
          onStash={() => undefined}
        />
      </ToastHost>,
    );
    await waitFor(() => expect(document.querySelectorAll('.pack-page .thing-row__open').length).toBeGreaterThan(5));
    const wand = await openThing(user, 'Wand of reeds');
    const recharge = within(wand).getByRole('button', { name: /^Recharge/ });
    expect(beforePlaces(wand, recharge)).toBe(true);
    await user.click(recharge);
    expect(await screen.findByRole('dialog', { name: 'Recharge Wand of reeds' })).toBeTruthy();
    await user.keyboard('{Escape}');
    await user.keyboard('{Escape}');
    await closed();
    const waterskin = await openThing(user, 'Waterskin');
    expect(beforePlaces(waterskin, within(waterskin).getByRole('button', { name: /^Add to campaign homebrew/ }))).toBe(true);
  });

  // Purpose (hard rule 5): a player's pop-up has none of the GM's rows, and a wand not yet known says no type and no count.
  it('shows a player none of them', async () => {
    const user = await openPage({ flag: 'marks' });
    const wand = await openThing(user, 'Wand of reeds');
    expect(wand.textContent).not.toMatch(/Recharge|homebrew|Hidden from players|What players see/);
    await user.keyboard('{Escape}');
    await closed();
    expect((await openThing(user, 'Pale stick')).textContent).not.toMatch(/wand|charge/i);
  });
});
