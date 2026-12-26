// @vitest-environment jsdom
// An item's spell-like power on the Player tab (loop 9a, RC-10 #988; docs/specs/player-tab.md, PLT3; page 99, 99-P2).
// Rendered on the stand-in database with the real commands. Invented names only (hard rule 2): Wren, a Reed scout,
// carries the Thornhilt blade (once a day it casts Unmake fear) and a Bone horn not yet known for what it is. Purposes:
//   1. The holder's Abilities book lists the blade's power, named "<item>: <power>", with its words; its star pins it.
//   2. Pinned, the power is a row at the left: its name, when its uses come back, its uses as plain embers, heard
//      "1 of 1 left today", and Use. Use spends one through `character.useAbility` with no toast (the ember shows it);
//      the log's Undo gives it back.
//   3. With none left, Use stays a button, spends nothing and says why in a pop-up (hard rule 10).
//   4. An unidentified item shows no power until the GM tells one; once told, its holder sees that one alone.
//   5. The rest's read counts a carried item's power, so its uses come back by `uses.per` as a class ability's.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { tellItem } from '../modules/inventory/inventory.ts';
import { tipSays } from '../testing/buttonTip.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { loadRestCharacters } from './NightRest.tsx';
import { registry } from './services.ts';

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
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const POWER = 'Thornhilt blade: Bolster courage';
const BOLSTER = { name: 'Bolster courage', note: 'Casts Unmake fear', uses: { count: 1, per: 'day' } };
const GEESE = { name: 'Call the geese', note: 'Three geese come', uses: { count: 2, per: 'rest' } };
const HUSH = { name: 'Hush the reeds', note: 'The reeds fall still', uses: { count: 1, per: 'day' } };

let campaign = '';
let wren = '';
let gm = '';
let player = '';

/** Wren carries the blade (identified, its power on its line) and the horn (unidentified: its face has no abilities). */
async function wrenWith({ pins = [] as { kind: string; key: string }[], spent = 0, open = true } = {}) {
  gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  player = sam;
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], saveCategories: [{ key: 'R', name: 'Save vs river' }] });
  entry('class', 'reed-scout', 'Reed scout', { progression: [{ level: 1, hitDice: '1d6', thac0: 19, saves: { R: 12 } }] });
  entry('item', 'thornhilt-blade', 'Thornhilt blade', { category: 'weapon', abilities: [BOLSTER] });
  entry('item', 'horn-07', 'Bone horn', { category: 'gear', startsUnidentified: true, abilities: [GEESE, HUSH] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { level: 1, hp_current: 6, hp_max: 6, fields: { STR: 10 }, classes: [{ classRef: 'reed-scout', level: 1, xp: 0 }] });
  world.tables.character_play.push({ actor_id: wren, campaign_id: campaign, prepared: [], spells_cast: {}, uses_spent: spent > 0 ? { [POWER]: spent } : {}, ac_override: null, form_id: null, pins, version: 1 });
  world.addMember(campaign, sam, 'player', wren);
  const line = (id: string, name: string, entryId: string, category: string, data: Record<string, unknown>, more: Record<string, unknown> = {}) =>
    world.tables.inventory_lines.push({
      id, campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: `entry-${entryId}`, name, category, weight_coin: 10, slots: null, stack: 1, qty: 1,
      container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: data, source_pack_id: 'pack-fen', source_entry_id: entryId,
      charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved',
      per_units: 1, version: 1, created_at: '2026-10-23T10:00:00Z', revealed_fields: [], ...more,
    });
  line('line-blade', 'Thornhilt blade', 'thornhilt-blade', 'weapon', { abilities: [BOLSTER] });
  line('line-horn', 'Bone horn', 'horn-07', 'gear', {}, { identified: false });
  if (!open) return null;
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return user;
}

/** Opens the Abilities book, by the Character tile. */
async function abilities(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Character' }));
  await user.click(await screen.findByRole('button', { name: 'Abilities' }));
  return within(await screen.findByRole('dialog', { name: 'Abilities' }));
}
const pinnedPowers = () => screen.queryByRole('list', { name: 'Pinned abilities' });

describe("an item's power in the Abilities book (RC-10; B2)", () => {
  it('lists the carried blade’s power with its words, and its star pins it', async () => {
    const user = (await wrenWith())!;
    const book = await abilities(user);
    // On a phone (as here) the names come first, then the chosen one's words.
    await user.click(book.getByRole('button', { name: POWER }));
    expect(book.getByText('Casts Unmake fear')).toBeTruthy();
    await user.click(book.getByRole('button', { name: 'Back to Abilities' }));
    await user.click(book.getByRole('button', { name: `Pin ${POWER} to top` }));
    await waitFor(() => expect(world.tables.character_play[0]!.pins).toEqual([{ kind: 'trait', key: POWER }]));
  });
});

describe("an item's power pinned to the Player tab (RC-10; 99-P2)", () => {
  // Purpose: the row shows the name, when its uses come back, a plain ember and Use; Use spends one with no toast (the
  // ember shows it), and the log's Undo gives it back.
  it('shows the name (heard "…, 1 of 1 left today"), "Back each day", a plain ember and Use; Use spends one with no toast, and the log’s Undo gives it back', async () => {
    const user = (await wrenWith({ pins: [{ kind: 'trait', key: POWER }] }))!;
    const list = await screen.findByRole('list', { name: 'Pinned abilities' });
    const block = within(list);
    const heard = () => list.querySelector('.hand-row__name')!;
    const marks = () => [...list.querySelectorAll('.embers--plain .embers__ember, .embers--plain .embers__spent')].map((m) => (m.classList.contains('embers__ember') ? 'ember' : 'ring'));
    // The count is embers; its words are heard only, right after the name.
    expect(heard().textContent).toBe(`${POWER}, 1 of 1 left today`);
    expect(heard().querySelector('.visually-hidden')!.textContent).toBe(', 1 of 1 left today');
    expect(list.querySelector('.hand-row__line')!.textContent).toBe('Back each day');
    expect(marks()).toEqual(['ember']);
    await user.click(block.getByRole('button', { name: `Use ${POWER}` }));
    await waitFor(() => expect(world.tables.character_play[0]!.uses_spent).toEqual({ [POWER]: 1 }));
    expect(world.tables.events.filter((e) => e.type === 'character.useAbility')).toHaveLength(1);
    await waitFor(() => expect(heard().textContent).toBe(`${POWER}, None of 1 left today`));
    expect(marks()).toEqual(['ring']);
    expect(screen.queryByText(`Used ${POWER}, 0 of 1 left`)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect((await undoNewestFromLog(world, { id: player, roles: { [campaign]: 'player' } }, campaign, 'character.useAbility')).ok).toBe(true);
    await waitFor(() => expect(world.tables.character_play[0]!.uses_spent).toEqual({}));
  });

  // Purpose: with none left, Use stays a button, spends nothing and says when the uses come back, in the pop-up from Use.
  it('with none left, Use stays a button, spends nothing and the pop-up from Use says when the uses come back', async () => {
    const user = (await wrenWith({ pins: [{ kind: 'trait', key: POWER }], spent: 1 }))!;
    const block = within(await screen.findByRole('list', { name: 'Pinned abilities' }));
    await user.click(block.getByRole('button', { name: `Use ${POWER}` }));
    const why = (await tipSays(`No uses of ${POWER} left.`)).closest('[role="status"]') as HTMLElement;
    expect(why.textContent).toContain('They come back each day.');
    expect(world.tables.events.filter((e) => e.type === 'character.useAbility')).toHaveLength(0);
  });

  it('is not among the pinned rows while unpinned', async () => {
    await wrenWith();
    await screen.findByRole('region', { name: 'Pinned' });
    expect(pinnedPowers()).toBeNull();
  });
});

describe('an unidentified item shows no power until the GM tells one (RC-10a; hard rule 5)', () => {
  it('the horn shows none; told its second ability, its holder sees that one alone', async () => {
    await wrenWith({ open: false });
    world.signInAs(gm);
    const told = await runCommand(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } }, tellItem, {
      line: { id: 'line-horn', carrier: { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: null, archived: false }, version: 1 },
      fact: 'ability:1',
    });
    expect(told.ok).toBe(true);
    expect((world.tables.inventory_lines.find((l) => l.id === 'line-horn')!.item_data as { abilities?: unknown }).abilities).toEqual([HUSH]);
    world.signInAs(player);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    const list = await abilities(user);
    expect(list.getByText('Bone horn: Hush the reeds')).toBeTruthy();
    expect(list.queryByText('Bone horn: Call the geese')).toBeNull();
  });

  it('before any tell, the horn gives no power', async () => {
    const user = (await wrenWith())!;
    const list = await abilities(user);
    expect(list.getByText(POWER)).toBeTruthy();
    expect(list.queryByText(/^Bone horn:/)).toBeNull();
  });
});

describe("the rest's read counts a carried item's power (RC-10; uses come back by uses.per)", () => {
  it('lists the blade’s power among Wren’s powers, with its uses and when they come back', async () => {
    await wrenWith({ open: false });
    world.signInAs(gm);
    const resters = await loadRestCharacters(world.db, null, [wren]);
    expect(resters?.[0]?.rest.powers).toEqual([{ name: POWER, uses: 1, refill: 'day' }]);
    expect(resters?.[0]?.items?.map((p) => p.name)).toEqual([POWER]);
  });
});
