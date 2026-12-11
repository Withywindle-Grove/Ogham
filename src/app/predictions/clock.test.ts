// @vitest-environment jsdom
// The group "The clock" (DC4, #887; docs/specs/device-copy.md, Next day and Next turn, dc-3): the GM's main advance
// shows its new time at once on the GM's clock slice, its Undo too, and a refusal puts the time back. Invented names only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { campaignStore, clearCampaignStores } from '../../core/campaignStore.ts';
import { lastWentBack, showUndo, waitingSince } from '../../core/commandQueue.ts';
import { createRegistry, runCommand, type CurrentUser } from '../../core/commands.ts';
import { undoChange } from '../../core/undo.ts';
import { advanceTime, clockKey, readGmClock, type Clock, type GmClock } from '../../modules/expedition/play.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { GM_CLOCK_SLICE } from '../storeSlices.ts';
import { predictedTaps, registerStorePredictions, storeMapping } from '../storePredictions.ts';
import { clockAt } from './clock.ts';

const clock = (seconds: number): Clock => ({ id: 'clock-1', campaignId: 'camp-reed', seconds, version: 3 });

describe('the clock group, on slice values', () => {
  it("is in the registry: the main advance's new time shows on the GM's clock slice only", () => {
    // Purpose: Next day's tap changes the GM's clock slice, the one the Scene heading reads, and no players' slice.
    expect(predictedTaps.has('time.advance')).toBe(true);
    const change = advanceTime.change!({ campaignId: 'camp-reed', clock: clock(3600), seconds: 86_400 })!;
    expect(change).toMatchObject({ campaignId: 'camp-reed', kind: 'time.advance', values: [clockKey('camp-reed')], payload: { to: 90_000 } });
    const slices = storeMapping.slices(change);
    expect(slices.map((s) => s.screen)).toEqual([GM_CLOCK_SLICE]);
    expect((slices[0]!.apply({ clock: clock(3600) }) as GmClock).clock).toEqual(clock(90_000));
  });

  it('declares no change for a step that is not a whole number of seconds above 0, which then waits as before', () => {
    // Purpose: a slip in the step never shows as a time.
    expect(advanceTime.change!({ campaignId: 'camp-reed', clock: clock(0), seconds: 0 })).toBeNull();
    expect(advanceTime.change!({ campaignId: 'camp-reed', clock: clock(0), seconds: 1.5 })).toBeNull();
  });

  it('leaves a slice with no clock yet as it is, and its Undo puts the time back as the slice held it before the tap', () => {
    // Purpose: the Undo shows the time before the tap; with no clock read before, it shows nothing and waits.
    expect(clockAt(60)({ clock: null })).toEqual({ clock: null });
    const change = advanceTime.change!({ campaignId: 'camp-reed', clock: clock(600), seconds: 600 })!;
    const back = storeMapping.undo!(change, new Map([[GM_CLOCK_SLICE, { clock: clock(600) }]]))!;
    expect((back[0]!.apply({ clock: clock(1200) }) as GmClock).clock?.seconds).toBe(600);
    expect(storeMapping.undo!(change, new Map())).toEqual([]);
  });
});

describe("Next day shown at once, on the stand-in database: the GM's clock slice", () => {
  let world: FakeWorld;
  let gm: CurrentUser;
  let campaign: string;
  let stopSlice: () => void = () => undefined;
  let unregister: () => void = () => undefined;
  const registry = createRegistry();
  registry.register(advanceTime as never);
  registry.register(undoChange as never);
  const row = () => world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
  const shown = () => campaignStore(world.db, gm.id, campaign).snapshot<GmClock>(GM_CLOCK_SLICE).value?.clock?.seconds;
  const read = async (): Promise<Clock> => (await readGmClock(world.db, campaign))!.value.clock!;

  beforeEach(async () => {
    world = createFakeDb();
    const gmId = world.addPerson('priya@weirs.example', 'Priya');
    campaign = world.addCampaign('The Reed Marches', gmId);
    gm = { id: gmId, roles: { [campaign]: 'gm' } };
    world.signInAs(gmId);
    unregister = registerStorePredictions();
    stopSlice = campaignStore(world.db, gmId, campaign).subscribe(GM_CLOCK_SLICE, readGmClock, () => undefined);
    await vi.waitFor(() => expect(shown()).toBe(0));
  });
  afterEach(() => {
    stopSlice();
    unregister();
    clearCampaignStores(world.db, null);
  });

  it("reads the campaign's clock row under the GM's own rights", async () => {
    // Purpose: the slice's read is the clock as the database keeps it.
    expect(await readGmClock(world.db, campaign)).toEqual({ value: { clock: { id: row().id, campaignId: campaign, seconds: 0, version: row().version } }, tick: 0 });
  });

  it('shows the new time at the tap, before any answer, and keeps it when the database agrees', async () => {
    // Purpose: the heading's time changes in the tap's own moment (80-C1), and stays when the move is saved.
    const tap = runCommand(registry, world.db, gm, advanceTime, { campaignId: campaign, clock: await read(), seconds: 600 });
    expect(shown()).toBe(600);
    expect(waitingSince(world.db, campaign, clockKey(campaign))).not.toBeNull();
    expect(await tap).toMatchObject({ ok: true });
    expect(row().seconds).toBe(600);
    expect(shown()).toBe(600);
    expect(lastWentBack(world.db, campaign, clockKey(campaign))).toBeNull();
  });

  it('waits for travel days still being read, and sends them with the move', async () => {
    // Purpose: the time shows at the tap while the day's travel is read; the move goes once the days are known.
    let give: (days: never[]) => void = () => undefined;
    const days = new Promise<never[]>((resolve) => (give = resolve));
    const tap = runCommand(registry, world.db, gm, advanceTime, { campaignId: campaign, clock: await read(), seconds: 600, days });
    expect(shown()).toBe(600);
    expect(row().seconds).toBe(0);
    give([]);
    expect(await tap).toMatchObject({ ok: true });
    expect(row().seconds).toBe(600);
  });

  it('puts the time back with the went-back signal when the database refuses the move', async () => {
    // Purpose: a refused Next day shows the time it was, with the fade's signal (pst-1, pst-8; 80-C4).
    const seen = await read();
    expect(await runCommand(registry, world.db, gm, advanceTime, { campaignId: campaign, clock: seen, seconds: 600 })).toMatchObject({ ok: true });
    // A copy with the time now but its version from before: the database refuses it as changed since.
    const tap = runCommand(registry, world.db, gm, advanceTime, { campaignId: campaign, clock: { ...seen, seconds: 600 }, seconds: 600 });
    expect(shown()).toBe(1200);
    expect(await tap).toMatchObject({ ok: false });
    await vi.waitFor(() => expect(shown()).toBe(600));
    expect(lastWentBack(world.db, campaign, clockKey(campaign))).toMatchObject({ reason: 'refused', silent: false });
  });

  it("shows the toast's Undo at once, and the clock row ends as it was before the move", async () => {
    // Purpose: Undo of Next day puts the time back in the tap's own moment; the database puts the clock back too.
    expect(await runCommand(registry, world.db, gm, advanceTime, { campaignId: campaign, clock: await read(), seconds: 600 })).toMatchObject({ ok: true });
    const undo = showUndo(world.db, gm.id, campaign, advanceTime.name, { value: clockKey(campaign) });
    expect(undo).not.toBeNull();
    expect(shown()).toBe(0);
    const event = world.tables.events.filter((e) => e.type === advanceTime.name).at(-1)!;
    expect(await runCommand(registry, world.db, gm, undoChange, { campaignId: campaign, eventId: event.id as string, authorUserId: gm.id, shown: undo! })).toMatchObject({ ok: true });
    expect(row().seconds).toBe(0);
    expect(shown()).toBe(0);
  });
});
