// @vitest-environment jsdom
// The Caller tile of the GM's Scene page (#1669; page 97, 97-G1, approved 2026-12-21; its pick GP4 #1388), clicked
// through against the stand-in database. Invented characters. In plain words:
//   * the tile shows the banner's mark and the caller's name; "No caller" when none;
//   * its Elect caller (#1677; 97-G5, 97-G6) opens the party's circles in a sheet, the caller now marked, no name drawn;
//     a pick changes the caller at once with no toast, the sheet closes, and the log's Undo puts the one before back
//     (92-7; #1342); "No caller" is a pick like the others;
//   * picking the caller now writes nothing; ✕ closes the sheet with nothing changed.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { GmTopTiles } from './GmScenePage.tsx';
import { callerOf } from './partyCircles.ts';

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

/** The tiles as the Scene draws them: the caller read from the campaign's settings again after each change. */
function Scene({ t }: { t: ReturnType<typeof table> }) {
  const [, setVersion] = useState(0);
  const people = [
    { id: t.wren, name: 'Wren of the Lantern Wardens', initials: 'WL', portraitAssetId: null },
    { id: t.ash, name: 'Ash', initials: 'A', portraitAssetId: null },
  ];
  const callerNow = { people, caller: callerOf(settingsOf(t), [t.wren, t.ash]), onChanged: () => setVersion((v) => v + 1) };
  return <GmTopTiles db={world.db} user={t.user} campaignId={t.campaign} group={1} callerNow={callerNow} notesOn={null} onNoNotes={() => undefined} dungeon={false} weather={null} onWeather={() => undefined} checkDue={false} onEncounter={() => undefined} />;
}

function show(t: ReturnType<typeof table>) {
  return render(
    <ToastHost>
      <Scene t={t} />
    </ToastHost>,
  );
}

describe('the Caller tile (#1669; GP4 #1388)', () => {
  // Purpose (story 31): with no caller set the tile says "No caller", so the GM knows to pick one.
  it('says "No caller" when none is set', () => {
    show(table());
    expect(screen.getByRole('button', { name: 'Caller: No caller' }).textContent).toBe('No caller');
  });

  /** Taps the caller's tile, then Elect caller: its sheet of circles. */
  async function elect(user: ReturnType<typeof userEvent.setup>, tile: HTMLElement) {
    await user.click(tile);
    await user.click(screen.getByRole('button', { name: 'Elect caller' }));
    // The small tiles go as the sheet opens.
    expect(tile.getAttribute('aria-expanded')).toBe('false');
    return within(screen.getByRole('dialog', { name: 'Elect caller' }));
  }

  // Purpose (stories 29, 30; seam 1; 97-G6): the tile shows the caller; Elect caller opens the party's circles with the
  // caller now marked and no name drawn; a pick changes the caller at once with no toast, the sheet closes, and the
  // log's Undo puts the one before back.
  it('shows the caller; a pick from the circles changes it with no toast, and the log’s Undo puts it back', async () => {
    const t = table();
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { caller: t.ash };
    show(t);
    const user = userEvent.setup();
    const tile = screen.getByRole('button', { name: 'Caller: Ash' });
    expect(tile.textContent).toBe('Ash');
    expect(tile.getAttribute('aria-expanded')).toBe('false');
    const choose = await elect(user, tile);
    expect(choose.getByRole('button', { name: 'Ash, the caller now' }).textContent).toBe('A');
    expect(choose.getByRole('button', { name: 'No caller' })).toBeTruthy();
    expect(choose.queryByText('Ash')).toBeNull();
    await user.click(choose.getByRole('button', { name: 'Wren of the Lantern Wardens' }));
    expect(await screen.findByRole('button', { name: 'Caller: Wren of the Lantern Wardens' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('status')?.textContent ?? '').not.toMatch(/caller/i);
    expect(settingsOf(t)?.caller).toBe(t.wren);
    expect((await undoNewestFromLog(world, t.user, t.campaign, 'campaign.update')).ok).toBe(true);
    expect(settingsOf(t)?.caller).toBe(t.ash);
  });

  // Purpose (the ticket's "No caller is a choice"): "No caller" is picked like a person, and is then the one marked.
  it('"No caller" is a choice', async () => {
    const t = table();
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { caller: t.ash };
    show(t);
    const user = userEvent.setup();
    await user.click((await elect(user, screen.getByRole('button', { name: 'Caller: Ash' }))).getByRole('button', { name: 'No caller' }));
    const tile = await screen.findByRole('button', { name: 'Caller: No caller' });
    expect(settingsOf(t)?.caller ?? null).toBeNull();
    expect((await elect(user, tile)).getByRole('button', { name: 'No caller, the caller now' })).toBeTruthy();
  });

  // Purpose: picking the caller now writes nothing, and ✕ closes the sheet with nothing changed.
  it('the caller picked again writes nothing; ✕ closes the sheet with nothing changed', async () => {
    const t = table();
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { caller: t.wren };
    show(t);
    const user = userEvent.setup();
    const tile = { name: 'Caller: Wren of the Lantern Wardens' };
    await user.click((await elect(user, screen.getByRole('button', tile))).getByRole('button', { name: 'Wren of the Lantern Wardens, the caller now' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click((await elect(user, screen.getByRole('button', tile))).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(world.tables.events.some((e) => e.type === 'campaign.update')).toBe(false);
  });
});
