// @vitest-environment jsdom
// A row "Decided above" says what is in play now (spec kindred-abilities-line, seam 2; Francis 2026-12-08, the review
// of #793): its line reads "Also gives" for that pack's own choice in force, not "Choosing <choice> also gives".
// Invented packs only: "Fen Rules" and "Moss Rules", both offering a rule of the ruleKey "lineages"; kindred Fenfolk.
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

describe('a row “Decided above” (Francis 2026-12-08)', () => {
  // Purpose: when another pack decides the rule's group, the losing pack's row still says what its own choice in
  // force gives: "Also gives …", not "Choosing On also gives …".
  it('Rules for this campaign: the line says what that pack’s own choice gives now', async () => {
    type Entry = { kind: string; data: Record<string, unknown> };
    const onOff = [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }];
    const attach = (id: string, name: string, entries: Entry[], choices: Record<string, string>) => {
      world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind: 'setting', format_version: 3, source: '', notes: '', extra_meta: { id, shortName: name }, updated_at: '2026-12-08T12:00:00Z' });
      for (const { kind, data } of entries) world.tables.library_entries.push({ id: `${id}-${String(data.id)}`, pack_id: id, kind, pack_entry_id: String(data.id), name: String(data.name), data });
      world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaignId, pack_id: id, pack_name: name, option_choices: choices, priority: world.tables.campaign_packs.length + 1 });
    };
    attach(
      'fen',
      'Fen Rules',
      [
        { kind: 'option', data: { id: 'open-lineages', name: 'Open lineages', default: 'off', changeLater: 'allow', ruleKey: 'lineages', choices: onOff } },
        { kind: 'race', data: { id: 'fenfolk', name: 'Fenfolk', optionalAbilities: { whenOption: 'open-lineages=on', abilities: [{ name: 'Bog sight', note: 'Sees through mist.' }] } } },
      ],
      { 'open-lineages': 'on' },
    );
    attach('moss', 'Moss Rules', [{ kind: 'option', data: { id: 'moss-lineages', name: 'Mossy lineages', default: 'off', changeLater: 'allow', ruleKey: 'lineages', choices: onOff } }], {});
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Rules');
    const rules = within(await screen.findByRole('region', { name: 'Rules for this campaign' }));
    const fold = await rules.findByRole('button', { name: /^Optional rules: Fen Rules/ });
    if (fold.getAttribute('aria-expanded') === 'false') await user.click(fold);
    const row = rules.getByRole('group', { name: 'Open lineages' });
    expect(within(row).getByText(/^Decided above: /)).toBeTruthy();
    expect([...row.querySelectorAll('.rule-row__gives')].map((line) => line.textContent)).toEqual(['Also gives Fenfolk: Bog sight.']);
  });
});
