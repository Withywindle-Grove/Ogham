// @vitest-environment jsdom
// The GM's Rules tab says more (page 134, december/134, approved 2027-01-02; rsm-1 to rsm-3), through the whole app on the
// fake database. Invented packs and names only.
// What it checks:
//   * #595: the ⓘ of a toolkit part and of a pick list says the pack's own words first, then what Off does; where the
//     pack has none, what Off does stands alone.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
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
const option = (id: string, name: string, more: Record<string, unknown> = {}): Entry => ({
  kind: 'option',
  data: { id, name, default: 'off', changeLater: 'allow', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }], ...more },
});

/** A pack in the GM's library, attached to the campaign with these choices. */
function attach(id: string, name: string, kind: 'setting' | 'homebrew', meta: Record<string, unknown>, entries: Entry[], choices: Record<string, string> = {}) {
  world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind, format_version: 3, source: '', notes: '', extra_meta: { id, ...meta }, updated_at: '2026-12-03T12:00:00Z' });
  for (const { kind: entryKind, data } of entries) world.tables.library_entries.push({ id: `${id}-${String(data.id)}`, pack_id: id, kind: entryKind, pack_entry_id: String(data.id), name: String(data.name), data });
  world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaignId, pack_id: id, pack_name: name, option_choices: choices, priority: world.tables.campaign_packs.length + 1 });
}

/** The Rules tab of the campaign. */
async function openRules() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Rules');
  return { user, rules: within(await screen.findByRole('region', { name: 'Rules for this campaign' })) };
}

describe('the ⓘ says the rule first, then what Off does (#595)', () => {
  const TOOLKIT_OFF = 'Off: these are offered nowhere. The core rule stays.';
  const PICK_OFF = 'Off: nobody new can pick it. A character who has it keeps it, and you are told.';

  /** The paragraphs of the pop-up that a row's ⓘ opens, in order. */
  async function behind(name: string) {
    attach(
      'fen',
      'Fen Rules',
      'setting',
      {
        $groups: [
          { id: 'kin', name: 'Kindreds' },
          { id: 'allowed-kin', name: 'Allowed kindreds', parentId: 'kin', mode: 'pickMany', of: 'races' },
          { id: 'far-kin', name: 'Far kindreds', parentId: 'kin', mode: 'pickMany', of: 'races' },
        ],
        $parts: [
          { id: 'traits', name: 'Kindreds and their traits', kind: 'rules', group: 'kin', blurb: 'Where each kindred comes from.', notes: 'A kindred is picked once.', source: 'p. 20' },
          { id: 'advice', name: 'Advice for the party', kind: 'toolkit', group: 'kin', startsOn: true, blurb: 'Who carries the light.', notes: 'Read it aloud.', source: 'p. 148' },
          { id: 'reeds', name: 'Tables of reeds', kind: 'toolkit', group: 'kin' },
        ],
      },
      [
        option('open-callings', 'Open every calling to every kindred', { group: 'kin' }),
        { kind: 'race', data: { id: 'fen-folk', name: 'Fen-folk', part: 'traits', group: 'allowed-kin' } },
        { kind: 'race', data: { id: 'far-folk', name: 'Far-folk', group: 'far-kin' } },
      ],
    );
    const { user, rules } = await openRules();
    await user.click(await rules.findByRole('button', { name: /^Kindreds, / }));
    await user.click(rules.getByRole('button', { name: `About ${name}` }));
    return [...(await screen.findByRole('dialog', { name })).querySelectorAll('p')].map((p) => p.textContent);
  }

  // Purpose: a toolkit part says what the pack says of it, with the page, before the smaller line about Off (rsm-1).
  it('says a toolkit part’s own words and page first', async () => {
    expect(await behind('Advice for the party')).toEqual(['Who carries the light.', 'Read it aloud.', 'p. 148', TOOLKIT_OFF]);
  });

  // Purpose: a list of kindreds says the words of the core rule it belongs to, with the page, before the line about Off (rsm-2).
  it('says the words of the rule that a pick list belongs to first', async () => {
    expect(await behind('Allowed kindreds')).toEqual(['Where each kindred comes from.', 'A kindred is picked once.', 'p. 20', PICK_OFF]);
  });

  // Purpose: where the pack has no words, or a list belongs to no rule, the line about Off stands alone: the app writes
  // no words of its own (rsm-3).
  it.each([
    ['Tables of reeds', TOOLKIT_OFF],
    ['Far kindreds', PICK_OFF],
  ])('says what Off does alone for %s', async (name, off) => {
    expect(await behind(name)).toEqual([off]);
  });
});
