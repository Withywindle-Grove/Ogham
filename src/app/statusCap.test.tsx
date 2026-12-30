// @vitest-environment jsdom
// A cap that asks first (pp-17, #631; frames 64-D1 to D3; seam 2), clicked through against the stand-in database from
// the marching order's character card, as the GM puts statuses on in this loop (pp-25). Invented: the Fen rules'
// Lantern Warden, whose Lantern wards (Mist ward, Lamp ward) run two at once at level 1; Ada Fenwright the warden, Bram
// Underhollow and Cole Ashgrove-under-the-Long-Causeway wearing her wards. Purposes:
//   1. + Status asks "Whose?" for a capped condition, offering only the characters with the ability (with what they
//      have running), and the status keeps the caster picked; a condition no ability caps asks nothing.
//   2. Under the cap the new one goes on at once with its caster, nothing asked.
//   3. At the cap, before anything changes, "Which ward ends?" lists the running wards, the oldest first and named so;
//      a row ends that one and puts the new one on in one request (one log line naming both), and the GM gets one toast
//      with no Undo.
//   4. Closing the pop-up (✕ or Escape) changes nothing: the new one does not go on, the running ones stay.
//   5. A capped condition already on the wearer is stacked or kept as built, never asked (it ends nothing); one that
//      neither stacks nor steps up says so in the pop-up from the tap, and the sheet stays open.
//   6. The status sheet of a capped effect says "2 of 2 running" and on whom, and its Source names the caster's ability.
//   7. The wearer's player's screen gets the toast when their ward is ended this way ("Mist ward ended for …"), with
//      no Undo; a plain removal still gives none.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { addStatus, removeStatus, toCharacterStatus } from '../modules/expedition/statusPlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { tipSays } from '../testing/buttonTip.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { Root } from './App.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { MarchingOrder } from './MarchingOrder.tsx';
import { registry } from './services.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  forgetFileLinks();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const TURN = 600;
const COLE = 'Cole Ashgrove-under-the-Long-Causeway';

function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Mire Road', gm);
  const ada = world.addCharacter(campaign, 'Ada Fenwright');
  const bram = world.addCharacter(campaign, 'Bram Underhollow', { ownerId: sam });
  const cole = world.addCharacter(campaign, COLE);
  world.addMember(campaign, sam, 'player', bram);
  Object.assign(world.tables.actors.find((a) => a.id === ada)!, { classes: [{ classRef: 'lantern-warden' }], level: 1 });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('condition', 'mist-ward', 'Mist ward', { duration: { value: 6, unit: 'turn' }, notes: 'Hidden in the mist.' });
  entry('condition', 'lamp-ward', 'Lamp ward', { duration: { value: 6, unit: 'turn' }, notes: '+1 to saves while the lamp burns.' });
  entry('condition', 'fen-chill', 'Fen chill', { duration: { value: 3, unit: 'turn' }, notes: 'Teeth chatter.' });
  entry('class', 'lantern-warden', 'Lantern Warden', {
    abilities: [{ name: 'Lantern wards', note: 'Two wards at once.', cap: { byLevel: [{ level: 1, count: 2 }, { level: 5, count: 3 }], conditions: ['mist-ward', 'lamp-ward'] } }],
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const users = { gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
  return { gm, sam, campaign, ada, bram, cole, users };
}

/** A ward of Ada's already running on someone, `turnsLeft` to go, put on at `at` (the oldest first). */
function ward(t: ReturnType<typeof table>, id: string, on: string, condition: 'mist-ward' | 'lamp-ward', turnsLeft: number, at: string) {
  world.tables.character_statuses.push({
    id, campaign_id: t.campaign, actor_id: on, name: condition === 'mist-ward' ? 'Mist ward' : 'Lamp ward', condition_id: condition, icon: null, stacks: 1, stacking: false, levels: null, level: null,
    source: 'condition', note: null, started_at: 0, ends_at: turnsLeft * TURN, total_seconds: 6 * TURN, unit: 'turn', secret: false, until_rest: false,
    caster_id: t.ada, length_figures: null, ended_for: null, ended_at: null, end_reason: null, undone: false, version: 1, created_at: at,
  });
}

function marching(t: ReturnType<typeof table>) {
  world.signInAs(t.gm);
  forgetCampaignSetting();
  const campaign = { id: t.campaign, name: 'The Mire Road', role: 'gm' as const, line: null };
  return render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.users.gm} campaignId={t.campaign}>
        <MarchingOrder db={world.db} user={t.users.gm} campaign={campaign} />
      </CampaignLog>
    </ToastHost>,
  );
}

const on = (actor: string) => world.tables.character_statuses.filter((s) => s.actor_id === actor && s.ended_at === null && !s.undone);

/** Opens + Status on a character's card; returns the card and the pop-up. */
async function plusStatus(user: ReturnType<typeof userEvent.setup>, who: string) {
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${who}[.,]`) }));
  const card = await screen.findByRole('dialog', { name: who });
  await user.click(within(card).getByRole('button', { name: `Add a status to ${who}` }));
  const add = await screen.findByRole('dialog', { name: `Add a status to ${who}` });
  return { card, add };
}

describe('the cap that asks first (pp-17)', () => {
  it('"Whose?" offers the characters with the ability, and the status keeps the caster with no toast; under the cap nothing is asked', async () => {
    // Purpose: choosing a caster adds the status at once; the list shows it and no "Added" toast says so.
    const t = table();
    ward(t, 'ward-bram', t.bram, 'mist-ward', 2, '2026-12-06T09:00:00Z');
    marching(t);
    const user = userEvent.setup();
    const { add } = await plusStatus(user, 'Ada Fenwright');
    await user.click(within(add).getByRole('button', { name: 'Add Lamp ward' }));
    expect(await within(add).findByRole('heading', { name: 'Whose?' })).toBeTruthy();
    // #1133 C-69 (Francis, 2026-12-19): the fact stays; that it counts toward its caster's limit is behind an ⓘ.
    expect(within(add).getByText(/^Lamp ward on Ada Fenwright\.\s*$/)).toBeTruthy();
    expect(within(add).queryByText(/counts toward its caster's limit/)).toBeNull();
    await user.click(within(add).getByRole('button', { name: "It counts toward its caster's limit." }));
    const limit = await screen.findByRole('dialog', { name: "Its caster's limit" });
    expect(within(limit).getByText("It counts toward its caster's limit.")).toBeTruthy();
    await user.click(within(limit).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: "Its caster's limit" })).toBeNull());
    const rows = within(within(add).getByRole('list', { name: 'Whose it is' })).getAllByRole('button');
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual(['Ada Fenwright, Lantern wards: 1 of 2 running', "No one's (not counted)"]);
    await user.click(rows[0]!);
    await waitFor(() => expect(on(t.ada)).toHaveLength(1));
    expect(screen.queryByText('Added Lamp ward to Ada Fenwright')).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Which ward ends?' })).toBeNull();
    expect(on(t.ada).map((s) => [s.name, s.caster_id])).toEqual([['Lamp ward', t.ada]]);
    expect(on(t.bram)).toHaveLength(1);
  });

  // Purpose (#631 ⚑1, ruled A): a capped condition from a scroll or a potion goes on from "Whose?" with no caster, its
  // last row "No one's (not counted)", and counts toward no one's cap (nothing asked even with Ada at hers).
  it('"Whose?" ends with "No one\'s (not counted)": the status goes on with no caster and no toast, counted by no one', async () => {
    const t = table();
    ward(t, 'ward-bram', t.bram, 'mist-ward', 2, '2026-12-06T09:00:00Z');
    ward(t, 'ward-cole', t.cole, 'lamp-ward', 5, '2026-12-06T09:10:00Z');
    marching(t);
    const user = userEvent.setup();
    const { add } = await plusStatus(user, 'Ada Fenwright');
    await user.click(within(add).getByRole('button', { name: 'Add Lamp ward' }));
    await user.click(await within(add).findByRole('button', { name: "No one's (not counted)" }));
    await waitFor(() => expect(on(t.ada)).toHaveLength(1));
    expect(screen.queryByText('Added Lamp ward to Ada Fenwright')).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Which ward ends?' })).toBeNull();
    expect(on(t.ada).map((s) => [s.name, s.caster_id])).toEqual([['Lamp ward', null]]);
    expect(on(t.bram)).toHaveLength(1);
    expect(on(t.cole)).toHaveLength(1);
  });

  // Purpose: a ward put on at the cap whose rest is the GM's alone has no end of its own, and the one toast says both.
  it('at the cap, a secret length until a rest: the one toast names the ward that ended, then what to take off', async () => {
    const t = table();
    const lamp = world.tables.library_entries.find((e) => e.id === 'entry-lamp-ward')!;
    lamp.data = { ...(lamp.data as Record<string, unknown>), duration: { value: 1, unit: 'rest' }, durationHidden: true };
    ward(t, 'ward-bram', t.bram, 'mist-ward', 2, '2026-12-06T09:00:00Z');
    ward(t, 'ward-cole', t.cole, 'lamp-ward', 5, '2026-12-06T09:10:00Z');
    marching(t);
    const user = userEvent.setup();
    const { add } = await plusStatus(user, 'Ada Fenwright');
    await user.click(within(add).getByRole('button', { name: 'Add Lamp ward' }));
    await user.click(await within(add).findByRole('button', { name: /^Ada Fenwright, Lantern wards/ }));
    const ask = await screen.findByRole('dialog', { name: 'Which ward ends?' });
    await user.click(within(ask).getAllByRole('button', { name: /Mist ward/ })[0]!);
    expect(await screen.findByText('Mist ward ended for Bram Underhollow. Lamp ward won’t end at a rest by itself. Take it off then.')).toBeTruthy();
    expect(on(t.ada).map((s) => [s.name, s.until_rest])).toEqual([['Lamp ward', false]]);
  });

  // Purpose (#631 ⚑2, ruled A): once "Whose?" is answered, the length's ask starts "Caster's level" at that caster's
  // level, not at the last answer given for the condition.
  it("the length's ask starts at the picked caster's level", async () => {
    const t = table();
    Object.assign(world.tables.actors.find((a) => a.id === t.ada)!, { level: 3 });
    const mist = world.tables.library_entries.find((e) => e.id === 'entry-mist-ward')!;
    mist.data = { ...(mist.data as Record<string, unknown>), duration: { formula: 'level', unit: 'turn' } };
    // A last answer of 7 for the condition, on a ward since ended: the ask is not to start there.
    ward(t, 'ward-old', t.bram, 'mist-ward', 2, '2026-12-05T09:00:00Z');
    Object.assign(world.tables.character_statuses.find((s) => s.id === 'ward-old')!, { length_figures: { level: 7 }, ended_at: '2026-12-05T10:00:00Z', end_reason: 'removed' });
    marching(t);
    const user = userEvent.setup();
    const { add } = await plusStatus(user, 'Bram Underhollow');
    await user.click(within(add).getByRole('button', { name: 'Add Mist ward' }));
    await user.click(await within(add).findByRole('button', { name: /^Ada Fenwright, Lantern wards/ }));
    const stepper = await within(add).findByRole('group', { name: "Caster's level" });
    expect(within(stepper).getByText('3')).toBeTruthy();
    expect(within(add).getByText('3 turns. Last time: 7.')).toBeTruthy();
  });

  it('a condition no ability caps asks nothing, keeps no caster and makes no toast', async () => {
    // Purpose: an uncapped condition goes straight on; the list shows it and no "Added" toast says so.
    const t = table();
    marching(t);
    const user = userEvent.setup();
    const { add } = await plusStatus(user, 'Ada Fenwright');
    await user.click(within(add).getByRole('button', { name: 'Add Fen chill' }));
    await waitFor(() => expect(on(t.ada)).toHaveLength(1));
    expect(screen.queryByText('Added Fen chill to Ada Fenwright')).toBeNull();
    expect(on(t.ada).map((s) => [s.name, s.caster_id])).toEqual([['Fen chill', null]]);
  });

  it('at the cap: the oldest first, a row ends that one and adds the new one in one request, one toast with no Undo', async () => {
    const t = table();
    ward(t, 'ward-bram', t.bram, 'mist-ward', 2, '2026-12-06T09:00:00Z');
    ward(t, 'ward-cole', t.cole, 'lamp-ward', 5, '2026-12-06T09:10:00Z');
    marching(t);
    const user = userEvent.setup();
    const { add } = await plusStatus(user, 'Ada Fenwright');
    await user.click(within(add).getByRole('button', { name: 'Add Lamp ward' }));
    await user.click(await within(add).findByRole('button', { name: /^Ada Fenwright, Lantern wards: 2 of 2 running/ }));
    // Before anything changes, the pop-up asks; nothing has been added yet.
    const ask = await screen.findByRole('dialog', { name: 'Which ward ends?' });
    expect(on(t.ada)).toHaveLength(0);
    expect(within(ask).getByText("Ada Fenwright's Lantern wards: 2 of 2 running. End one, and Lamp ward goes on Ada Fenwright.")).toBeTruthy();
    const rows = within(within(ask).getByRole('list')).getAllByRole('button');
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual(['End Mist ward on Bram Underhollow, the oldest, 2 turns left', `End Lamp ward on ${COLE}, 5 turns left`]);
    expect(within(rows[0]!).getByText('The oldest. 2 turns left')).toBeTruthy();
    // #1133 C-69 (Francis, 2026-12-19): what closing does is off the face, behind an ⓘ beside the cap's line.
    expect(within(ask).queryByText('Close this and nothing changes: Lamp ward does not go on.')).toBeNull();
    await user.click(within(ask).getByRole('button', { name: 'Close this and nothing changes: Lamp ward does not go on.' }));
    const closing = await screen.findByRole('dialog', { name: 'If you close this' });
    expect(within(closing).getByText('Close this and nothing changes: Lamp ward does not go on.')).toBeTruthy();
    await user.click(within(closing).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'If you close this' })).toBeNull());
    expect(on(t.ada)).toHaveLength(0);
    // No accent and no Got it: only the rows, the ⓘ and ✕.
    expect(ask.querySelector('.button-primary')).toBeNull();
    expect(within(ask).queryByRole('button', { name: 'Got it' })).toBeNull();
    await user.click(rows[0]!);
    const toast = (await screen.findByText('Mist ward ended for Bram Underhollow.')).closest('.toast') as HTMLElement;
    expect(within(toast).queryByRole('button')).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Which ward ends?' })).toBeNull();
    const ended = world.tables.character_statuses.find((s) => s.id === 'ward-bram')!;
    const made = on(t.ada)[0]!;
    expect(made).toMatchObject({ name: 'Lamp ward', caster_id: t.ada });
    expect(ended).toMatchObject({ end_reason: 'removed', ended_for: made.id });
    expect(on(t.cole)).toHaveLength(1);
    // One request: both changes carry the same request id, so its Undo takes both back.
    const events = world.tables.events.filter((e) => e.target_table === 'character_statuses' && (e.target_id === made.id || e.target_id === 'ward-bram'));
    expect(events).toHaveLength(2);
    expect(new Set(events.map((e) => e.request_id)).size).toBe(1);
  });

  // Purpose: a ward on someone outside the party read (a hireling) is named in the ask's rows, never "someone".
  it('names a wearer who is not a player character in play', async () => {
    const t = table();
    Object.assign(world.tables.actors.find((a) => a.id === t.cole)!, { kind: 'hireling' });
    ward(t, 'ward-bram', t.bram, 'mist-ward', 2, '2026-12-06T09:00:00Z');
    ward(t, 'ward-cole', t.cole, 'lamp-ward', 5, '2026-12-06T09:10:00Z');
    marching(t);
    const user = userEvent.setup();
    const { add } = await plusStatus(user, 'Ada Fenwright');
    await user.click(within(add).getByRole('button', { name: 'Add Lamp ward' }));
    await user.click(await within(add).findByRole('button', { name: /^Ada Fenwright, Lantern wards/ }));
    const ask = await screen.findByRole('dialog', { name: 'Which ward ends?' });
    expect(within(ask).getByText(`Lamp ward on ${COLE}`)).toBeTruthy();
    expect(within(ask).queryByText(/on someone/)).toBeNull();
  });

  it('closing the pop-up changes nothing', async () => {
    const t = table();
    ward(t, 'ward-bram', t.bram, 'mist-ward', 2, '2026-12-06T09:00:00Z');
    ward(t, 'ward-cole', t.cole, 'lamp-ward', 5, '2026-12-06T09:10:00Z');
    marching(t);
    const user = userEvent.setup();
    for (const close of ['✕', 'Escape'] as const) {
      const { card, add } = await plusStatus(user, 'Ada Fenwright');
      await user.click(within(add).getByRole('button', { name: 'Add Lamp ward' }));
      await user.click(await within(add).findByRole('button', { name: /^Ada Fenwright, Lantern wards/ }));
      const ask = await screen.findByRole('dialog', { name: 'Which ward ends?' });
      if (close === '✕') await user.click(within(ask).getByRole('button', { name: 'Close' }));
      else await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Which ward ends?' })).toBeNull());
      expect(on(t.ada)).toHaveLength(0);
      expect(on(t.bram)).toHaveLength(1);
      expect(on(t.cole)).toHaveLength(1);
      await user.click(within(card).getByRole('button', { name: 'Close' }));
    }
    expect(screen.queryByText(/ended for/)).toBeNull();
  });

  it('a capped condition the wearer already has is never asked, ends nothing, and says so in the pop-up from the tap', async () => {
    // Purpose: adding a ward the wearer has already asks nothing and ends no ward; the pop-up from the tapped button
    // says "has Lamp ward already" and the sheet stays open (⚑ 3 of #1337's review, ruled "as recommended", 18 Dec);
    // no toast, and nothing is written.
    const t = table();
    ward(t, 'ward-bram', t.bram, 'mist-ward', 2, '2026-12-06T09:00:00Z');
    ward(t, 'ward-cole', t.cole, 'lamp-ward', 5, '2026-12-06T09:10:00Z');
    marching(t);
    const statusesBefore = world.tables.character_statuses.length;
    const user = userEvent.setup();
    const { add } = await plusStatus(user, COLE);
    await user.click(within(add).getByRole('button', { name: 'Add Lamp ward' }));
    await user.click(await within(add).findByRole('button', { name: /^Ada Fenwright, Lantern wards/ }));
    expect(await tipSays(`${COLE} has Lamp ward already`)).toBeTruthy();
    expect(screen.getByRole('dialog', { name: `Add a status to ${COLE}` })).toBeTruthy();
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Which ward ends?' })).toBeNull();
    expect(world.tables.character_statuses).toHaveLength(statusesBefore);
    expect(world.tables.character_statuses.filter((s) => s.ended_at !== null)).toHaveLength(0);
  });

  it('the sheet of a capped effect says "2 of 2 running" and on whom, its Source the caster`s ability', async () => {
    const t = table();
    ward(t, 'ward-ada', t.ada, 'lamp-ward', 6, '2026-12-06T09:00:00Z');
    ward(t, 'ward-cole', t.cole, 'mist-ward', 5, '2026-12-06T09:10:00Z');
    marching(t);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Ada Fenwright[.,]/ }));
    const card = await screen.findByRole('dialog', { name: 'Ada Fenwright' });
    await user.click(await within(card).findByRole('button', { name: /^Lamp ward/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Lamp ward' });
    expect(await within(sheet).findByText(`Yours: 2 of 2 running (on Ada Fenwright, on ${COLE}).`)).toBeTruthy();
    expect(within(sheet).getByText("Ada Fenwright's Lantern wards")).toBeTruthy();
  });
});

describe("the wearer's toast (pp-17)", () => {
  const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
  const rings = () => [...document.querySelectorAll('.player-head .status-ring')].map((r) => r.getAttribute('aria-label') ?? r.textContent ?? '');
  const settle = () => act(() => new Promise((r) => setTimeout(r, 700)));

  it("the wearer's player gets one toast with no Undo when their ward is ended for another; a plain removal none", async () => {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const brannoch = await addP1Character(world, { gm, sam, fenPack, head: 'timed' });
    const campaignId = world.tables.campaigns[0]!.id as string;
    const asGm: CurrentUser = { id: gm, roles: { [campaignId]: 'gm' } };
    const row = (id: string) => world.tables.character_statuses.find((s) => s.id === id)!;
    world.signInAs(sam);
    render(<Root db={world.db} />);
    await userEvent.setup().click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await waitFor(() => expect(rings()).toHaveLength(3));
    const brannochRef = { id: brannoch, campaignId, ownerUserId: sam };
    // A plain removal by the GM: no toast (pp-16's rule stands).
    world.signInAs(gm);
    expect((await runCommand(registry, world.db, asGm, removeStatus, { character: brannochRef, status: toCharacterStatus(row('status-p1-dazzle')) })).ok).toBe(true);
    world.signInAs(sam);
    await waitFor(() => expect(rings()).toHaveLength(2));
    await settle();
    expect(screen.queryByText(/ended for/)).toBeNull();
    // The GM ends Brannoch's sneeze by putting a capped effect on someone else in its place.
    world.signInAs(gm);
    const other = world.addCharacter(campaignId, 'Ada Fenwright');
    const put = await runCommand(registry, world.db, asGm, addStatus, {
      target: { campaignId, characters: [{ id: other, campaignId, ownerUserId: null }], secret: false },
      status: { name: 'Lamp ward', condition: null, timer: null, secret: false, caster: other, endStatus: 'status-p1-sneeze' },
    });
    expect(put.ok).toBe(true);
    world.signInAs(sam);
    const toast = (await screen.findByText(`Reed-pollen sneeze ended for ${P1_CHARACTER}.`, {}, { timeout: 3000 })).closest('.toast') as HTMLElement;
    expect(within(toast).queryByRole('button')).toBeNull();
    await waitFor(() => expect(rings()).toHaveLength(1));
  });
});
