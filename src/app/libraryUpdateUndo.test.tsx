// @vitest-environment jsdom
// Undo an Update from the Rules library (spec supplement-import, "Undo an Update"; ticket #317; ⚑ B-2 ruled A; frame
// 56-5: the toast after the Update is today's toast with Undo). Invented packs only. What it checks:
//   * after an Update, the toast says it was updated and offers Undo;
//   * a tap on Undo puts the pack back as it was before the Update: its version, and its entries (one the Update
//     changed, one it removed, one it added), the hidden field of the removed one included;
//   * the library's list reads again after the Undo.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  world.addCampaign('The Ash Barrows', gm);
  world.signInAs(gm);
});

afterEach(() => cleanup());

const SECRET = 'It hums near the drowned.';
const almanac = (version: string, items: Record<string, unknown>[]) =>
  new File(
    [JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Sedge Almanac', version, kind: 'setting' }, items, races: [{ id: 'marsh-folk', name: 'Marsh folk' }] })],
    'sedge-almanac.json',
    { type: 'application/json' },
  );

const entries = () =>
  world.tables.library_entries
    .filter((e) => e.removed !== true)
    .map((e) => `${String(e.pack_entry_id)}: ${String(e.name)}`)
    .sort();

describe("an Update's Undo (#317)", () => {
  it("the toast after an Update offers Undo, and Undo puts the pack back as it was", async () => {
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await screen.findByRole('heading', { name: 'Your campaigns' });
    await user.click(screen.getByRole('button', { name: 'Account and device options' }));
    await user.click(screen.getByRole('button', { name: 'Rules library' }));
    await screen.findByRole('heading', { name: 'Rules library' });

    await user.upload(
      screen.getByLabelText('Import a file'),
      almanac('1', [{ id: 'rope', name: 'Rope', slots: 1 }, { id: 'bog-bell', name: 'Bog bell', notes: SECRET, gmOnly: ['notes'] }]),
    );
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    await screen.findByText('Sedge Almanac was added to your library.');
    const asImported = entries();

    await user.upload(screen.getByLabelText('Update Sedge Almanac from a file'), almanac('2', [{ id: 'rope', name: 'Rope, tarred', slots: 2 }, { id: 'eel-trap', name: 'Eel trap' }]));
    // No "?" since #318 (frame 56-5).
    await screen.findByRole('heading', { name: 'Update Sedge Almanac' });
    await user.click(screen.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }));
    expect(await screen.findByText('Sedge Almanac was updated.')).toBeTruthy();
    expect(entries()).toEqual(['eel-trap: Eel trap', 'marsh-folk: Marsh folk', 'rope: Rope, tarred']);

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await vi.waitFor(() => expect(world.tables.packs[0]?.version).toBe('1'));
    expect(entries()).toEqual(asImported);
    expect(asImported).toEqual(['bog-bell: Bog bell', 'marsh-folk: Marsh folk', 'rope: Rope']);
    // The removed entry's hidden note came back with it, kept apart as before.
    const bell = world.tables.library_entries.find((e) => e.pack_entry_id === 'bog-bell');
    const secret = world.tables.library_entry_secrets?.find((s) => s.id === bell?.id);
    expect(JSON.stringify(bell?.data)).not.toContain(SECRET);
    expect(JSON.stringify(secret?.data)).toContain(SECRET);
    // The list reads again: the row shows version 1.
    expect(await screen.findByText(/version 1,/)).toBeTruthy();
  });
});
