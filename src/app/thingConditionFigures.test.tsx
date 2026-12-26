// @vitest-environment jsdom
// A condition on a thing changes the thing's figures on each screen that shows one (PKT6 of docs/specs/pack-tab.md, "Readers
// of a condition"; #1878): both Player tabs, the pop-ups there, the full sheet, and the GM's view of the player's tab. Each
// thing is marked with the app's own command. The arithmetic is modules/characters/thingConditionFigures.test.ts's; the look
// is tests/layout/thingConditionFigures.spec.ts's. Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand } from '../core/commands.ts';
import { markCondition } from '../modules/inventory/markCondition.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
import { addThingConditions, type ThingConditionId } from '../testing/layoutPlayerLeft.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm = '';
let sam = '';
let character = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(async () => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  character = await addP1Character(world, { gm, sam, fenPack, head: 'spells' });
  addThingConditions(world);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

/** Sam marks one of the character's things, as the pop-up's Alter condition will (#1877). */
async function mark(lineId: string, id: ThingConditionId) {
  world.signInAs(sam);
  const campaignId = String(world.tables.campaigns.find((c) => c.name === P1_CAMPAIGN)!.id);
  const carrier = { campaignId, actorId: character, locationId: null, ownerUserId: sam, archived: false };
  const done = await runCommand(createAppRegistry(), world.db, { id: sam, roles: { [campaignId]: 'player' } }, markCondition, { line: { id: lineId, carrier }, qty: 1, condition: { id } });
  expect(done.ok).toBe(true);
}
async function markAll() {
  for (const id of ['bent', 'waterlogged'] as const) await mark('line-p1-spear', id);
  await mark('line-p1-knife', 'bent');
  await mark('line-p1-coat', 'torn');
}

/** The character's Player tab, the new one or today's, for its player or in the GM's view. */
async function open(tab: 'new' | 'today', as: 'player' | 'gm' = 'player') {
  cleanup();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', tab === 'new' ? '/?new=player' : '/');
  world.signInAs(as === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  }
  await screen.findByRole('region', { name: 'Vitals' });
  await waitFor(() => expect(document.querySelector('.weapon-tile__rolls, .weapon-in-hand__rolls')).not.toBeNull());
  return user;
}

const words = (selector: string) => document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();
const knife = () => [...document.querySelectorAll('.hand-row')].find((r) => r.textContent?.includes('Eel knife'))?.querySelector('.hand-row__line')?.textContent;
const armour = () => screen.getByRole('button', { name: /^Armour class/ });
const number = (el: HTMLElement) => Number(/\d+/.exec(el.getAttribute('aria-label') ?? el.textContent ?? '')?.[0]);
const spearRolls = () => words('.weapon-tile__rolls');

describe('a condition changes the figures, wherever they show (#1878)', () => {
  // Purpose: on the new Player tab the weapon in hand, the pinned weapon's row and armour class count their conditions, and
  // the weapon's pop-up and armour class's name each one; the GM's view of the tab shows the same.
  it.each(['player', 'gm'] as const)('on the new Player tab, for the %s', async (as) => {
    await open('new', as);
    const [spearWas, knifeWas, armourWas] = [spearRolls(), knife(), number(armour())];
    expect(spearWas).toBe('d20 +3 to hit d6 damage');
    expect(knifeWas).toBe('d20 +3 to hit, d4 damage');
    await markAll();
    const user = await open('new', as);
    await waitFor(() => expect(spearRolls()).toBe('d20 +2 to hit d6 −1 damage, halved, at least 1'));
    expect(knife()).toBe('d20 +2 to hit, d4 −1 damage');
    expect(number(armour())).toBe(armourWas - 1);

    await user.click(document.querySelector<HTMLElement>('.weapon-tile')!);
    const popup = await screen.findByRole('dialog', { name: 'Reed spear' });
    const [hit, damage] = [...popup.querySelectorAll('.item-popup__roll')].map((r) => r.textContent);
    expect(hit).toContain('Bent−1');
    expect(damage).toMatch(/Bent−1.*Waterloggedhalved, at least 1.*Round the half up\./);
    await user.keyboard('{Escape}');
    await user.click(armour());
    expect(await screen.findByText('Waxed coat, Torn: −1')).toBeTruthy();
  });

  // Purpose: today's Player tab, which stays until the new one is on, and the full sheet count them too.
  it('on today’s Player tab and the full sheet', async () => {
    await open('today');
    const armourWas = number(armour());
    await markAll();
    const user = await open('today');
    await waitFor(() => expect(words('.weapon-in-hand__rolls')).toBe('d20 +2 to hitd6 −1 damage, halved, at least 1'));
    expect(number(armour())).toBe(armourWas - 1);
    await openFullSheetFromMenu(user);
    const tile = await waitFor(() => {
      const found = [...document.querySelectorAll<HTMLElement>('.sheet__vitals .stat-tile')].find((t) => /Armour/.test(t.textContent ?? ''));
      expect(found?.querySelector('.stat-tile__value')?.textContent).toBe(String(armourWas - 1));
      return found!;
    });
    await user.click(tile.matches('button') ? tile : within(tile).getAllByRole('button')[0]!);
    expect(await screen.findByText('Waxed coat, Torn: −1')).toBeTruthy();
  });

  // Purpose: a condition with no effects, and one whose pack no longer has it, change no figure.
  it('changes nothing with no effects, or with the condition gone from the pack', async () => {
    await open('new');
    const was = [spearRolls(), knife(), number(armour())];
    await mark('line-p1-spear', 'scuffed');
    await mark('line-p1-knife', 'bent');
    world.tables.library_entries = world.tables.library_entries.filter((e) => e.pack_entry_id !== 'bent');
    await open('new');
    expect([spearRolls(), knife(), number(armour())]).toEqual(was);
  });
});
