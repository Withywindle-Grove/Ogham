// @vitest-environment jsdom
// The GM's Scene stops reading the hooks and rumours, and the players with their invites and characters, with every line
// of the log (#2342, parent #2298). Purposes, in plain words:
//   1. After his move of the party, and after another device's reminder or a lost hit point, none of those reads is sent.
//   2. A line about one of them brings its own reads, from another device: a hook sent, a character renamed, an invite.
//   3. Coming back to the app brings them all.
//   4. What the GM changes himself is read as his command answers, not with its line, and once.
//   5. A read of the players that failed is sent again with the next line, whatever that line is about.
//   6. Which lines count for the players: `peopleHeard`, column by column.
//   7. A command of the GM's that had no answer: what it changed after all is read when its line comes.
//   8. A change made while the live connection comes back after a return, which brings no line, is read too.
// Invented names only.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { encodeEventTag, taggedDb } from '../core/eventTags.ts';
import { forgetOwnRequest, noteOwnRequest, ownWriteDone } from '../core/ownWrites.ts';
import { setPlace } from '../modules/expedition/placePlay.ts';
import { sendHook }from '../modules/library/callsToAdventure.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openSections } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { CallsLine, useSharedCalls } from './CallsToAdventure.tsx';
import { peopleHeard } from './logTableCounts.ts';
import { ToastHost } from '../ui/ToastHost.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

let world: FakeWorld;
let campaign: string;
let wren: string;
let me: CurrentUser;
beforeEach(async () => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  const gm = world.addPerson('ines@marsh.example', 'Ines');
  const sam = world.addPerson('sam@marsh.example', 'Sam');
  campaign = world.addCampaign('The Reed Fords', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'weirs', owner_user_id: gm, campaign_id: null, name: 'The Eel Weirs', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-weirs', campaign_id: campaign, pack_id: 'weirs', option_choices: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-bounty', pack_id: 'weirs', kind: 'adventureHook', pack_entry_id: 'bounty', name: 'Bounty on the Bog lurker', data: { text: 'Nailed to the quay post.', pays: '', giver: null, order: 0 } });
  world.signInAs(gm);
  me = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  await world.db.rpc('start_session', { campaign });
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never).setHeader('x-grimoire-command', other('expedition.start'));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const wait = (ms: number) => act(async () => new Promise((done) => setTimeout(done, ms)));
// Past the log's short wait (400 ms) and what is read after it.
const settle = () => wait(700);
/** A change made by another device: its request id is none of this page's own. */
const other = (type: string) => encodeEventTag({ type, level: 'simple', requestId: crypto.randomUUID() });
const remind = () =>
  act(async () => void (await world.db.rpc('add_reminder' as never, { campaign, label: 'Marsh bells', kind: 'check', encounter_check: false, every_value: 2, every_unit: 'turn', is_public: false, chance: { die: 'd6', on: [1] } } as never).setHeader('x-grimoire-command', other('reminder.add'))));
/** A plain change of a row: its line has no request id, so it is none of this page's own; `requestId` gives it one. */
const change = (table: string, values: Record<string, unknown>, id: string, requestId?: string) =>
  act(async () => {
    const otherDevice = requestId ? taggedDb(world.db, { type: 'character.rename', level: 'simple', requestId }) : world.db;
    const done = await (otherDevice.from(table as never) as unknown as { update: (v: unknown) => { eq: (c: string, i: string) => Promise<{ error: unknown }> } }).update(values).eq('id', id);
    expect(done.error).toBeNull();
  });

/** How often the page sends each read from now on (not the stand-in's own): the players', the invites', the hooks'. */
function countReads() {
  const from = world.db.from.bind(world.db) as (table: string) => { select: (columns?: string) => unknown };
  const names: string[] = [];
  vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
    const query = from(table);
    if ((new Error().stack ?? '').includes('fakeDb.ts')) return query;
    const select = query.select.bind(query);
    query.select = (columns?: string) => {
      names.push(`${table}:${columns ?? '*'}`);
      return select(columns);
    };
    return query;
  }) as never);
  const of = (start: string) => names.filter((n) => n.startsWith(start)).length;
  return {
    players: () => of('members:user_id, active_actor_id, joined_at'),
    invites: () => of('invites:id, code'),
    hooks: () => of('hook_sends:id, campaign_id, pack_id'),
    clear: () => names.splice(0),
  };
}

/** The GM's campaign open on the Scene, with what it read on opening left out of the counts. */
async function openScene() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Reed Fords/ }));
  await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
  await settle();
  return { user, reads: countReads() };
}

/** The line with its own read, as the GM's place page gives it. */
function Line() {
  const calls = useSharedCalls(world.db, campaign);
  return <CallsLine db={world.db} user={me} campaign={{ id: campaign, name: 'The Reed Fords', role: 'gm', line: null }} placeName="Saltreach" calls={calls} />;
}

/** The hooks' line on a settlement's card, on its own. */
async function openLine() {
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={me} campaignId={campaign}>
        <Line />
      </CampaignLog>
    </ToastHost>,
  );
  await screen.findByRole('button', { name: /^Calls to adventure/ });
  await settle();
  return countReads();
}

describe("the players on the GM's page are read only when they changed (#2342)", () => {
  // Purpose 1.
  it('are not read after the GM’s move, another device’s reminder or a lost hit point', async () => {
    const { reads } = await openScene();
    await act(async () => expect(await runCommand(createAppRegistry(), world.db, me, setPlace, { campaignId: campaign, group: 1, name: 'The mill' })).toMatchObject({ ok: true }));
    await settle();
    await remind();
    await settle();
    await change('actors', { hp_current: 1 }, wren);
    await settle();
    expect([reads.players(), reads.invites()]).toEqual([0, 0]);
  });

  // Purpose 2.
  it('are read after another device’s change of a character’s name, and show it', async () => {
    const { user, reads } = await openScene();
    await change('actors', { name: 'Wren of the Reeds' }, wren);
    await waitFor(() => expect(reads.players()).toBeGreaterThan(0), { timeout: 3000 });
    await user.click((await openSections(user)).getByRole('button', { name: /^Players/ }));
    expect((await screen.findAllByText(/Wren of the Reeds/)).length).toBeGreaterThan(0);
  });

  // Purpose 3.
  it('are read again on coming back to the app', async () => {
    const { reads } = await openScene();
    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect([reads.players() > 0, reads.invites() > 0]).toEqual([true, true]), { timeout: 3000 });
  });

  // Purpose 5.
  it('are read again with the next line after a read that failed', async () => {
    const { reads } = await openScene();
    world.failTable('invites', 'Failed to fetch');
    await change('actors', { name: 'Wren of the Reeds' }, wren);
    await waitFor(() => expect(reads.invites()).toBeGreaterThan(0), { timeout: 3000 });
    await settle();
    world.failTable('invites', null);
    reads.clear();
    await remind();
    await waitFor(() => expect(reads.invites()).toBeGreaterThan(0), { timeout: 3000 });
  });

  // Purpose 7.
  it('are read with the late line of the GM’s own command that had no answer', async () => {
    const { reads } = await openScene();
    const lost = crypto.randomUUID();
    noteOwnRequest(lost);
    forgetOwnRequest(lost);
    act(() => ownWriteDone(lost, 'actors'));
    await settle();
    expect(reads.players()).toBeGreaterThan(0);
    reads.clear();
    await change('actors', { name: 'Wren of the Reeds' }, wren, lost);
    await waitFor(() => expect(reads.players()).toBeGreaterThan(0), { timeout: 3000 });
  });

  // Purpose 8.
  it('are read once more when the live connection is back after a return, for what changed in between', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const { user, reads } = await openScene();
    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(reads.players()).toBeGreaterThan(0), { timeout: 200 });
    await wait(50);
    // No line comes for it: the old channel is dead, the new one is not in yet.
    world.tables.actors.find((a) => a.id === wren)!.name = 'Wren of the Reeds';
    reads.clear();
    // Before any tap: opening Players reads them afresh by itself.
    await waitFor(() => expect(reads.players()).toBeGreaterThan(0), { timeout: 2000 });
    await user.click((await openSections(user)).getByRole('button', { name: /^Players/ }));
    expect((await screen.findAllByText(/Wren of the Reeds/)).length).toBeGreaterThan(0);
  });

  // Purpose 6.
  it('count a line by the columns the page reads', () => {
    const line = (targetTable: string, after: Record<string, unknown>) => ({ targetTable, before: {}, after });
    expect(peopleHeard(line('actors', { hp_current: 3, version: 4 }))).toBe(false);
    expect(peopleHeard(line('actors', { hp_max: 9 }))).toBe(true);
    expect(peopleHeard(line('actors', { approval: 'approved' }))).toBe(true);
    // A character made or deleted: one side of its line is empty.
    expect(peopleHeard({ targetTable: 'actors', before: null, after: { hp_current: 3 } })).toBe(true);
    expect(peopleHeard({ targetTable: 'actors', before: { hp_current: 3 }, after: null })).toBe(true);
    expect(peopleHeard(line('character_play', { ac: 4 }))).toBe(false);
    expect(peopleHeard(line('character_play', { prepared: [] }))).toBe(true);
    expect(peopleHeard(line('campaign_clocks', { seconds: 600 }))).toBe(false);
    expect(peopleHeard(undefined)).toBe(false);
  });
});

describe('the hooks and rumours are read only when they changed (#2342)', () => {
  const send = { campaignId: '', packId: 'weirs', hookId: 'bounty', actorId: null, body: 'A bounty.', pays: '' };

  // Purposes 1 and 3.
  it('are not read after another device’s reminder, and are on coming back to the app', async () => {
    const reads = await openLine();
    await remind();
    await settle();
    expect(reads.hooks()).toBe(0);
    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(reads.hooks()).toBeGreaterThan(0), { timeout: 3000 });
  });

  // Purpose 2.
  it('are read after a hook another device took back, and the count follows', async () => {
    expect(await runCommand(createAppRegistry(), world.db, me, sendHook, { ...send, campaignId: campaign })).toMatchObject({ ok: true });
    const reads = await openLine();
    expect(screen.getByRole('button', { name: /1 of 1/ })).toBeTruthy();
    await change('hook_sends', { undone: true }, String(world.tables.hook_sends[0]!.id));
    await waitFor(() => expect(screen.queryByRole('button', { name: /1 of 1/ })).toBeNull(), { timeout: 3000 });
    expect(reads.hooks()).toBeGreaterThan(0);
  });

  // Purpose 4.
  it('show the GM’s own send as his command answers, and read it once', async () => {
    const reads = await openLine();
    await act(async () => void (await runCommand(createAppRegistry(), world.db, me, sendHook, { ...send, campaignId: campaign })));
    // Well before a line of the log could bring it (400 ms).
    await waitFor(() => expect(screen.getByRole('button', { name: /1 of 1/ })).toBeTruthy(), { timeout: 300 });
    await settle();
    expect(reads.hooks()).toBe(1);
  });
});
