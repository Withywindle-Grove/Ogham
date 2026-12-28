// @vitest-environment jsdom
// The GM's Region sheet's eyes and switches turn at the tap (#2315), before the database has answered. For each kind (a
// Knowledge section's eye, a rule's eye, the Encounters switch), in plain words:
//   1. with the answer held back, it shows its new state;
//   2. a refusal turns it back and says why;
//   3. two quick taps end in the second state, on the screen and in the database;
// and across kinds:
//   4. a tap on one eye while another still waits for its answer works too, and says nothing;
//   5. a read asked before the answer, and heard after it, does not turn the eye back.
// Invented names only.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { levelsAt } from '../modules/expedition/placeLevels.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { useRegionEyes } from './regionEyes.tsx';
import { RegionSheet } from './RegionSheet.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const FEN = {
  packId: 'pack-fen',
  entryId: 'low-fen',
  name: 'The Low Fen',
  data: {
    type: 'area',
    gm: { sections: [{ heading: 'Why the fen sinks', text: 'The sluice was sold.' }] },
    rules: [{ id: 'wet-boots', name: 'Wet boots', text: 'Boots stay wet for a day.' }],
    encounterCheck: { chance: { die: 'd6', on: [1] }, tableRef: 'fen-table' },
  },
};

let world: FakeWorld;
let campaign: string;
let gm: CurrentUser;

/** Gates by the database function's name: a call waits until `open`; `refuse` makes it answer with those words. */
let gates: { name: string; open: () => void }[];
let held: Map<string, { refuse?: string }>;

beforeEach(() => {
  world = createFakeDb();
  const gmId = world.addPerson('wren@fen.example', 'Wren');
  campaign = world.addCampaign('The Wet Year', gmId);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gmId, campaign_id: null, name: 'Fen', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-12-05T10:00:00Z' });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-low-fen', pack_id: 'pack-fen', kind: 'location', pack_entry_id: 'low-fen', name: FEN.name, removed: false, data: { id: 'low-fen', name: FEN.name, ...FEN.data } });
  world.signInAs(gmId);
  gm = { id: gmId, roles: { [campaign]: 'gm' } } as unknown as CurrentUser;
  gates = [];
  held = new Map();
  const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    const how = held.get(name);
    if (!how) return real(name, args);
    const gate = new Promise<void>((open) => gates.push({ name, open }));
    const answer = () => (how.refuse ? { data: null, error: { code: 'P0001', message: how.refuse } } : real(name, args));
    const call = { setHeader: () => call, abortSignal: () => call, then: (done?: (v: unknown) => unknown, failed?: (e: unknown) => unknown) => gate.then(answer).then(done, failed) };
    return call;
  }) as never);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const release = () => act(async () => gates.shift()!.open());

function Sheet({ db }: { db: Db }) {
  const chain = [FEN];
  const eyes = useRegionEyes({ db, user: gm, campaignId: campaign, group: 1, chain, open: true, refused: () => null });
  return <RegionSheet levels={levelsAt(chain)} eyes={eyes} onClose={() => undefined} />;
}

/** The sheet, on the tab that holds the eye. */
async function draw(tab: string, db: Db = world.db as unknown as Db) {
  render(
    <ToastHost>
      <Sheet db={db} />
    </ToastHost>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: tab }));
  return user;
}

const KINDS = [
  { kind: "a Knowledge section's eye", tab: 'Knowledge', name: 'Shown to the players: Why the fen sinks', rpc: 'set_knowledge_share', before: false, stored: () => world.tables.knowledge_shares.find((s) => !s.undone)?.shared },
  { kind: "a rule's eye", tab: 'Rules', name: 'Shown to the players: Wet boots', rpc: 'set_place_rule_switch', before: true, stored: () => world.tables.place_rule_switches.find((s) => s.which === 'eye' && !s.undone)?.value },
  { kind: 'the Encounters switch', tab: 'Rules', name: /Encounters/, rpc: 'set_place_rule_switch', before: true, stored: () => world.tables.place_rule_switches.find((s) => s.which === 'encounters' && !s.undone)?.value },
];

const eye = (name: string | RegExp) => screen.getByRole('switch', { name });
const stands = (name: string | RegExp) => eye(name).getAttribute('aria-checked');

describe.each(KINDS)('$kind at the tap (#2315)', ({ tab, name, rpc, before, stored }) => {
  // Purpose: with the answer held back the eye already stands in its new state, and stays there once it is answered.
  it('turns before the database has answered, and stays', async () => {
    const user = await draw(tab);
    await screen.findByRole('switch', { name });
    expect(stands(name)).toBe(String(before));
    held.set(rpc, {});
    await user.click(eye(name));
    expect(gates).toHaveLength(1);
    expect(stands(name)).toBe(String(!before));
    await release();
    await waitFor(() => expect(stored()).toBe(!before));
    expect(stands(name)).toBe(String(!before));
  });

  // Purpose: a refusal turns the eye back and says the refusal's words.
  it('turns back at a refusal and says why', async () => {
    const user = await draw(tab);
    await screen.findByRole('switch', { name });
    held.set(rpc, { refuse: 'The sluice is shut.' });
    await user.click(eye(name));
    expect(stands(name)).toBe(String(!before));
    await release();
    expect(await screen.findByText('The sluice is shut.')).toBeTruthy();
    expect(screen.getByRole('switch', { name, hidden: true }).getAttribute('aria-checked')).toBe(String(before));
  });

  // Purpose: two quick taps leave the eye as it was, on the screen at once and in the database at the end, and say nothing.
  it('ends in the second state after two quick taps', async () => {
    const user = await draw(tab);
    await screen.findByRole('switch', { name });
    held.set(rpc, {});
    await user.click(eye(name));
    await user.click(eye(name));
    expect(stands(name)).toBe(String(before));
    await release();
    await waitFor(() => expect(gates).toHaveLength(1));
    expect(stands(name)).toBe(String(before));
    await release();
    await waitFor(() => expect(stored()).toBe(before));
    expect(stands(name)).toBe(String(before));
    expect(screen.queryByText('Still saving…')).toBeNull();
  });
});

describe('two eyes of the Region sheet (#2315)', () => {
  // Purpose: a second, different eye turns at its tap while the first still waits; no "Still saving…" comes.
  it('turns a second eye while the first still waits', async () => {
    const user = await draw('Rules');
    await screen.findByRole('switch', { name: KINDS[1]!.name });
    held.set('set_place_rule_switch', {});
    await user.click(eye(KINDS[1]!.name));
    await user.click(eye(KINDS[2]!.name));
    expect(gates).toHaveLength(2);
    expect([stands(KINDS[1]!.name), stands(KINDS[2]!.name)]).toEqual(['false', 'false']);
    expect(screen.queryByText('Still saving…')).toBeNull();
    await release();
    expect([stands(KINDS[1]!.name), stands(KINDS[2]!.name)]).toEqual(['false', 'false']);
    await release();
    await waitFor(() => expect([KINDS[1]!.stored(), KINDS[2]!.stored()]).toEqual([false, false]));
    expect([stands(KINDS[1]!.name), stands(KINDS[2]!.name)]).toEqual(['false', 'false']);
  });

  // Purpose: with the read after the answer held back, the eye stays as answered: it does not go back to what was read
  // before the tap.
  it('keeps its new state while it is read again', async () => {
    let hang = false;
    const slow = new Proxy(world.db as object, {
      get(target, key) {
        const value = (target as Record<PropertyKey, unknown>)[key];
        if (key !== 'from') return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
        return (table: string) => {
          if (!hang || table !== 'knowledge_shares') return (value as (t: string) => unknown).call(target, table);
          const never: unknown = new Proxy({}, { get: (_, k) => (k === 'then' ? () => undefined : () => never) });
          return never;
        };
      },
    }) as Db;
    const { name } = KINDS[0]!;
    const user = await draw('Knowledge', slow);
    await screen.findByRole('switch', { name });
    hang = true;
    await user.click(eye(name));
    await waitFor(() => expect(KINDS[0]!.stored()).toBe(true));
    await act(async () => undefined);
    expect(stands(name)).toBe('true');
  });
});
