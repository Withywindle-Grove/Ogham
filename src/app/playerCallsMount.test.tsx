// @vitest-environment jsdom
// Where a call to adventure no longer shows: the players' prompt slot (#1693). A player reads it as a tile over the
// place's card (#1689; playersNotices.test.tsx), and the GM reads who was told what in Hooks and rumours
// (hooksAndRumours.test.tsx). The whole app, against the stand-in database. Invented names only. In plain words:
//   * in the GM's view of the GM's own character no call shows, not one sent to another player's character nor one to
//     the party, and so no "Got it" the database would refuse;
//   * on a player's own Scene a call is said once, as a tile, and never in the slot.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { sendHook } from '../modules/library/callsToAdventure.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
const PARTY_WORDS = 'A bounty on the Bog lurker.';
const MOSS_WORDS = 'Only for Moss: the lantern was seen at the weir.';

let world: FakeWorld;
let gm: string;
let sam: string;

/** Brannoch is Sam's, Moss is Tess's and Ash is the GM's own. The GM has sent one call to the party and one to Moss. */
beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  const tess = world.addPerson('tess@lantern.example', 'Tess');
  await addP1Character(world, { gm, sam, fenPack });
  const campaign = world.tables.campaigns[0]!.id as string;
  world.addCharacter(campaign, 'Ash');
  const moss = world.addCharacter(campaign, 'Moss', { ownerId: tess });
  world.addMember(campaign, tess, 'player', moss);
  world.tables.packs.push({ id: 'weirs', owner_user_id: gm, campaign_id: null, name: 'The eel weirs', kind: 'adventure', version: '1', format_version: 2, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-weirs', campaign_id: campaign, pack_id: 'weirs', option_choices: {}, priority: 9 });
  for (const id of ['bounty', 'lantern']) world.tables.library_entries.push({ id: `hook-${id}`, pack_id: 'weirs', kind: 'adventureHook', pack_entry_id: id, name: id, data: { text: id, pays: '', giver: null, order: 0 } });
  world.signInAs(gm);
  const user: CurrentUser = { id: gm, roles: { [campaign]: 'gm' } };
  for (const [hookId, actorId, body] of [['bounty', null, PARTY_WORDS], ['lantern', moss, MOSS_WORDS]] as const) {
    const sent = await runCommand(registry, world.db, user, sendHook, { campaignId: campaign, packId: 'weirs', hookId, actorId, body, pays: '' });
    if (!sent.ok) throw new Error(sent.message);
  }
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The Scene tab: Sam's own, or the GM's view of Ash. */
async function openScene(who: 'gm' | 'sam') {
  world.signInAs(who === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (who === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'View Ash’s sheet' }));
    expect(await screen.findByLabelText('Your view of Ash')).toBeTruthy();
  }
  await screen.findByRole('region', { name: 'Vitals' });
  await openTab(user, 'Scene');
  await waitFor(() => expect(document.querySelector('.players-page')).toBeTruthy());
  // Every read of the first answer has run.
  await act(() => new Promise((r) => setTimeout(r, 100)));
}

const slot = () => document.querySelector<HTMLElement>('.prompt-slot')!;

describe('a call to adventure and the prompt slot (#1693)', () => {
  // Purpose: the GM reads every send, so in the view of the GM's own character the old card showed a call sent to
  // another player's character, with a "Got it" the database refuses. That view shows no call now.
  it("shows no call in the GM's view of the GM's own character", async () => {
    await openScene('gm');
    expect(slot()).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Got it/ })).toBeNull();
    expect(document.body.textContent).not.toContain(MOSS_WORDS);
    expect(document.body.textContent).not.toContain(PARTY_WORDS);
  });

  // Purpose: a player reads the call to the party once, as a tile; the slot says nothing of it, and nothing of another's.
  it("says a player's call once, as a tile, and never in the slot", async () => {
    await openScene('sam');
    expect(await screen.findAllByText(PARTY_WORDS)).toHaveLength(1);
    expect(screen.getByText(PARTY_WORDS).closest('.notice-tile')).toBeTruthy();
    expect(slot().textContent).not.toContain('A call to adventure');
    expect(document.body.textContent).not.toContain(MOSS_WORDS);
  });
});
