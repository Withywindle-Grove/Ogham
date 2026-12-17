// @vitest-environment jsdom
// The Player screen's light in At hand (M5 step 7; lt-1 to lt-6, page 35), clicked through against the stand-in
// database. Purposes:
//   The light's ring is the tap (lt-1, lt-2): lit, it is one button "Put out <light>"; a tap puts the light out at once,
//   no pop-up, keeping its time, with the toast "Put out <light>" and Undo; Undo brings the lit row back in its place.
//   No switch for lit or out anywhere.
//   One light not lit: the ring "Light <light>" lights it at once (key journey 5), toast "Lit <light>" with Undo.
//   Several: the ring "Light: choose which" opens today's "Which light?", its "Refill and light" rows included.
//   Keep lit went (#1132): no Keep lit anywhere; a lit holder with refills ends its row with Refill, nothing
//   after it (its place per width, beside the name or under it, is a layout check: tests/layout/light-tap.spec.ts).
//   Burnt out, Refill and Light another are one button group (la-4, #1121), each icon left of its word.
//   Refill is a stacked button with the jug (ic-3); its count of refills is in the light's line.
//   When the clock burns the light out, no toast says so (the player's "!" holds it, notices-for-the-gm); At hand's
//   "Light another" lights the next one; with none left, the words alone ("Burnt out. No rushlights left") and no
//   button, the ring a picture.
//   A burnt-out lamp: the ring struck through, a picture; Refill uses one flask; Light another lights the next.
//   A burnt-out lamp stays empty when another light is lit in between: switching back offers only Refill and light.
//   Light another with exactly one light to light lights it at once, no pick.
//   Running low is said aloud too ("Running low."), beside the warning sign.
//   Only a lamp with no fuel anywhere: nothing to light, the still ring named "Reed lamp, not lit", the words, no button.
//   The light that can't be read says so in its place, with no heading, and Try again reads it again (⚑ 6, B; 37C).
//   The lit light's ring: the flame in the light tone, its arc the burn's time left (6 of 6, then 1 of 6), and a dashed
//   ring with no arc for a light with no burn time. It stays a light.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { LightInAtHand, useCharacterLight, type StoredLight } from './LightSection.tsx';
import { useEffect, useState } from 'react';
import { loadClockNow, loadLights } from '../modules/expedition/lightPlay.ts';
import { loadInventory } from '../modules/inventory/inventory.ts';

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

/** The light as At hand shows it, with a way to read everything again (the log's live update). */
function Host({ user, carrier, refresh }: { user: CurrentUser; carrier: { id: string; campaignId: string; ownerUserId: string }; refresh: number }) {
  const view = useCharacterLight({ db: world.db, user, carrier: { ...carrier, archived: false, level: 1 }, setting, refresh });
  return (
    <section aria-label="At hand">
      <LightInAtHand view={view} />
    </section>
  );
}

function show(t: ReturnType<typeof table>) {
  world.signInAs(t.sam);
  const user: CurrentUser = { id: t.sam, roles: { [t.campaign]: 'player' } };
  const carrier = { id: t.wren, campaignId: t.campaign, ownerUserId: t.sam };
  const page = (refresh: number) => (
    <ToastHost>
      <Host user={user} carrier={carrier} refresh={refresh} />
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

describe("the light's ring (option B on #560)", () => {
  it('is the flame in the light tone, its arc the time left of the burn', async () => {
    const t = table();
    t.carry('line-rush', 'Rushlights', 4, { item_data: { lightTypeId: 'rushlight' } });
    const { reread } = show(t);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Light Rushlight' }));
    const ring = await screen.findByRole('button', { name: 'Put out Rushlight' });
    const mark = ring.querySelector<HTMLElement>('.status-ring__mark')!;
    expect(mark.style.getPropertyValue('--ring-tone')).toBe('var(--light-glow)');
    expect(ring.querySelector('.status-ring__symbol svg')).not.toBeNull();
    expect(ringShare(ring)).toBeCloseTo(1, 3);
    expect(screen.getByText('Lit, 6 turns left')).toBeTruthy();
    await gmMoves(t, 5);
    reread();
    // Running low: the warning sign with the words, not colour alone.
    const low = await screen.findByText(/Lit, 1 turn left/);
    expect(low.querySelector('.warning-sign')).not.toBeNull();
    // And said aloud, not by the colour and the sign alone.
    expect(low.querySelector('.visually-hidden')?.textContent).toBe('Running low. ');
    expect(low.textContent).toBe('Running low. Lit, 1 turn left');
    expect(ringShare(screen.getByRole('button', { name: 'Put out Rushlight' }))).toBeCloseTo(1 / 6, 3);
  });

  it('is dashed with no arc for a light with no burn time', async () => {
    const t = table();
    t.carry('line-moss', 'Glow moss', 1, { item_data: { lightTypeId: 'glow-moss' } });
    show(t);
    const user = userEvent.setup();
    expect(await screen.findByText('Not lit. Burns on')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Light Glow moss' }));
    const ring = await screen.findByRole('button', { name: 'Put out Glow moss' });
    expect(ring.querySelector('.status-ring__track--endless')).not.toBeNull();
    expect(ring.querySelector('.status-ring__arc')).toBeNull();
  });
});

describe('the light in At hand (page 35)', () => {
  it('one light: the ring over "Light" lights it at once, toast "Lit a rushlight." with Undo, which puts it out again', async () => {
    const t = table();
    t.carry('line-rush', 'Rushlights', 4, { item_data: { lightTypeId: 'rushlight' } });
    show(t);
    const user = userEvent.setup();
    const ring = await screen.findByRole('button', { name: 'Light Rushlight' });
    // The ring empty (no arc) over its verb; the name and "Not lit. 6 turns each" beside it (35E1). No heading.
    expect(ring.textContent).toBe('Light');
    expect(ring.querySelector('.status-ring__arc')).toBeNull();
    expect(screen.getByText('Rushlights ×4')).toBeTruthy();
    expect(screen.getByText('Not lit. 6 turns each')).toBeTruthy();
    expect(screen.queryByRole('heading')).toBeNull();
    await user.click(ring);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByText('Lit, 6 turns left')).toBeTruthy();
    await user.click(within(await toastOf('Lit a rushlight.')).getByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('button', { name: 'Light Rushlight' })).toBeTruthy();
  });

  it('lit: the ring over "Put out" puts it out at once, keeping its time, toast "Put out Rushlight"; Undo brings the lit row back in place', async () => {
    const t = table();
    t.carry('line-rush', 'Rushlights', 4, { item_data: { lightTypeId: 'rushlight' } });
    show(t);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Light Rushlight' }));
    const lit = await screen.findByRole('button', { name: 'Put out Rushlight' });
    expect(lit.textContent).toBe('Put out');
    // No toggle for lit or out (lt-1).
    expect(screen.queryByRole('switch', { name: /: lit$/ })).toBeNull();
    const block = lit.closest('.light-block')!;
    const place = [...block.parentElement!.children].indexOf(block);
    await user.click(lit);
    expect(screen.queryByRole('dialog')).toBeNull();
    // Out at once, in its place, not lit: its time kept.
    expect(await screen.findByRole('button', { name: 'Light Rushlight' })).toBeTruthy();
    expect(screen.getByText('Not lit. 6 turns left')).toBeTruthy();
    expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)).toMatchObject({ lit_at: null, left_seconds: 6 * TURN });
    // No switch of any kind (Keep lit went, #1132).
    expect(screen.queryByRole('switch')).toBeNull();
    await user.click(within(await toastOf('Put out Rushlight')).getByRole('button', { name: 'Undo' }));
    const back = await screen.findByRole('button', { name: 'Put out Rushlight' });
    const backBlock = back.closest('.light-block')!;
    expect([...backBlock.parentElement!.children].indexOf(backBlock)).toBe(place);
    expect(screen.getByText('Lit, 6 turns left')).toBeTruthy();
  });

  it('several: the ring over "Light" opens "Which light?", and the one tapped is lit', async () => {
    const t = table();
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    show(t);
    const user = userEvent.setup();
    const ring = await screen.findByRole('button', { name: 'Light: choose which' });
    expect(ring.textContent).toBe('Light');
    expect(screen.getByText('No light lit')).toBeTruthy();
    expect(screen.getByText('Rushlights ×2; Reed lamp')).toBeTruthy();
    await user.click(ring);
    const pick = await screen.findByRole('dialog', { name: 'Which light?' });
    await user.click(within(pick).getByRole('button', { name: 'Reed lamp, 4 turns' }));
    expect(await screen.findByRole('button', { name: 'Put out Reed lamp' })).toBeTruthy();
  });

  it('a lit lamp with refills: no Keep lit anywhere, Refill at the end of the light\'s own row, nothing under it (#1132)', async () => {
    const t = table();
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    t.carry('line-oil', 'Fen oil', 2, { source_entry_id: 'fen-oil' });
    show(t);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Light Reed lamp' }));
    const ring = await screen.findByRole('button', { name: 'Put out Reed lamp' });
    // Keep lit went: no switch, no name, no ⓘ.
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByText('Keep lit')).toBeNull();
    expect(screen.queryByRole('button', { name: 'About Keep lit' })).toBeNull();
    // Refill is the light row's last part, the ring first: no row under it (where it stands per width is light-tap's).
    const row = ring.closest('.light-block__row')!;
    const refill = within(row as HTMLElement).getByRole('button', { name: 'Refill' });
    expect(row.lastElementChild).toBe(refill);
    expect(row.nextElementSibling).toBeNull();
    expect(row.parentElement!.querySelector('.light-block__keep')).toBeNull();
  });

  it('a lit light with no refills (a rushlight) has no Refill and nothing under its row', async () => {
    const t = table();
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    show(t);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Light Rushlight' }));
    const ring = await screen.findByRole('button', { name: 'Put out Rushlight' });
    const row = ring.closest('.light-block__row')!;
    expect(within(row.parentElement as HTMLElement).queryByRole('button', { name: 'Refill' })).toBeNull();
    expect(row.nextElementSibling).toBeNull();
  });

  it("a lit lamp's line counts its refills, and Refill is a stacked button with the jug that uses one", async () => {
    const t = table();
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    t.carry('line-oil', 'Fen oil', 2, { source_entry_id: 'fen-oil' });
    show(t);
    const user = userEvent.setup();
    expect(await screen.findByText('Not lit. 4 turns. 2 refills left')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Light Reed lamp' }));
    expect(await screen.findByText('Lit, 4 turns left. 2 refills left')).toBeTruthy();
    const refill = screen.getByRole('button', { name: 'Refill' });
    expect(refill.classList.contains('stacked-button')).toBe(true);
    expect(refill.querySelector('svg')).not.toBeNull();
    // Its icon stands at the left of its word, one line (the beside variant; Francis, sitting C, 11 Dec 2026).
    expect(refill.classList.contains('stacked-button--beside')).toBe(true);
    expect(refill.firstElementChild?.tagName.toLowerCase()).toBe('svg');
    await user.click(refill);
    expect(await screen.findByText('Lit, 4 turns left. 1 refill left')).toBeTruthy();
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-oil')?.qty).toBe(1);
  });

  it("burnt out by the clock: no toast (the player's \"!\" holds it); At hand's Light another lights the next; then none are left, the words alone", async () => {
    // Purpose: notices-for-the-gm, the player's "!": a light burning out shows no toast any more; At hand says Burnt out
    // with Light another, which lights the next; with none left, the words alone and no button.
    const t = table();
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    const { reread } = show(t);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Light Rushlight' }));
    await screen.findByRole('button', { name: 'Put out Rushlight' });
    await gmMoves(t, 6);
    reread();
    const block = screen.getByRole('region', { name: 'At hand' });
    expect(await within(block).findByText('Burnt out')).toBeTruthy();
    expect(screen.queryByText('Rushlight burnt out')).toBeNull();
    // One of the stack was used up.
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-rush')?.qty).toBe(1);
    await user.click(within(block).getByRole('button', { name: 'Light another' }));
    expect(await screen.findByRole('button', { name: 'Put out Rushlight' })).toBeTruthy();
    await gmMoves(t, 6);
    reread();
    expect(await within(block).findByText('Burnt out. No rushlights left')).toBeTruthy();
    expect(screen.queryByText('Rushlight burnt out, No rushlights left')).toBeNull();
    expect(world.tables.inventory_lines.some((l) => l.id === 'line-rush')).toBe(false);
    // The block: the ring struck through, a picture, the words alone and no button.
    expect(within(block).getByRole('img', { name: 'Rushlight, burnt out' })).toBeTruthy();
    expect(within(block).getByText('Burnt out. No rushlights left')).toBeTruthy();
    expect(within(block).queryByRole('button')).toBeNull();
  });

  it("a spell's light (MG6) run out by the clock: no toast; At hand says Ended with Light another, nothing used up", async () => {
    // Purpose: notices-for-the-gm, the player's "!": a spell's light ending shows no toast; At hand says Ended, and its
    // Light another lights a rushlight from the pack.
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
    const block = screen.getByRole('region', { name: 'At hand' });
    expect(await within(block).findByRole('img', { name: 'Spark of the Fen, ended' })).toBeTruthy();
    expect(within(block).getByText('Ended')).toBeTruthy();
    expect(screen.queryByText('Spark of the Fen ended')).toBeNull();
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-rush')?.qty).toBe(2);
    await user.click(within(block).getByRole('button', { name: 'Light another' }));
    expect(await screen.findByRole('button', { name: 'Put out Rushlight' })).toBeTruthy();
  });

  it('Light another with exactly one light to light lights it at once, no pick', async () => {
    const t = table();
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    const { reread } = show(t);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Light Rushlight' }));
    await screen.findByRole('button', { name: 'Put out Rushlight' });
    await gmMoves(t, 6);
    reread();
    const block = screen.getByRole('region', { name: 'At hand' });
    expect(await within(block).findByText('Burnt out')).toBeTruthy();
    await user.click(within(block).getByRole('button', { name: 'Light another' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Put out Rushlight' })).toBeTruthy();
    expect(screen.getByText('Lit, 6 turns left')).toBeTruthy();
  });

  it('only a lamp with no fuel: nothing to light, the still ring and the words, no button', async () => {
    const t = table();
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' }, needs_fuel: true });
    show(t);
    const block = screen.getByRole('region', { name: 'At hand' });
    expect(await within(block).findByRole('img', { name: 'Reed lamp, not lit' })).toBeTruthy();
    expect(within(block).getByText("Nothing to light: Reed lamp needs fuel, and there's none in the pack.")).toBeTruthy();
    expect(within(block).queryByRole('button', { name: /^(Light|Put out)/ })).toBeNull();
  });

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

  it('a burnt-out lamp: the ring a picture; Refill uses one flask and lights it again', async () => {
    const t = table();
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    t.carry('line-oil', 'Fen oil', 2, { source_entry_id: 'fen-oil' });
    const { reread } = show(t);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Light Reed lamp' }));
    await screen.findByRole('button', { name: 'Put out Reed lamp' });
    await gmMoves(t, 4);
    reread();
    const block = screen.getByRole('region', { name: 'At hand' });
    expect(await within(block).findByText('Burnt out. 2 refills left')).toBeTruthy();
    expect(within(block).getByRole('img', { name: 'Reed lamp, burnt out' })).toBeTruthy();
    expect(within(block).queryByRole('button', { name: /^(Light|Put out) Reed lamp/ })).toBeNull();
    // Nothing else to light: Refill alone.
    expect(within(block).queryByRole('button', { name: 'Light another' })).toBeNull();
    await user.click(within(block).getByRole('button', { name: 'Refill' }));
    expect(await screen.findByRole('button', { name: 'Put out Reed lamp' })).toBeTruthy();
    expect(screen.getByText('Lit, 4 turns left. 1 refill left')).toBeTruthy();
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-oil')?.qty).toBe(1);
  });

  it("burnt out with fuel and another light: Refill and Light another, one width; switching back doesn't light the empty lamp, the pick offers Refill and light", async () => {
    const t = table();
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    t.carry('line-oil', 'Fen oil', 2, { source_entry_id: 'fen-oil' });
    const { reread } = show(t);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Light: choose which' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Which light?' })).getByRole('button', { name: /^Reed lamp/ }));
    await screen.findByRole('button', { name: 'Put out Reed lamp' });
    await gmMoves(t, 4);
    reread();
    const block = screen.getByRole('region', { name: 'At hand' });
    const another = await within(block).findByRole('button', { name: 'Light another' });
    const refill = within(block).getByRole('button', { name: 'Refill' });
    // The two in one button group (la-4, #1121: one height, equal widths), Refill first, each icon left of its word.
    expect(another.parentElement).toBe(refill.parentElement);
    expect(another.parentElement!.classList.contains('button-group')).toBe(true);
    expect([...another.parentElement!.children]).toEqual([refill, another]);
    for (const button of [refill, another]) {
      expect(button.classList.contains('stacked-button--beside')).toBe(true);
      expect(button.firstElementChild?.tagName.toLowerCase()).toBe('svg');
    }
    // Light another: the rushlight (the lamp is out of the running), then put it out.
    await user.click(another);
    await user.click(await screen.findByRole('button', { name: 'Put out Rushlight' }));
    await user.click(await screen.findByRole('button', { name: 'Light: choose which' }));
    const pick = await screen.findByRole('dialog', { name: 'Which light?' });
    expect(within(pick).getAllByRole('button').filter((b) => /^Reed lamp/.test(b.textContent ?? '')).map((b) => b.textContent)).toEqual(['Reed lamp, 4 turns, Refill and light (2 left)']);
    await user.click(within(pick).getByRole('button', { name: 'Reed lamp, 4 turns, Refill and light (2 left)' }));
    expect(await screen.findByRole('button', { name: 'Put out Reed lamp' })).toBeTruthy();
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-oil')?.qty).toBe(1);
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-lamp')?.needs_fuel).toBe(false);
  });

  it('a lamp swapped for a rushlight keeps its fuel and burns on from it; the rushlight swapped back loses its leftover (ruled 2026-10-30)', async () => {
    const t = table();
    t.carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    t.carry('line-rush', 'Rushlights', 2, { item_data: { lightTypeId: 'rushlight' } });
    t.carry('line-oil', 'Fen oil', 2, { source_entry_id: 'fen-oil' });
    const { reread } = show(t);
    const user = userEvent.setup();
    const pickOne = async (name: RegExp | string) => {
      await user.click(await screen.findByRole('button', { name: 'Light: choose which' }));
      await user.click(within(await screen.findByRole('dialog', { name: 'Which light?' })).getByRole('button', { name }));
    };
    await pickOne(/^Reed lamp/);
    await screen.findByText('Lit, 4 turns left. 2 refills left');
    // One turn burns, then the lamp is put out and a rushlight lit instead.
    await gmMoves(t, 1);
    reread();
    await screen.findByText('Lit, 3 turns left. 2 refills left');
    await user.click(screen.getByRole('button', { name: 'Put out Reed lamp' }));
    // Put out with another light in the pack: "No light lit", what there is, the lamp with its fuel (⚑ 3).
    expect(await screen.findByText('Reed lamp, 3 turns left; Rushlights ×2')).toBeTruthy();
    await pickOne(/^Rushlights/);
    await screen.findByText('Lit, 6 turns left');
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-lamp')?.fuel_left_seconds).toBe(3 * TURN);
    await gmMoves(t, 2);
    reread();
    await screen.findByText('Lit, 4 turns left');
    // Back to the lamp: the pick says the fuel left in it, and it burns on from there (no flask used).
    await user.click(screen.getByRole('button', { name: 'Put out Rushlight' }));
    await pickOne('Reed lamp, 3 turns left');
    expect(await screen.findByText('Lit, 3 turns left. 2 refills left')).toBeTruthy();
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-oil')?.qty).toBe(2);
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-lamp')?.fuel_left_seconds).toBeNull();
    // The rushlight's leftover 4 turns are gone: lit again, it starts a fresh one (6 turns).
    await user.click(screen.getByRole('button', { name: 'Put out Reed lamp' }));
    await pickOne(/^Rushlights/);
    expect(await screen.findByText('Lit, 6 turns left')).toBeTruthy();
  });
});

describe('a light tap on the campaign store shows its toast at once (DC7, #892)', () => {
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
      <section aria-label="At hand">
        <LightInAtHand view={view} />
      </section>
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

  it('shows "Put out Rushlight" with Undo before the database answers, and the light is out once it does', async () => {
    // Purpose: the toast is the tap's own, not the answer's: it shows in the tap's moment; the database still gets it.
    const { t, release } = await litOnStore();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Put out Rushlight' }));
    const toast = await toastOf('Put out Rushlight');
    expect(within(toast).getByRole('button', { name: 'Undo' })).toBeTruthy();
    expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at).not.toBeNull();
    release();
    await waitFor(() => expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at).toBeNull());
    expect(await screen.findByRole('button', { name: 'Light Rushlight' })).toBeTruthy();
  });

  it("undoes a Put out shown at once on the row its answer names, from the toast as from the log (#1064)", async () => {
    // Purpose: review nit 3 of #1064: the toast's Undo looks on the row the tap's answer names, not one picked by hand;
    // it brings the light back lit, and the log's Undo of the same tap leaves the same state.
    const { t, release } = await litOnStore();
    release();
    const user = userEvent.setup();
    const litAt = () => world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at;
    await user.click(await screen.findByRole('button', { name: 'Put out Rushlight' }));
    const toast = await toastOf('Put out Rushlight');
    await waitFor(() => expect(litAt()).toBeNull());
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(litAt()).not.toBeNull());
    expect(await screen.findByRole('button', { name: 'Put out Rushlight' })).toBeTruthy();
    const byToast = litAt();
    // The log's door, on the same tap made again.
    await user.click(screen.getByRole('button', { name: 'Put out Rushlight' }));
    await waitFor(() => expect(litAt()).toBeNull());
    const event = world.tables.events.filter((e) => e.type === 'light.douse').at(-1)!;
    const me: CurrentUser = { id: t.sam, roles: { [t.campaign]: 'player' } };
    expect(await runCommand(createAppRegistry(), world.db, me, undoChange, { campaignId: t.campaign, eventId: event.id as string, authorUserId: t.sam })).toMatchObject({ ok: true });
    expect(litAt()).toBe(byToast);
  });

  it('turns the toast into the error toast when the database refuses, and the light stays lit', async () => {
    // Purpose: pst-1: a refused Put out says so in the toast's place, with no Undo, and nothing changed.
    const { t, release } = await litOnStore({ message: 'Something broke.' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Put out Rushlight' }));
    await toastOf('Put out Rushlight');
    release();
    expect((await toastOf('Not saved. Try again.')).querySelector('button')).toBeNull();
    expect(world.tables.character_lights.find((l) => l.actor_id === t.wren)!.lit_at).not.toBeNull();
    expect(await screen.findByRole('button', { name: 'Put out Rushlight' })).toBeTruthy();
  });
});
