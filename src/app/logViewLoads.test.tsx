// @vitest-environment jsdom
// How often the log loads when it opens (perf P3e, #739; docs/specs/performance-store.md, What counts; pa-5, pa-6).
// Seam 2: the log rendered over the stand-in database, every name invented (hard rule 2). The Scene's "Recently" lines,
// which these tests first opened, are gone (#2312). Purposes, in plain words:
//   1. The log, opened as a player's device opens it (a production build, no StrictMode), reads its names once: one
//      request, public.log_names.
//   2. Under React's StrictMode, which only a development server runs, the same opening mounts the log twice and reads
//      its names twice: the request counter's double load (#739) came from serving the app that way, not from the app.
//   3. A name the player may not read stays out of the player's line (the dropped salt's name, whose copy only the GM's
//      log shows) and is in the GM's.
//   4. The log offers the party in its note's About chips.
//   5. Verbose turns by the keyboard, and a screen reader hears whether it is on (#2506).
//   6. With two note forms open, only the one opened last has the main-color button (#2506; std-26).
//   7. A line of a patron's favour says the patron by its pack's word ("their circle"), each character by its own (#2190).
import { StrictMode } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { removeItem, useItem, type CarrierRef } from '../modules/inventory/inventory.ts';
import { setPatronStanding } from '../modules/characters/patronStanding.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { LogView } from './LogView.tsx';

afterEach(() => {
  cleanup();
  forgetCampaignSetting();
});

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

/** The log's lines' words, once they are in. */
async function lineWords() {
  const list = await screen.findByRole('list');
  return [...list.querySelectorAll('.log__line')].map((line) => line.textContent ?? '');
}

const namesReads = (rpcs: string[]) => rpcs.filter((name) => name === 'log_names').length;

describe('the log opens with one read of its names', () => {
  // Purpose 1.
  it('reads the names once when the log opens', async () => {
    const t = table();
    render(<LogView db={t.db} user={t.user} campaignId={t.campaign} />);
    await vi.waitFor(() => expect(namesReads(t.rpcs)).toBe(1));
    await screen.findByText(/^The log is blank\./);
    await new Promise((done) => setTimeout(done, 50));
    expect(namesReads(t.rpcs)).toBe(1);
  });

  // Purpose 2.
  it('reads them twice under StrictMode, as only a development server runs it', async () => {
    const t = table();
    render(
      <StrictMode>
        <LogView db={t.db} user={t.user} campaignId={t.campaign} />
      </StrictMode>,
    );
    await vi.waitFor(() => expect(namesReads(t.rpcs)).toBe(2));
  });
});

describe('what the log names and offers', () => {
  // Purpose 3.
  it('names a thing only the GM may read in the GM’s line, and not in the player’s', async () => {
    const t = table();
    await saltDropped(t);
    render(<LogView db={t.db} user={t.user} campaignId={t.campaign} />);
    const player = await lineWords();
    cleanup();
    t.world.signInAs(t.gm);
    render(<LogView db={t.db} user={t.gmUser} campaignId={t.campaign} />);
    const gm = await lineWords();
    expect(player.join(' | ')).not.toContain('Grey salt');
    expect(gm.join(' | ')).toContain('Grey salt');
    expect(player.length).toBeGreaterThan(0);
  });

  // Purpose 7.
  it('names a circle a circle, for the GM and for the character’s player', async () => {
    const t = table();
    t.world.tables.packs.push({ id: 'pack-fen', owner_user_id: t.gm, campaign_id: null, name: 'Fen Marches', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-12-23T00:00:00Z', extra_meta: {} });
    t.world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: t.campaign, pack_id: 'pack-fen', pack_name: 'Fen Marches', option_choices: {}, overrides: {}, priority: 1 });
    const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
      t.world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data }, removed: false });
    entry('rulesSet', 'fen-rules', 'Fen rules', { patronKinds: [{ id: 'god', tile: 'Patron' }, { id: 'circle', tile: 'Circle' }] });
    entry('patron', 'reed-circle', 'The Reed Circle', { kind: 'circle' });
    entry('patron', 'lantern', 'The Lantern', { kind: 'god' });
    const ash = t.world.addCharacter(t.campaign, 'Ash', { approval: 'approved' });
    const follow = (actor: string, id: string) => (t.world.tables.actors.find((a) => a.id === actor)!.creation = { patron: { id, name: id } });
    follow(t.wren, 'reed-circle');
    follow(ash, 'lantern');
    t.world.signInAs(t.gm);
    for (const id of [t.wren, ash]) {
      const set = await runCommand(createAppRegistry(), t.world.db, t.gmUser, setPatronStanding, { character: { id, campaignId: t.campaign }, favoured: false, rolls: null, spellsADay: [], other: null, why: null, atone: null });
      expect(set.ok).toBe(true);
    }
    render(<LogView db={t.db} user={t.gmUser} campaignId={t.campaign} />);
    expect(await screen.findByText(/marked Wren disfavoured by their circle\./)).toBeTruthy();
    expect(screen.getByText(/marked Ash disfavoured by their patron\./)).toBeTruthy();
    cleanup();
    t.world.signInAs(t.sam);
    render(<LogView db={t.db} user={t.user} campaignId={t.campaign} />);
    expect(await screen.findByText(/marked Wren disfavoured by their circle\./)).toBeTruthy();
  });

  // Purpose 4.
  it('offers the party in a note’s About chips', async () => {
    const t = table();
    const user = userEvent.setup();
    render(<LogView db={t.db} user={t.user} campaignId={t.campaign} />);
    await user.click(await screen.findByRole('button', { name: 'Write a note' }));
    await user.click(await screen.findByRole('button', { name: 'About' }));
    expect(await screen.findByRole('button', { name: 'Wren' })).toBeTruthy();
    expect(t.tables).toContain('actors');
  });

  // Purpose 5.
  it('turns Verbose on and off by the keyboard, and says its state', async () => {
    const t = table();
    await saltDropped(t);
    const user = userEvent.setup();
    render(<LogView db={t.db} user={t.user} campaignId={t.campaign} />);
    await lineWords();
    const verbose = screen.getByRole('switch', { name: 'Verbose: every change, like each HP tick' });
    expect(verbose.getAttribute('aria-checked')).toBe('false');
    verbose.focus();
    await user.keyboard(' ');
    expect(verbose.getAttribute('aria-checked')).toBe('true');
    await user.keyboard('{Enter}');
    expect(verbose.getAttribute('aria-checked')).toBe('false');
  });

  // Purpose 6.
  it('has one main button: the Save of the note form opened last', async () => {
    const t = table();
    await saltDropped(t);
    const user = userEvent.setup();
    render(<LogView db={t.db} user={t.user} campaignId={t.campaign} />);
    await lineWords();
    const main = () => [...document.querySelectorAll('.button-primary')].map((b) => b.textContent);
    expect(main()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Write a note' }));
    expect(main()).toEqual(['Save note']);
    await user.click(document.querySelector<HTMLElement>('.log__line-button')!);
    await user.click(screen.getByRole('button', { name: /^Add a note to/ }));
    expect(main()).toEqual(['Add note']);
    await user.click(screen.getAllByRole('button', { name: 'Cancel' })[1]!);
    expect(main()).toEqual(['Save note']);
  });
});
