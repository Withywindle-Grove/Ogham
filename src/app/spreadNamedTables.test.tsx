// @vitest-environment jsdom
// A table named by id (`tableRef`, 07) in a class's or kindred's spread (ticket #2093): it draws where it stands, as a
// table written in the spread does. The two places that draw a spread, rendered over an invented setting read by the
// setting reader, on the stand-in database: the Player tab's Details, and creation's entry. Invented names only (hard
// rule 2). Purposes:
//   In a player's Details, the class's words draw the table their spread names, between the words before and after it,
//   titled with the table's name, its die over the rows' ranges.
//   A table named inside a box of the spread draws inside that box.
//   A table named in the after-level text draws under its "After reaching level" heading.
//   In creation, the kindred's and the class's entries draw the tables their spreads name.
//   A GM-only table draws nothing for a player, title included, nor does an id naming no table, in both places; an
//   untitled box that held only such tables is not drawn, and the words around them still read.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const WARDEN_SPREAD = {
  blocks: [
    { lead: 'Prime score', text: 'Strength' },
    { lead: 'Hit dice', text: '1d8 a level' },
    { p: 'A warden never walks without a lamp.' },
    { tableRef: 'warden-lamps' },
    { p: 'The lamp is theirs for life.' },
    { box: [{ p: 'Some wardens bring a keepsake.' }, { tableRef: 'warden-keepsakes' }], title: 'Keepsakes' },
    { tableRef: 'warden-dooms' },
    { tableRef: 'no-such-table' },
    { box: [{ tableRef: 'warden-dooms' }] },
    { source: 'pp. 18 to 19' },
  ],
};
const WARDEN_AFTER = [{ level: 8, text: { blocks: [{ p: 'Folk come to live under the light.' }, { tableRef: 'warden-followers' }] } }];
const BOG_SPREAD = { blocks: [{ p: 'The Bog folk live on stilts.' }, { tableRef: 'bog-names' }, { tableRef: 'warden-dooms' }, { tableRef: 'no-such-table' }, { p: 'They never learned to fear the water.' }] };

const row = (min: number, max: number, result: string) => ({ min, max, result });

/** The Fen setting in a new campaign: a class and a kindred whose spreads name tables, one of them the GM's alone. */
function fenCampaign() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], saveCategories: [{ key: 'R', name: 'Save vs river' }] });
  entry('class', 'lantern-warden', 'Lantern Warden', { progression: [{ level: 1, hitDice: '1d8', thac0: 19, saves: { R: 12 } }], spread: WARDEN_SPREAD, afterLevel: WARDEN_AFTER });
  entry('race', 'bog-folk', 'Bog folk', { spread: BOG_SPREAD });
  entry('fieldTemplate', 'fen-sheet', 'fen-sheet', { appliesTo: 'pc', fields: [{ key: 'STR', label: 'Strength', type: 'number' }] });
  // `gmOnly: false`: a table is the GM's alone unless its pack marks it so (07, GM-only sections).
  entry('table', 'warden-lamps', 'Warden lamps', { gmOnly: false, die: 'd4', rows: [row(1, 2, 'A reed lamp'), row(3, 4, 'A storm lantern')] });
  entry('table', 'warden-keepsakes', 'Warden keepsakes', { gmOnly: false, die: 'd2', rows: [row(1, 1, 'A burnt wick'), row(2, 2, 'A heron feather')] });
  entry('table', 'warden-followers', 'Lantern-house followers', { gmOnly: false, die: 'd2', rows: [row(1, 1, 'Two reed cutters'), row(2, 2, 'A ferry crew')] });
  entry('table', 'bog-names', 'Bog folk names', { gmOnly: false, die: 'd2', rows: [row(1, 1, 'Sedge'), row(2, 2, 'Mere')] });
  entry('table', 'warden-dooms', 'How the warden ends', { die: 'd6', rows: [row(1, 6, 'The lamp goes out')] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.field_definitions.push({ id: 'field-STR', campaign_id: campaign, applies_to: 'pc', key: 'STR', label: 'Strength', type: 'number', choices: [], field_group: 'Abilities', sort_order: 0, show_on_card: false, hidden: false, fill: null, required: false, created_at: '2026-10-18T12:00:00Z' });
  return { gm, sam, campaign };
}

async function openCampaign(who: string) {
  world.signInAs(who);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return user;
}

/**
 * The spread's blocks in order, the header first where it has one: a table as its title and rows ("Title: head / row /
 * row"), a box in brackets, else the words. `page`: a page of the Details book, whose blocks stand one after another, its source last (left out here).
 */
const blocksOf = (frame: HTMLElement, page = false) => [...(page ? frame.querySelectorAll('.open-book__words > :not(.book-source)') :frame.querySelectorAll('.spread-reader__header, .spread-reader__block'))].map(said);
function said(block: Element): string {
  const table = block.matches('table') ? block : block.querySelector('table');
  const box = block.matches('.rule-text__box') ? block : block.querySelector('.rule-text__box');
  if (box) return `[${[...box.children].map(said).join(' ')}]`;
  if (!table) return block.textContent ?? '';
  return `${table.querySelector('caption')?.textContent}: ${[...table.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => c.textContent).join(' ').trim()).join(' / ')}`;
}

const LAMPS = 'Warden lamps: d4 / 1–2 A reed lamp / 3–4 A storm lantern';
const KEEPSAKES = '[Keepsakes Some wardens bring a keepsake. Warden keepsakes: d2 / 1 A burnt wick / 2 A heron feather]';
const FOLLOWERS = 'Lantern-house followers: d2 / 1 Two reed cutters / 2 A ferry crew';
const NAMES = 'Bog folk names: d2 / 1 Sedge / 2 Mere';

/** Wren the Lantern Warden's class page, in the Details book on the Player tab. */
async function wardenInDetails() {
  const { sam, campaign } = fenCampaign();
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { level: 1, hp_current: 6, hp_max: 6, fields: { STR: 10 }, race_ref: 'bog-folk', class_ref: 'lantern-warden', classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }] });
  world.addMember(campaign, sam, 'player', wren);
  const user = await openCampaign(sam);
  await openTab(user, 'Player');
  await user.click(await screen.findByRole('button', { name: 'Character' }));
  await user.click(await screen.findByRole('button', { name: 'Details' }));
  const book = within(await screen.findByRole('dialog', { name: 'Details' }));
  await user.click(await book.findByRole('button', { name: 'Class' }));
  return book.findByRole('article', { name: 'Lantern Warden' });
}

/** Creation as a new player, to the Kindred step, with the Bog folk's entry open. */
async function bogFolkInCreation() {
  const { sam, campaign } = fenCampaign();
  world.addMember(campaign, sam, 'player');
  const user = await openCampaign(sam);
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await user.type(await screen.findByRole('textbox', { name: 'Strength' }), '12');
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await user.click(await screen.findByRole('button', { name: /^Bog folk/ }));
  return { user, entry: await screen.findByRole('dialog', { name: 'Bog folk' }) };
}

describe('a table a class’s or kindred’s spread names by id (#2093)', () => {
  it('draws where it stands in the class’s words, from the Player tab’s Details', async () => {
    const blocks = blocksOf(await wardenInDetails(), true);
    const before = blocks.indexOf('A warden never walks without a lamp.');
    expect(before).toBeGreaterThan(-1);
    expect(blocks.slice(before, before + 3)).toEqual(['A warden never walks without a lamp.', LAMPS, 'The lamp is theirs for life.']);
  });

  it('draws inside the box that names it', async () => {
    expect(blocksOf(await wardenInDetails(), true)).toContain(KEEPSAKES);
  });

  it('draws in the after-level text, under its heading', async () => {
    const blocks = blocksOf(await wardenInDetails(), true);
    expect(blocks.slice(blocks.indexOf('After reaching level 8'))).toEqual(['After reaching level 8', 'Folk come to live under the light.', FOLLOWERS]);
  });

  it('draws in creation’s entry, the kindred’s and the class’s', async () => {
    const { user, entry } = await bogFolkInCreation();
    expect(blocksOf(entry)).toEqual(['The Bog folk live on stilts.', NAMES, 'They never learned to fear the water.']);
    await user.click(within(entry).getByRole('button', { name: /^Pick/ }));
    await user.click(await screen.findByRole('button', { name: /^Lantern Warden/ }));
    const blocks = blocksOf(await screen.findByRole('dialog', { name: 'Lantern Warden' }));
    expect(blocks).toContain(LAMPS);
    expect(blocks).toContain(KEEPSAKES);
    expect(blocks).toContain(FOLLOWERS);
  });

  it('draws nothing for a GM-only table or an id naming none, not even an empty box', async () => {
    const warden = await wardenInDetails();
    // The words are there, and nothing between them stands for a table left out.
    expect(blocksOf(warden, true).slice(2)).toEqual(['A warden never walks without a lamp.', LAMPS, 'The lamp is theirs for life.', KEEPSAKES, 'After reaching level 8', 'Folk come to live under the light.', FOLLOWERS]);
    expect(warden.textContent).not.toMatch(/How the warden ends|The lamp goes out|no-such-table/);
    cleanup();
    world = createFakeDb();
    forgetCampaignSetting();
    sessionStorage.clear();
    localStorage.clear();
    const { entry } = await bogFolkInCreation();
    expect(blocksOf(entry)).toHaveLength(3);
    expect(entry.textContent).not.toMatch(/How the warden ends|The lamp goes out|no-such-table/);
  });
});
