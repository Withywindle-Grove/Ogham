// @vitest-environment jsdom
// A talent picked in creation that an optional rule switches off before the approval (#2817; sot-6): in the app, the
// player's Send to the GM and the GM's Approve both hold it and say why, and a new pick lets it go. Once approved it
// stays. Invented content only (hard rule 2).
import { cleanup, render, screen, waitFor } from '@testing-library/react';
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
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

const WHY = 'This campaign uses Weapon drills, so Blade oath can’t be picked. Pick another.';

/** Reed, a Lantern Warden of level 1 with Blade oath, in a campaign that has since turned Weapon drills on. */
function drillWorld(approval: 'draft' | 'pending') {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], abilityModifiers: { STR: [{ range: '3-18', melee: 0 }] } });
  entry('option', 'weapon-drills', 'Weapon drills', { default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] });
  entry('class', 'lantern-warden', 'Lantern Warden', { progression: [{ level: 1, hitDice: '1d8', saves: {} }] });
  entry('fieldTemplate', 'fen-sheet', 'fen-sheet', { appliesTo: 'pc', fields: [{ key: 'STR', label: 'Strength', type: 'number' }, { key: 'tricks', label: 'Tricks', type: 'list', from: 'lamp-tricks' }] });
  entry('traitList', 'lamp-tricks', 'Lamp tricks', { entries: [{ id: 'long-wick', name: 'Long wick' }, { id: 'blade-oath', name: 'Blade oath', option: 'weapon-drills=off' }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: { 'weapon-drills': 'on' }, overrides: {}, priority: 1 });
  const row = { campaign_id: campaign, applies_to: 'pc', choices: [], show_on_card: false, hidden: false, fill: null, required: false, created_at: '2026-10-18T12:00:00Z' };
  world.tables.field_definitions.push({ ...row, id: 'field-STR', key: 'STR', label: 'Strength', type: 'number', field_group: 'Abilities', sort_order: 0 });
  world.tables.field_definitions.push({ ...row, id: 'field-tricks', key: 'tricks', label: 'Tricks', type: 'list', field_group: 'Identity', sort_order: 1, from_list: 'lamp-tricks' });
  const reed = world.addCharacter(campaign, 'Reed', { ownerId: me, approval });
  Object.assign(world.tables.actors.find((a) => a.id === reed)!, { level: 1, hp_current: 6, hp_max: 6, notes: '', fields: { STR: 10, tricks: 'blade-oath' }, classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }], creation: { gearDone: true } });
  return { gm, me, row: () => world.tables.actors.find((a) => a.id === reed)! };
}

async function openCampaign() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return user;
}

describe('a talent switched off before the approval', () => {
  // Purpose: the GM's Approve says why, says to send it back, and approves nothing.
  it('the GM’s Approve refuses it and says why', async () => {
    const { gm, row } = drillWorld('pending');
    world.signInAs(gm);
    const user = await openCampaign();
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(await screen.findByText(`${WHY.replace(' Pick another.', '')} Send it back to change it.`)).toBeTruthy();
    expect(row().approval).toBe('pending');
  });

  // Purpose: the draft's review holds it: Send says why, opens the list, and another pick goes to the GM.
  it('Send to the GM asks for another pick, then sends', async () => {
    const { me, row } = drillWorld('draft');
    world.signInAs(me);
    const user = await openCampaign();
    await user.click(await screen.findByRole('button', { name: 'Open Reed' }));
    await user.click(await screen.findByRole('button', { name: 'Send to the GM' }));
    expect(await screen.findByText(new RegExp(WHY.slice(0, 40)))).toBeTruthy();
    expect(row().approval).toBe('draft');
    await user.click(await screen.findByRole('checkbox', { name: /Pick Long wick/ }));
    await user.click(screen.getByRole('button', { name: /Next|Save/ }));
    await waitFor(() => expect((row().fields as { tricks?: string }).tricks).toBe('long-wick'));
    await user.click(await screen.findByRole('button', { name: 'Send to the GM' }));
    await waitFor(() => expect(row().approval).toBe('pending'));
  });
});
