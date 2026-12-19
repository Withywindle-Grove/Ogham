// @vitest-environment jsdom
// The setting's pick list holds a supplement's members that join it (cl-2, ticket #606; docs/specs/creation-loop.md;
// CL-1 ruled B at sitting B, 2026-12-05; the pop-up is page 62's built one, approved from pictures at sitting C, cl-10),
// through the whole app on the fake database. Invented packs only: "Fen Rules" (`fen`) and "The Reed Zine" (`reed`),
// which requires it.
// What it checks:
//   * the row counts the supplement's class with the setting's own, off until allowed: "1 of 2 allowed";
//   * the pop-up lists it after the setting's own with its source line, "From Reed Zine, p. 4";
//   * Allow all and Allow none are each one logged change saving each member on its own pack's link, and the visit's
//     Undo puts both packs back in one more; creation's classes follow.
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

/** A pack in the GM's library, attached to the campaign. */
function attach(id: string, name: string, meta: Record<string, unknown>, entries: Entry[]) {
  world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind: 'setting', format_version: 3, source: '', notes: '', extra_meta: { id, ...meta }, updated_at: '2026-12-05T12:00:00Z' });
  for (const { kind, data } of entries) world.tables.library_entries.push({ id: `${id}-${String(data.id)}`, pack_id: id, kind, pack_entry_id: String(data.id), name: String(data.name), data });
  world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaignId, pack_id: id, pack_name: name, option_choices: {}, priority: world.tables.campaign_packs.length + 1 });
}

function packs() {
  attach(
    'fen',
    'Fen Rules',
    {
      shortName: 'Fen Rules',
      $groups: [{ id: 'callings', name: 'Callings' }, { id: 'allowed-classes', name: 'Allowed classes', parentId: 'callings', mode: 'pickMany', of: 'classes' }],
      $parts: [{ id: 'classes', name: 'Classes and levels', kind: 'rules', group: 'callings' }],
    },
    [
      { kind: 'option', data: { id: 'open-callings', name: 'Open every calling', group: 'callings', default: 'off', changeLater: 'allow', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] } },
      { kind: 'class', data: { id: 'bog-mage', name: 'Bog Mage', part: 'classes', group: 'allowed-classes' } },
    ],
  );
  attach('reed', 'The Reed Zine', { shortName: 'Reed Zine', requires: ['fen'] }, [{ kind: 'class', data: { id: 'lantern-warden', name: 'Lantern Warden', group: 'allowed-classes', source: 'p. 4' } }]);
}

const stored = (pack: string) => world.tables.campaign_packs.find((l) => l.id === `link-${pack}`)!.option_choices as Record<string, string>;
/** The logged changes: one per command, whatever links it saved (each link's line carries the command's request). */
const logged = () => new Set(world.tables.events.filter((e) => e.type === 'rules.setOptions').map((e) => e.request_id)).size;
const classesOffered = async () => {
  forgetCampaignSetting(campaignId);
  const setting = await loadCampaignSetting(world.db, gm, campaignId);
  return entriesInPlay(setting!.all).filter((e) => e.kind === 'class').map((e) => e.data.name).sort();
};

describe('the Rules tab: the setting’s pick list with a supplement’s class (cl-2)', () => {
  // Purpose: the supplement's class is counted and listed in the setting's list, off, with its source line; Allow all
  // and Allow none each save both packs' links in one logged change, creation follows; closing the pop-up gives no
  // toast (page 92 part 2, 92-6): the row's count says it, and each change keeps its own log line, with its Undo there.
  it('lists, counts and saves the joined class on its own pack, one change a tap, no toast on close', async () => {
    packs();
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Rules');
    const rules = within(await screen.findByRole('region', { name: 'Rules for this campaign' }));
    const setting = within(await rules.findByRole('region', { name: 'Fen Rules' }));
    await user.click(setting.getByRole('button', { name: /^Callings, / }));
    await user.click(setting.getByRole('button', { name: 'Allowed classes: 1 of 2 allowed. Change' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Allowed classes' }));
    expect(sheet.getByText('From Reed Zine, p. 4')).toBeTruthy();
    expect(sheet.getByRole('switch', { name: 'Lantern Warden', checked: false })).toBeTruthy();
    expect(await classesOffered()).toEqual(['Bog Mage']);

    // Allow all moves only the supplement's class; Allow none then moves both packs' members in one logged change.
    await user.click(sheet.getByRole('button', { name: 'Allow all 2' }));
    await waitFor(() => expect(stored('reed')).toEqual({ '$pick:lantern-warden': 'on' }));
    expect(stored('fen')).toEqual({});
    expect(logged()).toBe(1);
    expect(await classesOffered()).toEqual(['Bog Mage', 'Lantern Warden']);
    await user.click(sheet.getByRole('button', { name: 'Allow none' }));
    await waitFor(() => expect(stored('fen')).toEqual({ '$pick:bog-mage': 'off' }));
    expect(stored('reed')).toEqual({ '$pick:lantern-warden': 'off' });
    expect(logged()).toBe(2);

    // One switch more, then Close: the count says it, with no toast and no Undo button; three logged changes in all.
    await user.click(sheet.getByRole('switch', { name: 'Lantern Warden' }));
    await waitFor(() => expect(stored('reed')).toEqual({ '$pick:lantern-warden': 'on' }));
    expect(logged()).toBe(3);
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    expect(await setting.findByRole('button', { name: 'Allowed classes: 1 of 2 allowed. Change' })).toBeTruthy();
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(logged()).toBe(3);
    expect(await classesOffered()).toEqual(['Lantern Warden']);
  });
});
