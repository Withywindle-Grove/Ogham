// @vitest-environment jsdom
// An item's details read as words, never as ids (fxl-5; fixes loop FX3, #657; page 67, frames 67-7 B and C, approved
// 2026-12-05): no "Part" and no "Replaces" row, "Slot" in the app's word with a capital, "Category" in the setting's word
// (its `singular`, else its `name`, else the stored word tidied). In the Rules browser, in a campaign (the highest rules
// set in the stack that names the category) and in the Rules library (the browsed pack's own rules sets, SB-5); and on
// the item's sheet in a player's Pack. Invented packs and items only.
import { cleanup, render, screen, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import type { CampaignPack } from '../modules/library/campaignPacks.ts';
import type { EntryKind } from '../modules/library/packFile.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { RulesBrowser } from './RulesBrowser.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The rows of the open details (the sheet's kv rows, the browser's lines), label → value, in order. */
const rowsOf = (root: HTMLElement, selector = 'dl.rules-browser__lines--kv dt'): [string, string][] =>
  [...root.querySelectorAll(selector)].map((dt) => [dt.textContent ?? '', dt.nextElementSibling?.textContent ?? '']);
const browserRows = (root: HTMLElement) => rowsOf(root, '.rules-browser dl dt');

describe('the Rules browser', () => {
  const link = { campaignId: 'camp', version: '1', optionChoices: {}, campaignHomebrew: false, overrides: {} };
  const fen: CampaignPack = { ...link, id: 'link-fen', packId: 'fen', name: 'Fen Rules', shortName: 'Fen Rules', kind: 'setting', priority: 1 };
  const zine: CampaignPack = { ...link, id: 'link-zine', packId: 'zine', name: 'The Reed Zine', shortName: 'Reed Zine', kind: 'homebrew', priority: 2 };
  const entry = (packId: string, kind: EntryKind, packEntryId: string, name: string, data: Record<string, unknown> = {}) => ({ packId, kind, packEntryId, name, data: { id: packEntryId, name, ...data } });
  // Fen names its weapons and its wondrous items; the zine, above it, gives weapons a word of its own and says nothing
  // of wondrous items.
  const fenRules = entry('fen', 'rulesSet', 'fen-rules', 'Fen rules', {
    itemCategories: [
      { id: 'weapon', name: 'Weapons', singular: 'Weapon' },
      { id: 'magic-misc', name: 'Wondrous items', singular: 'Wondrous item' },
    ],
  });
  const zineRules = entry('zine', 'rulesSet', 'zine-rules', 'Zine rules', { itemCategories: [{ id: 'weapon', name: 'Blades', singular: 'Blade' }] });
  const cutter = entry('fen', 'item', 'reed-cutter', 'Reed cutter', { category: 'weapon', slot: 'hand', weightCoin: 30, part: 'rz-arms-and-armour', replaces: ['rz-reed-hook', 'reed-hook-2'] });
  const bell = entry('zine', 'item', 'glass-bell', 'Glass bell', { category: 'magic-misc', slot: 'worn', weightCoin: 0 });

  async function open(name: string) {
    // In a campaign the entry's button also says which pack it is from.
    await userEvent.setup().click(screen.getByRole('button', { name: new RegExp(`^${name}`) }));
    return document.body;
  }

  // Purpose: in the library (one pack, no campaign) the item's rows have no Part and no Replaces, Slot reads "Hand" and
  // Category the pack's own word, "Weapon".
  it('in the Rules library: no ids, "Slot Hand", "Category Weapon" from the browsed pack', async () => {
    render(<RulesBrowser gm entries={[fenRules, cutter]} />);
    const rows = browserRows(await open('Reed cutter'));
    expect(rows).toEqual([
      ['Category', 'Weapon'],
      ['Slot', 'Hand'],
      ['Weight (coins)', '30'],
    ]);
    expect(document.body.textContent).not.toMatch(/rz-arms-and-armour|rz-reed-hook|Replaces/);
  });

  // Purpose: SB-5. A supplement's item browsed alone, whose setting defines the category, reads the stored word tidied
  // ("Magic misc"), and "Worn" for its slot.
  it("in the Rules library, a supplement's item reads its stored word tidied", async () => {
    render(<RulesBrowser gm entries={[zineRules, bell]} />);
    expect(browserRows(await open('Glass bell'))).toEqual([
      ['Category', 'Magic misc'],
      ['Slot', 'Worn'],
      ['Weight (coins)', '0'],
    ]);
  });

  // Purpose: in a campaign the word is the highest rules set's that names the category: the zine's "Blade" for the
  // weapon, the setting's "Wondrous item" for the supplement's bell (SB-5).
  it("in a campaign: the highest rules set's word that names the category", async () => {
    render(<RulesBrowser gm stack={[zine, fen]} entries={[fenRules, zineRules, cutter, bell]} />);
    expect(browserRows(await open('Reed cutter'))[0]).toEqual(['Category', 'Blade']);
    cleanup();
    render(<RulesBrowser gm stack={[zine, fen]} entries={[fenRules, zineRules, cutter, bell]} />);
    expect(browserRows(await open('Glass bell'))[0]).toEqual(['Category', 'Wondrous item']);
  });
});

describe("the item's sheet in the Pack", () => {
  let world: FakeWorld;
  let campaign: string;
  let wren: string;

  function line(name: string, category: string, itemData: Record<string, unknown>) {
    world.tables.inventory_lines.push({
      id: `line-${name.toLowerCase().replace(/\W+/g, '-')}`,
      campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: null, name, category,
      weight_coin: null, slots: null, stack: 1, qty: 1, container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '',
      item_data: { name, category, ...itemData }, source_pack_id: null, source_entry_id: null, charges_left: null, charges_hidden: false,
      charges_used: 0, spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1,
      created_at: `2026-10-23T10:00:0${world.tables.inventory_lines.length}Z`,
    });
  }

  beforeEach(() => {
    world = createFakeDb();
    forgetFileLinks();
    forgetCampaignSetting();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    campaign = world.addCampaign('The Reed Marches', gm);
    wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
    world.tables.library_entries.push({
      id: 'entry-fen-rules', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-rules', name: 'Fen rules',
      data: { id: 'fen-rules', name: 'Fen rules', itemCategories: [{ id: 'weapon', name: 'Weapons', singular: 'Weapon' }, { id: 'magic-misc', name: 'Wondrous items', singular: 'Wondrous item' }] },
    });
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
    line('Reed cutter', 'weapon', { slot: 'hand', part: 'rz-arms-and-armour', replaces: ['rz-reed-hook', 'reed-hook-2'], description: 'A hooked blade on a short haft.' });
    line('Glass bell', 'magic-misc', { slot: 'worn' });
    line('Bundle of reeds', 'reed-craft', {});
    world.signInAs(sam);
  });

  async function sheetOf(name: string) {
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Reed Marches/ }));
    await openTab(user, 'Pack');
    await user.click(await screen.findByRole('button', { name: new RegExp(`^${name}`) }));
    return screen.findByRole('dialog', { name: new RegExp(`^${name}`) });
  }

  /** The sheet's field lines (FX2-8, #749): since frames 72-B4 and B5 the Pack's pop-up has no Slot or Category row. */
  const fieldsOf = (sheet: HTMLElement) => [...sheet.querySelectorAll('.item-fields .book-line')].map((l) => l.textContent);

  // Purpose: the pop-up on the Pack tab has no Part, no Replaces and no Slot row and prints no id (67-7 B); a weapon's name
  // is its title, so it has no "Weapon" line either (#1875).
  it('has the weapon’s name as its title, with no Part, no Replaces and no Slot row', async () => {
    window.history.replaceState(null, '', '/?new=pack');
    const sheet = await sheetOf('Reed cutter');
    expect(within(sheet).getByRole('heading', { name: /^Reed cutter/ })).toBeTruthy();
    expect([...sheet.querySelectorAll('.book-label')].map((l) => l.textContent)).toEqual([]);
    // Its words and fields, not its buttons.
    const words = [...sheet.querySelectorAll('p, .item-fields')].map((p) => p.textContent).join(' ');
    expect(words).toContain('A hooked blade');
    expect(words).not.toMatch(/Part|Replaces|Slot|Category|rz-arms-and-armour|rz-reed-hook/);
  });

  /** The facts line that leads a thing's sheet on the Pack tab (85-B1; review of PR 1053, finding 3). */
  const factsOf = (sheet: HTMLElement) => sheet.querySelector('.pack__facts')?.textContent ?? '';

  // Purpose: a two-word category reads the setting's name for it, as the facts line's Type since page 85 (85-B1;
  // ruling 8 of sitting C on PR 1053: the category's name, not its word for one), where FX2-8's Gear line stood; the
  // Gear line, which said the type again, is gone.
  it('a two-word category reads the setting’s name, "Wondrous items"', async () => {
    const sheet = await sheetOf('Glass bell');
    expect(factsOf(sheet)).toContain('Type Wondrous items');
    expect(fieldsOf(sheet)).toEqual([]);
  });

  // Purpose: a category the setting doesn't name keeps its kind word: the stored word with a capital and its dashes as
  // spaces.
  it('a category with no name in the setting reads the stored word tidied', async () => {
    const sheet = await sheetOf('Bundle of reeds');
    expect(factsOf(sheet)).toContain('Type Reed craft');
    expect(fieldsOf(sheet)).toEqual([]);
  });
});
