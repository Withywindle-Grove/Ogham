// @vitest-environment jsdom
// The Player tab's light tile (lsc-1 to lsc-4, lsc-8, lsc-b1; page 91, frames 91-L2b, 91-R1 to 91-R4, 91-R6), clicked
// through against the stand-in database. Purposes:
//   The tile holds the 96 px ring with the time left inside it ("6" over "turns"), the light's name beside it, and a
//   warning line only for the last turn ("Last turn") or a burnt-out light ("Burnt out"; a spell's light, "Ended"). No
//   "Lit", "Not lit" or refills words, and no Refill, Use or Light another button on the tile, in any state.
//   The ring glows while lit and its arc is the share of the burn left (6 of 6, then 1 of 6); not lit, no arc and no
//   glow; a light with no burn time, a dashed track, no arc, "burns on".
//   The ring is one button, "Put out ‹light›" or "Light ‹light›"; a tap opens its pop-up and acts on nothing by itself.
//   The pop-up's words, exactly: lit, "Put out ‹light›?" with Put out; one way, "Light ‹light›?" with Light; one way that
//   takes a refill, "Light ‹light›?", "It uses one refill (N left).", "Light (uses one refill)"; several ways, "Light
//   which?" with a row each; none, "‹light› is burnt out", "No refills, and nothing else to light.", no row.
//   Which pop-up opens is tried where rules differ: one way with a refill against one without; one way against several.
//   A row closes the pop-up and acts at once, with no toast (the ring shows it); the log's Undo puts the light back in its place.
//   A light that burns out shows no toast (Francis, sitting C of notices-for-the-gm, 19 Dec: 92-T over lsc-b1); the
//   player's "!" holds it, "Your rushlight burnt out". Its "Light another" opens the ring's pop-up (lsc-b1) on every
//   tab: with no light tile drawn, or the Player tab hidden, it still opens the pop-up and lights nothing by itself;
//   with several lights, "Light which?". An act begun from it (a row of the ring it opened, a refill among them) says
//   so in a toast with Undo.
//   "Light which?" tells apart two ways with the same words: by the lines' names, then by the time each keeps.
//   With no one light to name, the ring reads "Light: choose which"; a zero with no unit says "0 minutes".
//   The light that can't be read says so in its place, with no heading, and Try again reads it again (⚑ 6, B; 37C).
//   The ring's pop-up left with nothing to show (the light unreadable while it is open) closes with an error toast.
//   A lamp swapped for a rushlight keeps its fuel and burns on from it (ruled 2026-10-30).
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { LightInAtHand, LightRingHost, ringGoneWords, useCharacterLight, type CharacterLightView, type StoredLight } from './LightSection.tsx';
import { useEffect, useState } from 'react';
import { loadClockNow, loadLights } from '../modules/expedition/lightPlay.ts';
import { loadInventory } from '../modules/inventory/inventory.ts';
import { KeptTab } from './player/KeptTab.tsx';
import { PlayerUrgentDoor, playerUrgentItems } from './player/PlayerUrgent.tsx';
import { undoNewestFromLog } from '../testing/logUndo.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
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

const TURN = 600;

/** Invented lights: rushlights (used up, 6 turns) and a reed lamp that burns fen oil (4 turns). */
const setting = settingOfEntries([
  entryOf('item', { id: 'fen-oil', name: 'Fen oil' }),
  entryOf('lightType', { id: 'rushlight', name: 'Rushlight', duration: 6, unit: 'turn', radius: '30 ft', warnAt: 1, consumed: true }),
  entryOf('lightType', { id: 'reed-lamp', name: 'Reed lamp', duration: 4, unit: 'turn', fuel: 'fen-oil' }),
  entryOf('lightType', { id: 'glow-moss', name: 'Glow moss', duration: 'permanent', radius: '10 ft' }),
]);

function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  const carry = (id: string, name: string, qty: number, extra: Record<string, unknown>) =>
    world.tables.inventory_lines.push({ id, campaign_id: campaign, actor_id: wren, location_id: null, name, category: 'light', qty, stack: 10, approval: 'approved', item_data: {}, source_entry_id: null, version: 1, ...extra });
  const clock = () => world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
  return { gm, sam, campaign, wren, carry, clock };
}

/** The player's "!" with the light's items, as the Player screen draws it, an expedition under way by turns. */
function Urgent({ view }: { view: CharacterLightView }) {
  return <PlayerUrgentDoor items={playerUrgentItems({ view, noLight: null, roll: null, step: TURN })} />;
}

/**
 * The light as At hand shows it, with a way to read everything again (the log's live update); `tile` false: no tile.
 * The ring's pop-up is drawn beside it, where the light is read, as the Player screen draws it (lsc-b1), and the "!".
 */
function Host({ user, carrier, refresh, tile }: { user: CurrentUser; carrier: { id: string; campaignId: string; ownerUserId: string }; refresh: number; tile: boolean }) {
  const view = useCharacterLight({ db: world.db, user, carrier: { ...carrier, archived: false, level: 1 }, setting, refresh });
  return (
    <>
      <Urgent view={view} />
      <section aria-label="At hand">{tile && <LightInAtHand view={view} />}</section>
      <LightRingHost view={view} />
    </>
  );
}

/**
 * The "!" holds the burnt-out light (92-T, no toast): opens the Urgent pop-up, checks the item's words, and taps its
 * Light another. The Urgent pop-up shuts; the ring's pop-up opens in its place.
 */
async function urgentLightAnother(user: ReturnType<typeof userEvent.setup>, words: string) {
  await user.click(await screen.findByRole('button', { name: /^Urgent, \d+ waiting$/ }));
  const urgent = await screen.findByRole('dialog', { name: 'Urgent' });
  const item = within(urgent).getByText(words).closest('section') as HTMLElement;
  await user.click(within(item).getByRole('button', { name: 'Light another' }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Urgent' })).toBeNull());
}

function show(t: ReturnType<typeof table>, tile = true) {
  world.signInAs(t.sam);
  const user: CurrentUser = { id: t.sam, roles: { [t.campaign]: 'player' } };
  const carrier = { id: t.wren, campaignId: t.campaign, ownerUserId: t.sam };
  const page = (refresh: number) => (
    <ToastHost>
      <Host user={user} carrier={carrier} refresh={refresh} tile={tile} />
    </ToastHost>
  );
  let refresh = 0;
  const { rerender } = render(page(refresh));
  return {
    reread: () =>
      act(() => {
        refresh += 1;
        rerender(page(refresh));
      }),
  };
}

/** The GM's clock moves on (as the database does it: lights burn out in the same move). */
async function gmMoves(t: ReturnType<typeof table>, turns: number) {
  world.signInAs(t.gm);
  const moved = await world.db.rpc('advance_clock', { campaign: t.campaign, by_seconds: turns * TURN });
  world.signInAs(t.sam);
  expect(moved.error).toBeNull();
}

const ringShare = (el: Element) => {
  const [drawn, length] = (el.querySelector('.status-ring__arc')?.getAttribute('stroke-dasharray') ?? '').split(' ').map(Number);
  return drawn! / length!;
};

const toastOf = async (text: string) => (await screen.findByText(text)).closest('.toast') as HTMLElement;

/** What the ring shows inside it: its figure and its word ("6 turns"; "burns on"). */
const ringWords = (ring: Element) => [ring.querySelector('.light-ring__figure')?.textContent, ring.querySelector('.light-ring__word')?.textContent].filter(Boolean).join(' ');

/** The tile's text that a sighted player reads: the name and the warning line (the ring's inside is a picture). */
const tileWords = () =>
  [...screen.getByRole('region', { name: 'At hand' }).querySelectorAll('.light-block__name, .light-block__words')].map((e) => e.textContent);

/** Taps the ring named `ring` and gives back its pop-up. */
async function openRing(user: ReturnType<typeof userEvent.setup>, ring: string) {
  await user.click(await screen.findByRole('button', { name: ring }));
  return screen.findByRole('dialog');
}

/** The pop-up's rows' names, in order. */
const rowsOf = (dialog: HTMLElement) => within(dialog).queryAllByRole('button').filter((b) => b.classList.contains('list-row__body')).map((b) => b.getAttribute('aria-label'));

/** Taps the ring, then the pop-up's row `row`; the pop-up closes. */
async function ringThen(user: ReturnType<typeof userEvent.setup>, ring: string, row: string) {
  const dialog = await openRing(user, ring);
  await user.click(within(dialog).getByRole('button', { name: row }));
  expect(screen.queryByRole('dialog')).toBeNull();
}

describe('the light ring (lsc-1, lsc-2; 91-L2b)', () => {
  it('lit, glows with the turns left inside it and its arc the share of the burn left; the last turn warns', async () => {
    const t = table();
    t.carry('line-rush', 'Rushlights', 4, { item_data: { lightTypeId: 'rushlight' } });
    const { reread } = show(t);
    const user = userEvent.setup();
    await ringThen(user, 'Light Rushlight', 'Light');
    const ring = await screen.findByRole('button', { name: 'Put out Rushlight' });
    const mark = ring.querySelector<HTMLElement>('.status-ring__mark')!;
    expect(mark.style.getPropertyValue('--ring-tone')).toBe('var(--light-glow)');
    expect(mark.classList.contains('light-ring__mark--lit')).toBe(true);
    expect(ringWords(ring)).toBe('6 turns');
    expect(ringShare(ring)).toBeCloseTo(1, 3);
    expect(tileWords()).toEqual(['Rushlight']);
    await gmMoves(t, 5);
    reread();
    await waitFor(() => expect(ringWords(screen.getByRole('button', { name: 'Put out Rushlight' }))).toBe('1 turn'));
    expect(ringShare(screen.getByRole('button', { name: 'Put out Rushlight' }))).toBeCloseTo(1 / 6, 3);
    // The last turn: the warning sign with the words, never colour alone.
    expect(tileWords()).toEqual(['Rushlight', 'Last turn']);
    expect(screen.getByText('Last turn').closest('.light-block__words')!.querySelector('.warning-sign')).not.toBeNull();
  });

  it('not lit, has no arc and no glow, the time it holds inside it', async () => {
    const t = table();
    t.carry('line-rush', 'Rushlights', 4, { item_data: { lightTypeId: 'rushlight' } });
    show(t);
    const ring = await screen.findByRole('button', { name: 'Light Rushlight' });
    expect(ring.querySelector('.status-ring__arc')).toBeNull();
    expect(ring.querySelector('.light-ring__mark--lit')).toBeNull();
    expect(ringWords(ring)).toBe('6 turns');
    expect(tileWords()).toEqual(['Rushlights ×4']);
  });

  it('is dashed with no arc and says "burns on" for a light with no burn time', async () => {
    const t = table();
    t.carry('line-moss', 'Glow moss', 1, { item_data: { lightTypeId: 'glow-moss' } });
    show(t);
    const user = userEvent.setup();
    expect(ringWords(await screen.findByRole('button', { name: 'Light Glow moss' }))).toBe('burns on');
    await ringThen(user, 'Light Glow moss', 'Light');
    const ring = await screen.findByRole('button', { name: 'Put out Glow moss' });
    expect(ring.querySelector('.status-ring__track--endless')).not.toBeNull();
    expect(ring.querySelector('.status-ring__arc')).toBeNull();
    expect(ringWords(ring)).toBe('burns on');
  });
});

describe('the light tile holds no other words and no button (lsc-1, lsc-4)', () => {
  it('a lit lamp with refills: the ring and the name alone, no Refill, no Use, no refills words', async () => {
    const t = table();
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    t.carry('line-oil', 'Fen oil', 2, { source_entry_id: 'fen-oil' });
    show(t);
    const user = userEvent.setup();
    await ringThen(user, 'Light Reed lamp', 'Light');
    await screen.findByRole('button', { name: 'Put out Reed lamp' });
    const tile = screen.getByRole('region', { name: 'At hand' });
    expect(within(tile).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Put out Reed lamp']);
    expect(tileWords()).toEqual(['Reed lamp']);
    expect(within(tile).queryByText(/refills? left|Lit,/)).toBeNull();
  });

  it('a burnt-out lamp with fuel and another light: "Burnt out", no Refill and no Light another', async () => {
    const t = table();
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    t.carry('line-oil', 'Fen oil', 2, { source_entry_id: 'fen-oil' });
    const { reread } = show(t);
    const user = userEvent.setup();
    await ringThen(user, 'Light: choose which', 'Light Reed lamp');
    await screen.findByRole('button', { name: 'Put out Reed lamp' });
    await gmMoves(t, 4);
    reread();
    const ring = await screen.findByRole('button', { name: 'Light Reed lamp' });
    expect(ringWords(ring)).toBe('0 turns');
    expect(tileWords()).toEqual(['Reed lamp', 'Burnt out']);
    const tile = screen.getByRole('region', { name: 'At hand' });
    expect(within(tile).getAllByRole('button')).toEqual([ring]);
  });
});

describe("the ring's pop-up (lsc-3; 91-R1 to 91-R4, 91-R6)", () => {
  it('lit: "Put out Rushlight?" with Put out, which puts it out keeping its time with no toast; the log\'s Undo brings it back lit in place', async () => {
    // Purpose: Put out acts at once and shows in the ring alone (no toast); the log's Undo puts the light back where it was.
    const t = table();
    t.carry('line-rush', 'Rushlights', 4, { item_data: { lightTypeId: 'rushlight' } });
    const { reread } = show(t);
    const user = userEvent.setup();
    await ringThen(user, 'Light Rushlight', 'Light');
    const lit = await screen.findByRole('button', { name: 'Put out Rushlight' });
    const block = lit.closest('.light-block')!;
    const place = [...block.parentElement!.children].indexOf(block);
    const dialog = await openRing(user, 'Put out Rushlight');
    expect(dialog.getAttribute('aria-label')).toBe('Put out Rushlight?');
    expect(rowsOf(dialog)).toEqual(['Put out']);
    // The tap on the ring alone changed nothing.
    expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at).not.toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Put out' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Light Rushlight' })).toBeTruthy();
    expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)).toMatchObject({ lit_at: null, left_seconds: 6 * TURN });
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.queryByText(/Put out Rushlight$/)).toBeNull();
    const me: CurrentUser = { id: t.sam, roles: { [t.campaign]: 'player' } };
    expect(await undoNewestFromLog(world, me, t.campaign, 'light.douse')).toMatchObject({ ok: true });
    reread();
    const back = await screen.findByRole('button', { name: 'Put out Rushlight' });
    const backBlock = back.closest('.light-block')!;
    expect([...backBlock.parentElement!.children].indexOf(backBlock)).toBe(place);
  });

  it('one way with no refill: "Light Rushlight?" with Light and no line; it lights with no toast, and the log\'s Undo puts it out', async () => {
    // Purpose: Light shows in the ring alone ("Lit a rushlight." is gone); the log's Undo takes the light back out.
    const t = table();
    t.carry('line-rush', 'Rushlights', 4, { item_data: { lightTypeId: 'rushlight' } });
    const { reread } = show(t);
    const user = userEvent.setup();
    const dialog = await openRing(user, 'Light Rushlight');
    expect(dialog.getAttribute('aria-label')).toBe('Light Rushlight?');
    expect(rowsOf(dialog)).toEqual(['Light']);
    expect(within(dialog).queryByText(/refill/)).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Light' }));
    expect(await screen.findByRole('button', { name: 'Put out Rushlight' })).toBeTruthy();
    expect(screen.queryByText('Lit a rushlight.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    const me: CurrentUser = { id: t.sam, roles: { [t.campaign]: 'player' } };
    expect(await undoNewestFromLog(world, me, t.campaign, 'light.light')).toMatchObject({ ok: true });
    reread();
    expect(await screen.findByRole('button', { name: 'Light Rushlight' })).toBeTruthy();
  });

  it('one way that takes a refill: "Light Reed lamp?", "It uses one refill (2 left).", "Light (uses one refill)", which uses one', async () => {
    const t = table();
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    t.carry('line-oil', 'Fen oil', 2, { source_entry_id: 'fen-oil' });
    const { reread } = show(t);
    const user = userEvent.setup();
    await ringThen(user, 'Light Reed lamp', 'Light');
    await screen.findByRole('button', { name: 'Put out Reed lamp' });
    await gmMoves(t, 4);
    reread();
    const dialog = await openRing(user, 'Light Reed lamp');
    expect(dialog.getAttribute('aria-label')).toBe('Light Reed lamp?');
    expect(within(dialog).getByText('It uses one refill (2 left).')).toBeTruthy();
    expect(rowsOf(dialog)).toEqual(['Light (uses one refill)']);
    await user.click(within(dialog).getByRole('button', { name: 'Light (uses one refill)' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Put out Reed lamp' })).toBeTruthy();
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-oil')?.qty).toBe(1);
  });

  it('several ways: "Light which?" with a row each; the one tapped is lit', async () => {
    const t = table();
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    show(t);
    const user = userEvent.setup();
    const dialog = await openRing(user, 'Light: choose which');
    expect(dialog.getAttribute('aria-label')).toBe('Light which?');
    expect(rowsOf(dialog)).toEqual(['Light Rushlight', 'Light Reed lamp']);
    await user.click(within(dialog).getByRole('button', { name: 'Light Reed lamp' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Put out Reed lamp' })).toBeTruthy();
  });

  it('burnt out with fuel and another light: "Light which?", the refill first; it refills and lights the lamp', async () => {
    const t = table();
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    t.carry('line-oil', 'Fen oil', 2, { source_entry_id: 'fen-oil' });
    const { reread } = show(t);
    const user = userEvent.setup();
    await ringThen(user, 'Light: choose which', 'Light Reed lamp');
    await screen.findByRole('button', { name: 'Put out Reed lamp' });
    await gmMoves(t, 4);
    reread();
    await screen.findByText('Burnt out');
    const dialog = await openRing(user, 'Light Reed lamp');
    expect(dialog.getAttribute('aria-label')).toBe('Light which?');
    expect(rowsOf(dialog)).toEqual(['Light Reed lamp (uses one refill)', 'Light Rushlight']);
    await user.click(within(dialog).getByRole('button', { name: 'Light Reed lamp (uses one refill)' }));
    expect(await screen.findByRole('button', { name: 'Put out Reed lamp' })).toBeTruthy();
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-oil')?.qty).toBe(1);
  });

  it('a lamp put out earlier and empty, with a rushlight lit then put out: its row says it uses one refill', async () => {
    const t = table();
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    t.carry('line-oil', 'Fen oil', 2, { source_entry_id: 'fen-oil' });
    const { reread } = show(t);
    const user = userEvent.setup();
    await ringThen(user, 'Light: choose which', 'Light Reed lamp');
    await gmMoves(t, 4);
    reread();
    await screen.findByText('Burnt out');
    await ringThen(user, 'Light Reed lamp', 'Light Rushlight');
    await ringThen(user, 'Put out Rushlight', 'Put out');
    const dialog = await openRing(user, 'Light: choose which');
    expect(rowsOf(dialog)).toEqual(['Light Rushlight', 'Light Reed lamp (uses one refill)']);
    await user.click(within(dialog).getByRole('button', { name: 'Light Reed lamp (uses one refill)' }));
    expect(await screen.findByRole('button', { name: 'Put out Reed lamp' })).toBeTruthy();
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-lamp')?.needs_fuel).toBe(false);
  });

  it('no way at all: "Rushlight is burnt out", "No refills, and nothing else to light.", and no row', async () => {
    const t = table();
    t.carry('line-rush', 'Rushlights', 1, { item_data: { lightTypeId: 'rushlight' } });
    const { reread } = show(t);
    const user = userEvent.setup();
    await ringThen(user, 'Light Rushlight', 'Light');
    await screen.findByRole('button', { name: 'Put out Rushlight' });
    await gmMoves(t, 6);
    reread();
    // No toast (92-T); with nothing to light again there is nothing to do, so the "!" stays quiet.
    await waitFor(() => expect(tileWords()).toEqual(['Rushlight', 'Burnt out']));
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.getByRole('button', { name: 'Urgent, nothing waiting' })).toBeTruthy();
    const dialog = await openRing(user, 'Light Rushlight');
    expect(dialog.getAttribute('aria-label')).toBe('Rushlight is burnt out');
    expect(within(dialog).getByText('No refills, and nothing else to light.')).toBeTruthy();
    expect(rowsOf(dialog)).toEqual([]);
  });

  it('only a lamp with no fuel: the ring "Light Reed lamp" opens "Reed lamp is burnt out", no row', async () => {
    const t = table();
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' }, needs_fuel: true });
    show(t);
    const user = userEvent.setup();
    const dialog = await openRing(user, 'Light Reed lamp');
    expect(dialog.getAttribute('aria-label')).toBe('Reed lamp is burnt out');
    expect(within(dialog).getByText('No refills, and nothing else to light.')).toBeTruthy();
    expect(rowsOf(dialog)).toEqual([]);
  });
});

describe('a light burnt out: no toast, the "!" holds it (92-T over lsc-b1, sitting C 19 Dec)', () => {
  it('shows no burnout toast; the "!"\'s Light another opens the ring\'s pop-up, which lights the next one', async () => {
    // Purpose: Francis ruled at sitting C (19 Dec) that the burnout toast goes: no toast names the burnt-out light, and
    // the "!" says it once, "Your rushlight burnt out", with "Rushlights left: 1" under it.
    const t = table();
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    const { reread } = show(t);
    const user = userEvent.setup();
    await ringThen(user, 'Light Rushlight', 'Light');
    await screen.findByRole('button', { name: 'Put out Rushlight' });
    await gmMoves(t, 6);
    reread();
    await waitFor(() => expect(tileWords()).toEqual(['Rushlight', 'Burnt out']));
    expect(screen.queryByText('Rushlight burnt out')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Urgent, 1 waiting' }));
    expect(within(await screen.findByRole('dialog', { name: 'Urgent' })).getByText('Rushlights left: 1')).toBeTruthy();
    await user.click(within(screen.getByRole('dialog', { name: 'Urgent' })).getByRole('button', { name: 'Close' }));
    await urgentLightAnother(user, 'Your rushlight burnt out');
    const dialog = await screen.findByRole('dialog');
    expect(dialog.getAttribute('aria-label')).toBe('Light Rushlight?');
    // Nothing lit by the "!"'s tap alone.
    expect(screen.getByRole('button', { name: 'Light Rushlight' })).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Light' }));
    expect(await screen.findByRole('button', { name: 'Put out Rushlight' })).toBeTruthy();
  });

  it('with no light tile drawn, the "!"\'s Light another still opens the ring\'s pop-up and lights nothing by itself', async () => {
    // Purpose: lsc-b1: the "!" acts as the ring does on every tab; the pop-up is drawn where the light is read, not in
    // the tile, so a screen with no tile still shows it.
    const t = table();
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    world.signInAs(t.sam);
    await world.db.rpc('light_light', { actor: t.wren, line: 'line-rush', light_type: 'rushlight', light_name: 'Rushlight', burn_seconds: 6 * TURN, warn_seconds: TURN, consumed: true, fuel_item: null } as never);
    const { reread } = show(t, false);
    await waitFor(() => expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)).toBeTruthy());
    reread();
    await gmMoves(t, 6);
    reread();
    const user = userEvent.setup();
    await urgentLightAnother(user, 'Your rushlight burnt out');
    const dialog = await screen.findByRole('dialog');
    expect(dialog.getAttribute('aria-label')).toBe('Light Rushlight?');
    expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Light' }));
    await waitFor(() => expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at).not.toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('with several lights to light, the "!"\'s Light another opens "Light which?" with a row each', async () => {
    // Purpose: lsc-b1: the "!" never picks the next light itself; with two ways, the player picks in "Light which?".
    const t = table();
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    const { reread } = show(t, false);
    world.signInAs(t.sam);
    await world.db.rpc('light_light', { actor: t.wren, line: 'line-rush', light_type: 'rushlight', light_name: 'Rushlight', burn_seconds: 6 * TURN, warn_seconds: TURN, consumed: true, fuel_item: null } as never);
    reread();
    await waitFor(() => expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)).toBeTruthy());
    reread();
    await gmMoves(t, 6);
    reread();
    const user = userEvent.setup();
    await urgentLightAnother(user, 'Your rushlight burnt out');
    const dialog = await screen.findByRole('dialog');
    expect(dialog.getAttribute('aria-label')).toBe('Light which?');
    expect(within(dialog).getAllByRole('button', { name: /^Light / }).map((b) => b.textContent)).toEqual(['Light Rushlight', 'Light Reed lamp']);
    expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at).toBeNull();
  });

  it("a spell's light (MG6) run out: no toast; the tile says Ended; the \"!\" says \"Your <Spell> ended\" and its Light another opens the pop-up", async () => {
    // Purpose: a spell's light ends rather than burns out, in the "!" too, and keeps its own capitals.
    const t = table();
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    // Wren cast Spark of the Fen (as cast_spell lights it): its light, with no item line, for 6 turns.
    world.signInAs(t.sam);
    world.tables.actors.find((a) => a.id === t.wren)!.spell_book = ['spark-of-the-fen'];
    expect((await world.db.rpc('cast_spell', { actor: t.wren, spell: 'spark-of-the-fen', spell_level: 0, change: 1, light_type: 'fen-glow', light_name: 'Spark of the Fen', burn_seconds: 6 * TURN })).error).toBeNull();
    const { reread } = show(t);
    const user = userEvent.setup();
    await screen.findByRole('button', { name: 'Put out Spark of the Fen' });
    await gmMoves(t, 6);
    reread();
    await waitFor(() => expect(tileWords()).toEqual(['Spark of the Fen', 'Ended']));
    expect(document.querySelector('.toast')).toBeNull();
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-rush')?.qty).toBe(2);
    await urgentLightAnother(user, 'Your Spark of the Fen ended');
    const dialog = await screen.findByRole('dialog');
    expect(dialog.getAttribute('aria-label')).toBe('Light Rushlight?');
    await user.click(within(dialog).getByRole('button', { name: 'Light' }));
    expect(await screen.findByRole('button', { name: 'Put out Rushlight' })).toBeTruthy();
  });
});

describe('the burnout toast off the Player tab (review of PR 1349, finding 1; delta review, Important 1)', () => {
  /**
   * The light as the Player screen draws it: the tile inside the Player tab, kept drawn while another tab shows (SB-5),
   * and the ring's pop-up and the "!" outside every tab, where the light is read (lsc-b1).
   */
  function TabHost({ user, carrier, refresh, shown }: { user: CurrentUser; carrier: { id: string; campaignId: string; ownerUserId: string }; refresh: number; shown: boolean }) {
    const view = useCharacterLight({ db: world.db, user, carrier: { ...carrier, archived: false, level: 1 }, setting, refresh });
    return (
      <>
        <Urgent view={view} />
        <section aria-label="At hand">
          <KeptTab shown={shown}>
            <LightInAtHand view={view} />
          </KeptTab>
        </section>
        <LightRingHost view={view} />
      </>
    );
  }

  it('opens the ring\'s pop-up while the Player tab is hidden (Scene, Pack, Magic, Log); it lights only from its row', async () => {
    // Purpose: lsc-b1: on any other tab the "!"'s Light another opens the same pop-up as the ring and lights nothing by
    // itself; its row lights the light, and back on the Player tab no pop-up opens again by itself.
    const t = table();
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    world.signInAs(t.sam);
    const user: CurrentUser = { id: t.sam, roles: { [t.campaign]: 'player' } };
    const carrier = { id: t.wren, campaignId: t.campaign, ownerUserId: t.sam };
    let refresh = 0;
    let shown = true;
    const page = () => (
      <ToastHost>
        <TabHost user={user} carrier={carrier} refresh={refresh} shown={shown} />
      </ToastHost>
    );
    const { rerender } = render(page());
    const again = () => act(() => rerender(page()));
    const tap = userEvent.setup();
    await ringThen(tap, 'Light Rushlight', 'Light');
    await screen.findByRole('button', { name: 'Put out Rushlight' });
    // The player goes to another tab; the GM's clock burns the rushlight out.
    shown = false;
    again();
    await gmMoves(t, 6);
    refresh += 1;
    again();
    await urgentLightAnother(tap, 'Your rushlight burnt out');
    const dialog = await screen.findByRole('dialog');
    expect(dialog.getAttribute('aria-label')).toBe('Light Rushlight?');
    expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at).toBeNull();
    await tap.click(within(dialog).getByRole('button', { name: 'Light' }));
    await waitFor(() => expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at).not.toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
    // Back on the Player tab: the light is lit and no pop-up opened again by itself.
    shown = true;
    refresh += 1;
    again();
    expect(await screen.findByRole('button', { name: 'Put out Rushlight' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a light lit from the ring the "!" opened says so in a toast with Undo; one lit from the tile does not', async () => {
    // Purpose: ⚑ 2 of #1337's review (ruled "as recommended", 18 Dec, for the burnout toast the "!" replaced): an act
    // begun away from the tile keeps a toast with Undo, since the tab in view may not show the light; the toast's Undo
    // puts the light out again. The tile's own ring lights with no toast (the tile shows it).
    const t = table();
    t.carry('line-rush', 'Rushlights', 3, { item_data: { lightTypeId: 'rushlight' } });
    world.signInAs(t.sam);
    const user: CurrentUser = { id: t.sam, roles: { [t.campaign]: 'player' } };
    const carrier = { id: t.wren, campaignId: t.campaign, ownerUserId: t.sam };
    let refresh = 0;
    let shown = true;
    const page = () => (
      <ToastHost>
        <TabHost user={user} carrier={carrier} refresh={refresh} shown={shown} />
      </ToastHost>
    );
    const { rerender } = render(page());
    const again = () => act(() => rerender(page()));
    const tap = userEvent.setup();
    await ringThen(tap, 'Light Rushlight', 'Light');
    await screen.findByRole('button', { name: 'Put out Rushlight' });
    expect(screen.queryByText('Lit a rushlight.')).toBeNull();
    shown = false;
    again();
    await gmMoves(t, 6);
    refresh += 1;
    again();
    await urgentLightAnother(tap, 'Your rushlight burnt out');
    await tap.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Light' }));
    await waitFor(() => expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at).not.toBeNull());
    const said = await toastOf('Lit a rushlight.');
    await tap.click(within(said).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at).toBeNull());
  });

  it('a refill from the ring the "!" opened says so in a toast with Undo, which takes the refill back', async () => {
    // Purpose: ⚑ 2 of #1337's review: the burnt lamp's own refill, from the ring the "!" opened ("Your reed lamp burnt
    // out", "2 refills left"), is an act begun away from the tile, so it keeps a toast with Undo.
    const t = table();
    t.carry('lamp-a', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    t.carry('line-oil', 'Fen oil', 2, { source_entry_id: 'fen-oil' });
    world.signInAs(t.sam);
    await world.db.rpc('light_light', { actor: t.wren, line: 'lamp-a', light_type: 'reed-lamp', light_name: 'Reed lamp', burn_seconds: 4 * TURN, warn_seconds: TURN, consumed: false, fuel_item: 'fen-oil' } as never);
    const user: CurrentUser = { id: t.sam, roles: { [t.campaign]: 'player' } };
    const carrier = { id: t.wren, campaignId: t.campaign, ownerUserId: t.sam };
    let refresh = 0;
    const page = () => (
      <ToastHost>
        <TabHost user={user} carrier={carrier} refresh={refresh} shown={false} />
      </ToastHost>
    );
    const { rerender } = render(page());
    const again = () => act(() => rerender(page()));
    await waitFor(() => expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)).toBeTruthy());
    refresh += 1;
    again();
    await gmMoves(t, 4);
    refresh += 1;
    again();
    const oil = () => world.tables.inventory_lines.find((l) => l.id === 'line-oil')?.qty;
    const tap = userEvent.setup();
    expect(document.querySelector('.toast')).toBeNull();
    await tap.click(await screen.findByRole('button', { name: 'Urgent, 1 waiting' }));
    expect(within(await screen.findByRole('dialog', { name: 'Urgent' })).getByText('2 refills left')).toBeTruthy();
    await tap.click(within(screen.getByRole('dialog', { name: 'Urgent' })).getByRole('button', { name: 'Close' }));
    await urgentLightAnother(tap, 'Your reed lamp burnt out');
    const ring = await screen.findByRole('dialog', { name: 'Light Reed lamp?' });
    await tap.click(within(ring).getByRole('button', { name: 'Light (uses one refill)' }));
    await waitFor(() => expect(oil()).toBe(1));
    const said = await toastOf('Refilled Reed lamp, 1 left');
    await tap.click(within(said).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(oil()).toBe(2));
  });
});

describe('"Light which?" tells apart ways with the same words (review of PR 1349, finding 7)', () => {
  it('several ways: two reed lamps, one part-burnt, each with the time it keeps', async () => {
    // Purpose: two lines of one light read alike by the light's name and by the lines' names, so the second step adds
    // the time each keeps: part-burnt "3 turns left", full "4 turns".
    const t = table();
    t.carry('lamp-a', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' }, fuel_left_seconds: 3 * TURN });
    t.carry('lamp-b', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    show(t);
    const dialog = await openRing(userEvent.setup(), 'Light: choose which');
    expect(rowsOf(dialog)).toEqual(['Light Reed lamp, 3 turns left', 'Light Reed lamp, 4 turns']);
  });

  it("several ways whose lines' names differ: the lines' names alone, no time", async () => {
    // Purpose: the steps are tried in order: where the lines' names already tell two rushlights apart, the time step
    // adds nothing (it would add "6 turns" to each).
    const t = table();
    t.carry('rush-a', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    t.carry('rush-b', 'Rushlight', 1, { item_data: { lightTypeId: 'rushlight' } });
    show(t);
    const dialog = await openRing(userEvent.setup(), 'Light: choose which');
    expect(rowsOf(dialog)).toEqual(['Light Rushlights ×2', 'Light Rushlight']);
  });

  it("burnt out: the lamp's own refill keeps its name; the two other reed lamps each say the time they keep", async () => {
    // Purpose: the burnt arm is told apart by the same steps as the several arm: the burnt lamp's refill is "Reed
    // lamp", the others "Reed lamp, 4 turns" and "Reed lamp, 2 turns left".
    const t = table();
    t.carry('lamp-a', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    t.carry('lamp-b', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    t.carry('lamp-c', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' }, fuel_left_seconds: 2 * TURN });
    t.carry('line-oil', 'Fen oil', 2, { source_entry_id: 'fen-oil' });
    world.signInAs(t.sam);
    await world.db.rpc('light_light', { actor: t.wren, line: 'lamp-a', light_type: 'reed-lamp', light_name: 'Reed lamp', burn_seconds: 4 * TURN, warn_seconds: TURN, consumed: false, fuel_item: 'fen-oil' } as never);
    const { reread } = show(t);
    await screen.findByRole('button', { name: 'Put out Reed lamp' });
    await gmMoves(t, 4);
    reread();
    await screen.findByText('Burnt out');
    const dialog = await openRing(userEvent.setup(), 'Light Reed lamp');
    expect(rowsOf(dialog)).toEqual(['Light Reed lamp (uses one refill)', 'Light Reed lamp, 4 turns', 'Light Reed lamp, 2 turns left']);
  });
});

describe("the ring's name and figure in the review's edge cases (review of PR 1349, nits 9 and 12)", () => {
  it('two lamps with no fuel and nothing to light: the ring reads "Light: choose which", its pop-up "Nothing to light"', async () => {
    // Purpose: with no one light to name, the ring takes the ruled words (#1325 ⚑ 1), never "Light No light lit".
    const t = table();
    t.carry('lamp-a', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' }, needs_fuel: true });
    t.carry('lamp-b', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' }, needs_fuel: true });
    show(t);
    const dialog = await openRing(userEvent.setup(), 'Light: choose which');
    expect(dialog.getAttribute('aria-label')).toBe('Nothing to light');
    expect(screen.queryByRole('button', { name: /No light lit/ })).toBeNull();
  });

  it("a spell's light whose type has no unit counts its zero in minutes, as it counted while lit", async () => {
    // Purpose: the zero takes its word from the same words as the time left (`leftWords`): "0 minutes", not "0 turns".
    const t = table();
    world.signInAs(t.sam);
    world.tables.actors.find((a) => a.id === t.wren)!.spell_book = ['spark-of-the-fen'];
    expect((await world.db.rpc('cast_spell', { actor: t.wren, spell: 'spark-of-the-fen', spell_level: 0, change: 1, light_type: 'fen-glow', light_name: 'Spark of the Fen', burn_seconds: 6 * TURN })).error).toBeNull();
    const { reread } = show(t);
    expect(ringWords(await screen.findByRole('button', { name: 'Put out Spark of the Fen' }))).toBe('60 minutes');
    await gmMoves(t, 6);
    reread();
    await waitFor(() => expect(tileWords()).toEqual(['Spark of the Fen', 'Ended']));
    expect(ringWords(screen.getByRole('button', { name: 'Light Spark of the Fen' }))).toBe('0 minutes');
  });
});

describe("the ring's pop-up with nothing left to show (delta review 2 of PR 1349, nit 7)", () => {
  it("closes with an error toast that says why when the light can't be read any more", async () => {
    // Purpose: the pop-up never closes silently: with the light unreadable while it is open, it closes and an error
    // toast says the light couldn't be loaded, as "Light another" said before the pop-up took its place.
    const t = table();
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    let failing = false;
    lightReadsFail(() => failing);
    const { reread } = show(t);
    const user = userEvent.setup();
    expect((await openRing(user, 'Light Rushlight')).getAttribute('aria-label')).toBe('Light Rushlight?');
    failing = true;
    reread();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // The words can show (in the live region) a moment before the toast itself is drawn: wait for the toast.
    const toast = await waitFor(() => {
      const found = screen.getAllByText("Couldn't load the light. Check your connection and try again.").map((el) => el.closest('.toast')).find(Boolean);
      expect(found).toBeTruthy();
      return found as HTMLElement;
    });
    expect(within(toast).queryByRole('button', { name: 'Undo' })).toBeNull();
  });
});

describe('the light in At hand, as before (page 35)', () => {
  it("couldn't be read: the words and Try again in the light's place, no heading; Try again reads it again", async () => {
    const t = table();
    t.carry('line-rush', 'Rushlights', 4, { item_data: { lightTypeId: 'rushlight' } });
    let failing = true;
    lightReadsFail(() => failing);
    show(t);
    const block = screen.getByRole('region', { name: 'At hand' });
    expect((await within(block).findByRole('alert')).textContent).toBe("Couldn't load the light. Check your connection and try again.");
    expect(screen.queryByRole('heading')).toBeNull();
    failing = false;
    await userEvent.setup().click(within(block).getByRole('button', { name: 'Try again' }));
    expect(await within(block).findByRole('button', { name: 'Light Rushlight' })).toBeTruthy();
    expect(within(block).queryByRole('alert')).toBeNull();
  });

  it('a lamp swapped for a rushlight keeps its fuel and burns on from it; the rushlight swapped back loses its leftover (ruled 2026-10-30)', async () => {
    const t = table();
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    t.carry('line-oil', 'Fen oil', 2, { source_entry_id: 'fen-oil' });
    const { reread } = show(t);
    const user = userEvent.setup();
    const litRing = (name: string) => screen.findByRole('button', { name: `Put out ${name}` });
    await ringThen(user, 'Light: choose which', 'Light Reed lamp');
    expect(ringWords(await litRing('Reed lamp'))).toBe('4 turns');
    // One turn burns, then the lamp is put out and a rushlight lit instead.
    await gmMoves(t, 1);
    reread();
    await waitFor(async () => expect(ringWords(await litRing('Reed lamp'))).toBe('3 turns'));
    await ringThen(user, 'Put out Reed lamp', 'Put out');
    await ringThen(user, 'Light: choose which', 'Light Rushlight');
    expect(ringWords(await litRing('Rushlight'))).toBe('6 turns');
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-lamp')?.fuel_left_seconds).toBe(3 * TURN);
    await gmMoves(t, 2);
    reread();
    await waitFor(async () => expect(ringWords(await litRing('Rushlight'))).toBe('4 turns'));
    // Back to the lamp: it burns on from the fuel left in it (no flask used).
    await ringThen(user, 'Put out Rushlight', 'Put out');
    await ringThen(user, 'Light: choose which', 'Light Reed lamp');
    expect(ringWords(await litRing('Reed lamp'))).toBe('3 turns');
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-oil')?.qty).toBe(2);
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-lamp')?.fuel_left_seconds).toBeNull();
    // The rushlight's leftover 4 turns are gone: lit again, it starts a fresh one (6 turns).
    await ringThen(user, 'Put out Reed lamp', 'Put out');
    await ringThen(user, 'Light: choose which', 'Light Rushlight');
    expect(ringWords(await litRing('Rushlight'))).toBe('6 turns');
  });
});

describe('a light tap on the campaign store shows at once, with no toast (DC7, #892; page 92 part 2)', () => {
  /** The light's reads as the store would hand them (read again on `retry`). */
  function StoreHost({ user, carrier }: { user: CurrentUser; carrier: { id: string; campaignId: string; ownerUserId: string } }) {
    const [stored, setStored] = useState<StoredLight | null>(null);
    const [reads, setReads] = useState(0);
    useEffect(() => {
      void Promise.all([loadLights(world.db, carrier.campaignId), loadClockNow(world.db, carrier.campaignId), loadInventory(world.db, carrier.campaignId)]).then(([lights, now, inventory]) =>
        setStored({ lights: lights ?? [], now: now ?? 0, lines: inventory?.lines ?? [], retry: () => setReads((n) => n + 1) }),
      );
    }, [carrier.campaignId, reads]);
    const view = useCharacterLight({ db: world.db, user, carrier: { ...carrier, archived: false, level: 1 }, setting, refresh: 0, stored });
    return (
      <>
        <section aria-label="At hand">
          <LightInAtHand view={view} />
        </section>
        <LightRingHost view={view} />
      </>
    );
  }

  /** Wren with a rushlight lit, on the store; the douse's answer held until `release`, or answered with `refusal`. */
  async function litOnStore(refusal?: { message: string }) {
    const t = table();
    t.carry('line-rush', 'Rushlights', 4, { item_data: { lightTypeId: 'rushlight' } });
    world.signInAs(t.sam);
    await world.db.rpc('light_light', { actor: t.wren, line: 'line-rush', light_type: 'rushlight', light_name: 'Rushlight', burn_seconds: 6 * TURN, warn_seconds: TURN, consumed: true, fuel_item: null } as never);
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown>;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((done) => (release = done));
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (name !== 'douse_light') return rpc(name, args);
      const real = refusal ? null : (rpc(name, args) as PromiseLike<unknown> & { setHeader: (k: string, v: string) => unknown });
      const builder = {
        setHeader: (key: string, value: string) => (real?.setHeader(key, value), builder),
        abortSignal: () => builder,
        then: (done: (v: unknown) => unknown, fail?: (r: unknown) => unknown) => gate.then(() => real ?? { data: null, error: refusal }).then(done, fail),
      };
      return builder;
    }) as never);
    const user: CurrentUser = { id: t.sam, roles: { [t.campaign]: 'player' } };
    render(
      <ToastHost>
        <StoreHost user={user} carrier={{ id: t.wren, campaignId: t.campaign, ownerUserId: t.sam }} />
      </ToastHost>,
    );
    return { t, release };
  }

  it('shows no toast for a Put out, and the light is out in the database once it answers', async () => {
    // Purpose: a Put out makes no toast, even while the database has not answered; the database still gets it.
    const { t, release } = await litOnStore();
    const user = userEvent.setup();
    await ringThen(user, 'Put out Rushlight', 'Put out');
    expect(document.querySelector('.toast')).toBeNull();
    expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at).not.toBeNull();
    release();
    await waitFor(() => expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at).toBeNull());
    expect(await screen.findByRole('button', { name: 'Light Rushlight' })).toBeTruthy();
  });

  it("undoes a Put out through the log's Undo, on the row its answer names (#1064)", async () => {
    // Purpose: review nit 3 of #1064, as the toast's Undo is gone: the log's Undo of a Put out brings the light back lit.
    const { t, release } = await litOnStore();
    release();
    const user = userEvent.setup();
    const litAt = () => world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at;
    await ringThen(user, 'Put out Rushlight', 'Put out');
    await waitFor(() => expect(litAt()).toBeNull());
    expect(document.querySelector('.toast')).toBeNull();
    const me: CurrentUser = { id: t.sam, roles: { [t.campaign]: 'player' } };
    expect(await undoNewestFromLog(world, me, t.campaign, 'light.douse')).toMatchObject({ ok: true });
    expect(litAt()).not.toBeNull();
  });

  it('shows the error toast when the database refuses a Put out, and the light stays lit', async () => {
    // Purpose: pst-1: a refused Put out says so in an error toast, with no Undo, and nothing changed.
    const { t, release } = await litOnStore({ message: 'Something broke.' });
    const user = userEvent.setup();
    await ringThen(user, 'Put out Rushlight', 'Put out');
    expect(document.querySelector('.toast')).toBeNull();
    release();
    expect((await toastOf('Not saved. Try again.')).querySelector('button')).toBeNull();
    expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at).not.toBeNull();
    expect(await screen.findByRole('button', { name: 'Put out Rushlight' })).toBeTruthy();
  });
});

describe("ringGoneWords: why the ring's pop-up closed (delta review 3 of PR 1349, nit 2)", () => {
  const stored = (outAt: number | null): CharacterLightView['light'] => ({
    id: 'light-1',
    actorId: 'wren',
    campaignId: 'camp',
    lineId: null,
    typeId: null,
    name: 'Rushlight',
    litAt: null,
    burnSeconds: null,
    fullSeconds: null,
    warnSeconds: null,
    leftSeconds: null,
    consumed: false,
    fuelItem: null,
    keepLit: false,
    outAt,
    version: 1,
  });
  const viewOf = (light: CharacterLightView['light']) => ({ light, now: 5000, options: [], fuel: { left: 0, name: null } }) as unknown as CharacterLightView;

  it("says the burnt-out words when the light's state is out", () => {
    // Purpose: a light that burnt out closes the pop-up with its burnout words.
    expect(ringGoneWords(viewOf(stored(4000)))).toBe('Rushlight burnt out, No rushlights left');
  });

  it('says "No light in the pack." when the light is not out (put out from another device)', () => {
    // Purpose: a light put out elsewhere, never burnt out, is not called burnt out.
    expect(ringGoneWords(viewOf(stored(null)))).toBe('No light in the pack.');
  });

  it('says "No light in the pack." when there is no light', () => {
    // Purpose: no light at all reads "No light in the pack."
    expect(ringGoneWords(viewOf(null))).toBe('No light in the pack.');
  });

  it("says the light couldn't be loaded on an error, and nothing while it loads", () => {
    // Purpose: the read's error has its own words; a light still loading gives none.
    expect(ringGoneWords(viewOf('error'))).toBe("Couldn't load the light. Check your connection and try again.");
    expect(ringGoneWords(viewOf(undefined))).toBeNull();
  });
});
