// @vitest-environment jsdom
// Undo an Update from the Rules library (spec supplement-import, "Undo an Update"; ticket #317; ⚑ B-2 ruled A; frame
// 56-5: the toast after the Update is today's toast with Undo). Invented packs only. What it checks:
//   * after an Update, the import's card says it was updated and offers Undo at its top (FX2-15, B3; the toast before);
//   * the card gone with its Undo unused (another preview opened, the screen left), the toast takes the Undo (⚑ FX2-15 1);
//   * a tap on Undo puts the pack back as it was before the Update: its version, and its entries (one the Update
//     changed, one it removed, one it added), the hidden field of the removed one included;
//   * the Undo names the Update it undoes, so the places that Update refreshed get their old words back (#382);
//   * the library's list reads again after the Undo.
import { cleanup, render, screen, within } from '@testing-library/react';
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

// Passes every rpc through, and notes each import_pack call's arguments and the request id its event tag carried (the
// id the command's events share: an Update's is the id its Undo must name).
const watchImports = () => {
  const real = world.db.rpc.bind(world.db) as unknown as (...args: unknown[]) => Record<string, unknown>;
  const sent: { args: unknown; requestId: string }[] = [];
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    const call = real(name, args) as { setHeader?: (header: string, value: string) => unknown };
    const set = call.setHeader?.bind(call);
    if (name === 'import_pack' && set) {
      call.setHeader = (header, value) => {
        sent.push({ args, requestId: (JSON.parse(atob(value)) as { requestId: string }).requestId });
        return set(header, value);
      };
    }
    return call;
  }) as unknown as typeof world.db.rpc);
  return sent;
};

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
    await screen.findByRole('heading', { name: 'Sedge Almanac is in your library.' });
    const asImported = entries();

    const sent = watchImports();
    await user.upload(screen.getByLabelText('Update Sedge Almanac from a file'), almanac('2', [{ id: 'rope', name: 'Rope, tarred', slots: 2 }, { id: 'eel-trap', name: 'Eel trap' }]));
    // No "?" since #318 (frame 56-5).
    await screen.findByRole('heading', { name: 'Update Sedge Almanac' });
    await user.click(screen.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }));
    expect(await screen.findByText('Sedge Almanac was updated.')).toBeTruthy();
    expect(entries()).toEqual(['eel-trap: Eel trap', 'marsh-folk: Marsh folk', 'rope: Rope, tarred']);

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await vi.waitFor(() => expect(world.tables.packs[0]?.version).toBe('1'));
    // The Undo names the Update's own id (the one its import_pack call carried), not just any id.
    expect(sent).toHaveLength(2);
    expect(sent[0]!.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent[1]!.args).toMatchObject({ meta: { undo_places_of: sent[0]!.requestId } });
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

  // Purpose (spec review, finding 3): an entry an earlier Update kept, marked removed, that the next Update brings back
  // renamed with new data and a new hidden part, goes back on that Update's Undo to its earlier name, data and hidden
  // part, marked removed again.
  it("Undo puts back a kept entry the Update brought back: its earlier name, data and hidden part, marked removed", async () => {
    const NEW_SECRET = 'Polished, it rings for the drowned.';
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await screen.findByRole('heading', { name: 'Your campaigns' });
    await user.click(screen.getByRole('button', { name: 'Account and device options' }));
    await user.click(screen.getByRole('button', { name: 'Rules library' }));
    await screen.findByRole('heading', { name: 'Rules library' });

    await user.upload(
      screen.getByLabelText('Import a file'),
      almanac('1', [{ id: 'rope', name: 'Rope', slots: 1 }, { id: 'bog-bell', name: 'Bog bell', slots: 1, notes: SECRET, gmOnly: ['notes'] }]),
    );
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    await screen.findByRole('heading', { name: 'Sedge Almanac is in your library.' });
    // The pack is attached to the GM's campaign, where Wren holds a Bog bell.
    const packId = String(world.tables.packs[0]?.id);
    const campaignId = String(world.tables.campaigns[0]?.id);
    world.tables.campaign_packs.push({ id: 'link-sedge', campaign_id: campaignId, pack_id: packId, pack_name: 'Sedge Almanac', option_choices: {}, overrides: {}, priority: 1 });
    const wren = world.addCharacter(campaignId, 'Wren', { approval: 'approved' });
    world.tables.inventory_lines.push({ id: 'line-bell', campaign_id: campaignId, actor_id: wren, name: 'Bog bell', qty: 1, source_pack_id: packId, source_entry_id: 'bog-bell' });
    const bell = () => world.tables.library_entries.find((e) => e.pack_entry_id === 'bog-bell');
    const bellSecret = () => world.tables.library_entry_secrets?.find((s) => s.id === bell()?.id)?.data;
    const update = async (version: string, items: Record<string, unknown>[]) => {
      await user.upload(screen.getByLabelText('Update Sedge Almanac from a file'), almanac(version, items));
      await screen.findByRole('heading', { name: 'Update Sedge Almanac' });
      await user.click(screen.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }));
      await vi.waitFor(() => expect(world.tables.packs[0]?.version).toBe(version));
    };

    // Update 1 leaves the Bog bell out: Wren holds one, so it is kept, marked removed.
    await update('2', [{ id: 'rope', name: 'Rope', slots: 1 }]);
    expect(bell()).toMatchObject({ name: 'Bog bell', removed: true });
    const kept = { name: bell()?.name, data: JSON.parse(JSON.stringify(bell()?.data)) as unknown, secret: JSON.parse(JSON.stringify(bellSecret())) as unknown };

    // Update 2 brings it back, renamed, with new data and a new hidden part.
    await update('3', [{ id: 'rope', name: 'Rope', slots: 1 }, { id: 'bog-bell', name: 'Bog bell, polished', slots: 2, notes: NEW_SECRET, gmOnly: ['notes'] }]);
    expect(bell()).toMatchObject({ name: 'Bog bell, polished', removed: false });

    // The last Update's Undo, on the import's card (FX2-15, B3); the one before it went to the toast as its card closed.
    await user.click(within(document.querySelector<HTMLElement>('.import-card')!).getByRole('button', { name: 'Undo' }));
    await vi.waitFor(() => expect(world.tables.packs[0]?.version).toBe('2'));
    expect(bell()).toMatchObject({ name: kept.name, data: kept.data, removed: true });
    expect(bellSecret()).toEqual(kept.secret);
    expect(JSON.stringify(bellSecret())).toContain(SECRET);
  });

  // Purpose (spec review, finding 3): an Update whose new entry takes over a kept entry's id (`replaces`) drops the kept
  // row; that Update's Undo puts the kept entry back and leaves no copy of the new one behind, kept in its place.
  it('Undo of an Update that renamed a kept entry away puts the kept entry back and keeps no stray copy', async () => {
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await screen.findByRole('heading', { name: 'Your campaigns' });
    await user.click(screen.getByRole('button', { name: 'Account and device options' }));
    await user.click(screen.getByRole('button', { name: 'Rules library' }));
    await screen.findByRole('heading', { name: 'Rules library' });
    await user.upload(screen.getByLabelText('Import a file'), almanac('1', [{ id: 'rope', name: 'Rope', slots: 1 }, { id: 'bog-bell', name: 'Bog bell', slots: 1 }]));
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    await screen.findByRole('heading', { name: 'Sedge Almanac is in your library.' });
    const packId = String(world.tables.packs[0]?.id);
    const campaignId = String(world.tables.campaigns[0]?.id);
    world.tables.campaign_packs.push({ id: 'link-sedge', campaign_id: campaignId, pack_id: packId, pack_name: 'Sedge Almanac', option_choices: {}, overrides: {}, priority: 1 });
    const wren = world.addCharacter(campaignId, 'Wren', { approval: 'approved' });
    world.tables.inventory_lines.push({ id: 'line-bell', campaign_id: campaignId, actor_id: wren, name: 'Bog bell', qty: 1, source_pack_id: packId, source_entry_id: 'bog-bell' });
    const update = async (version: string, items: Record<string, unknown>[]) => {
      await user.upload(screen.getByLabelText('Update Sedge Almanac from a file'), almanac(version, items));
      await screen.findByRole('heading', { name: 'Update Sedge Almanac' });
      await user.click(screen.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }));
      await vi.waitFor(() => expect(world.tables.packs[0]?.version).toBe(version));
    };
    const rows = () => world.tables.library_entries.map((e) => `${String(e.pack_entry_id)}${e.removed === true ? ' (kept)' : ''}`).sort();

    await update('2', [{ id: 'rope', name: 'Rope', slots: 1 }]);
    expect(rows()).toEqual(['bog-bell (kept)', 'marsh-folk', 'rope']);
    // Update 2's Bronze bell replaces the kept Bog bell's id: the kept row goes.
    await update('3', [{ id: 'rope', name: 'Rope', slots: 1 }, { id: 'bronze-bell', name: 'Bronze bell', replaces: ['bog-bell'] }]);
    expect(rows()).toEqual(['bronze-bell', 'marsh-folk', 'rope']);

    // The last Update's Undo, on the import's card (FX2-15, B3); the one before it went to the toast as its card closed.
    await user.click(within(document.querySelector<HTMLElement>('.import-card')!).getByRole('button', { name: 'Undo' }));
    await vi.waitFor(() => expect(world.tables.packs[0]?.version).toBe('2'));
    expect(rows()).toEqual(['bog-bell (kept)', 'marsh-folk', 'rope']);
  });

  /** The Rules library open, Sedge Almanac imported (version 1), then updated to version 2, its card showing. */
  async function updated(user: ReturnType<typeof userEvent.setup>) {
    render(<Root db={world.db} />);
    await screen.findByRole('heading', { name: 'Your campaigns' });
    await user.click(screen.getByRole('button', { name: 'Account and device options' }));
    await user.click(screen.getByRole('button', { name: 'Rules library' }));
    await screen.findByRole('heading', { name: 'Rules library' });
    await user.upload(screen.getByLabelText('Import a file'), almanac('1', [{ id: 'rope', name: 'Rope', slots: 1 }]));
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    await screen.findByRole('heading', { name: 'Sedge Almanac is in your library.' });
    await user.upload(screen.getByLabelText('Update Sedge Almanac from a file'), almanac('2', [{ id: 'rope', name: 'Rope, tarred', slots: 1 }]));
    await user.click(await screen.findByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }));
    await screen.findByText('Sedge Almanac was updated.');
  }

  // Purpose (#504): an Undo tapped after leaving the Rules library, the pack saved again since the Update, writes
  // nothing and says so in a toast where the person now is.
  it('an Undo after leaving the library, the pack saved again since, writes nothing and says so', async () => {
    const user = userEvent.setup();
    await updated(user);
    Object.assign(world.tables.packs[0]!, { updated_at: '2099-01-01T00:00:00Z' });
    await user.click(screen.getByRole('button', { name: /campaigns/i }));
    await screen.findByRole('heading', { name: 'Your campaigns' });
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText("That's changed since. Here's the latest.")).toBeTruthy();
    expect(world.tables.packs[0]?.version).toBe('2');
  });

  // Purpose (#504): an Undo closes a preview opened after the Update: its counts compared with the version just undone.
  it('an Undo closes a preview opened after the Update', async () => {
    const user = userEvent.setup();
    await updated(user);
    await user.upload(screen.getByLabelText('Update Sedge Almanac from a file'), almanac('3', [{ id: 'rope', name: 'Rope', slots: 3 }]));
    await screen.findByRole('heading', { name: 'Update Sedge Almanac' });
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await vi.waitFor(() => expect(screen.queryByRole('heading', { name: 'Update Sedge Almanac' })).toBeNull());
    expect(world.tables.packs[0]?.version).toBe('1');
  });
});
