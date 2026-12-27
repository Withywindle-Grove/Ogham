// @vitest-environment jsdom
// The Pack on creation's standard (plan m5b-players-screens-standard C; mockup players/01). Invented rules and names
// only (hard rule 2). Purposes:
//   The Pack draws no " · ", "›" or "▲": the places, a thing that waits, a thing's pop-up, its toasts and the stash.
//   The portrait says whose pack it is; the heading, for screen readers, takes the name's own possessive.
//   The Undo of a drop or a use puts back that thing, not another one dropped or used after it (#711).
//   Use one up (Fire, Drink) is its own command, logged; the last one leaves play and the log keeps a copy.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { watchMarks } from '../testing/markScan.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign = '';
let wren = '';
type User = ReturnType<typeof userEvent.setup>;

// The shared mark check (A's `watchMarks`, src/testing/markScan.ts): the Pack, its sheets and its toasts.
let marks: ReturnType<typeof watchMarks> | null = null;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.removeItem('grimoire.packOpen');
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  marks = watchMarks('section.pack, .pack-top, .pack-page, [role="dialog"], .toast');
});

afterEach(() => {
  marks?.stop();
  cleanup();
  vi.restoreAllMocks();
});

/** Wren in coin mode with the Fen rules' tiers and wand charges, and the given lines (a stash line has no actor). */
function fenWorld(lines: { name: string; stash?: boolean; extra?: Record<string, unknown> }[]) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('wren@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-fen-rules',
    pack_id: 'pack-fen',
    kind: 'rulesSet',
    pack_entry_id: 'fen-rules',
    name: 'Fen rules',
    data: {
      id: 'fen-rules',
      name: 'Fen rules',
      encumbrance: { mode: 'coin', coin: { maxLoadCoin: 1000, tiers: [{ label: 'Light', max: 400, movement: '40 ft', effect: 'Easy going' }, { label: 'Laden', max: 1000, movement: '20 ft' }], overMax: 'Stuck in the mud' } },
      magicItems: { charges: { wand: '2d6', hidden: false, rechargeable: false } },
    },
  });
  world.tables.library_entries.push({ id: 'entry-rushlight', pack_id: 'pack-fen', kind: 'lightType', pack_entry_id: 'rushlight', name: 'Rushlight', data: { id: 'rushlight', name: 'Rushlight', duration: 6, unit: 'turn', radius: '30 ft', consumed: true } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  for (const [i, l] of lines.entries()) {
    world.tables.inventory_lines.push({
      id: `line-${l.name.toLowerCase().replace(/\W+/g, '-')}`,
      campaign_id: campaign,
      actor_id: l.stash ? null : wren,
      location_id: l.stash ? `location-stash-${campaign}` : null,
      library_entry_id: null,
      name: l.name,
      category: 'gear',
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
      source_pack_id: null,
      source_entry_id: null,
      charges_left: null,
      charges_hidden: false,
      charges_used: 0,
      spent_shown: false,
      last_roll: null,
      pinned: false,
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

async function openPack(): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Pack');
  expect(await screen.findByRole('heading', { name: 'Wren’s pack' })).toBeTruthy();
  return user;
}

/** Opens a thing's pop-up from its row (#1875). */
async function openThing(user: User, name: string) {
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${name}`) }));
  return within(await screen.findByRole('dialog', { name }));
}

const line = (name: string) => world.tables.inventory_lines.find((l) => l.name === name);

describe('the Pack on the standard (plan m5b-players-screens-standard C)', () => {
  it('draws no middle dot, angle quote or plain ▲: the places, a thing that waits, a thing’s pop-up, its toasts and the stash', async () => {
    fenWorld([
      { name: 'Lantern', extra: { equipped: true, item_data: { slot: 'hand' } } },
      { name: 'Torch', extra: { qty: 6, stack: 6 } },
      { name: 'Glow wand', extra: { category: 'wand', charges_left: 0 } },
      { name: 'Coil of rope' },
      { name: 'Silver ewer', stash: true },
      { name: 'Strange key', extra: { approval: 'pending' } },
    ]);
    const user = await openPack();
    for (const name of ['Lantern', 'Torch', 'Glow wand', 'Strange key']) {
      await user.click((await openThing(user, name)).getByRole('button', { name: 'Close' }));
    }
    await user.click((await openThing(user, 'Coil of rope')).getByRole('button', { name: 'Drop Coil of rope' }));
    await screen.findByText('Dropped Coil of rope');
    // The Party Stash (#1881), opened from its tile on the Pack.
    await user.click(screen.getByRole('button', { name: /^Party Stash/ }));
    await screen.findByRole('button', { name: /^Silver ewer/ });
    expect([...marks!.found]).toEqual([]);
  });

  it('the portrait says whose pack it is, with no title in the bar; the heading is for screen readers only', async () => {
    fenWorld([{ name: 'Coil of rope' }]);
    await openPack();
    // The new page has the portrait in the title's place (100-P1).
    expect(document.querySelector('.top-row__title')).toBeNull();
    expect(screen.getByRole('button', { name: 'Wren, open the Player tab' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Wren’s pack' }).className).toBe('visually-hidden');
  });

  // A name ending in "s" takes a bare apostrophe in the Pack's heading: "Wardens’ pack", never "Wardens’s pack" (Home One
  // audit of #50 round 3, finding 1).
  it('a name ending in "s" reads "Wren of the Lantern Wardens’ pack" in the heading', async () => {
    fenWorld([{ name: 'Coil of rope' }]);
    world.tables.actors.find((a) => a.id === wren)!.name = 'Wren of the Lantern Wardens';
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Pack');
    expect(await screen.findByRole('heading', { name: 'Wren of the Lantern Wardens’ pack' })).toBeTruthy();
  });

  // Purpose (#711): the drop toast's Undo brings back the rope it dropped, not a lamp dropped after it.
  it('Undo on the rope’s drop leaves a later drop of another thing as it is', async () => {
    fenWorld([{ name: 'Coil of rope' }, { name: 'Hooded lamp' }]);
    const user = await openPack();
    await user.click((await openThing(user, 'Coil of rope')).getByRole('button', { name: 'Drop Coil of rope' }));
    expect(await screen.findByText('Dropped Coil of rope')).toBeTruthy();
    // Meanwhile the same player drops the lamp (another row, the same kind of change), after the rope.
    const { runCommand } = await import('../core/commands.ts');
    const { createAppRegistry } = await import('./commandRegistry.ts');
    const { removeItem } = await import('../modules/inventory/inventory.ts');
    const sam = String(world.tables.actors.find((a) => a.id === wren)!.owner_user_id);
    const carrier = { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false };
    const lamp = line('Hooded lamp')!;
    expect(await runCommand(createAppRegistry(), world.db, { id: sam, roles: { [campaign]: 'player' } }, removeItem, { line: { id: String(lamp.id), carrier, version: Number(lamp.version) }, qty: 1, of: 1 })).toMatchObject({ ok: true });
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(line('Coil of rope')).toMatchObject({ actor_id: wren }));
    expect(line('Hooded lamp')).toBeUndefined();
  });

  // Purpose (page 92 part 2, 92-7): Fire counts the stack down by one in its own logged command, and the row's count
  // shows it, so no toast; the log keeps its Undo.
  it('use one up: Fire counts a stack down by one, logged, and the row shows it with no toast', async () => {
    fenWorld([{ name: 'Reed arrows', extra: { pinned: true, category: 'ammunition', qty: 18, stack: 20 } }]);
    const user = await openPack();
    await user.click((await openThing(user, 'Reed arrows')).getByRole('button', { name: 'Fire Reed arrows' }));
    await waitFor(() => expect(line('Reed arrows')).toMatchObject({ qty: 17 }));
    // Its own command, item.use (Design on #552), never a drop.
    expect(world.tables.events.some((e) => e.type === 'item.use')).toBe(true);
    expect(world.tables.events.some((e) => e.type === 'inventory.remove')).toBe(false);
    expect((await screen.findAllByText(/×17/)).length).toBeGreaterThan(0);
    expect(screen.queryByText('Fired Reed arrows, 17 left')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  // Purpose (#711): the toast's Undo after the last arrow puts back that arrow, not a dart used after it from another
  // row (only the last of a stack keeps its toast, page 92 part 2, 92-9).
  it('Undo on the last arrow’s use leaves a later use of the darts as it is', async () => {
    fenWorld([
      { name: 'Reed arrows', extra: { pinned: true, category: 'ammunition', qty: 1, stack: 20 } },
      { name: 'Bog darts', extra: { pinned: true, category: 'ammunition', qty: 9, stack: 20 } },
    ]);
    const user = await openPack();
    await user.click((await openThing(user, 'Reed arrows')).getByRole('button', { name: 'Fire Reed arrows' }));
    await waitFor(() => expect(line('Reed arrows')).toBeUndefined());
    expect(await screen.findByRole('button', { name: 'Undo' })).toBeTruthy();
    // Meanwhile the same player uses a dart (another row, the same kind of change), after the arrow.
    const { runCommand } = await import('../core/commands.ts');
    const { createAppRegistry } = await import('./commandRegistry.ts');
    const { useItem } = await import('../modules/inventory/inventory.ts');
    const sam = String(world.tables.actors.find((a) => a.id === wren)!.owner_user_id);
    const carrier = { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false };
    const darts = line('Bog darts')!;
    expect(await runCommand(createAppRegistry(), world.db, { id: sam, roles: { [campaign]: 'player' } }, useItem, { line: { id: String(darts.id), carrier, version: Number(darts.version) }, of: 9, verb: 'Fire' })).toMatchObject({ ok: true });
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(line('Reed arrows')).toMatchObject({ qty: 1 }));
    expect(line('Bog darts')).toMatchObject({ qty: 8 });
  });

  it('use one up: drinking the last draught takes it out of play, the log keeps a copy, and Undo brings it back', async () => {
    fenWorld([{ name: 'Moss draught', extra: { pinned: true, category: 'potion' } }]);
    const user = await openPack();
    await user.click((await openThing(user, 'Moss draught')).getByRole('button', { name: 'Drink Moss draught' }));
    await waitFor(() => expect(line('Moss draught')).toBeUndefined());
    // Hard rule 4: the line is deleted and the log keeps a copy.
    const gone = world.tables.events.find((e) => e.type === 'item.use' && e.after === null);
    expect(gone?.before).toMatchObject({ name: 'Moss draught' });
    expect(await screen.findByText('Drank the last Moss draught')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(line('Moss draught')).toMatchObject({ actor_id: wren }));
  });});
