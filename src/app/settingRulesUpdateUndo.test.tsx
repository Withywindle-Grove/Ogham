// @vitest-environment jsdom
// Undo after an Update from a campaign's Setting rules too (ticket #468; ruling 7 of sitting C of spec
// supplement-import, 2026-12-03): one Update has one way back wherever it ran. The same toast with Undo the Rules
// library shows (#317), and the same held-version Undo (`updateWithUndo`; its edges, #504). Invented packs only.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { loadCurrentUser } from '../core/currentUser.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { SettingRules } from './SettingRules.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  forgetCampaignSetting();
});

const SECRET = 'It hums near the drowned.';
const UPDATE = /^Update( in \d+ campaigns?)?$/;
const NEWER = [{ id: 'rope', name: 'Rope, tarred', slots: 2 }, { id: 'eel-trap', name: 'Eel trap' }];
/** A query whose every answer is an error, whatever it asks. */
const unreadable: Record<string, unknown> = {
  ...Object.fromEntries(['select', 'eq', 'is', 'in', 'order', 'range', 'maybeSingle'].map((step) => [step, () => unreadable])),
  then: (answer: (result: unknown) => unknown) => answer({ data: null, error: { message: 'Failed to fetch' } }),
};
const mireRules = (version: string, items: Record<string, unknown>[], name = 'Mire Rules') =>
  new File([JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name, version, kind: 'setting' }, items })], 'mire-rules.json', {
    type: 'application/json',
  });

// Passes every rpc through, and notes each import_pack call's arguments and the request id its event tag carried (the
// id the command's events share: an Update's is the id its Undo must name).
const watchImports = (world: { db: { rpc: unknown } }) => {
  const fake = world.db as unknown as { rpc: (...args: unknown[]) => Record<string, unknown> };
  const real = fake.rpc.bind(fake);
  const sent: { args: unknown; requestId: string }[] = [];
  vi.spyOn(fake, 'rpc').mockImplementation(((name: string, args: unknown) => {
    const call = real(name, args) as { setHeader?: (header: string, value: string) => unknown };
    const set = call.setHeader?.bind(call);
    if (name === 'import_pack' && set) {
      call.setHeader = (header, value) => {
        sent.push({ args, requestId: (JSON.parse(atob(value)) as { requestId: string }).requestId });
        return set(header, value);
      };
    }
    return call;
  }) as never);
  return sent;
};

// Purpose: an Update run from a campaign's Setting rules shows the toast "<pack> was updated." with Undo, and a tap on
// Undo puts the pack back as it was: its version, the entry it changed, the entry it dropped (a character's, so kept,
// marked removed, its hidden note kept apart) back as before, and the entry it added gone. (That both are logged is the
// database's: supabase/tests/supplement-317-undo-update.test.ts.) The Undo names the Update it undoes, so the places
// made from the pack get their old words back from its events.
it("an Update from Setting rules offers Undo, and Undo puts the pack and its kept entries back as before", async () => {
  const { world, entries } = await opened();
  const before = entries();
  const tap = userEvent.setup();

  const sent = watchImports(world);
  await update(tap, 'Mire Rules', mireRules('2', NEWER));
  await waitFor(() => expect(world.tables.packs[0]?.version).toBe('2'));
  expect(entries()).toEqual(['bog-bell: Bog bell (kept)', 'eel-trap: Eel trap', 'rope: Rope, tarred']);
  const toast = await screen.findByText('Mire Rules was updated.');
  expect(toast).toBeTruthy();

  await tap.click(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(world.tables.packs[0]?.version).toBe('1'));
  expect(entries()).toEqual(before);
  // The Undo names the Update it undoes (#382, review of #476): the places' old words come back from its events, not
  // from a refresh run backwards.
  // It is the Update's own id (the one its import_pack call carried), not just any id.
  expect(sent).toHaveLength(2);
  expect(sent[0]!.requestId).toMatch(/^[0-9a-f-]{36}$/);
  expect(sent[1]!.args).toMatchObject({ meta: { undo_places_of: sent[0]!.requestId } });
  // The dropped entry's hidden note came back with it, kept apart as before.
  const bell = world.tables.library_entries.find((e) => e.pack_entry_id === 'bog-bell');
  expect(JSON.stringify(bell?.data)).not.toContain(SECRET);
  expect(JSON.stringify(world.tables.library_entry_secrets?.find((s) => s.id === bell?.id)?.data)).toContain(SECRET);
});

// Purpose: an Update whose older version can't be read first changes nothing, and says so.
it("an Update that can't read the version it replaces changes nothing and says so", async () => {
  const { world } = await opened();
  const tap = userEvent.setup();
  await tap.upload(screen.getByLabelText('Update Mire Rules from a new file'), mireRules('2', NEWER));
  await screen.findByRole('heading', { name: 'Update Mire Rules' });
  const from = world.db.from.bind(world.db);
  vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'packs' ? unreadable : from(table as never))) as unknown as typeof world.db.from);
  await tap.click(screen.getByRole('button', { name: UPDATE }));
  expect(await screen.findByText("Couldn't update the setting rules. Nothing was changed; try again.")).toBeTruthy();
  expect(world.tables.packs[0]?.version).toBe('1');
});

// Purpose: an Undo that fails is seen even after the GM left Setting rules: an error toast says nothing was changed.
it('an Undo that fails after leaving Setting rules says so in a toast', async () => {
  const { world, leave } = await opened();
  const tap = userEvent.setup();
  await update(tap, 'Mire Rules', mireRules('2', NEWER));
  await screen.findByText('Mire Rules was updated.');
  leave();
  vi.spyOn(world.db, 'rpc').mockImplementation((() => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } })) as unknown as typeof world.db.rpc);
  await tap.click(screen.getByRole('button', { name: 'Undo' }));
  expect(await screen.findByText("Couldn't update the setting rules. Nothing was changed; try again.")).toBeTruthy();
  expect(world.tables.packs[0]?.version).toBe('2');
});

// Purpose: an Undo never overwrites a later save: with the pack saved again since the Update (another tab's entry edit,
// so the same version), it says the pack changed since and writes nothing.
it('an Undo after someone saved the pack again writes nothing and says so', async () => {
  const { world, entries } = await opened();
  const tap = userEvent.setup();
  await update(tap, 'Mire Rules', mireRules('2', NEWER));
  await screen.findByText('Mire Rules was updated.');
  const rope = world.tables.library_entries.find((e) => e.pack_entry_id === 'rope');
  Object.assign(rope!, { name: 'Rope, mended' });
  Object.assign(world.tables.packs[0]!, { updated_at: '2099-01-01T00:00:00Z' });
  await tap.click(screen.getByRole('button', { name: 'Undo' }));
  expect(await screen.findByText("That's changed since. Here's the latest.")).toBeTruthy();
  expect(world.tables.packs[0]?.version).toBe('2');
  expect(entries()).toContain('rope: Rope, mended');
});

// Purpose: an Undo tapped while another change is saving waits for it, then runs: neither is lost.
it('an Undo tapped while another Update is saving waits for it, then runs', async () => {
  const { world } = await opened();
  const tap = userEvent.setup();
  await update(tap, 'Mire Rules', mireRules('2', NEWER));
  await screen.findByText('Mire Rules was updated.');
  // Fen Rules' Update is held while it saves.
  const rpc = world.db.rpc.bind(world.db) as unknown as (...args: unknown[]) => Promise<unknown>;
  const saved: string[] = [];
  let release = () => {};
  const held = new Promise<void>((go) => (release = go));
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: { replace_pack_id?: string }) => {
    if (name !== 'import_pack') return rpc(name, args);
    saved.push(String(args.replace_pack_id));
    return args.replace_pack_id === 'pack-fen' ? held.then(() => rpc(name, args)) : rpc(name, args);
  }) as unknown as typeof world.db.rpc);
  await update(tap, 'Fen Rules', mireRules('2', NEWER, 'Fen Rules'));
  await waitFor(() => expect(saved).toEqual(['pack-fen']));
  await tap.click(screen.getByRole('button', { name: 'Undo' }));
  await new Promise((later) => setTimeout(later, 250));
  expect(saved).toEqual(['pack-fen']);
  release();
  await waitFor(() => expect(world.tables.packs[0]?.version).toBe('1'));
  expect(world.tables.packs[1]?.version).toBe('2');
});

// Purpose: an Undo closes a preview opened after the Update: its counts compared with the version just undone.
it('an Undo closes a preview opened after the Update', async () => {
  const { world } = await opened();
  const tap = userEvent.setup();
  await update(tap, 'Mire Rules', mireRules('2', NEWER));
  await screen.findByText('Mire Rules was updated.');
  await tap.upload(screen.getByLabelText('Update Mire Rules from a new file'), mireRules('3', NEWER));
  await screen.findByRole('heading', { name: 'Update Mire Rules' });
  await tap.click(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Update Mire Rules' })).toBeNull());
  expect(world.tables.packs[0]?.version).toBe('1');
});

/** A campaign's Setting rules, open for its GM: Mire Rules and Fen Rules, and Fen the character with a Bog bell. */
async function opened() {
  forgetCampaignSetting();
  const world = createFakeDb();
  const gm = world.addPerson('wren@lantern.example', 'Wren');
  world.signInAs(gm);
  const campaignId = world.addCampaign('The Mire Road', gm);
  world.tables.packs.push({
    id: 'pack-mire',
    owner_user_id: gm,
    campaign_id: null,
    name: 'Mire Rules',
    version: '1',
    kind: 'setting',
    format_version: 2,
    source: '',
    notes: '',
    extra_meta: {},
    updated_at: '2026-11-01T12:00:00Z',
  });
  world.tables.packs.push({ ...world.tables.packs[0]!, id: 'pack-fen', name: 'Fen Rules' });
  world.tables.campaign_packs.push({ id: 'link-mire', campaign_id: campaignId, pack_id: 'pack-mire', pack_name: 'Mire Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaignId, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 2 });
  world.tables.library_entries.push(
    { id: 'e-rope', pack_id: 'pack-mire', kind: 'item', pack_entry_id: 'rope', name: 'Rope', data: { id: 'rope', name: 'Rope', slots: 1 }, removed: false },
    { id: 'e-bell', pack_id: 'pack-mire', kind: 'item', pack_entry_id: 'bog-bell', name: 'Bog bell', data: { id: 'bog-bell', name: 'Bog bell', gmOnly: ['notes'] }, removed: false },
  );
  world.tables.library_entry_secrets = [{ id: 'e-bell', pack_id: 'pack-mire', data: { notes: SECRET } }];
  // Fen holds a Bog bell, so an Update that leaves it out keeps it, marked removed.
  const fen = world.addCharacter(campaignId, 'Fen', { approval: 'approved' });
  world.tables.inventory_lines.push({ id: 'line-bell', campaign_id: campaignId, actor_id: fen, name: 'Bog bell', qty: 1, source_pack_id: 'pack-mire', source_entry_id: 'bog-bell' });
  const user = await loadCurrentUser(world.db);
  if (!user) throw new Error('not signed in');
  const entries = () =>
    world.tables.library_entries
      .filter((e) => e.pack_id === 'pack-mire')
      .map((e) => `${String(e.pack_entry_id)}: ${String(e.name)}${e.removed === true ? ' (kept)' : ''}`)
      .sort();
  const campaign: OpenCampaign = { id: campaignId, name: 'The Mire Road', role: 'gm', line: null, retiredAt: null };
  const shown = (open: boolean) => (
    <ToastHost>
      <CampaignLog db={world.db} user={user} campaignId={campaignId}>
        {open && <SettingRules db={world.db} user={user} campaign={campaign} />}
      </CampaignLog>
    </ToastHost>
  );
  const { rerender } = render(shown(true));
  await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
  return { world, entries, leave: () => rerender(shown(false)) };
}

/** Updates a pack from Setting rules with a newer file, past its preview. */
async function update(tap: ReturnType<typeof userEvent.setup>, name: string, file: File) {
  await tap.upload(screen.getByLabelText(`Update ${name} from a new file`), file);
  await screen.findByRole('heading', { name: `Update ${name}` });
  await tap.click(screen.getByRole('button', { name: UPDATE }));
}
