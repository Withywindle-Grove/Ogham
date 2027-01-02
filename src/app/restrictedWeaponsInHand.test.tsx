// @vitest-environment jsdom
// A forbidden weapon in hand (#2666; Francis, 30 Dec 2026: "Class and race"): the Player tab's pinned row over an
// invented setting read by the setting reader. Invented rules and names only (hard rule 2).
// Purposes:
//   With the option for restricted weapons on, Wield takes a weapon that the race forbids, and its attack counts the
//   setting's penalty once, whether the race alone forbids it or the class does too.
//   With the option off, Wield refuses it with the race's reason, as before.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const choices = [{ id: 'on', name: 'Yes' }, { id: 'off', name: 'No' }];
const pike = { slot: 'hand', hands: 2, category: 'weapon', weapon: { damage: '1d10' }, weaponTags: ['Melee'] };

/** Wren, a Mire-kin of the class, picked in the great pike and carrying it, pinned, not in hand. */
function pikeWorld({ option, classRef }: { option: 'on' | 'off'; classRef: 'lantern-warden' | 'bog-knight' }) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const progression = [{ level: 1, hitDice: '1d8', attackBonus: 1, saves: {} }];
  const entries: Record<string, unknown>[] = [
    { id: 'drill', kind: 'option', name: 'Drill', default: 'on', choices },
    { id: 'odd-weapons', kind: 'option', name: 'Odd weapons', default: option, choices },
    { id: 'lantern-warden', kind: 'class', name: 'Lantern Warden', progression, weaponProficiencyCategory: 'martial', weaponsAllowed: { mode: 'any' } },
    { id: 'bog-knight', kind: 'class', name: 'Bog knight', progression, weaponProficiencyCategory: 'martial', weaponsAllowed: { mode: 'list', ids: ['knife'] } },
    { id: 'mire-kin', kind: 'race', name: 'Mire-kin', weaponsAllowed: { mode: 'any', exclude: ['great-pike'], note: 'Small: no great pikes.' } },
    {
      id: 'fen-rules',
      kind: 'rulesSet',
      name: 'Fen rules',
      weaponProficiency: { option: 'drill', byCategory: { martial: { start: 2, gainEvery: 3, penalty: -3 } }, restrictedWeapons: { option: 'odd-weapons', note: '' } },
    },
    { id: 'knife', kind: 'item', name: 'Knife', ...pike, hands: 1 },
    { id: 'great-pike', kind: 'item', name: 'Great pike', ...pike },
  ];
  for (const { kind, ...data } of entries) {
    world.tables.library_entries.push({ id: `entry-${String(data.id)}`, pack_id: 'pack-fen', kind: String(kind), pack_entry_id: String(data.id), name: String(data.name), data });
  }
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { race_ref: 'mire-kin', classes: [{ classRef, level: 1, xp: 0 }], weapon_skills: [{ itemId: 'great-pike' }] });
  world.tables.inventory_lines.push({
    id: 'line-pike', campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: null, name: 'Great pike',
    category: 'weapon', weight_coin: 10, slots: null, stack: 1, qty: 1, container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '',
    item_data: pike, source_pack_id: 'pack-fen', source_entry_id: 'great-pike', charges_left: null,
    charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null, pinned: true, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1,
    created_at: '2026-11-18T10:00:00Z',
  });
  world.signInAs(sam);
}

async function wieldPike() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await within(await screen.findByRole('region', { name: 'Pinned' })).findByRole('button', { name: 'Wield Great pike' }));
}

const equipped = () => world.tables.inventory_lines[0]!.equipped;

describe('a weapon the race forbids, in hand (#2666)', () => {
  it.each(['lantern-warden', 'bog-knight'] as const)('option on, %s: Wield takes it and the attack counts the penalty once', async (classRef) => {
    pikeWorld({ option: 'on', classRef });
    await wieldPike();
    await waitFor(() => expect(equipped()).toBe(true));
    // +1 from the class, −3 once.
    await waitFor(() => expect(document.querySelector('main')?.textContent).toContain('d20 −2'));
  });

  it('option off: Wield refuses it with the race’s reason', async () => {
    pikeWorld({ option: 'off', classRef: 'lantern-warden' });
    await wieldPike();
    const title = await screen.findByText("Mire-kin can't use Great pike");
    expect(title.closest('.button-tip')?.textContent).toContain('Small: no great pikes.');
    expect(equipped()).toBe(false);
  });
});
