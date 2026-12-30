// @vitest-environment jsdom
// A campaign takes the fields of its packs' sheet layouts by itself (#2572; Francis, 30 Dec 2026: "character creation
// should update upon pack import/update"). Without a field, creation skips the choice that field keeps. Driven in the
// real app as the GM; invented packs only. (A pack just added, and a new campaign: smoke.test.tsx.)
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { loadCurrentUser } from '../core/currentUser.ts';
import { applySheetLayout, deleteField, loadFieldDefinitions } from '../modules/characters/fields.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { registry } from './services.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const NERVE = { key: 'nerve', label: 'Nerve', type: 'number' };
const OMEN = { key: 'omen', label: 'Omen', type: 'text' };
const OATH = { key: 'oath', label: 'Marsh oath', type: 'list', from: 'marsh-oaths' };

let world: FakeWorld;
let gm: string;
let campaign: string;

beforeEach(() => {
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
  world = createFakeDb();
  gm = world.addPerson('wren@lantern.example', 'Wren');
  campaign = world.addCampaign('The Mire Road', gm);
  world.signInAs(gm);
  world.tables.packs.push({ id: 'pack-mire', owner_user_id: gm, campaign_id: null, name: 'Mire Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', extra_meta: {}, updated_at: '2026-11-01T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'link-mire', campaign_id: campaign, pack_id: 'pack-mire', pack_name: 'Mire Rules', option_choices: {}, overrides: {}, priority: 1 });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// Purpose: an Update whose new version has a field the campaign lacks adds that field with no tap; the campaign's own
// fields (one of the pack's that the GM renamed, and one the GM made) and a character's values stay as they were.
it('an Update brings its new field by itself; the GM’s fields and the characters’ values stay', async () => {
  packHas([NERVE]);
  await take([NERVE, { label: 'Nickname', type: 'text' }]);
  world.tables.field_definitions.find((f) => f.key === 'nerve')!.label = 'Backbone';
  const fen = world.addCharacter(campaign, 'Fen', { approval: 'approved' });
  world.tables.actors.find((a) => a.id === fen)!.fields = { nerve: 7 };
  const before = structuredClone(world.tables.field_definitions);
  const tap = await openCampaign();
  await openTab(tap, 'Rules');
  await update(tap, [NERVE, OATH]);
  await waitFor(() => expect(labels()).toEqual(['Backbone', 'Nickname', 'Marsh oath']));
  expect(world.tables.field_definitions[2]).toMatchObject({ key: 'oath', type: 'list', from_list: 'marsh-oaths' });
  expect(world.tables.field_definitions.slice(0, 2)).toEqual(before);
  expect(world.tables.actors.find((a) => a.id === fen)?.fields).toEqual({ nerve: 7 });
  expect(screen.queryByRole('group', { name: 'Sheet layout of Mire Rules' })).toBeNull();
});

// Purpose: a campaign whose pack was updated before (from the Rules library, or before #2572) catches up when its GM
// opens it, in one log line, and opening it again adds nothing.
it('a campaign updated earlier catches up when the GM opens it, once', async () => {
  packHas([NERVE, OMEN, OATH]);
  await take([NERVE]);
  await openCampaign();
  await waitFor(() => expect(labels()).toEqual(['Nerve', 'Omen', 'Marsh oath']));
  await settled();
  cleanup();
  await openCampaign();
  await settled();
  expect(labels()).toEqual(['Nerve', 'Omen', 'Marsh oath']);
  // The setup's own line, then the one that caught up.
  expect(new Set(world.tables.events.filter((e) => e.type === 'field.useLayout').map((e) => e.request_id)).size).toBe(2);
});

// Purpose: a field the GM deleted does not come back by itself, while a new field beside it does.
it('a field the GM deleted stays away', async () => {
  packHas([NERVE, OMEN, OATH]);
  await take([NERVE, OMEN]);
  const user = await loadCurrentUser(world.db);
  const omen = (await loadFieldDefinitions(world.db, campaign))!.find((f) => f.key === 'omen')!;
  expect(await runCommand(registry, world.db, user!, deleteField, { field: omen })).toMatchObject({ ok: true });
  await openCampaign();
  await waitFor(() => expect(labels()).toEqual(['Nerve', 'Marsh oath']));
  await settled();
  expect(labels()).toEqual(['Nerve', 'Marsh oath']);
});

// Purpose: a layout turns on creation's question for hit points once; turned off since, it stays off at each opening.
it('hit points are asked for once, never again by itself', async () => {
  const HP = { key: 'hp', label: 'HP', type: 'number', required: true };
  packHas([HP]);
  const settings = () => world.tables.campaigns.find((c) => c.id === campaign)!.settings as { hpRequired?: boolean };
  await openCampaign();
  await waitFor(() => expect(settings().hpRequired).toBe(true));
  await settled();
  cleanup();
  world.tables.campaigns.find((c) => c.id === campaign)!.settings = { ...settings(), hpRequired: false };
  await openCampaign();
  await settled();
  expect(settings().hpRequired).toBe(false);
});

// Purpose: a layout that an option of the pack switches off gives nothing, or creation would ask its fields though the
// campaign plays without them.
it('a layout switched off by an option gives nothing', async () => {
  packHas([NERVE]);
  addEntry('option', { id: 'omens', name: 'Omens', default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] });
  addEntry('fieldTemplate', { id: 'omen-sheet', appliesTo: 'pc', option: 'omens=on', fields: [OMEN] });
  await openCampaign();
  await waitFor(() => expect(labels()).toEqual(['Nerve']));
  await settled();
  expect(labels()).toEqual(['Nerve']);
});

// Purpose: the core book's fields stand before a supplement's on every sheet, in whatever order the entries are read.
it('the lower pack’s fields come first', async () => {
  world.tables.packs.push({ ...world.tables.packs[0]!, id: 'pack-zine', name: 'Mire Zine' });
  world.tables.campaign_packs.push({ ...world.tables.campaign_packs[0]!, id: 'link-zine', pack_id: 'pack-zine', pack_name: 'Mire Zine', priority: 2 });
  addEntry('fieldTemplate', { id: 'a-zine-sheet', appliesTo: 'pc', fields: [OMEN] }, 'pack-zine');
  packHas([NERVE]);
  await openCampaign();
  await waitFor(() => expect(labels()).toEqual(['Nerve', 'Omen']));
});

// Purpose: when the log can't be read, the app can't tell a deleted field from a new one: it adds nothing.
it('adds nothing when the log can’t be read', async () => {
  packHas([NERVE, OATH]);
  await take([NERVE]);
  const from = world.db.from.bind(world.db);
  const failed: Record<string, unknown> = {
    ...Object.fromEntries(['select', 'eq', 'is', 'in', 'or', 'gt', 'lt', 'not', 'neq', 'order', 'range', 'limit', 'maybeSingle', 'abortSignal'].map((step) => [step, () => failed])),
    then: (answer: (result: unknown) => unknown) => answer({ data: null, error: { message: 'Failed to fetch' } }),
  };
  vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'events' ? failed : from(table as never))) as unknown as typeof world.db.from);
  await openCampaign();
  await settled();
  expect(labels()).toEqual(['Nerve']);
});

// Purpose: a retired campaign can't change, so nothing is tried there.
it('a retired campaign takes nothing', async () => {
  packHas([NERVE, OATH]);
  await take([NERVE]);
  world.tables.campaigns.find((c) => c.id === campaign)!.retired_at = '2026-12-01T12:00:00Z';
  await openCampaign();
  await settled();
  expect(labels()).toEqual(['Nerve']);
});

const labels = () => world.tables.field_definitions.map((f) => f.label);

/** Lets the campaign's reads and writes finish, for a test that expects nothing more to come. */
const settled = () => act(() => new Promise<void>((done) => setTimeout(done, 300)));

/** The pack's sheet layout, as its version now in the library has it. */
function packHas(fields: Record<string, unknown>[]) {
  world.tables.library_entries.push({ id: 'e-sheet', pack_id: 'pack-mire', kind: 'fieldTemplate', pack_entry_id: 'mire-sheet', name: 'Mire sheet', data: { id: 'mire-sheet', appliesTo: 'pc', fields }, removed: false });
}

/** Another entry of a pack; its row's id sorts before the sheet layout's. */
function addEntry(kind: string, data: { id: string } & Record<string, unknown>, pack = 'pack-mire') {
  world.tables.library_entries.push({ id: `a-${data.id}`, pack_id: pack, kind, pack_entry_id: data.id, name: data.id, data, removed: false });
}

/** The fields the campaign took earlier. */
async function take(fields: Record<string, unknown>[]) {
  const user = await loadCurrentUser(world.db);
  expect(await runCommand(registry, world.db, user!, applySheetLayout, { campaignId: campaign, fields })).toMatchObject({ ok: true });
}

async function openCampaign() {
  const tap = userEvent.setup();
  render(<Root db={world.db} />);
  await tap.click(await screen.findByRole('button', { name: /The Mire Road/ }));
  return tap;
}

/** Updates the pack from the campaign's Setting rules, past its preview. */
async function update(tap: ReturnType<typeof userEvent.setup>, fields: Record<string, unknown>[]) {
  const file = { format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Mire Rules', version: '2', kind: 'setting' }, fieldTemplates: [{ id: 'mire-sheet', appliesTo: 'pc', fields }] };
  await tap.upload(await screen.findByLabelText('Update Mire Rules from a new file'), new File([JSON.stringify(file)], 'mire-rules.json', { type: 'application/json' }));
  await screen.findByRole('heading', { name: 'Update Mire Rules' });
  await tap.click(screen.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }));
  await waitFor(() => expect(world.tables.packs[0]?.version).toBe('2'));
}
