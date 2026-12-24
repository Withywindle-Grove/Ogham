// The table of the trap scenarios (M12 of the Scene build, #1796): the Reed Chapel and its traps, two groups at it, and what
// a spring may change. Used by trapState.scenario.ts and trapAlert.scenario.ts. Invented names.
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { describeEntry, groupEntries, loadLogNames, type LogEntry } from '../../core/events.ts';
import type { CharacterRef } from '../../modules/characters/commands.ts';
import { showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { readSceneForGm } from '../../modules/expedition/sceneForGm.ts';
import { readSceneForPlayers } from '../../modules/expedition/sceneForPlayers.ts';
import { loadTrapAlerts, springTrap, trapStateOf, type CaughtPerson, type SpringTrap, type TrapAlert } from '../../modules/expedition/trapState.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import type { CampaignHandle, CharacterHandle, PlaceHandle, Row, VisitHandle } from './sceneBuilder.ts';
import { logRead, readText, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226010000_m12_1796_trap_state.sql';
export const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m12-1796-trap-state.test.ts' });
export const registry = createAppRegistry();
export const CHANGED = "That's changed since. Undo the later change first.";
export const GONE = "That trap isn't in that place any more.";

export const PIT: Row = { name: 'The mud pit 7q', trigger: 'Stepped on', effect: 'Mud floods in', row: 'flagstone-7q', kind: 'room' };
export const NET: Row = { name: 'The falling net 7w', trigger: 'A cord pulled', row: 'net-7w' };
/** Its name is the pack's secret, its row is not. */
export const DARTS: Row = { name: 'The reed darts 7z', row: 'arrive', gmOnly: true };
/** No row: words only, no trap. */
export const DAMP: Row = { name: 'The bad air', effect: 'Coughing' };

export const SOAKED = { id: 'soaked', name: 'Soaked', notes: 'Wet through' };
export const SINGED = { id: 'singed', name: 'Singed', notes: 'Smarts.', stacks: true };
export const FEVER = { id: 'heron-fever', name: 'Heron fever', appearsAs: 'Flushed', notes: 'Cannot sleep while the herons call', gmOnly: ['name', 'notes'] };
/** Its name and each level's are the pack's secret. */
export const GRIP = { id: 'marsh-grip', name: 'Marsh grip 7k', appearsAs: 'Held', levels: [{ id: 'first', name: 'First squeeze 7k' }, { id: 'last', name: 'Last breath 7k' }], gmOnly: ['name', 'levels'] };
// Eight digits: a random id often holds four given ones, and the sweep would call that a leak.
export const HIDDEN_SECONDS = 42170463;

export function chapelPack(hazards: Row[], version = '1.0.0', others: Row[] = []): ReadPack {
  const blocks = [{ id: 'arrive', p: 'Reeds grow through the floor.' }, { id: 'flagstone-7q', p: 'One flagstone sits low.' }, { id: 'net-7w', p: 'A cord hangs by the door.' }];
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 4,
      meta: { id: 'reed-chapel', name: 'The Reed Chapel', version, kind: 'adventure' },
      locations: [{ id: 'chapel', name: 'The Reed Chapel', type: 'location', hazards, gm: { text: { blocks } } }, ...others],
      conditions: [SOAKED, SINGED, FEVER, GRIP],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

interface Chapel {
  campaign: CampaignHandle;
  packId: string;
  chapel: PlaceHandle;
  /** The party's visit. */
  visit: VisitHandle;
  /** Player A's two characters, in the party. */
  wren: CharacterHandle;
  teasel: CharacterHandle;
  /** Player B's, in group `two`, at the same place. */
  ash: CharacterHandle;
  two: number;
  /** The GM's, in the party. */
  moss: CharacterHandle;
  heron: CharacterHandle;
}

export async function atTheChapel(ctx: ScenarioContext, pack = chapelPack([PIT, NET, DARTS, DAMP])): Promise<Chapel> {
  const campaign = await ctx.build.campaign({ mode: 'adventure' });
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const teasel = await ctx.build.character(campaign, { owner: 'playerA', name: 'Teasel the bell ringer' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const moss = await ctx.build.character(campaign, { owner: 'gm', name: 'Moss, who carries the lamp', kind: 'hireling' });
  const heron = await ctx.build.character(campaign, { owner: 'gm', name: 'Grey, the tame heron', kind: 'animal' });
  const packId = await ctx.as('gm', importPack, { pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const chapel = await ctx.build.place(campaign, { name: 'The Reed Chapel', pack_id: packId, pack_entry_id: 'chapel' });
  const visit = await ctx.build.visit(chapel);
  const two = (await ctx.as('playerB', chooseGroup, { character: { id: ash.id, campaignId: campaign.id, ownerUserId: ash.ownerId }, group: null })) as number;
  await ctx.build.visit(chapel, { group_number: two });
  return { campaign, packId, chapel, visit, wren, teasel, ash, two, moss, heron };
}

export const at = (c: Chapel, trap: Row = PIT) => ({ campaignId: c.campaign.id, placeId: c.chapel.id, rowId: String(trap.row) });
export type Caught = [CharacterHandle, number, Partial<CaughtPerson>?];
export const springOf = (c: Chapel, people: Caught[] = [], trap: Row = PIT): SpringTrap => ({ ...at(c, trap), people: people.map(([who, damage, more]) => ({ characterId: who.id, damage, ...more })) });
export const spring = (ctx: ScenarioContext, c: Chapel, people: Caught[] = [], trap: Row = PIT) => ctx.as('gm', springTrap, springOf(c, people, trap));
export const refOf = (c: CharacterHandle): CharacterRef => ({ id: c.id, campaignId: c.campaignId, ownerType: c.ownerId ? 'user' : 'gm', ownerUserId: c.ownerId, approval: 'approved', archived: false });
export const showRow = (ctx: ScenarioContext, c: Chapel, trap: Row, group = 1) => ctx.as('gm', showBookRow, { campaignId: c.campaign.id, placeId: c.chapel.id, group, rowId: String(trap.row) });

/** A trap's state as the GM's Scene has it. */
export const stateOf = (ctx: ScenarioContext, c: Chapel, trap: Row = PIT) =>
  ctx.read('gm', async (db) => {
    const scene = await readSceneForGm(db, c.campaign.id);
    if (!scene || scene === 'refused') throw new Error("The GM's Scene can't be read.");
    return trapStateOf(scene.value.place.trapStates, c.chapel.id, String(trap.row));
  });
export const alertsOf = async (ctx: ScenarioContext, who: Who, c: Chapel, asPlayer?: string) => (await ctx.read(who, (db) => loadTrapAlerts(db, c.campaign.id, asPlayer)))!;
/** The same alerts as the one read of the players' Scene brings them (#1697): null for someone it refuses. */
export const sceneAlertsOf = (ctx: ScenarioContext, who: Who, c: Chapel) =>
  ctx.read(who, async (db) => {
    const scene = await readSceneForPlayers(db, c.campaign.id);
    return scene && scene !== 'refused' ? (scene.value.time?.trapAlerts ?? null) : null;
  });
/** An alert without its id. */
export const said = ({ characterId, damage, effects }: TrapAlert) => ({ characterId, damage, effects });
/** A status on an alert, with no time. */
export const plainEffect = (name: string, stacks = 1) => ({ name, stacks, time: null });

/** The log's newest line, as this person's device reads it. */
export async function newest(ctx: ScenarioContext, who: Who, c: Chapel): Promise<{ entry: LogEntry; says: string }> {
  const { events } = await logRead(ctx, who, c.campaign.id);
  const entry = groupEntries(events)[0]!;
  const says = await ctx.read(who, async (db, user) => {
    const names = await loadLogNames(db, c.campaign.id, user.id);
    return describeEntry(entry, { ...names, eventTypes: new Map(events.map((e) => [e.id, e.type])), people: new Map([[ctx.who('gm').userId, 'Priya']]) }, registry);
  });
  return { entry, says };
}
export const undoEvent = (ctx: ScenarioContext, c: Chapel, eventId: string, who: Who = 'gm') => ctx.undo(who, { campaignId: c.campaign.id, eventId });

/** Everything a spring may change, as it is kept. */
export async function kept(ctx: ScenarioContext, c: Chapel) {
  const campaign = { campaign_id: c.campaign.id };
  const by = (a: Row, b: Row) => String(a.id).localeCompare(String(b.id));
  const statuses = (await ctx.stored('character_statuses', campaign)).filter((s) => !s.undone).map(({ id, name, stacks, ended_at }) => ({ id, name, stacks, ended_at }));
  const changes = (await ctx.stored('trap_changes', campaign)).filter((t) => !t.undone).map(({ id, row_id, state }) => ({ id, row_id, state }));
  const lines = (await ctx.stored('trap_spring_lines', campaign)).filter((t) => !t.undone).map(({ id }) => ({ id }));
  return {
    hp: (await ctx.stored('actors', campaign)).map(({ id, hp_current }) => ({ id, hp_current })).sort(by),
    statuses: statuses.sort(by), changes: changes.sort(by), lines: lines.sort(by),
    alerts: (await alertsOf(ctx, 'gm', c)).map((a) => a.id).sort(),
  };
}
export const refusal = (ctx: ScenarioContext, input: SpringTrap) => ctx.read('gm', async (db, user) => {
  const done = await runCommand(registry, db, user, springTrap, input);
  return done.ok ? 'done' : done.message;
});

/** All a person's device can get of a trap: its tables, the alerts, the marks, the notes, the players' Scene and the log. */
export const everything = async (ctx: ScenarioContext, who: Who, c: Chapel) =>
  readText(
    await ctx.read(who, async (db, user) => ({
      changes: (await db.from('trap_changes').select('*').eq('campaign_id', c.campaign.id)).data ?? [],
      lines: (await db.from('trap_spring_lines').select('*').eq('campaign_id', c.campaign.id)).data ?? [],
      table: (await db.from('trap_alerts').select('*').eq('campaign_id', c.campaign.id)).data ?? [],
      alerts: await loadTrapAlerts(db, c.campaign.id),
      asOther: (await db.rpc('trap_alerts_for_me', { campaign: c.campaign.id, as_player: ctx.who(who === 'playerA' ? 'playerB' : 'playerA').userId })).data ?? [],
      marks: (await db.from('player_marks').select('*').eq('campaign_id', c.campaign.id)).data ?? [],
      notes: (await db.from('notes').select('*').eq('campaign_id', c.campaign.id)).data ?? [],
      scene: await readSceneForPlayers(db, c.campaign.id),
      gmScene: user.id === ctx.who('gm').userId ? null : await readSceneForGm(db, c.campaign.id),
    })),
  ) + (await logRead(ctx, who, c.campaign.id)).all;
