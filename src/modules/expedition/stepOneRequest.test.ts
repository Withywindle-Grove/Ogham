// One step of time is one request with one Undo (CSP-3 #1097; spec clock-step-plan CS2, ap5-2; fault #1070): the
// commands that move time turn the town switches off in the clock's own request when the step plan says so, logged as
// the reset's own Simple line (town.reset, sw-3), and the step's one Undo puts the switches back with the clock, the
// camps and the travel days. Through the app's commands against the stand-in database (src/testing/fakeDb.ts).
// Invented names.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { encodeEventTag } from '../../core/eventTags.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames, OWN_LINE_TYPES, undoTarget, type LogEntry } from '../../core/events.ts';
import { undoChange } from '../../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { moveOn } from './placeMove.ts';
import { advanceTime, advanceTimeBy, latestClockMove, nextPartOfDay, passDowntime, startExpedition, toClock, type Clock } from './play.ts';

const registry = createAppRegistry();
const HOUR = 3600;

interface Table {
  world: FakeWorld;
  gm: CurrentUser;
  campaign: string;
}

type Switches = { out_day: boolean; active_night: boolean };

/** A campaign with a GM (Priya), the clock at 14:00 on day 1, and the town switches as given (Out and about today on). */
function table(on: Switches = { out_day: true, active_night: false }): Table {
  const world = createFakeDb();
  const gmId = world.addPerson('priya@heron.example', 'Priya');
  const campaign = world.addCampaign('The Heron Quay', gmId);
  world.signInAs(gmId);
  Object.assign(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!, { seconds: 14 * HOUR });
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, on);
  return { world, gm: { id: gmId, roles: { [campaign]: 'gm' } }, campaign };
}

/** The same, with an expedition under way at the Reed Stair, the party's travel day 0 started and tonight's camp open. */
async function onTheRoad(on?: Switches): Promise<Table & { camp: string; trip: string }> {
  const t = table(on);
  const started = await runCommand(registry, t.world.db, t.gm, startExpedition, { campaignId: t.campaign, mode: 'dungeon', place: 'The Reed Stair' });
  if (!started.ok) throw new Error(started.message);
  const trip = String(t.world.tables.expeditions.find((x) => x.campaign_id === t.campaign)!.id);
  const tag = encodeEventTag({ type: 'travel.dayStart', level: 'simple' });
  const day = await t.world.db.rpc('start_travel_day' as never, { campaign: t.campaign, group_no: 1, day: 0, total: 12, pace: 'foot', gm_per_day: null } as never).setHeader('x-grimoire-command', tag);
  if ((day as { error: unknown }).error) throw new Error('The travel day did not start.');
  t.world.tables.camps.push({ id: 'camp-reedbed', campaign_id: t.campaign, expedition_id: trip, group_number: 1, day: 0, applied_at: null, undone: false, version: 1 });
  return { ...t, camp: 'camp-reedbed', trip };
}

const clockOf = (t: Table): Clock => toClock(t.world.tables.campaign_clocks.find((c) => c.campaign_id === t.campaign)!);
const switches = (t: Table): Switches => {
  const row = t.world.tables.campaigns.find((c) => c.id === t.campaign)!;
  return { out_day: row.out_day as boolean, active_night: row.active_night as boolean };
};
const eventsOf = (t: Table, type: string) => t.world.tables.events.filter((e) => e.type === type && !e.reverts_event_id);
const travelDay = (t: Table) => t.world.tables.travel_groups.find((g) => g.campaign_id === t.campaign)!.day;
const campApplied = (t: Table) => t.world.tables.camps.find((c) => c.id === 'camp-reedbed')!.applied_at;
const OFF: Switches = { out_day: false, active_night: false };

/** The step's Undo as the Scene's toast runs it (undoClock): the newest move of the clock, undone. */
async function undoStep(t: Table) {
  const eventId = await latestClockMove(t.world.db, t.campaign, t.gm.id);
  expect(eventId).not.toBeNull();
  return runCommand(registry, t.world.db, t.gm, undoChange, { campaignId: t.campaign, eventId: eventId!, authorUserId: t.gm.id });
}

/** The Simple log as the GM's device reads it, one line per action, newest first. */
async function logLines(t: Table): Promise<string[]> {
  const log = await loadLog(t.world.db, t.campaign);
  const names = { ...(await loadLogNames(t.world.db, t.campaign, t.gm.id)), eventTypes: new Map(log!.events.map((e) => [e.id, e.type])) };
  return groupEntries(log!.events).map((entry) => describeEntry(entry, names, registry));
}

describe('#1070: the town step into the morning, then Undo', () => {
  // Purpose: in town, Next part of day into the morning turns Out and about today off in the clock's own request, and
  // the toast's one Undo puts the clock and the switch back (before CSP-3 the switch stayed off).
  it('one Undo puts back the clock and the town switch', async () => {
    const t = table();
    const moved = await runCommand(registry, t.world.db, t.gm, nextPartOfDay, { campaignId: t.campaign, clock: clockOf(t), seconds: 16 * HOUR, resetTown: true });
    expect(moved).toMatchObject({ ok: true });
    expect(clockOf(t).seconds).toBe(30 * HOUR);
    expect(switches(t)).toEqual(OFF);
    // The reset is its own line, in the clock's request.
    const [reset] = eventsOf(t, 'town.reset');
    expect(reset).toMatchObject({ level: 'simple', request_id: eventsOf(t, 'time.partOfDay')[0]!.request_id });

    expect(await undoStep(t)).toMatchObject({ ok: true });
    expect(clockOf(t).seconds).toBe(14 * HOUR);
    expect(switches(t)).toEqual({ out_day: true, active_night: false });
  });
});

describe('the clock commands take the plan\'s reset (CS2)', () => {
  const commands = [
    ['time.advance', advanceTime, { out_day: true, active_night: false }],
    ['time.advanceBy', advanceTimeBy, { out_day: false, active_night: true }],
    ['time.partOfDay', nextPartOfDay, { out_day: true, active_night: false }],
  ] as const;

  // Purpose: a step into a new day with tonight's camp, the next travel day and a town switch on changes all four in
  // one request, and its one Undo puts back the clock, the camp, the travel day and both switches.
  it.each(commands)('%s: one request, one Undo for the clock, the camps, the travel days and the switches', async (type, command, on) => {
    const t = await onTheRoad(on);
    const moved = await runCommand(registry, t.world.db, t.gm, command, {
      campaignId: t.campaign,
      clock: clockOf(t),
      seconds: 16 * HOUR,
      camps: [t.camp],
      days: [{ group: 1, day: 1, total: 12, pace: 'foot', gmPerDay: null }],
      resetTown: true,
    });
    expect(moved).toMatchObject({ ok: true });
    expect([clockOf(t).seconds, campApplied(t), travelDay(t), switches(t)]).toEqual([30 * HOUR, 30 * HOUR, 1, OFF]);
    expect(new Set(t.world.tables.events.filter((e) => e.type === type || e.type === 'town.reset').map((e) => e.request_id)).size).toBe(1);

    expect(await undoStep(t)).toMatchObject({ ok: true });
    expect([clockOf(t).seconds, campApplied(t), travelDay(t), switches(t)]).toEqual([14 * HOUR, null, 0, on]);
  });

  // Purpose: Downtime's jump past a morning turns the switches off with the jump (ap5-6), and its one Undo puts them back.
  it('time.downtime: the jump past a morning resets the switches, and its Undo puts them back', async () => {
    const t = table({ out_day: false, active_night: true });
    const moved = await runCommand(registry, t.world.db, t.gm, passDowntime, { campaignId: t.campaign, clock: clockOf(t), seconds: 3 * 24 * HOUR, resetTown: true });
    expect(moved).toMatchObject({ ok: true });
    expect(switches(t)).toEqual(OFF);
    expect(eventsOf(t, 'town.reset')[0]!.request_id).toBe(eventsOf(t, 'time.downtime')[0]!.request_id);

    expect(await undoStep(t)).toMatchObject({ ok: true });
    expect([clockOf(t).seconds, switches(t)]).toEqual([14 * HOUR, { out_day: false, active_night: true }]);
  });

  // Purpose: a Move on that reaches the morning resets the switches in the move's request, and the move's one Undo puts
  // back the place, the clock and the switches.
  it('place.moveOn: the move resets the switches, and its Undo puts them back with the place', async () => {
    const t = await onTheRoad();
    t.world.tables.places.push({
      id: 'place-gallery', campaign_id: t.campaign, name: 'The Moth Gallery', description: '', version: 1, undone: false, created_by: t.gm.id,
      pack_id: null, pack_entry_id: null, pack_type: null, pack_parent_id: null, pack_key: null, players_name: 'A hall of moths', region_id: null, terrain_id: null, safety: null, town: {},
      created_at: '2026-11-11T10:00:00Z', updated_at: '2026-11-11T10:00:00Z',
    });
    const here = () => t.world.tables.group_places.find((g) => g.campaign_id === t.campaign && g.group_number === 1 && !g.moved_on && !g.undone)?.place_id;
    const before = here();
    const moved = await runCommand(registry, t.world.db, t.gm, moveOn, { campaignId: t.campaign, placeId: 'place-gallery', turns: 96, seconds: 16 * HOUR, clock: clockOf(t), way: { by: 'row', name: 'Rowing' }, resetTown: true });
    expect(moved).toMatchObject({ ok: true });
    expect([here(), clockOf(t).seconds, switches(t)]).toEqual(['place-gallery', 30 * HOUR, OFF]);
    expect(eventsOf(t, 'town.reset')[0]!.request_id).toBe(eventsOf(t, 'place.moveOn')[0]!.request_id);

    expect(await undoStep(t)).toMatchObject({ ok: true });
    expect([here(), clockOf(t).seconds, switches(t)]).toEqual([before, 14 * HOUR, { out_day: true, active_night: false }]);
  });
});

describe('the reset in the log, and when it does not run', () => {
  // Purpose: the log still shows the reset's own line, word for word, beside the step's line, though they share a request.
  it("the log keeps the reset's own line", async () => {
    const t = table();
    await runCommand(registry, t.world.db, t.gm, nextPartOfDay, { campaignId: t.campaign, clock: clockOf(t), seconds: 16 * HOUR, resetTown: true });
    const lines = await logLines(t);
    expect(lines[0]).toBe('Out and about ended, morning.');
    expect(lines).toHaveLength(2);
  });

  // Purpose: every event type that keeps its own log line can be undone from that line, through the log's own path
  // (undoTarget, then undoChange); a new own-line type fails this until it has a row (retro of the clock-step loop,
  // finding 3: the log offered an Undo the database refused). Each row runs a step that writes the type, the hardest
  // known case for it, and gives back the line.
  it('every own-line type can be undone from its line', async () => {
    const steps: Record<string, () => Promise<{ t: Table; line: LogEntry }>> = {
      // A Move on with the reset: the step makes a visit, so the reset's own event alone is refused.
      'town.reset': async () => {
        const t = await onTheRoad();
        t.world.tables.places.push({
          id: 'place-gallery', campaign_id: t.campaign, name: 'The Moth Gallery', description: '', version: 1, undone: false, created_by: t.gm.id,
          pack_id: null, pack_entry_id: null, pack_type: null, pack_parent_id: null, pack_key: null, players_name: 'A hall of moths', region_id: null, terrain_id: null, safety: null, town: {},
          created_at: '2026-11-11T10:00:00Z', updated_at: '2026-11-11T10:00:00Z',
        });
        await runCommand(registry, t.world.db, t.gm, moveOn, { campaignId: t.campaign, placeId: 'place-gallery', turns: 96, seconds: 16 * HOUR, clock: clockOf(t), way: { by: 'row', name: 'Rowing' }, resetTown: true });
        const log = await loadLog(t.world.db, t.campaign);
        return { t, line: groupEntries(log!.events).find((entry) => entry.main.type === 'town.reset')! };
      },
    };
    expect([...OWN_LINE_TYPES].sort()).toEqual(Object.keys(steps).sort());
    for (const [type, step] of Object.entries(steps)) {
      const { t, line } = await step();
      expect(line, type).toBeDefined();
      const eventId = await undoTarget(t.world.db, t.campaign, line);
      expect(await runCommand(registry, t.world.db, t.gm, undoChange, { campaignId: t.campaign, eventId, authorUserId: t.gm.id }), type).toMatchObject({ ok: true });
    }
  });

  // Purpose: Undo from the reset's own log line puts back the whole step, even a Move on that made a visit: the line's
  // Undo goes through the step's lead, since a reset picked alone may not put back what the step made (review of #1101).
  it("Undo from the reset's own line puts back a Move on, the place, the clock and the switches", async () => {
    const t = await onTheRoad();
    t.world.tables.places.push({
      id: 'place-gallery', campaign_id: t.campaign, name: 'The Moth Gallery', description: '', version: 1, undone: false, created_by: t.gm.id,
      pack_id: null, pack_entry_id: null, pack_type: null, pack_parent_id: null, pack_key: null, players_name: 'A hall of moths', region_id: null, terrain_id: null, safety: null, town: {},
      created_at: '2026-11-11T10:00:00Z', updated_at: '2026-11-11T10:00:00Z',
    });
    const here = () => t.world.tables.group_places.find((g) => g.campaign_id === t.campaign && g.group_number === 1 && !g.moved_on && !g.undone)?.place_id;
    const before = here();
    await runCommand(registry, t.world.db, t.gm, moveOn, { campaignId: t.campaign, placeId: 'place-gallery', turns: 96, seconds: 16 * HOUR, clock: clockOf(t), way: { by: 'row', name: 'Rowing' }, resetTown: true });
    const log = await loadLog(t.world.db, t.campaign);
    const resetLine = groupEntries(log!.events).find((entry) => entry.main.type === 'town.reset')!;
    // The reset's own event, picked alone, is refused: the step made a visit.
    expect(await runCommand(registry, t.world.db, t.gm, undoChange, { campaignId: t.campaign, eventId: resetLine.main.id, authorUserId: t.gm.id })).toMatchObject({ ok: false });

    const eventId = await undoTarget(t.world.db, t.campaign, resetLine);
    expect(await runCommand(registry, t.world.db, t.gm, undoChange, { campaignId: t.campaign, eventId, authorUserId: t.gm.id })).toMatchObject({ ok: true });
    expect([here(), clockOf(t).seconds, switches(t)]).toEqual([before, 14 * HOUR, { out_day: true, active_night: false }]);
  });

  // Purpose: a move refused as stale changes nothing, the switches included.
  it('a stale move resets nothing', async () => {
    const t = table();
    const old = { ...clockOf(t), version: clockOf(t).version - 1 };
    const moved = await runCommand(registry, t.world.db, t.gm, nextPartOfDay, { campaignId: t.campaign, clock: old, seconds: 16 * HOUR, resetTown: true });
    expect(moved.ok).toBe(false);
    expect([clockOf(t).seconds, switches(t), eventsOf(t, 'town.reset')]).toEqual([14 * HOUR, { out_day: true, active_night: false }, []]);
  });

  // Purpose: a step the plan sends no reset with leaves the switches on, and writes no reset line.
  it('a step without the reset leaves the switches alone', async () => {
    const t = table();
    await runCommand(registry, t.world.db, t.gm, advanceTimeBy, { campaignId: t.campaign, clock: clockOf(t), seconds: HOUR });
    expect([switches(t), eventsOf(t, 'town.reset')]).toEqual([{ out_day: true, active_night: false }, []]);
  });
});
