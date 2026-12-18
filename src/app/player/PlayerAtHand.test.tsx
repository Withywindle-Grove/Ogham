// @vitest-environment jsdom
// dec-13 C9 (docs/plans/dec-13-the-player-screen.md; ps-9, frames P1 and P2 of december/14, approved 2026-11-14): the
// light on the Player tab; from la-5 (page 79, 79-11, approved 2026-12-09) in its own tile beside the level, above At
// hand. Against the shared P1-like character (Brannoch, the storm lantern lit with 4 of 6 turns left, three flasks of
// lamp oil, the spear in hand, the eel knife pinned). Invented names only. Purposes:
//   The light sits in its tile, and the Player screen has no "Light" heading and no Light section, lit or not (lt-4).
//   The light's line carries the count of refills ("Lit, 4 turns left. 3 refills left"), its ring the tap "Put out"
//   (lt-1; no lit toggle), Refill at its row's end (beside or under the name per width, light-tap.spec.ts), no Keep lit
//   (#1132).
//   The light's tile comes before At hand's own rows (the pinned knife), after the weapon in hand (79-11),
//   and a pinned trait no longer joins At hand (euf-3, row P3 of plans/test-feedback-2026-11-19; page 28): it is a block
//   in the right column's list instead.
//   While the lantern burns its item row is left out, so the light's name opens the lantern's sheet (Unpin and all).
//   A lit lantern held in hand shows once: the light's row, never a second row with Put out.
//   With nothing else at hand, the light still shows in its tile, lit or not, and there is no At hand heading.
//   Put out with its ring, the light stays in its tile, not lit, its ring over "Light" (page 35, 35B); its own item row
//   is still left out and its name still opens its sheet. With another light, "No light lit" (⚑ 3).
//   A light that can't be read says so in its tile, with no "Light" heading, also with nothing else at hand (⚑ 6, B;
//   page 37, 37C).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../../testing/layoutP1Character.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';
import type { CharacterLightView } from '../LightSection.tsx';
import { PlayerAtHand } from './PlayerAtHand.tsx';
import { openTab } from '../../testing/playerTabs.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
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

/** The character's own light can't be read while `failing` says so (as when offline). */
function lightReadsFail(failing: () => boolean) {
  // A fresh world each test, so the read is swapped in place (the database's own types run too deep for a spy here).
  const stand = world.db as unknown as { from: (table: string) => unknown };
  const read = stand.from.bind(world.db);
  stand.from = (table: string) => {
    const query = read(table) as { select: (c: string) => { eq: (col: string, v: unknown) => unknown } };
    if (table !== 'character_lights') return query;
    const select = query.select.bind(query);
    query.select = (c: string) => {
      const q = select(c);
      const eq = q.eq.bind(q);
      q.eq = (col: string, v: unknown) =>
        col === 'actor_id' && failing() ? { maybeSingle: () => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) } : eq(col, v);
      return q;
    };
    return query;
  };
}

const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

/** The GM's view of Brannoch's Player tab, from the Players row's View sheet (as gmViewAsPlayer.test.tsx opens it). */
async function inGmView(gm: string) {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await openTab(user, /^Players/);
  await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  return user;
}

/** Brannoch, as the layout page's ?p1=1 makes him; `change` adjusts his pack lines before the screen opens. */
async function brannoch(change: (lines: FakeWorld['tables']['inventory_lines']) => void = () => undefined) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack });
  change(world.tables.inventory_lines);
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  const light = await waitFor(() => lightTile());
  await within(light).findByRole('button', { name: 'Put out Storm lantern' });
  return { user, light, left: column(), atHand: () => screen.getByRole('region', { name: 'At hand' }) };
}

/** The Player tab's left column: the tiles and At hand. */
const column = () => document.querySelector<HTMLElement>('.player__pane--play')!;

/** The light's tile, beside the level and above At hand (la-5, 79-11). */
function lightTile(): HTMLElement {
  const tile = document.querySelector<HTMLElement>('.player-tiles__light');
  if (!tile || tile.childElementCount === 0) throw new Error('no light tile yet');
  return tile;
}

/** Where `el` stands in the left column's reading order. */
const order = (el: Element) => [...document.querySelectorAll('*')].indexOf(el);

const lineOf = (lines: FakeWorld['tables']['inventory_lines'], id: string) => lines.find((l) => l.id === id)!;

describe('the light on the Player tab (dec-13 C9; its tile, la-5)', () => {
  // Purpose: the light sits in its tile, and there is no "Light" heading and no Light section, lit, not lit or several.
  it('sits in its tile with no Light heading, lit or not', async () => {
    const { user, light } = await brannoch((lines) => {
      lines.push({ ...lineOf(lines, 'line-p1-lantern'), id: 'line-p1-lamp', name: 'Hand lamp', created_at: '2026-11-15T09:00:59Z' });
    });
    const noHeading = () => {
      expect(screen.queryByRole('region', { name: 'Light' })).toBeNull();
      expect(screen.queryByRole('heading', { name: 'Light' })).toBeNull();
    };
    expect(within(light).getByText('Lit, 4 turns left. 3 refills left')).toBeTruthy();
    noHeading();
    // Put out with a second light in the pack: "No light lit" and "Light…" in the tile (⚑ 3), still no heading.
    await user.click(within(light).getByRole('button', { name: 'Put out Storm lantern' }));
    expect(await within(lightTile()).findByRole('button', { name: 'Light: choose which' })).toBeTruthy();
    expect(within(lightTile()).getByText('No light lit')).toBeTruthy();
    noHeading();
  });

  // Purpose: the light's line carries the count of refills, with its ring the tap and Refill in its tile; no Keep lit
  // (#1132).
  it('reads the refills in its line, with its ring the tap and Refill, and no Keep lit', async () => {
    const { light } = await brannoch();
    const inHand = within(light);
    expect(inHand.getByText('Lit, 4 turns left. 3 refills left')).toBeTruthy();
    expect(inHand.getByRole('button', { name: 'Put out Storm lantern' }).textContent).toBe('Put out');
    expect(inHand.queryByRole('switch', { name: 'Storm lantern: lit' })).toBeNull();
    expect(inHand.queryByRole('switch', { name: 'Keep lit' })).toBeNull();
    expect(inHand.getByRole('button', { name: 'Refill' })).toBeTruthy();
    // Refill's button carries only its word: the count is in the line.
    expect(inHand.queryByRole('button', { name: /Refill \(/ })).toBeNull();
  });

  // Purpose: the light's tile comes after the weapon in hand and before At hand's own rows, the pinned knife (79-11).
  it("comes after the weapon in hand and before At hand's own rows", async () => {
    const { light, atHand } = await brannoch();
    const ring = within(light).getByRole('button', { name: 'Put out Storm lantern' });
    expect(order(screen.getByRole('region', { name: 'Weapon in hand' }))).toBeLessThan(order(ring));
    expect(order(ring)).toBeLessThan(order(within(atHand()).getAllByRole('button', { name: /^Eel knife/ })[0]!));
  });

  // Purpose: a lit lantern held in hand shows once: the light's row, never a second row with Put out.
  it('shows a lantern held in hand once, with no Put out', async () => {
    await brannoch((lines) => {
      lineOf(lines, 'line-p1-lantern').equipped = true;
    });
    const column = document.querySelector<HTMLElement>('.player__pane--play')!;
    expect(within(column).getAllByText('Storm lantern')).toHaveLength(1);
    // One Put out: the light's ring, never the item row's.
    expect(within(column).getAllByRole('button', { name: /Put out/ }).map((b) => b.className)).toEqual(['status-ring-tap']);
  });

  // Purpose: with nothing else at hand, the light still shows in its tile, lit and then not lit, and At hand is gone.
  it('stands in its tile when nothing else is at hand, lit or not, with no At hand', async () => {
    const { user, light } = await brannoch((lines) => {
      lineOf(lines, 'line-p1-spear').equipped = false;
      lineOf(lines, 'line-p1-knife').pinned = false;
    });
    expect(screen.queryByRole('region', { name: 'At hand' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Reed spear|^Eel knife/ })).toBeNull();
    expect(within(light).getByText('Lit, 4 turns left. 3 refills left')).toBeTruthy();
    await user.click(within(light).getByRole('button', { name: 'Put out Storm lantern' }));
    expect(await within(lightTile()).findByText('Not lit. 4 turns left. 3 refills left')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'At hand' })).toBeNull();
  });

  // Purpose: put out with its ring, the light stays in its tile, not lit (35B), its own item row still left out, its
  // name still opening its sheet.
  it('stays in its place, not lit, when put out, and its name still opens its sheet', async () => {
    const { user, light } = await brannoch((lines) => {
      lineOf(lines, 'line-p1-lantern').pinned = true;
    });
    const placeOf = (section: HTMLElement) => {
      const block = section.querySelector('.light-block--at-hand')!;
      return [...block.parentElement!.children].indexOf(block);
    };
    const place = placeOf(light);
    await user.click(within(light).getByRole('button', { name: 'Put out Storm lantern' }));
    const section = lightTile();
    const ring = await within(section).findByRole('button', { name: 'Light Storm lantern' });
    expect(ring.textContent).toBe('Light');
    expect(within(section).getByText('Not lit. 4 turns left. 3 refills left')).toBeTruthy();
    expect(placeOf(section)).toBe(place);
    // Once: no item row of its own, no Light button but the ring's.
    expect(within(section).getAllByText('Storm lantern')).toHaveLength(1);
    expect(within(section).getAllByRole('button', { name: /^Light / })).toEqual([ring]);
    await user.click(within(section).getByRole('button', { name: 'Storm lantern' }));
    expect(within(await screen.findByRole('dialog', { name: 'Storm lantern' })).getByRole('button', { name: 'Unpin' })).toBeTruthy();
  });
  // Purpose: a light that can't be read says so in its tile, with no "Light" heading. On a player's own screen the light
  // comes in the campaign store's one read and cannot fail alone (perf P3b; no answer keeps the last content, pst-4):
  // the light's own read is the GM's view of the player's, as here.
  it("says the light couldn't be read in its tile, with no heading", async () => {
    lightReadsFail(() => true);
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    await addP1Character(world, { gm, sam, fenPack });
    await inGmView(gm);
    const alert = await waitFor(() => within(lightTile()).getByRole('alert'));
    expect(alert.textContent).toBe("Couldn't load the light. Check your connection and try again.");
    expect(within(lightTile()).getByRole('button', { name: 'Try again' })).toBeTruthy();
    const atHand = await screen.findByRole('region', { name: 'At hand' });
    expect(order(alert)).toBeLessThan(order(within(atHand).getAllByRole('button', { name: /^Eel knife/ })[0]!));
    expect(screen.queryByRole('region', { name: 'Light' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Light' })).toBeNull();
  });

  // Purpose: with nothing else at hand, the light that can't be read still says so in its tile (in the GM's view of
  // the player, where the light has its own read; above), and there is no At hand.
  it("says the light's error in its tile when nothing else is at hand", async () => {
    lightReadsFail(() => true);
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    await addP1Character(world, { gm, sam, fenPack, head: 'bare' });
    await inGmView(gm);
    expect(await waitFor(() => within(lightTile()).getByRole('button', { name: 'Try again' }))).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'At hand' })).toBeNull();
  });

  // Purpose: the light's tile, then At hand's items; a pinned trait with uses is in the right column's list and not in
  // At hand (euf-3).
  it('puts the light before the items, and a pinned trait in the right column’s list, not At hand', async () => {
    const { light, atHand } = await brannoch(() => {
      world.tables.character_play[0]!.pins = [{ kind: 'trait', key: 'Steady flame' }];
    });
    const ring = within(light).getByRole('button', { name: 'Put out Storm lantern' });
    expect(order(ring)).toBeLessThan(order(within(atHand()).getAllByRole('button', { name: /^Eel knife/ })[0]!));
    const list = await screen.findByRole('region', { name: 'Abilities and traits' });
    const block = await waitFor(() => list.querySelector('.pinned-box--block') as HTMLElement);
    expect(within(block).getByRole('button', { name: 'Use Steady flame' })).toBeTruthy();
    expect(within(atHand()).queryByRole('button', { name: 'Use Steady flame' })).toBeNull();
  });

  // Purpose: while the lantern burns its row is left out, so the light's name opens the lantern's item sheet, with Unpin.
  it("opens the lantern's sheet from the light's name, with Unpin when it's pinned", async () => {
    const { user, light } = await brannoch((lines) => {
      lineOf(lines, 'line-p1-lantern').pinned = true;
    });
    // The lantern still shows once: the light's name, no item row of its own.
    expect(within(document.querySelector<HTMLElement>('.player__pane--play')!).getAllByText('Storm lantern')).toHaveLength(1);
    await user.click(within(light).getByRole('button', { name: 'Storm lantern' }));
    const sheet = await screen.findByRole('dialog', { name: 'Storm lantern' });
    expect(within(sheet).getByRole('button', { name: 'Unpin' })).toBeTruthy();
  });

  // Purpose (Player sitting piece 9, frame 47-3, pss-17): a burning light that is At hand itself (pinned) and has charges
  // shows once: the light's row, its ring with Use beside it, the charges at the end of its line (D1); no item row of
  // its own, and the light still comes after At hand's own rows (the pinned Eel knife; pss-16).
  it('draws a pinned lit light with charges as one row: the ring, its line with the charges, and Use', async () => {
    const { atHand } = await brannoch((lines) => {
      const lantern = lineOf(lines, 'line-p1-lantern');
      lantern.pinned = true;
      lantern.item_data = { lightTypeId: 'storm-lantern', charges: { initial: 3 } };
      lantern.charges_left = 2;
    });
    const left = column();
    expect(within(left).getAllByText('Storm lantern')).toHaveLength(1);
    const use = within(left).getByRole('button', { name: 'Use a charge of Storm lantern' });
    const light = use.closest('.light-block')!;
    expect(light).not.toBeNull();
    expect(within(light as HTMLElement).getByRole('button', { name: 'Put out Storm lantern' })).toBeTruthy();
    expect(within(light as HTMLElement).getByText('Lit, 4 turns left. 3 refills left. 2 of 3 charges')).toBeTruthy();
    // In the light's tile, before At hand's own rows (79-11).
    expect(lightTile().contains(use)).toBe(true);
    expect(order(use)).toBeLessThan(order(within(atHand()).getAllByRole('button', { name: /^Eel knife/ })[0]!));
    // Its ring is the only Put out, and there's one Use.
    expect(within(left).getAllByRole('button', { name: /^(Put out|Light) / }).map((b) => b.className)).toEqual(['status-ring-tap']);
    expect(within(left).getAllByRole('button', { name: /^Use a charge/ })).toHaveLength(1);
  });

  // Purpose (piece 9; finding 9, ruled "A"): Use on the light's row spends a charge with its toast and Undo; with none
  // left it stays a button and says why.
  it("spends a charge from the light's row, with Undo", async () => {
    const { user, left } = await brannoch((lines) => {
      const lantern = lineOf(lines, 'line-p1-lantern');
      lantern.pinned = true;
      lantern.item_data = { lightTypeId: 'storm-lantern', charges: { initial: 3 } };
      lantern.charges_left = 1;
    });
    const lantern = () => lineOf(world.tables.inventory_lines, 'line-p1-lantern');
    await user.click(within(left).getByRole('button', { name: 'Use a charge of Storm lantern' }));
    await waitFor(() => expect(lantern().charges_left).toBe(0));
    expect(await screen.findByText('Used a charge of Storm lantern.')).toBeTruthy();
    expect(await within(left).findByText('Lit, 4 turns left. 3 refills left. 0 left, spent')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(lantern().charges_left).toBe(1));
  });

  // Purpose (page 92 part 2, 92-T, 92-8; review Important 5, #1357): the refusal is the pop-up from Use, not a toast
  // and not the centred pop-up (At hand's note, #1338).
  it("with no charge left, Use on the light's row stays a button and says why in the pop-up from it, not a toast", async () => {
    const { user, left } = await brannoch((lines) => {
      const lantern = lineOf(lines, 'line-p1-lantern');
      lantern.pinned = true;
      lantern.item_data = { lightTypeId: 'storm-lantern', charges: { initial: 3 } };
      lantern.charges_left = 0;
    });
    await user.click(within(left).getByRole('button', { name: 'Use a charge of Storm lantern' }));
    expect(await screen.findByText('Storm lantern has no charges left.', { selector: '.button-tip strong' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Storm lantern has no charges left.' })).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  // Purpose (C2): put out, the light's row carries no Use, and the lantern keeps its own row with Use, as built.
  it('gives Use back to the item row once the light is put out', async () => {
    const { user, left } = await brannoch((lines) => {
      const lantern = lineOf(lines, 'line-p1-lantern');
      lantern.pinned = true;
      lantern.item_data = { lightTypeId: 'storm-lantern', charges: { initial: 3 } };
      lantern.charges_left = 2;
    });
    await user.click(within(left).getByRole('button', { name: 'Put out Storm lantern' }));
    await within(left).findByRole('button', { name: /^Light / });
    const use = within(left).getByRole('button', { name: 'Use a charge of Storm lantern' });
    expect(use.closest('.light-block')).toBeNull();
    expect(use.closest('.pack__item')).not.toBeNull();
  });

  // Purpose (round 2 of the review): a lit lantern with charges that is not At hand (not pinned, not in hand) draws no
  // row of its own: its line is in At hand only for its sheet.
  it('draws no row for a lit, charged light that is not At hand', async () => {
    const { left } = await brannoch((lines) => {
      const lantern = lineOf(lines, 'line-p1-lantern');
      lantern.item_data = { lightTypeId: 'storm-lantern', charges: { initial: 3 } };
      lantern.charges_left = 2;
    });
    expect(within(left).queryByRole('button', { name: 'Use a charge of Storm lantern' })).toBeNull();
    expect(within(left).getAllByText('Storm lantern')).toHaveLength(1);
  });

  // Purpose (round 2 of the review): a lit lantern with charges that the player hid with "Hide from At hand" draws no
  // row, even in hand: the hiding holds.
  it('draws no row for a lit, charged light hidden from At hand', async () => {
    const { left } = await brannoch((lines) => {
      const lantern = lineOf(lines, 'line-p1-lantern');
      lantern.equipped = true;
      lantern.at_hand_hidden = true;
      lantern.item_data = { lightTypeId: 'storm-lantern', charges: { initial: 3 } };
      lantern.charges_left = 2;
    });
    expect(within(left).queryByRole('button', { name: 'Use a charge of Storm lantern' })).toBeNull();
    expect(within(left).getAllByText('Storm lantern')).toHaveLength(1);
  });

  // Purpose (la-5; the driver's ask on #900): given no places for them (`apart` left out), At hand draws as it did
  // before the tiles: the weapon in hand's block above At hand, and the light inside At hand, after its items.
  it('keeps the weapon in hand above At hand and the light in it when given no places', async () => {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const brannochId = await addP1Character(world, { gm, sam, fenPack });
    world.signInAs(sam);
    const campaignId = String(world.tables.campaigns[0]!.id);
    const errorLight = { light: 'error', now: 0, options: [], lines: [], units: {}, fuel: { left: 0, name: null }, unitOf: () => null } as unknown as CharacterLightView;
    render(
      <PlayerAtHand
        db={world.db}
        user={{ id: sam, roles: { [campaignId]: 'player' } }}
        campaign={{ id: campaignId, name: P1_CAMPAIGN, role: 'player', line: null }}
        carrierId={brannochId}
        light={errorLight}
        weaponLine={() => null}
        weaponBreakdown={() => []}
        weaponRolls={() => []}
      />,
    );
    const atHand = await screen.findByRole('region', { name: 'At hand' });
    const block = await screen.findByRole('region', { name: 'Weapon in hand' });
    expect(order(block)).toBeLessThan(order(atHand));
    // The light that couldn't be read keeps its place in At hand, after the pinned knife.
    const alert = await within(atHand).findByRole('alert');
    expect(order(within(atHand).getAllByRole('button', { name: /^Eel knife/ })[0]!)).toBeLessThan(order(alert));
    expect(document.querySelector('.player-tiles__light')).toBeNull();
  });

  // Purpose: a pinned stack of lights whose only action is the light toggle is still left out while one burns: the
  // light's rows stand for it, and the light's name opens the stack's sheet.
  it('leaves out a pinned stack of lights whose only action is the light, and its name opens the sheet', async () => {
    const { user, left } = await brannoch((lines) => {
      const lantern = lineOf(lines, 'line-p1-lantern');
      lantern.pinned = true;
      lantern.qty = 3;
      lantern.stack = 5;
    });
    expect(within(left).getAllByText('Storm lantern')).toHaveLength(1);
    expect(within(left).queryByText('×3')).toBeNull();
    expect(within(left).getAllByRole('button', { name: /^(Put out|Light) / }).map((b) => b.className)).toEqual(['status-ring-tap']);
    await user.click(within(left).getByRole('button', { name: 'Storm lantern' }));
    expect(await screen.findByRole('dialog', { name: 'Storm lantern' })).toBeTruthy();
  });
});
