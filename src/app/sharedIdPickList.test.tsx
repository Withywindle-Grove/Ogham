// @vitest-environment jsdom
// A setting's pick-list member that shares its id with another attached pack's entry stays in its own list when off
// (#560; docs/specs/reader-faults.md, "#560, the list", Seam 2), through the whole app on the fake database. Invented
// packs only: "Fen Rules" (`fen`) lists "Lantern Warden" and "Bog Mage" in its pick list; "Moss Rules" (`moss`), lower
// in the stack, has its own "Lantern Warden" with the same id.
// What it checks:
//   * on the Rules tab, switching the setting's Lantern Warden off keeps the count at "1 of 2", the chapter line says
//     "1 class off", and the pop-up switches it back on; creation offers Moss Rules' copy all the while;
//   * the chapter line and "No class is allowed" count right with every member of the list off;
//   * set-up step 3 reads the same list.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import { openTab } from '../testing/playerTabs.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm: string;
let campaignId: string;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  gm = world.addPerson('priya@lantern.example', 'Priya');
  world.signInAs(gm);
  campaignId = world.addCampaign('The Ash Barrows', gm);
});

afterEach(() => cleanup());

type Entry = { kind: string; data: Record<string, unknown> };

/** A pack in the GM's library, attached to the campaign with these choices. */
function attach(id: string, name: string, meta: Record<string, unknown>, entries: Entry[], choices: Record<string, string> = {}) {
  world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind: 'setting', format_version: 3, source: '', notes: '', extra_meta: { id, ...meta }, updated_at: '2026-12-08T12:00:00Z' });
  for (const { kind, data } of entries) world.tables.library_entries.push({ id: `${id}-${String(data.id)}`, pack_id: id, kind, pack_entry_id: String(data.id), name: String(data.name), data });
  world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaignId, pack_id: id, pack_name: name, option_choices: choices, priority: world.tables.campaign_packs.length + 1 });
}

/** Moss Rules attached first (lower in the stack), then Fen Rules with its pick list and these choices. */
function packs(fenChoices: Record<string, string> = {}, mossChoices: Record<string, string> = {}) {
  attach('moss', 'Moss Rules', {}, [{ kind: 'class', data: { id: 'lantern-warden', name: 'Lantern Warden' } }], mossChoices);
  attach(
    'fen',
    'Fen Rules',
    {
      $groups: [{ id: 'callings', name: 'Callings' }, { id: 'allowed-classes', name: 'Allowed classes', parentId: 'callings', mode: 'pickMany', of: 'classes' }],
      $parts: [{ id: 'classes', name: 'Classes and levels', kind: 'rules', group: 'callings' }],
    },
    [
      { kind: 'option', data: { id: 'open-callings', name: 'Open every calling', group: 'callings', default: 'off', changeLater: 'allow', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] } },
      { kind: 'class', data: { id: 'lantern-warden', name: 'Lantern Warden', part: 'classes', group: 'allowed-classes' } },
      { kind: 'class', data: { id: 'bog-mage', name: 'Bog Mage', part: 'classes', group: 'allowed-classes' } },
    ],
    fenChoices,
  );
}

const stored = (pack: string) => world.tables.campaign_packs.find((l) => l.id === `link-${pack}`)!.option_choices as Record<string, string>;
/** The classes creation offers, each with its pack. */
const classesOffered = async () => {
  forgetCampaignSetting(campaignId);
  const setting = await loadCampaignSetting(world.db, gm, campaignId);
  return entriesInPlay(setting!.all).filter((e) => e.kind === 'class').map((e) => `${e.packId}/${e.packEntryId}`).sort();
};

/** The Rules tab, Fen Rules' region. */
async function openRules() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Rules');
  const rules = within(await screen.findByRole('region', { name: 'Rules for this campaign' }));
  return { user, setting: within(await rules.findByRole('region', { name: 'Fen Rules' })) };
}

describe('the Rules tab: a list member sharing its id with another pack (#560)', () => {
  // Purpose: switched off, the setting's Lantern Warden stays in its own list: the count stays "of 2", the chapter line
  // says one class is off, and the pop-up switches it back on; creation offers a Lantern Warden from either pack.
  it('keeps the member in its list when off, and the pop-up switches it back on', async () => {
    packs();
    const { user, setting } = await openRules();
    await user.click(setting.getByRole('button', { name: /^Callings, / }));
    await user.click(setting.getByRole('button', { name: 'Allowed classes: 2 of 2 allowed. Change' }));
    let sheet = within(screen.getByRole('dialog', { name: 'Allowed classes' }));
    await user.click(sheet.getByRole('switch', { name: 'Lantern Warden', checked: true }));
    await waitFor(() => expect(stored('fen')).toEqual({ '$pick:lantern-warden': 'off' }));
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    expect(await setting.findByRole('button', { name: 'Allowed classes: 1 of 2 allowed. Change' })).toBeTruthy();
    expect(setting.getByRole('button', { name: /^Callings, .*; 1 class off/ })).toBeTruthy();
    expect(setting.queryByText(/nobody can make a character/)).toBeNull();
    expect(await classesOffered()).toEqual(['fen/bog-mage', 'moss/lantern-warden']);

    await user.click(setting.getByRole('button', { name: 'Allowed classes: 1 of 2 allowed. Change' }));
    sheet = within(screen.getByRole('dialog', { name: 'Allowed classes' }));
    await user.click(sheet.getByRole('switch', { name: 'Lantern Warden', checked: false }));
    await waitFor(() => expect(stored('fen')).toEqual({ '$pick:lantern-warden': 'on' }));
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    expect(await setting.findByRole('button', { name: 'Allowed classes: 2 of 2 allowed. Change' })).toBeTruthy();
    expect(await classesOffered()).toEqual(['fen/bog-mage', 'fen/lantern-warden']);
  });

  // Purpose: with both of the setting's classes off and Moss Rules' Lantern Warden still in play, the list counts
  // "0 of 2", the chapter line "2 classes off", and no "No class is allowed" line shows: Moss Rules still offers one.
  it('counts every member off and says nothing while another pack still offers the class', async () => {
    packs({ '$pick:lantern-warden': 'off', '$pick:bog-mage': 'off' });
    const { user, setting } = await openRules();
    await user.click(setting.getByRole('button', { name: /^Callings, .*; 2 classes off/ }));
    expect(setting.getByRole('button', { name: 'Allowed classes: 0 of 2 allowed. Change' })).toBeTruthy();
    expect(setting.queryByText(/nobody can make a character/)).toBeNull();
  });
});

describe('set-up step 3: a list member sharing its id with another pack (#560)', () => {
  // Purpose: set-up reads the same list from each pack's own entries: switching the setting's Lantern Warden off keeps
  // the count "1 of 2", and the pop-up switches it back on.
  it('keeps the member in its list when off', async () => {
    packs();
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: '+ Start a new campaign (as GM)' }));
    await user.type(screen.getByLabelText('Campaign name'), 'The Lantern Road');
    await user.click(screen.getByRole('button', { name: 'Next: setting rules' }));
    for (const name of ['Fen Rules', 'Moss Rules']) await user.click(await screen.findByRole('checkbox', { name: `Pick ${name}` }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Optional rules' });
    const setting = within(screen.getByRole('region', { name: 'Fen Rules' }));
    if (!setting.queryByRole('button', { name: /^Allowed classes: / })) await user.click(setting.getByRole('button', { name: /^Callings, / }));
    await user.click(setting.getByRole('button', { name: 'Allowed classes: 2 of 2 allowed. Change' }));
    let sheet = within(screen.getByRole('dialog', { name: 'Allowed classes' }));
    await user.click(sheet.getByRole('switch', { name: 'Lantern Warden', checked: true }));
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    expect(await setting.findByRole('button', { name: 'Allowed classes: 1 of 2 allowed. Change' })).toBeTruthy();
    await user.click(setting.getByRole('button', { name: 'Allowed classes: 1 of 2 allowed. Change' }));
    sheet = within(screen.getByRole('dialog', { name: 'Allowed classes' }));
    expect(sheet.getByRole('switch', { name: 'Lantern Warden', checked: false })).toBeTruthy();
    await user.click(sheet.getByRole('switch', { name: 'Lantern Warden', checked: false }));
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    expect(await setting.findByRole('button', { name: 'Allowed classes: 2 of 2 allowed. Change' })).toBeTruthy();
  });
});
