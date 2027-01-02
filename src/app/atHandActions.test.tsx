// @vitest-environment jsdom
// A weapon's ways of use in its pop-up on the Pack page (ruling m5b-at-hand-actions-2026-11-08, ah-1 … ah-4). Invented
// rules and names only (hard rule 2). Purposes:
//   A weapon both melee and missile has the app's Grip; a stack, and a weapon with one grip of the pack's, have none.
//   A rule that sets every weapon's die, with a patch's change to it, is the die the pop-up rolls, whichever the grip.
//   When a stack is spent the mode stays disengaged, even with another kind in the pack: the pop-up says "Nothing chosen".
//   The pop-up names what the attack inflicts (applies.conditionId) with the condition's brief effect (Design on #569).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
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
let wren = '';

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

const REED_BOW = {
  slot: 'hand',
  hands: 2,
  weapon: {
    damage: '1d6',
    qualities: ['Missile'],
    modes: {
      button: 'quiver',
      list: [
        { id: 'reed', name: 'Reed arrows', draws: { itemId: 'reed-arrows' } },
        { id: 'bone', name: 'Bone-tipped arrows', draws: { itemId: 'bone-arrows' }, note: 'counts as bone' },
        { id: 'ember', name: 'Ember arrows', draws: { itemId: 'ember-arrows' }, damage: '1d8' },
      ],
    },
  },
};

/** Wren with the given lines (each pinned unless it says otherwise), signed in as Wren's player; the Fen rules' sting. */
function fenWorld(lines: { name: string; extra?: Record<string, unknown> }[]) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({ id: 'entry-fen-sting', pack_id: 'pack-fen', kind: 'condition', pack_entry_id: 'fen-sting', name: 'Fen sting', data: { id: 'fen-sting', name: 'Fen sting', notes: 'Slow for a turn' } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  for (const [i, l] of lines.entries()) {
    world.tables.inventory_lines.push({
      id: `line-${l.name.toLowerCase().replace(/\W+/g, '-')}`,
      campaign_id: campaign,
      actor_id: wren,
      location_id: null,
      library_entry_id: null,
      name: l.name,
      category: 'weapon',
      weight_coin: 10,
      slots: null,
      stack: 1,
      qty: 1,
      container_line_id: null,
      equipped: false,
      how_got: 'found',
      cost: '',
      notes: '',
      item_data: {},
      source_pack_id: 'pack-fen',
      source_entry_id: null,
      charges_left: null,
      charges_hidden: false,
      charges_used: 0,
      spent_shown: false,
      last_roll: null,
      pinned: true,
      at_hand_hidden: false,
      approval: 'approved',
      per_units: 1,
      version: 1,
      created_at: `2026-10-23T10:00:0${i}Z`,
      ...l.extra,
    });
  }
  world.signInAs(sam);
}

const arrows = (name: string, id: string, qty: number) => ({ name, extra: { category: 'ammunition', pinned: false, qty, stack: 20, weight_coin: 1, source_entry_id: id } });
const bow = (extra: Record<string, unknown> = {}) => ({ name: 'Reed bow', extra: { equipped: true, item_data: REED_BOW, ...extra } });

async function openPack() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Pack');
  await screen.findByRole('heading', { name: 'Wren’s pack' });
  return user;
}

/** Opens a thing's pop-up from its row on the Pack page. */
async function openThing(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${name}`) }));
  return screen.findByRole('dialog', { name });
}
const ways = (popUp: HTMLElement, label: string) => within(within(popUp).getByRole('group', { name: label })).getAllByRole('button').map((b) => b.textContent);
/** The pop-up's one roll: the fen rules here give no to-hit, so it is the damage. */
const figure = (popUp: HTMLElement) => [...popUp.querySelectorAll('.item-popup__figure')].map((f) => f.textContent).join(', ');
const left = (popUp: HTMLElement) => popUp.querySelector('.thing-popup__left')?.textContent?.trim();
const line = (name: string) => world.tables.inventory_lines.find((l) => l.name === name);

describe('At hand weapon actions (ah-1 … ah-4)', () => {
  it('a weapon both melee and missile with no pack grip gets Grip (Held, Thrown); a stack of darts and a lone grip get none and keep their lines', async () => {
    // #1174 (Francis 2026-12-11): the app's Grip only where the row can carry its button (Attack or Wield). A stack's
    // action is Use, and a lone pack grip has no button (ah-4), so neither is split by kind (review of #1176, Important 1).
    const BOTH = { slot: 'hand', weaponTags: ['Melee', 'Missile'], weapon: { damage: '1d6', qualities: ['Melee', 'Missile'] } };
    const LONE = { ...BOTH, weapon: { ...BOTH.weapon, modes: { button: 'grip', list: [{ id: 'one', name: 'One hand' }] } } };
    fenWorld([
      { name: 'Fen javelin', extra: { equipped: true, item_data: BOTH } },
      { name: 'Reed darts', extra: { qty: 6, stack: 10, item_data: BOTH } },
      { name: 'Eel hook', extra: { item_data: LONE } },
    ]);
    const user = await openPack();
    const javelin = await openThing(user, 'Fen javelin');
    expect(ways(javelin, 'Grip')).toEqual(['Held', 'Thrown']);
    expect(within(javelin).getByRole('button', { name: 'Held' }).getAttribute('aria-pressed')).toBe('true');
    for (const name of ['Reed darts', 'Eel hook']) {
      await user.keyboard('{Escape}');
      expect(within(await openThing(user, name)).queryByRole('group', { name: 'Grip' })).toBeNull();
    }
  });
  it('with a rule’s every-weapon die and a patch’s −1 on damage, the pop-up rolls the die with the −1, whichever the grip', async () => {
    // of-8 with of-13 (play.ts weaponFigures, `damageDelta`): "all weapons d4" with Bone's −1 is d4 −1 in the pop-up in
    // each grip, not the plain rule die, and no side of the switch says a die of its own.
    const GRIP = { slot: 'hand', weapon: { damage: '1d8', modes: { button: 'grip', list: [{ id: 'one', name: 'One hand' }, { id: 'two', name: 'Two hands', damage: '1d10' }] } } };
    fenWorld([{ name: 'Fen lance', extra: { equipped: true, item_data: GRIP, source_entry_id: 'fen-lance' } }]);
    world.tables.library_entries.push(
      // The lance's own entry: a patch on a category that no entry has is the GM's (#1777).
      { id: 'entry-fen-lance', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'fen-lance', name: 'Fen lance', data: { id: 'fen-lance', name: 'Fen lance', category: 'weapon', ...GRIP } },
      { id: 'entry-fen-rules', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen', name: 'Fen', data: { id: 'fen', name: 'Fen', attack: { weaponDamage: '1d4' } } },
      { id: 'entry-fen-metals', pack_id: 'pack-fen', kind: 'option', pack_entry_id: 'metals', name: 'Metals', data: { id: 'metals', name: 'Metals', choices: [{ id: 'bone', name: 'Bone' }] } },
      { id: 'entry-fen-bone', pack_id: 'pack-fen', kind: 'patch', pack_entry_id: 'bone-blades', name: 'Bone blades', data: { id: 'bone-blades', byOption: 'metals=bone', match: { kind: 'item', category: 'weapon' }, change: { 'weapon.damage': { delta: -1 } } } },
    );
    world.tables.campaign_packs[0]!.option_choices = { metals: 'bone' };
    const user = await openPack();
    const lance = await openThing(user, 'Fen lance');
    expect(ways(lance, 'Grip')).toHaveLength(2);
    // Neither side says a die of the book's, and each way rolls the rule's die with the −1.
    expect(ways(lance, 'Grip').join(' ')).not.toMatch(/d8|d10/);
    expect(figure(lance)).toBe('d4 −1 damage');
    await user.click(within(lance).getByRole('button', { name: /^Two hands/ }));
    await waitFor(() => expect(within(lance).getByRole('button', { name: /^Two hands/ }).getAttribute('aria-pressed')).toBe('true'));
    expect(figure(lance)).toBe('d4 −1 damage');
  });

  // Purpose (review of #784, finding 5; #561): in play the rule's every-weapon die reads the item's category through its
  // base, as the class's list does: an heirloom on a weapon base takes the rule's die.
  it('an item on a weapon base, its own category not a weapon one, takes the rule’s die in play', async () => {
    fenWorld([{ name: 'Fen heirloom', extra: { category: 'heirloom', equipped: true, item_data: { baseId: 'fen-spear', weapon: { damage: '1d8' } } } }]);
    world.tables.library_entries.push(
      { id: 'entry-fen-rules', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen', name: 'Fen', data: { id: 'fen', name: 'Fen', attack: { weaponDamage: '1d4' } } },
      { id: 'entry-fen-spear', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'fen-spear', name: 'Fen spear', data: { id: 'fen-spear', name: 'Fen spear', category: 'weapon', weapon: { damage: '1d6' } } },
    );
    const heirloom = await openThing(await openPack(), 'Fen heirloom');
    expect(figure(heirloom)).toBe('d4 damage');
    expect(heirloom.textContent).not.toContain('d8');
  });

  // The toast's Undo is tapped while the toast stands: any tap elsewhere closes it (page 92 part 2, ⚑ 9). The stack is
  // then spent again to see Attack explain.
  it('a spent stack disengages the mode: the toast and the line say so, its Undo brings it back; spent again, the pop-up offers the kinds left', async () => {
    fenWorld([bow({ mode_id: 'bone' }), arrows('Reed arrows', 'reed-arrows', 18), arrows('Bone-tipped arrows', 'bone-arrows', 1)]);
    const user = await openPack();
    const fire = async () => user.click(within(await openThing(user, 'Reed bow')).getByRole('button', { name: 'Fire one from Reed bow' }));
    await fire();
    await waitFor(() => expect(line('Bone-tipped arrows')).toBeUndefined());
    // The chosen mode stays stored: spent, not cleared (Design on #569, round 3).
    expect(line('Reed bow')).toMatchObject({ mode_id: 'bone' });
    const uses = world.tables.events.filter((e) => e.type === 'item.use');
    expect(new Set(uses.map((e) => e.request_id)).size).toBe(1);
    expect(await screen.findByText('Fired the last Bone-tipped arrows. Quiver: nothing chosen')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(line('Bone-tipped arrows')).toMatchObject({ qty: 1 }));
    await waitFor(() => expect(line('Reed bow')).toMatchObject({ mode_id: 'bone' }));
    expect(left(await openThing(user, 'Reed bow'))).toBe('Bone-tipped arrows');
    await user.keyboard('{Escape}');
    // Spent again: nothing to fire, and the one kind left is there to pick.
    await fire();
    await waitFor(() => expect(line('Bone-tipped arrows')).toBeUndefined());
    const empty = await openThing(user, 'Reed bow');
    expect(left(empty)).toBe('Nothing chosen');
    expect(ways(empty, 'Quiver')).toEqual(['Reed arrows']);
    await user.click(within(empty).getByRole('button', { name: 'Reed arrows' }));
    await waitFor(() => expect(line('Reed bow')).toMatchObject({ mode_id: 'reed' }));
  });

  // Purpose (#1964): a stored mode used up, then an unidentified stack of the same kind is found: the bow's pop-up
  // reads as it did before the find ("Nothing chosen"), its Quiver does not offer the mode, and nothing shows its damage.
  it('a used up mode still reads as nothing chosen when an unidentified stack of it is found', async () => {
    const found = arrows('Grey-fletched arrows', 'ember-arrows', 2);
    fenWorld([bow({ mode_id: 'ember' }), arrows('Reed arrows', 'reed-arrows', 3), { ...found, extra: { ...found.extra, identified: false, item_data: { baseId: 'reed-arrows' } } }]);
    const user = await openPack();
    const popUp = await openThing(user, 'Reed bow');
    expect(left(popUp)).toBe('Nothing chosen');
    expect(ways(popUp, 'Quiver')).toEqual(['Reed arrows']);
    expect(document.body.textContent).not.toMatch(/ember|d8/i);
  });

  it('the weapon’s pop-up names what the attack inflicts, with the condition’s brief effect', async () => {
    fenWorld([{ name: 'Sting spear', extra: { equipped: true, item_data: { slot: 'hand', applies: { conditionId: 'fen-sting', save: 'poison' }, weapon: { damage: '1d6' } } } }]);
    const spear = await openThing(await openPack(), 'Sting spear');
    expect([...spear.querySelectorAll('.book-line')].map((l) => l.textContent)).toContain('Inflicts Fen sting. Slow for a turn');
  });
});
