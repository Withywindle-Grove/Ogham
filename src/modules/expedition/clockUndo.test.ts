// The Undo of a step (docs/specs/scene-advance.md, SA3), through the app's commands against the stand-in database
// (src/testing/fakeDb.ts). In plain words:
//   1. It takes back this GM's newest move of the clock, then the travel days started after it, newest first.
//   2. The clock goes back first: a refused clock leaves the days standing, and a day that can't go back leaves the
//      clock back (the pair that goes red if the days go first).
//   3. A day that can't go back, or days that can't be read, are said; in a split party the day's group is named.
//   4. Called again, it takes back the move before; with none left, it says so.
// Invented names only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../core/commands.ts';
import { undoChange } from '../../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { undoClockMove, type StepUndo } from './clockUndo.ts';
import { advanceTimeBy, startExpedition, toClock } from './play.ts';
import { setTravelBudget, startTravelDay, toTravelGroup } from './travelPlay.ts';

const registry = createAppRegistry();
const DAY = 24 * 3600;

interface Table {
  world: FakeWorld;
  gm: CurrentUser;
  /** A second GM, on a device of his own. */
  otherGm: CurrentUser;
  campaign: string;
  trip: string;
}

/** Runs a command that must work, signed in as this person. */
async function run<I, T, O>(t: Pick<Table, 'world'>, user: CurrentUser, command: Command<I, T, O>, input: I): Promise<void> {
  t.world.signInAs(user.id);
  const done = await runCommand(registry, t.world.db, user, command, input);
  if (!done.ok) throw new Error(done.message);
}

const startDay = (t: Table, group: number, day: number) => run(t, t.gm, startTravelDay, { campaignId: t.campaign, group, day, total: 12 - day, pace: 'foot', gmPerDay: null });
const clockRow = (t: Table) => t.world.tables.campaign_clocks.find((c) => c.campaign_id === t.campaign)!;
const clockDays = (t: Table) => Number(clockRow(t).seconds) / DAY;
const advanceDay = (t: Table, user = t.gm) => run(t, user, advanceTimeBy, { campaignId: t.campaign, clock: toClock(clockRow(t)), seconds: DAY });
const travelRow = (t: Table, group: number) => t.world.tables.travel_groups.find((g) => g.campaign_id === t.campaign && g.group_number === group)!;
/** The groups' travel days, "group: day". */
const travelDays = (t: Table) => t.world.tables.travel_groups.map((g) => `${String(g.group_number)}: ${String(g.day)}`).sort();
/** A later change on a group's travel day, so the day can't go back before it. */
const changeBudget = (t: Table, group: number) => run(t, t.gm, setTravelBudget, { campaignId: t.campaign, row: toTravelGroup(travelRow(t, group)), total: 5, pace: 'foot', gmPerDay: 5 });

/** Two GMs (Priya and Tomas) and an expedition under way, each group's first travel day (day 0) started. */
async function table({ split = false }: { split?: boolean } = {}): Promise<Table> {
  const world = createFakeDb();
  const gmId = world.addPerson('priya@heron.example', 'Priya');
  const otherId = world.addPerson('tomas@heron.example', 'Tomas');
  const campaign = world.addCampaign('The Heron Quay', gmId);
  world.addMember(campaign, otherId, 'gm');
  if (split) world.tables.party_groups.push({ id: 'group-1', campaign_id: campaign, number: 1 }, { id: 'group-2', campaign_id: campaign, number: 2 });
  const t: Table = { world, gm: { id: gmId, roles: { [campaign]: 'gm' } }, otherGm: { id: otherId, roles: { [campaign]: 'gm' } }, campaign, trip: '' };
  await run(t, t.gm, startExpedition, { campaignId: campaign, mode: 'dungeon', place: 'The Reed Stair' });
  t.trip = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
  for (const group of split ? [1, 2] : [1]) await startDay(t, group, 0);
  return t;
}

/** The step's Undo as this GM, its Undos run as the app's own command. `sent`: the part of each, in order. */
async function undo(t: Table, { split = false }: { split?: boolean } = {}) {
  t.world.signInAs(t.gm.id);
  const sent: StepUndo['part'][] = [];
  const back = await undoClockMove({
    db: t.world.db,
    campaignId: t.campaign,
    userId: t.gm.id,
    expeditionId: t.trip,
    split,
    run: ({ part, input }) => {
      sent.push(part);
      return runCommand(registry, t.world.db, t.gm, undoChange, input);
    },
  });
  return { back, sent };
}

describe('what one Undo of a step takes back', () => {
  // Purpose: the clock's move and each travel day started after it go back, newest day first (an older day is refused
  // while a newer one stands), and it says which; nothing is left to say to the GM.
  it('takes back the clock, then the travel days started after it, newest first', async () => {
    const t = await table();
    await advanceDay(t);
    await startDay(t, 1, 1);
    await startDay(t, 1, 2);
    expect([clockDays(t), travelDays(t)]).toEqual([1, ['1: 2']]);

    const { back, sent } = await undo(t);
    expect(sent).toEqual(['clock', 'day', 'day']);
    expect([clockDays(t), travelDays(t)]).toEqual([0, ['1: 0']]);
    const events = t.world.tables.events;
    const starts = events.filter((e) => e.type === 'travel.dayStart' && e.before && !e.reverts_event_id).map((e) => ({ eventId: e.id, group: 1 }));
    expect(back).toEqual({ result: 'undone', move: events.find((e) => e.type === 'time.advanceBy' && !e.reverts_event_id)!.id, days: starts.reverse(), stays: null, words: null });
  });

  // Purpose: a travel day started before the step is not the step's to take back.
  it('leaves a travel day that started before the move', async () => {
    const t = await table();
    await startDay(t, 1, 1);
    await advanceDay(t);
    const { back, sent } = await undo(t);
    expect(sent).toEqual(['clock']);
    expect(back).toMatchObject({ result: 'undone', days: [], stays: null });
    expect([clockDays(t), travelDays(t)]).toEqual([0, ['1: 1']]);
  });

  // Purpose: the Scene build's roll back calls it once a move: each call takes back one move with its own days, the
  // newest first, and a call with none left says so and sends nothing.
  it('called once for each move, takes them back one after the other, then says there is nothing', async () => {
    const t = await table();
    await advanceDay(t);
    await startDay(t, 1, 1);
    await advanceDay(t);
    await startDay(t, 1, 2);

    expect((await undo(t)).back).toMatchObject({ result: 'undone', stays: null });
    expect([clockDays(t), travelDays(t)]).toEqual([1, ['1: 1']]);
    expect((await undo(t)).back).toMatchObject({ result: 'undone', stays: null });
    expect([clockDays(t), travelDays(t)]).toEqual([0, ['1: 0']]);
    expect(await undo(t)).toEqual({ back: { result: 'nothing', words: "Nothing to undo: the clock hasn't moved since it was last put back." }, sent: [] });
  });
});

describe('the clock goes back before the travel days', () => {
  // Purpose (the pair, 1): with the clock's Undo refused (another GM moved the clock since), the travel day stays too.
  // Were the days taken back first, the day would be gone with the clock still on it.
  it("a clock that can't go back leaves the travel day standing", async () => {
    const t = await table();
    await advanceDay(t);
    await startDay(t, 1, 1);
    await advanceDay(t, t.otherGm);
    const { back, sent } = await undo(t);
    expect(back).toEqual({ result: 'refused', words: "That's changed since. Undo the later change first." });
    expect(sent).toEqual(['clock']);
    expect([clockDays(t), travelDays(t)]).toEqual([2, ['1: 1']]);
  });

  // Purpose (the pair, 2): a travel day that can't go back leaves the clock back all the same, and says so. Were the
  // days taken back first, the refused day would end the Undo with the clock still forward.
  it("a travel day that can't go back leaves the clock back, and is said", async () => {
    const t = await table();
    await advanceDay(t);
    await startDay(t, 1, 1);
    await changeBudget(t, 1);
    const { back } = await undo(t);
    expect(back).toMatchObject({ result: 'undone', days: [], stays: { group: 1 }, words: "Put the clock back, but the party's travel stays: That's changed since. Undo the later change first." });
    expect([clockDays(t), travelDays(t)]).toEqual([0, ['1: 1']]);
  });
});

describe('a travel day that stays', () => {
  // Purpose: in a split party the words name the group whose day stays, and the day already taken back is given.
  it('names its group in a split party, and gives the day that did go back', async () => {
    const t = await table({ split: true });
    await advanceDay(t);
    await startDay(t, 1, 1);
    await startDay(t, 2, 1);
    await changeBudget(t, 1);
    const { back } = await undo(t, { split: true });
    expect(back).toMatchObject({ result: 'undone', days: [{ group: 2 }], stays: { group: 1 }, words: "Put the clock back, but Group 1's travel stays: That's changed since. Undo the later change first." });
    expect([clockDays(t), travelDays(t)]).toEqual([0, ['1: 1', '2: 0']]);
  });

  // Purpose: travel days that can't be read stay, and the GM is told; the clock still goes back.
  it("says the travel days couldn't be read, with the clock back", async () => {
    const t = await table();
    await advanceDay(t);
    await startDay(t, 1, 1);
    t.world.failTable('travel_groups', 'Failed to fetch');
    const { back, sent } = await undo(t);
    t.world.failTable('travel_groups', null);
    expect(back).toMatchObject({ result: 'undone', days: [], stays: 'unread', words: "Put the clock back, but the day's travel stays: the travel days couldn't be read" });
    expect(sent).toEqual(['clock']);
    expect([clockDays(t), travelDays(t)]).toEqual([0, ['1: 1']]);
  });
});
