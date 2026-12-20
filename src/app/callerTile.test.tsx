// @vitest-environment jsdom
// The Caller tile (GP4 #1388; pp93-1, frame 93-22, approved 2026-12-18), clicked through against the stand-in
// database. Invented characters. In plain words:
//   * the tile shows the banner's mark, "Caller" and the caller's name; "No caller" when none;
//   * a tap opens the party's circles under it (the banner's own picker), the caller now marked; a pick changes the
//     caller at once with no toast, the circles close, and the log's Undo puts the one before back (92-7; #1342);
//   * picking the caller now writes nothing; ✕ closes the circles with nothing changed.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { TileGrid } from '../ui/TileGrid.tsx';
import { callerOf } from './partyCircles.ts';
import { CallerTile } from './CallerTile.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
});
afterEach(() => cleanup());

function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren of the Lantern Wardens', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.signInAs(gm);
  return { gm, campaign, wren, ash, user: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser };
}

const settingsOf = (t: ReturnType<typeof table>) => world.tables.campaigns.find((c) => c.id === t.campaign)!.settings as { caller?: string | null } | null;

/** The tile as the Scene draws it: the caller read from the campaign's settings again after each change. */
function Scene({ t }: { t: ReturnType<typeof table> }) {
  const [, setVersion] = useState(0);
  const people = [
    { id: t.wren, name: 'Wren of the Lantern Wardens', initials: 'WL', portraitAssetId: null },
    { id: t.ash, name: 'Ash', initials: 'A', portraitAssetId: null },
  ];
  return (
    <TileGrid>
      <CallerTile db={world.db} user={t.user} campaignId={t.campaign} people={people} caller={callerOf(settingsOf(t), [t.wren, t.ash])} onChanged={() => setVersion((v) => v + 1)} />
    </TileGrid>
  );
}

function show(t: ReturnType<typeof table>) {
  return render(
    <ToastHost>
      <Scene t={t} />
    </ToastHost>,
  );
}

describe('the Caller tile (GP4 #1388)', () => {
  // Purpose (story 31): with no caller set the tile says "No caller", so the GM knows to pick one.
  it('says "No caller" when none is set', () => {
    show(table());
    const tile = screen.getByRole('button', { name: 'Caller: No caller. Change the caller' });
    expect(tile.textContent).toBe('Caller No caller');
  });

  // Purpose (stories 29, 30; seam 1): the tile shows the caller; a tap opens the party's circles with the caller now
  // marked; a pick changes the caller at once with no toast, the circles close, and the log's Undo puts the one before
  // back.
  it('shows the caller; a pick from the circles changes it with no toast, and the log’s Undo puts it back', async () => {
    const t = table();
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { caller: t.ash };
    show(t);
    const user = userEvent.setup();
    const tile = screen.getByRole('button', { name: 'Caller: Ash. Change the caller' });
    expect(tile.textContent).toBe('Caller Ash');
    expect(tile.getAttribute('aria-expanded')).toBe('false');
    await user.click(tile);
    expect(tile.getAttribute('aria-expanded')).toBe('true');
    const choose = screen.getByRole('group', { name: 'Choose the caller' });
    expect(within(choose).getByRole('button', { name: 'Ash, the caller now' })).toBeTruthy();
    expect(within(choose).getByRole('button', { name: 'No caller' })).toBeTruthy();
    await user.click(within(choose).getByRole('button', { name: 'Wren of the Lantern Wardens' }));
    expect(await screen.findByRole('button', { name: 'Caller: Wren of the Lantern Wardens. Change the caller' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Choose the caller' })).toBeNull();
    expect(screen.queryByRole('status')?.textContent ?? '').not.toMatch(/caller/i);
    expect(settingsOf(t)?.caller).toBe(t.wren);
    expect((await undoNewestFromLog(world, t.user, t.campaign, 'campaign.update')).ok).toBe(true);
    expect(settingsOf(t)?.caller).toBe(t.ash);
  });

  // Purpose: picking the caller now writes nothing, and ✕ closes the circles with nothing changed.
  it('the caller picked again writes nothing; ✕ closes the circles with nothing changed', async () => {
    const t = table();
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { caller: t.wren };
    show(t);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Caller: Wren of the Lantern Wardens. Change the caller' }));
    await user.click(within(screen.getByRole('group', { name: 'Choose the caller' })).getByRole('button', { name: 'Wren of the Lantern Wardens, the caller now' }));
    expect(screen.queryByRole('group', { name: 'Choose the caller' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Caller: Wren of the Lantern Wardens. Change the caller' }));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Choose the caller' })).toBeNull());
    expect(world.tables.events.some((e) => e.type === 'campaign.update')).toBe(false);
  });
});
