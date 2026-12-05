// @vitest-environment jsdom
// Gear in hand, and a magic twin follows its base (pp-5, pp-6; ticket #621; spec player-pack-loop, seam 2): the Player
// screen's At hand over an invented setting read by the setting reader. Invented rules and names only (hard rule 2).
// Purposes:
//   A torch with a weapon block goes in hand for a class whose list lacks it (its category, "gear", holds no "weapon"),
//   and its attack line shows once it is in hand.
//   A magic twin passes the class's list where its base passes, though the list names only the base (eq-1).
//   A magic twin is refused where the kindred's limit refuses its base, as the ordinary one is (eq-2).
//   A weapon rule for the base's category reaches the twin, whose own tags are only its own (eq-7).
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

const ENTRIES: Record<string, unknown>[] = [
  // A martial class whose list names the knife and the great pike only.
  { id: 'lantern-warden', kind: 'class', name: 'Lantern Warden', weaponProficiencyCategory: 'martial', weaponsAllowed: { mode: 'list', ids: ['knife', 'great-pike'] } },
  // A kindred that may not wield the great pike.
  { id: 'mire-kin', kind: 'race', name: 'Mire-kin', weaponsAllowed: { mode: 'any', exclude: ['great-pike'], note: 'Small: no great pikes.' } },
  { id: 'fen-rules', kind: 'rulesSet', name: 'Fen rules', weaponRules: [{ category: 'Reed-bow', classCategories: ['martial'] }] },
  // The bases.
  { id: 'knife', kind: 'item', name: 'Knife', category: 'weapon', slot: 'hand', hands: 1, weapon: { damage: '1d4' }, weaponTags: ['Melee'] },
  { id: 'great-pike', kind: 'item', name: 'Great pike', category: 'weapon', slot: 'hand', hands: 2, weapon: { damage: '1d10' }, weaponTags: ['Melee'] },
  { id: 'marsh-bow', kind: 'item', name: 'Marsh bow', category: 'weapon', slot: 'hand', hands: 2, weapon: { damage: '1d6' }, weaponTags: ['Reed-bow', 'Missile'] },
];

/** A line Wren carries, pinned At hand, not in hand: its pack id, its category and what the pack gives it. */
const line = (name: string, entryId: string, category: string, data: Record<string, unknown>) => ({ name, entryId, category, data });

/** Wren, a Mire-kin Lantern Warden, carrying the given lines, signed in as Wren's player. */
function wardenWorld(lines: ReturnType<typeof line>[]) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  for (const { kind, ...data } of ENTRIES) {
    world.tables.library_entries.push({ id: `entry-${String(data.id)}`, pack_id: 'pack-fen', kind: String(kind), pack_entry_id: String(data.id), name: String(data.name), data });
  }
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { race_ref: 'mire-kin', classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }] });
  for (const [i, l] of lines.entries()) {
    world.tables.inventory_lines.push({
      id: `line-${l.entryId}`, campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: null, name: l.name,
      category: l.category, weight_coin: 10, slots: null, stack: 1, qty: 1, container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '',
      item_data: l.data, source_pack_id: 'pack-fen', source_entry_id: l.entryId, charges_left: null,
      charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null, pinned: true, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1,
      created_at: `2026-11-18T10:00:0${i}Z`,
    });
  }
  world.signInAs(sam);
}

async function openAtHand() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return { user, atHand: within(await screen.findByRole('region', { name: 'At hand' })) };
}

const equipped = (entryId: string) => world.tables.inventory_lines.find((l) => l.source_entry_id === entryId)?.equipped;

describe('gear in hand, and a magic twin follows its base (pp-5, pp-6)', () => {
  it('a torch with a weapon block goes in hand though the class list lacks it, and its attack line shows', async () => {
    wardenWorld([line('Pitch torch', 'pitch-torch', 'gear', { slot: 'hand', hands: 1, weapon: { damage: '1d4' }, weaponTags: ['Melee'] })]);
    const { user, atHand } = await openAtHand();
    await user.click(await atHand.findByRole('button', { name: 'Wield Pitch torch' }));
    expect(await screen.findByText('Pitch torch in hand')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: /can't use Pitch torch/ })).toBeNull();
    expect(equipped('pitch-torch')).toBe(true);
    // Its attack line, as for any weapon in hand.
    await waitFor(() => expect(document.querySelector('main')?.textContent).toContain('d4 damage'));
  });

  it('a magic twin passes the class list that names only its base', async () => {
    wardenWorld([line('Moon knife', 'moon-knife', 'magic-weapon', { slot: 'hand', hands: 1, baseId: 'knife', weapon: { damage: '1d4' }, weaponTags: ['Melee', 'Silver'] })]);
    const { user, atHand } = await openAtHand();
    await user.click(await atHand.findByRole('button', { name: 'Wield Moon knife' }));
    expect(await screen.findByText('Moon knife in hand')).toBeTruthy();
    expect(equipped('moon-knife')).toBe(true);
  });

  it("a magic twin is refused where the kindred's limit refuses its base", async () => {
    wardenWorld([line('Bright pike', 'bright-pike', 'magic-weapon', { slot: 'hand', hands: 2, baseId: 'great-pike', weapon: { damage: '1d10' }, weaponTags: ['Melee'] })]);
    const { user, atHand } = await openAtHand();
    await user.click(await atHand.findByRole('button', { name: 'Wield Bright pike' }));
    const popup = await screen.findByRole('dialog', { name: "Mire-kin can't use Bright pike" });
    expect(popup.textContent).toContain('Small: no great pikes.');
    expect(equipped('bright-pike')).toBe(false);
  });

  it("a weapon rule for the base's category reaches the twin", async () => {
    wardenWorld([line('Bow of mist', 'bow-of-mist', 'magic-weapon', { slot: 'hand', hands: 2, baseId: 'marsh-bow', weapon: { damage: '1d6' }, weaponTags: ['Missile'] })]);
    const { user, atHand } = await openAtHand();
    await user.click(await atHand.findByRole('button', { name: 'Wield Bow of mist' }));
    expect(await screen.findByText('Bow of mist in hand')).toBeTruthy();
    expect(equipped('bow-of-mist')).toBe(true);
  });
});
