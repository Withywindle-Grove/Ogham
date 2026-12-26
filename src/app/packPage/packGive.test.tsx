// @vitest-environment jsdom
// Give from a character's own things (#1879; docs/specs/pack-tab.md, PKT7; pkb-27), on each of the app's pages that opens
// the one Give sheet from them: the new Pack tab, today's Pack tab and the new Player page. In plain words:
//   1. The one who gives is not in the list, and neither is a dead character.
//   2. A stack starts at all of it, in the title, with no "How many" question first.
//   3. A Down character's own player gives.
// The sheet by itself is GiveSheet.test.tsx's. Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addPackPage } from '../../testing/layoutPackPage.ts';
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
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

const SCREENS = [
  { name: 'the new Pack tab', url: '/?new=pack', tab: 'Pack' },
  { name: 'today’s Pack tab', url: '/', tab: 'Pack' },
  { name: 'the new Player page', url: '/?new=player', tab: null },
] as const;

/** A pinned thing's row on the Player page. */
const playerRow = (thing: string) => [...document.querySelectorAll<HTMLElement>('.player-page .hand-row')].find((r) => r.querySelector('.hand-row__name')?.textContent?.startsWith(thing))!;

/** Sam's character with 100-P1's things, a living friend and a dead one; a thing's Give sheet, opened from `screen_`. */
async function giveSheetOn(screen_: (typeof SCREENS)[number], thing: string, { down = false } = {}) {
  window.history.replaceState(null, '', screen_.url);
  const character = await addP1Character(world, { gm, sam, fenPack, head: 'four' });
  addPackPage(world, character, '1');
  const own = world.tables.actors.find((a) => a.id === character)!;
  if (down) own.hp_current = 0;
  world.tables.actors.push({ ...own, id: 'actor-wren', name: 'Wren', status: 'active', hp_current: 6 }, { ...own, id: 'actor-osk', name: 'Osk', status: 'dead' });
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (screen_.tab) await openTab(user, screen_.tab);
  if (screen_.tab) await user.click(await screen.findByRole('button', { name: new RegExp(`^${thing}`) }));
  else await user.click(await waitFor(() => within(playerRow(thing)).getAllByRole('button')[0]!));
  // "Give to" on the Pack's pop-up, "Give Eel knife" on the Player page's.
  await user.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: /^Give / }));
  return { user, character, sheet: await screen.findByRole('dialog', { name: /^Give / }) };
}

describe.each(SCREENS)('Give from $name (#1879)', (on) => {
  // Purpose (PKT7, #1870): a thing is offered neither to the one who has it nor to a dead character.
  it('offers it to neither the giver nor the dead', async () => {
    const { sheet } = await giveSheetOn(on, 'Eel knife');
    expect(within(sheet).getByRole('radio', { name: 'Wren' })).toBeTruthy();
    expect(within(sheet).queryByRole('radio', { name: P1_CHARACTER })).toBeNull();
    expect(within(sheet).queryByRole('radio', { name: 'Osk' })).toBeNull();
  });

  // Purpose (PKT7, pk-5): a stack's count is in the sheet that opens, all of it at first; no question stands before it.
  it('starts a stack at all of it, with no question first', async () => {
    const { sheet } = await giveSheetOn(on, 'Moss draught');
    expect(within(sheet).getByRole('radio', { name: 'Wren' })).toBeTruthy();
    expect(within(sheet).getByLabelText<HTMLInputElement>('How many').value).toBe('2');
    expect(screen.getAllByRole('dialog', { name: /^Give / })).toHaveLength(1);
  });

  // Purpose (pkb-27): at 0 hit points a character's own player still gives from the pack.
  it('lets a Down character’s own player give', async () => {
    const { user, sheet } = await giveSheetOn(on, 'Eel knife', { down: true });
    await user.click(within(sheet).getByRole('radio', { name: 'Wren' }));
    await user.click(within(sheet).getByRole('button', { name: 'Give' }));
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.id === 'line-pack-knife')!.actor_id).toBe('actor-wren'));
  });
});
