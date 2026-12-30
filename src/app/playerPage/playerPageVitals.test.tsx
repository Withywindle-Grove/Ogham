// @vitest-environment jsdom
// The new Player tab's vitals, scores and saves (#1834; docs/specs/player-tab.md, PLT2; page 99, 99-P1), as a player uses
// them on the app's own screen. Their look at each width is tests/layout/playerPage.spec.ts's. Invented names only.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import type { CarriedLoad, EncumbranceRules } from '../../modules/inventory/encumbrance.ts';
import { unladenSpeed } from '../../modules/inventory/encumbrance.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_SAVE_RULE, type P1Head } from '../../testing/layoutP1Character.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';
import { LoadTile } from '../LoadSummary.tsx';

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
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = !/max-height/.test(query) && (min !== null || max !== null) && (!min || 1180 >= Number(min[1])) && (!max || 1180 <= Number(max[1]));
    return { matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined };
  }) as unknown as typeof window.matchMedia;
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  delete (window as { matchMedia?: unknown }).matchMedia;
});

/** A section of the extras pack on characters or on adventuring. */
function addRule(id: string, title: string, text: string, extra: Record<string, unknown> = {}) {
  world.tables.library_entries.push({ id: `entry-rule-${id}`, pack_id: 'pack-p1-lantern', kind: 'gmReferencePanel', pack_entry_id: id, name: title, data: { id, title, rulesFor: 'character', chapter: 'Making a character', entries: [{ text, source: 'p. 9' }], ...extra } });
}

async function open(head?: P1Head, before: () => void = () => undefined) {
  await addP1Character(world, { gm, sam, fenPack, ...(head ? { head } : {}) });
  before();
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  await screen.findByRole('region', { name: 'Scores' });
  return user;
}
const region = (name: string) => screen.getByRole('region', { name });

describe('Movement and the light (#1834)', () => {
  // Purpose: Movement is one figure, the speed that counts now, and its pop-up says how, with the speed in a fight.
  it('shows one speed, and both in the pop-up', async () => {
    const user = await open();
    const tile = within(region('Movement')).getByRole('button', { name: /^Movement 120 paces: how it's worked out$/ });
    expect(tile.textContent).toBe('Movement120paces');
    await user.click(tile);
    const sheet = await screen.findByRole('dialog', { name: 'Movement' });
    expect(sheet.textContent).toContain('Speed 120');
    expect(sheet.textContent).toMatch(/In a fight: 40 paces\./);
  });

  // Purpose: a load past the first level slows the one figure, and a quiet line says which and from what.
  it('counts the load, and says so', async () => {
    await open('heavy', () => {
      world.tables.inventory_lines.find((l) => l.id === 'line-p1-reeds')!.qty = 300;
    });
    const tile = within(region('Movement')).getByRole('button', { name: /^Movement 80 paces\. Laden: down from 120: how/ });
    expect(tile.querySelector('.page-tile__line')?.textContent).toBe('Laden: down from 120');
  });

  // Purpose: over the most, the words stand for the speed, with no unit and nothing about what slows it.
  it('says the pack’s words over the most', async () => {
    await open('heavy');
    const tile = within(region('Movement')).getByRole('button');
    expect(tile.textContent).not.toMatch(/paces|down from/);
    expect(tile.querySelector('.page-tile__figure--words')).not.toBeNull();
  });

  // Purpose: one tap puts the lit light out with no question, and the toast's Undo lights it again.
  it('puts the light out with one tap, with Undo', async () => {
    const user = await open();
    await user.click(await screen.findByRole('button', { name: 'Put out Storm lantern' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await screen.findByRole('button', { name: 'Light Storm lantern' });
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await screen.findByRole('button', { name: 'Put out Storm lantern' });
  });

  // Purpose: with no light lit, the tap asks which, by the Scene's own sheet.
  it('asks "Light which?" when none is lit', async () => {
    const user = await open('unlit');
    await user.click(await screen.findByRole('button', { name: 'Light Storm lantern' }));
    expect(await screen.findByRole('dialog', { name: 'Light which?' })).toBeTruthy();
  });

  // Purpose: a character who carries no light still has the Light tile (99-P3), and its tap says why nothing lights.
  it('keeps the Light tile with no light in the pack, and says so', async () => {
    const user = await open(undefined, () => {
      world.tables.inventory_lines = world.tables.inventory_lines.filter((l) => !(l.item_data as { lightTypeId?: string } | null)?.lightTypeId);
      world.tables.character_lights = [];
    });
    await user.click(await screen.findByRole('button', { name: 'Light' }));
    expect((await screen.findByRole('dialog', { name: 'Nothing to light' })).textContent).toContain('No light in your pack.');
  });

  // Purpose: Refill stays in reach: the light's name opens its own pop-up, which holds it (the Pack's has no Refill).
  it('keeps Refill in the pop-up of the light’s name', async () => {
    const user = await open();
    await user.click(await screen.findByRole('button', { name: 'Storm lantern' }));
    expect(within(await screen.findByRole('dialog')).getByRole('button', { name: /^Refill \(\d+ left\)$/ })).toBeTruthy();
  });
});

describe('the load at the foot (#1834)', () => {
  // Purpose: the tile says the level and where the next begins, and its tap opens the Pack, no pop-up.
  it('opens the Pack', async () => {
    const user = await open();
    const tile = screen.getByRole('button', { name: /^(Load|Encumbrance|Burden).*Open the Pack$/ });
    expect(tile.textContent).toMatch(/\d of [\d,]+/);
    await user.click(tile);
    await waitFor(() => expect(document.querySelector('.player-page')!.closest('[hidden]')).not.toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  const tier = { label: '', max: 10, effect: '', movement: '40' };
  const rules = { coin: null, slot: { tiers: [tier], capacity: 10 }, armour: null } as unknown as EncumbranceRules;
  const load = (over: Record<string, unknown>) => ({ load: 4, capacity: 10, over: false, overMax: '', tier, ...over }) as unknown as Exclude<CarriedLoad, { mode: 'none' }>;

  // Purpose: every way of counting a load has its words: slots, slot bands, armour and treasure, and over the most.
  it.each([
    ['slots', load({ mode: 'slot' }), 'Load: 4 of 10 slots. Open the Pack'],
    ['bands', load({ mode: 'slot', setsSpeed: 'stowed', bands: [{ id: 'equipped', name: 'Equipped', load: 2, capacity: 10, tiers: [tier] }, { id: 'stowed', name: 'Stowed', load: 9, capacity: 16, tiers: [tier] }] }), 'Load: Speed 40, Equipped 2 of 10, Stowed 9 of 16. Open the Pack'],
    ['armour', load({ mode: 'armour', movement: '60', carriesTreasure: true, load: 999, capacity: 1600 }), 'Load: Carrying treasure, Treasure 999 of 1,600. Open the Pack'],
    ['over', load({ mode: 'slot', load: 12, over: true, overMax: 'Rooted to the spot' }), 'Load: Rooted to the spot, 12 of 10 slots. Open the Pack'],
  ])('says %s', (_name, carried, said) => {
    render(<LoadTile load={carried} rules={rules} onOpen={() => undefined} />);
    expect(screen.getByRole('button').getAttribute('aria-label')).toBe(said);
  });

  // Purpose: the speed with nothing carried is the first level's; a load counted another way gives none.
  it('reads the speed with no load', () => {
    expect(unladenSpeed(load({ mode: 'slot' }), rules)).toBe(40);
    expect(unladenSpeed(load({ mode: 'slot', bands: [] }), rules)).toBeNull();
    expect(unladenSpeed(load({ mode: 'armour' }), rules)).toBeNull();
  });
});

describe('the book at Scores and at Saves (#1834)', () => {
  // Purpose: with no rule there is no book; how to roll stands beside the heading all the same.
  it('has no book without a rule', async () => {
    await open();
    expect(region('Scores').textContent).toContain('d20, your score or lower');
    expect(region('Saves').textContent).toContain('d20, the number or higher');
    expect(screen.queryByRole('button', { name: /^(Scores|Saves) rule$/ })).toBeNull();
  });

  // Purpose: with only the rules set's words on saves, Saves' book opens them whole, and Scores has none.
  it('opens the rules set’s words on saves', async () => {
    const user = await open('savenotes');
    expect(screen.queryByRole('button', { name: 'Scores rule' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Saves rule' }));
    expect((await screen.findByRole('dialog', { name: 'Saves' })).textContent).toContain(P1_SAVE_RULE);
  });

  // Purpose: a section of the pack on each is opened whole, with its source; it comes before the rules set's short words.
  it('opens the pack’s own sections', async () => {
    const user = await open('savenotes', () => {
      addRule('scores', 'Ability scores', 'Six figures say what a body can do.');
      addRule('saves', 'Saving throws', 'A save is a last chance, thrown by whoever is in danger.');
    });
    await user.click(await screen.findByRole('button', { name: 'Scores rule' }));
    const scores = await screen.findByRole('dialog', { name: 'Ability scores' });
    expect(scores.textContent).toContain('Six figures say what a body can do.');
    expect(scores.textContent).toContain('p. 9');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Saves rule' }));
    const saves = await screen.findByRole('dialog', { name: 'Saving throws' });
    expect(saves.textContent).toContain('a last chance');
    expect(saves.textContent).not.toContain(P1_SAVE_RULE);
  });

  // Purpose: a section the pack keeps for the GM gives a player no book (hard rule 5), nor does one that only has the word in its title.
  it('gives no book for the GM’s section or another subject', async () => {
    await open(undefined, () => {
      addRule('scores', 'Ability scores', 'Kept for the GM.', { gmOnly: true });
      addRule('high', 'When a score is very high', 'Another subject.');
    });
    expect(screen.queryByRole('button', { name: 'Scores rule' })).toBeNull();
  });
});
