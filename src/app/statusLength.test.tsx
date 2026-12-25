// @vitest-environment jsdom
// A condition's own length read by + Status (pp-16, #629; frames 64-C2, 64-C4), clicked through against the stand-in
// database from the marching order's character card. Invented setting and conditions. Purposes:
//   A number sets the timer at once; outside a fight `duration` wins over `defaultRounds`.
//   A formula with `level` asks "Caster's level" with the figure stepper, starting at 1 the first time; the timer and
//   the figure are kept, the sheet says how the length was worked out ("Ends after 4 days: the caster's level (4).");
//   the next ask for that condition is filled from the last answer ("Last time: 4.").
//   A roll asks for it, the dice named ("Roll 1d6"); the roll is kept as the length's figure.
//   `{ value: 1, unit: "rest" }` gives the status the "until rest" mark and no timer.
//   Words set no timer, and the sheet shows them as its length.
//   A secret length (`durationHidden`): the timer and its figure stay in the GM's table; the player's device gets
//   neither, their sheet has no "Ends after" line, and the time left is the GM's.
//   Back from the ask puts nothing on.
//   A status whose caster and ended-for ids name nothing that exists still shows, and its sheet opens.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { MarchingOrder } from './MarchingOrder.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
});
afterEach(() => cleanup());

const TURN = 600;
const DAY = 24 * 3600;

function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash');
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: 'condition', pack_entry_id: id, name, data: { id, name, ...data } });
  entry('fen-chill', 'Fen chill', { duration: { value: 3, unit: 'turn' }, notes: 'Teeth chatter.' });
  entry('quick-step', 'Quick step', { duration: { value: 2, unit: 'turn' }, defaultRounds: 4 });
  entry('mire-sleep', 'Mire-sleep', { duration: { formula: 'level', unit: 'day' }, notes: 'Drowsy and slow.' });
  entry('reed-sneeze', 'Reed-pollen sneeze', { duration: { roll: '1d6', unit: 'turn' } });
  entry('lamp-dazzle', 'Lamp-dazzle', { duration: { value: 1, unit: 'rest' } });
  entry('bell-hush', 'Bell hush', { duration: { value: 1, unit: 'rest' }, durationHidden: true });
  entry('old-curse', 'Old curse', { duration: 'until the moon sets' });
  entry('mist-veil', 'Mist veil', { duration: { formula: 'level', unit: 'turn' }, durationHidden: true });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const users = {
    gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser,
    sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser,
  };
  return { gm, sam, campaign, wren, ash, users };
}

function marching(t: ReturnType<typeof table>, who: 'gm' | 'sam') {
  world.signInAs(t[who]);
  forgetCampaignSetting();
  const campaign = { id: t.campaign, name: 'The Ash Barrows', role: who === 'gm' ? ('gm' as const) : ('player' as const), line: null };
  return render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.users[who]} campaignId={t.campaign}>
        <MarchingOrder db={world.db} user={t.users[who]} campaign={campaign} />
      </CampaignLog>
    </ToastHost>,
  );
}

const statusesOn = (actor: string) => world.tables.character_statuses.filter((s) => s.actor_id === actor && s.ended_at === null && !s.undone);

/** Opens + Status on a character's card; returns the card and the pop-up. */
async function plusStatus(user: ReturnType<typeof userEvent.setup>, who: string) {
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${who}[.,]`) }));
  const card = await screen.findByRole('dialog', { name: who });
  await user.click(within(card).getByRole('button', { name: `Add a status to ${who}` }));
  const add = await screen.findByRole('dialog', { name: `Add a status to ${who}` });
  return { card, add };
}

describe("+ Status reads a condition's length (pp-16)", () => {
  // Purpose: a number sets the timer at once, with no toast; outside a fight `duration` wins over `defaultRounds`.
  it('a number sets the timer at once with no toast; outside a fight `duration` wins over `defaultRounds`', async () => {
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    const first = await plusStatus(user, 'Ash');
    const card = first.card;
    let add = first.add;
    await user.click(within(add).getByRole('button', { name: 'Add Fen chill' }));
    await vi.waitFor(() => expect(statusesOn(t.ash)).toHaveLength(1));
    expect(screen.queryByText('Added Fen chill to Ash')).toBeNull();
    await user.click(within(card).getByRole('button', { name: 'Close' }));
    ({ add } = await plusStatus(user, 'Ash'));
    await user.click(within(add).getByRole('button', { name: 'Add Quick step' }));
    await vi.waitFor(() => expect(statusesOn(t.ash)).toHaveLength(2));
    expect(screen.queryByText('Added Quick step to Ash')).toBeNull();
    expect(statusesOn(t.ash).map((s) => [s.name, s.total_seconds, s.unit, s.length_figures])).toEqual([
      ['Fen chill', 3 * TURN, 'turn', null],
      ['Quick step', 2 * TURN, 'turn', null],
    ]);
  });

  // Purpose: a formula with the level asks for it, keeps the figure, says how the length was worked out on the sheet,
  // remembers the answer, and shows no toast when added.
  it("a formula with the level asks for it, keeps the figure with no toast, says how the length was worked out, and remembers the answer", async () => {
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    const first = await plusStatus(user, 'Ash');
    const card = first.card;
    let add = first.add;
    await user.click(within(add).getByRole('button', { name: 'Add Mire-sleep' }));
    expect(await within(add).findByRole('heading', { name: 'Mire-sleep on Ash' })).toBeTruthy();
    expect(within(add).getByText("Lasts as many days as the caster's level.")).toBeTruthy();
    const stepper = within(add).getByRole('group', { name: "Caster's level" });
    expect(within(stepper).getByText('1')).toBeTruthy();
    expect(within(add).getByText('1 day.')).toBeTruthy();
    for (let i = 0; i < 3; i++) await user.click(within(stepper).getByRole('button', { name: "More Caster's level" }));
    expect(within(add).getByText('4 days.')).toBeTruthy();
    await user.click(within(add).getByRole('button', { name: 'Add Mire-sleep' }));
    await vi.waitFor(() => expect(statusesOn(t.ash)).toHaveLength(1));
    expect(screen.queryByText('Added Mire-sleep to Ash')).toBeNull();
    expect(statusesOn(t.ash).map((s) => [s.total_seconds, s.unit, s.length_figures])).toEqual([[4 * DAY, 'day', { level: 4 }]]);
    // The sheet (64-C2): how the length was worked out.
    await user.click(await within(card).findByRole('button', { name: /^Mire-sleep/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Mire-sleep' });
    expect(within(sheet).getByText("Ends after 4 days: the caster's level (4).")).toBeTruthy();
    expect(within(sheet).getByText('4 of 4 days left')).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));
    await user.click(within(card).getByRole('button', { name: 'Close' }));
    // The next ask for Mire-sleep starts from the last answer (Assumption 6).
    ({ add } = await plusStatus(user, 'Wren'));
    await user.click(within(add).getByRole('button', { name: 'Add Mire-sleep' }));
    const again = await within(add).findByRole('group', { name: "Caster's level" });
    expect(within(again).getByText('4')).toBeTruthy();
    expect(within(add).getByText('4 days. Last time: 4.')).toBeTruthy();
  });

  // Purpose: a roll asks for it, the dice named, keeps the roll as its figure, and shows no toast when added.
  it('a roll asks for it, the dice named, and keeps the roll as its figure with no toast', async () => {
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    const { add } = await plusStatus(user, 'Ash');
    await user.click(within(add).getByRole('button', { name: 'Add Reed-pollen sneeze' }));
    const roll = await within(add).findByRole('group', { name: 'Roll 1d6' });
    expect(within(add).getByText('Lasts 1d6 turns, rolled.')).toBeTruthy();
    await user.click(within(roll).getByRole('button', { name: 'More Roll 1d6' }));
    await user.click(within(roll).getByRole('button', { name: 'More Roll 1d6' }));
    expect(within(add).getByText('3 turns.')).toBeTruthy();
    await user.click(within(add).getByRole('button', { name: 'Add Reed-pollen sneeze' }));
    await vi.waitFor(() => expect(statusesOn(t.ash)).toHaveLength(1));
    expect(screen.queryByText('Added Reed-pollen sneeze to Ash')).toBeNull();
    expect(statusesOn(t.ash).map((s) => [s.total_seconds, s.unit, s.length_figures])).toEqual([[3 * TURN, 'turn', { roll: 3 }]]);
  });

  // Purpose (gms-3): the time row serves only a status with no time of its own; a row says its own time at its right.
  it('the time row leaves a status with its own time alone, and each such row says its time', async () => {
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    const { add } = await plusStatus(user, 'Ash');
    expect(within(add).getByRole('button', { name: 'Add Fen chill', description: /3 turns$/ })).toBeTruthy();
    expect(within(add).getByRole('button', { name: 'Add Mire-sleep', description: /by level$/ })).toBeTruthy();
    expect(within(add).getByRole('button', { name: 'Add Lamp-dazzle', description: /until rest$/ })).toBeTruthy();
    await user.click(within(add).getByRole('button', { name: 'Hours' }));
    await user.click(within(add).getByRole('button', { name: 'Add Fen chill' }));
    await vi.waitFor(() => expect(statusesOn(t.ash).map((s) => [s.name, s.total_seconds, s.unit])).toEqual([['Fen chill', 3 * TURN, 'turn']]));
  });

  it('Back from the ask puts nothing on', async () => {
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    const { add } = await plusStatus(user, 'Ash');
    await user.click(within(add).getByRole('button', { name: 'Add Reed-pollen sneeze' }));
    await user.click(await within(add).findByRole('button', { name: 'Back' }));
    expect(await within(add).findByRole('searchbox')).toBeTruthy();
    expect(statusesOn(t.ash)).toEqual([]);
  });

  // Purpose: a rest gives the until-rest mark and no timer; words set no timer and show as its length; neither shows a
  // toast when added.
  it('a rest gives the until-rest mark and no timer; words set no timer and show as its length; no toast', async () => {
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    let { card, add } = await plusStatus(user, 'Ash');
    await user.click(within(add).getByRole('button', { name: 'Add Lamp-dazzle' }));
    await vi.waitFor(() => expect(statusesOn(t.ash)).toHaveLength(1));
    expect(screen.queryByText('Added Lamp-dazzle to Ash')).toBeNull();
    await user.click(within(card).getByRole('button', { name: 'Close' }));
    ({ card, add } = await plusStatus(user, 'Ash'));
    await user.click(within(add).getByRole('button', { name: 'Add Old curse' }));
    await vi.waitFor(() => expect(statusesOn(t.ash)).toHaveLength(2));
    expect(screen.queryByText('Added Old curse to Ash')).toBeNull();
    expect(statusesOn(t.ash).map((s) => [s.name, s.until_rest, s.ends_at, s.total_seconds])).toEqual([
      ['Lamp-dazzle', true, null, null],
      ['Old curse', false, null, null],
    ]);
    await user.click(await within(card).findByRole('button', { name: /^Old curse/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Old curse' });
    expect(within(sheet).getByText('Lasts until the moon sets.')).toBeTruthy();
  });

  // Purpose: a rest that is the GM's alone (`durationHidden`) is not on the row, so no rest ends it: the GM is told once.
  it("a secret length until a rest is not on the status, and the toast tells the GM to take it off", async () => {
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    const { add } = await plusStatus(user, 'Ash');
    await user.click(within(add).getByRole('button', { name: 'Add Bell hush' }));
    expect(await screen.findByText('Bell hush won’t end at a rest by itself. Take it off then.')).toBeTruthy();
    expect(statusesOn(t.ash).map((s) => [s.name, s.until_rest, s.ends_at])).toEqual([['Bell hush', false, null]]);
  });

  // Purpose: a secret length keeps its timer and figure in the GM's table with no toast; the player's device gets neither.
  it("a secret length keeps its timer and figure in the GM's table with no toast; the player's device gets neither", async () => {
    const t = table();
    marching(t, 'gm');
    const user = userEvent.setup();
    const { card, add } = await plusStatus(user, 'Wren');
    await user.click(within(add).getByRole('button', { name: 'Add Mist veil' }));
    const stepper = await within(add).findByRole('group', { name: "Caster's level" });
    await user.click(within(stepper).getByRole('button', { name: "More Caster's level" }));
    await user.click(within(add).getByRole('button', { name: 'Add Mist veil' }));
    await vi.waitFor(() => expect(statusesOn(t.wren)).toHaveLength(1));
    expect(screen.queryByText('Added Mist veil to Wren')).toBeNull();
    const made = statusesOn(t.wren)[0]!;
    expect(made).toMatchObject({ secret: true, ends_at: null, total_seconds: null, length_figures: null });
    expect(world.tables.status_secrets).toEqual([expect.objectContaining({ id: made.id, total_seconds: 2 * TURN, length_figures: { level: 2 } })]);
    // The GM's sheet says how it was worked out.
    await user.click(await within(card).findByRole('button', { name: /^Mist veil/ }));
    expect(within(await screen.findByRole('dialog', { name: 'Mist veil' })).getByText("Ends after 2 turns: the caster's level (2).")).toBeTruthy();
    cleanup();

    marching(t, 'sam');
    await user.click(await screen.findByRole('button', { name: 'Wren, Mist veil. Details' }));
    const playerCard = await screen.findByRole('dialog', { name: 'Wren' });
    await user.click(await within(playerCard).findByRole('button', { name: /^Mist veil/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Mist veil' });
    expect(within(sheet).queryByText(/Ends after/)).toBeNull();
    // The time stays hidden for the player (the ring's "time hidden", the sheet's words).
    expect(within(sheet).getByText("Time left is the GM's")).toBeTruthy();
    expect((await world.db.from('status_secrets').select('*').eq('campaign_id', t.campaign)).data).toEqual([]);
  });

  // The driver's condition on pp-26 (6 Dec): a caster or ended-for id whose character or status is gone reads quietly.
  it('a status whose caster and ended-for ids are gone still shows, and its sheet opens', async () => {
    const t = table();
    world.tables.character_statuses.push({
      id: 'status-gone-caster', campaign_id: t.campaign, actor_id: t.ash, name: 'Fen chill', condition_id: 'fen-chill', icon: null, stacks: 1, stacking: false, levels: null, level: null,
      source: 'condition', note: null, started_at: 0, ends_at: 3 * TURN, total_seconds: 3 * TURN, unit: 'turn', secret: false, until_rest: false,
      caster_id: 'no-such-character', length_figures: null, ended_for: 'no-such-status', ended_at: null, end_reason: null, undone: false, version: 1, created_at: '2026-12-06T10:00:00Z',
    });
    marching(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Ash, Fen chill/ }));
    const card = await screen.findByRole('dialog', { name: 'Ash' });
    await user.click(await within(card).findByRole('button', { name: /^Fen chill/ }));
    expect(within(await screen.findByRole('dialog', { name: 'Fen chill' })).getByText('3 of 3 turns left')).toBeTruthy();
  });
});
