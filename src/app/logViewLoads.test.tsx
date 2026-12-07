// @vitest-environment jsdom
// How often the log loads when it opens (perf P3e, #739; docs/specs/performance-store.md, What counts; pa-5, pa-6).
// Seam 2: the Scene's "Recently" lines rendered over the stand-in database, every name invented (hard rule 2).
// Purposes, in plain words:
//   1. The Scene's "Recently" lines, opened as a player's device opens them (a production build, no StrictMode), read
//      the log's names once: one request, public.log_names.
//   2. Under React's StrictMode, which only a development server runs, the same opening mounts the log twice and reads
//      its names twice: the request counter's double load (#739) came from serving the app that way, not from the app.
// Perf P3f (#759; the log view's party read):
//   3. The Scene's "Recently" lines read no party of their own (no `actors`, `members` or `companies` request): they
//      never show it; only the full log's note form does (its About chips).
//   4. They name the same things as before, for the GM and for a player: a name the player may not read stays out of
//      the player's line (the dropped salt's name, whose copy only the GM's log shows) and is in the GM's.
//   5. The full log still offers the party in its note's About chips (read on its own path, as before).
import { StrictMode } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { removeItem, useItem, type CarrierRef } from '../modules/inventory/inventory.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { LogView } from './LogView.tsx';

afterEach(cleanup);

/** The party's tables, which the log view read on each load before P3f (`loadParty`). */
const PARTY_TABLES = ['actors', 'members', 'companies'];

/** A campaign with a GM and one player, and the player's database counting each rpc and table read by name. */
function table() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.signInAs(sam);
  const rpcs: string[] = [];
  const tables: string[] = [];
  const db = new Proxy(world.db, {
    get(target, key, receiver) {
      if (key === 'rpc') return (name: string, args: unknown) => (rpcs.push(name), target.rpc(name as never, args as never));
      if (key === 'from') return (name: string) => (tables.push(name), target.from(name as never));
      return Reflect.get(target, key, receiver);
    },
  });
  const user: CurrentUser = { id: sam, roles: { [campaign]: 'player' } };
  const gmUser: CurrentUser = { id: gm, roles: { [campaign]: 'gm' } };
  return { world, db, user, gmUser, gm, sam, wren, campaign, rpcs, tables };
}

/** Sam uses one of Wren's three grey salts, then drops the other two; the drop's copy only the GM's log shows. */
async function saltDropped(t: ReturnType<typeof table>) {
  t.world.tables.inventory_lines.push({
    ...{ id: 'line-salt', campaign_id: t.campaign, actor_id: t.wren, location_id: null, library_entry_id: null, name: 'Grey salt', category: 'gear' },
    ...{ weight_coin: null, slots: null, stack: 10, qty: 3, container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: {} },
    ...{ source_pack_id: null, source_entry_id: null, charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null },
    ...{ pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, created_at: '2026-10-23T09:00:00Z', version: 1 },
  });
  const carrier: CarrierRef = { campaignId: t.campaign, actorId: t.wren, locationId: null, ownerUserId: t.sam, archived: false };
  const registry = createAppRegistry();
  const line = { id: 'line-salt', carrier };
  expect((await runCommand(registry, t.world.db, t.user, useItem, { line, of: 3, verb: 'Use' })).ok).toBe(true);
  expect((await runCommand(registry, t.world.db, t.user, removeItem, { line, qty: 2, of: 2 })).ok).toBe(true);
  t.world.tables.events.find((e) => e.target_id === 'line-salt' && e.after === null)!.audience = 'gm';
}

/** The Recently lines' words, once they are in. */
async function recentWords() {
  const list = await screen.findByRole('list');
  return [...list.querySelectorAll('.log__line')].map((line) => line.textContent ?? '');
}

const namesReads = (rpcs: string[]) => rpcs.filter((name) => name === 'log_names').length;

describe('the log opens with one read of its names', () => {
  // Purpose 1.
  it('reads the names once when the Scene’s recent lines open', async () => {
    const t = table();
    render(<LogView db={t.db} user={t.user} campaignId={t.campaign} recent={5} />);
    await vi.waitFor(() => expect(namesReads(t.rpcs)).toBe(1));
    await screen.findByText('Nothing logged yet.');
    await new Promise((done) => setTimeout(done, 50));
    expect(namesReads(t.rpcs)).toBe(1);
  });

  // Purpose 2.
  it('reads them twice under StrictMode, as only a development server runs it', async () => {
    const t = table();
    render(
      <StrictMode>
        <LogView db={t.db} user={t.user} campaignId={t.campaign} recent={5} />
      </StrictMode>,
    );
    await vi.waitFor(() => expect(namesReads(t.rpcs)).toBe(2));
  });
});

describe('the Scene’s recent lines read no party (P3f)', () => {
  // Purpose 3.
  it('sends no actors, members or companies request when they open', async () => {
    const t = table();
    render(<LogView db={t.db} user={t.user} campaignId={t.campaign} recent={5} />);
    await screen.findByText('Nothing logged yet.');
    await new Promise((done) => setTimeout(done, 50));
    expect(t.tables.filter((name) => PARTY_TABLES.includes(name))).toEqual([]);
  });

  // Purpose 4.
  it('names the same things as before, for the GM and for a player', async () => {
    const t = table();
    await saltDropped(t);
    render(<LogView db={t.db} user={t.user} campaignId={t.campaign} recent={5} />);
    const player = await recentWords();
    cleanup();
    t.world.signInAs(t.gm);
    render(<LogView db={t.db} user={t.gmUser} campaignId={t.campaign} recent={5} />);
    const gm = await recentWords();
    expect(player.join(' | ')).not.toContain('Grey salt');
    expect(gm.join(' | ')).toContain('Grey salt');
    expect(player.length).toBeGreaterThan(0);
    expect(t.tables.filter((name) => PARTY_TABLES.includes(name))).toEqual([]);
  });

  // Purpose 5.
  it('the full log still offers the party in a note’s About chips', async () => {
    const t = table();
    const user = userEvent.setup();
    render(<LogView db={t.db} user={t.user} campaignId={t.campaign} />);
    await user.click(await screen.findByRole('button', { name: 'Write a note' }));
    await user.click(await screen.findByRole('button', { name: 'About…' }));
    expect(await screen.findByRole('button', { name: 'Wren' })).toBeTruthy();
    expect(t.tables).toContain('actors');
  });
});
