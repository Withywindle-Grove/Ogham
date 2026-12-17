// The row each command answers (FX3-15, #866): the stand-in world and the case shape of the one generic test
// (answeredRows.test.ts). A command that declares the row it wrote (`Command.wrote`) has a case here, in the file of
// its module group (answeredRows/<group>.ts); the test checks the row holds the event the command wrote, and that a
// toast's Undo on that row takes this change back. Every name is invented (hard rule 2).
import { expect } from 'vitest';
import { runCommand, type Command, type CommandRegistry, type CurrentUser } from '../core/commands.ts';
import { undoChange, undoLatest } from '../core/undo.ts';
import type { CarrierRef, LineRef } from '../modules/inventory/inventory.ts';
import { createFakeDb, type FakeWorld } from './fakeDb.ts';

/** The stand-in campaign every case starts from: a GM, a player with an approved character, and the Party stash. */
export interface RowWorld {
  fake: FakeWorld;
  campaignId: string;
  gm: CurrentUser;
  player: CurrentUser;
  /** The player's character, Wren, and Wren and the stash as carriers. */
  wrenId: string;
  wren: CarrierRef;
  stash: CarrierRef;
  /** Puts a line on a carrier (a few things of a gear item, unless `fields` say otherwise) and gives it as a LineRef. */
  line(on: CarrierRef, fields?: Record<string, unknown>): LineRef;
}

export function rowWorld(): RowWorld {
  const fake = createFakeDb();
  const gmId = fake.addPerson('priya@weirs.example', 'Priya');
  const samId = fake.addPerson('sam@weirs.example', 'Sam');
  const campaignId = fake.addCampaign('The Eel Weirs', gmId);
  const wrenId = fake.addCharacter(campaignId, 'Wren', { ownerId: samId });
  fake.addMember(campaignId, samId, 'player', wrenId);
  const stashId = `location-stash-${campaignId}`;
  const wren: CarrierRef = { campaignId, actorId: wrenId, locationId: null, ownerUserId: samId, archived: false };
  const stash: CarrierRef = { campaignId, actorId: null, locationId: stashId, ownerUserId: null, archived: false };
  let made = 0;
  const line = (on: CarrierRef, fields: Record<string, unknown> = {}): LineRef => {
    const id = `line-${++made}`;
    fake.tables.inventory_lines.push({
      id, campaign_id: campaignId, actor_id: on.actorId, location_id: on.locationId, container_line_id: null, name: `Coil of rope ${made}`,
      category: 'gear', weight_coin: 1, slots: 1, stack: 1, qty: 3, approval: 'approved', item_data: {}, library_entry_id: null, source_entry_id: null,
      source_pack_id: null, equipped: false, pinned: false, charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, how_got: 'found',
      version: 1, ...fields,
    });
    return { id, carrier: on, version: 1 };
  };
  return {
    fake, campaignId, wrenId, wren, stash, line,
    gm: { id: gmId, roles: { [campaignId]: 'gm' } },
    player: { id: samId, roles: { [campaignId]: 'player' } },
  };
}

/** One case: who runs the command, and the input it runs with, the world made ready for it. */
export interface RowCase {
  /** A plain sentence: what the change is. */
  what: string;
  // The registry stores commands of any input; each case's `input` is the one its command takes.
  command: Command<never, unknown, unknown>;
  who: 'gm' | 'player';
  input(w: RowWorld): unknown;
  /** The table its row must be on, where the case says (the recharge of hidden charges). */
  table?: string;
  /** A change the rules never undo (a line made): its row is checked, its Undo not. */
  noUndo?: boolean;
}

/** A case typed by its command, so its input is checked against the command's own. */
export const rowCase = <Input, Target, Output>(
  what: string,
  command: Command<Input, Target, Output>,
  who: 'gm' | 'player',
  input: (w: RowWorld) => Input,
  options: { table?: string; noUndo?: boolean } = {},
): RowCase => ({ what, command: command as unknown as Command<never, unknown, unknown>, who, input, ...options });

const isTimeOfDay = (value: unknown) => typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value);

/**
 * The two doors of an Undo (FX3-15; FX3 review, nit 11: one copy for every group's test): runs the case's command as its
 * person, undoes it by the toast's door (on the row it answered) or the log's (on its own line), and gives these tables'
 * rows after, with the real time of day each was written left out (the two runs differ by milliseconds).
 */
export async function stateAfterUndo(registry: CommandRegistry, c: RowCase, door: 'toast' | 'log', tables: readonly string[]): Promise<Record<string, unknown>> {
  const w = rowWorld();
  const user = c.who === 'gm' ? w.gm : w.player;
  w.fake.signInAs(user.id);
  const requestId = 'request-of-the-case';
  const result = await runCommand(registry, w.fake.db, user, c.command, c.input(w) as never, { requestId });
  if (!result.ok) throw new Error(result.message);
  if (door === 'toast') {
    expect(await undoLatest(registry, w.fake.db, user, w.campaignId, c.command.name, result.target ?? null)).toMatchObject({ kind: 'undone', result: { ok: true } });
  } else {
    // The log's Undo names the change's own line.
    const line = w.fake.tables.events.find((e) => e.request_id === requestId && e.type === c.command.name)!;
    expect(await runCommand(registry, w.fake.db, user, undoChange, { campaignId: w.campaignId, eventId: String(line.id), authorUserId: user.id })).toMatchObject({ ok: true });
  }
  const rows = w.fake.tables as Record<string, Record<string, unknown>[] | undefined>;
  return Object.fromEntries(tables.map((t) => [t, (rows[t] ?? []).map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => !isTimeOfDay(v))))]));
}
