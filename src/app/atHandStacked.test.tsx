// @vitest-environment jsdom
// The Pack tab's At hand buttons, and the icon of each act's word (plan dec-13 C6; ic-3; icons page 20, frame IC1; page
// 47, frame 47-2). The Player tab's rows and their buttons are playerPage/playerPageLeft.test.tsx's. Invented rules and
// names only (hard rule 2). Purposes:
//   The Pack tab's own At hand group keeps its small word buttons ("Use a charge"): its stacked buttons wait for a frame.
//   Each word maps to its ruled icon (Fire, Drink, Eat and Stance too, p47-2), and a word without one to the generic mark.
import { cleanup, render, screen, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { ACTION_ICONS, actionIcon } from './ItemAction.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const MARSH_BOW = {
  slot: 'hand',
  hands: 2,
  weapon: {
    damage: '1d6',
    modes: {
      button: 'quiver',
      list: [
        { id: 'reed', name: 'Reed arrows', draws: { itemId: 'reed-arrows' } },
        { id: 'bone', name: 'Bone arrows', draws: { itemId: 'bone-arrows' } },
      ],
    },
  },
};

/** Wren carrying the given lines (pinned unless they say otherwise), signed in as Wren's player. */
function marshWorld(lines: { name: string; extra?: Record<string, unknown> }[]) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  world.addMember(campaign, sam, 'player', wren);
  for (const [i, l] of lines.entries()) {
    world.tables.inventory_lines.push({
      id: `line-${l.name.toLowerCase().replace(/\W+/g, '-')}`, campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: null, name: l.name,
      category: 'weapon', weight_coin: 10, slots: null, stack: 1, qty: 1, container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '',
      item_data: {}, source_pack_id: null, source_entry_id: null, charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null,
      pinned: true, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1, created_at: `2026-11-18T10:00:0${i}Z`, ...l.extra,
    });
  }
  world.signInAs(sam);
}

const MARSH = [
  { name: 'Marsh bow', extra: { item_data: MARSH_BOW } },
  { name: 'Reed arrows', extra: { category: 'ammunition', pinned: false, qty: 18, stack: 20, weight_coin: 1, source_entry_id: 'reed-arrows' } },
  { name: 'Heron wand', extra: { category: 'wand', item_data: { charges: { initial: '2d4' } }, charges_left: 5 } },
  { name: 'Moss draught', extra: { category: 'draught', qty: 2, stack: 5 } },
  { name: 'Reed spear', extra: { equipped: true, item_data: { slot: 'hand', weapon: { damage: '1d6' } } } },
];

const atHand = () => within(screen.getByRole('region', { name: 'At hand' }));

describe('At hand on the Pack tab', () => {
  it('the Pack tab’s At hand group keeps its small word buttons', async () => {
    marshWorld(MARSH);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Pack');
    await screen.findByRole('heading', { name: 'Wren’s pack' });
    const use = await atHand().findByRole('button', { name: 'Use a charge of Heron wand' });
    expect(use.classList.contains('stacked-button')).toBe(false);
    expect(use.textContent).toBe('Use a charge of Heron wand');
    expect(atHand().getByRole('button', { name: 'Wield Marsh bow' }).classList.contains('stacked-button')).toBe(false);
  });
});

describe('the buttons’ icons (ic-3)', () => {
  it('maps each ruled word to its icon, and a word with none to the generic mark', () => {
    expect(ACTION_ICONS).toMatchObject({ Wield: 'sword-hilt', Grip: 'fist', Quiver: 'quiver', Pouch: 'swap-bag', Use: 'pointing', Light: 'torch', 'Put out': 'smoking-finger', Refill: 'jug' });
    // Frame 47-2's picks (p47-2, Francis 2026-11-28: "Fire 1, Drink 3, Eat 1, Stance 1").
    expect(['Fire', 'Drink', 'Eat', 'Stance'].map(actionIcon)).toEqual(['striking-arrows', 'round-bottom-flask', 'bread', 'pikeman']);
    expect(actionIcon('Sing')).toBeNull();
  });
});
