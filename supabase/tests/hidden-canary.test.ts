// The hidden-values canary (#1496; retro of the feedback fixes, GM place page and Pack 10b loops, finding 1; hard rule 5).
// Pack 10b's reviews found one more path per round by which a hidden item's truth reached a player, and a judgement rule
// (REVIEW.md, "Secret reads, the whole arm") did not stop it. So this test runs the actions, then reads as each player
// every table and view the `authenticated` role may select (from the grants, never a hand list) and every players' read
// function (every stable or immutable function in `public` the role may run), and fails on any hidden value it finds.
// Tested on what the database sends, never on what a screen draws. CI's local database, or a local slot
// (`npm run db:local`); invented names only (grey rods, the Restless lure).
//
// The canaries: each sequence gets its own entry, so every hidden value holds the sequence's own number (#### below).
//   an item's true name            "Lantern rod Q7N####"     told by "tell" (its true name), hidden again by "hide"
//   its true category              "magic-q7c####"           told with the name (a magic item's tell tells the spark)
//   its copy (what it does)        "Q7D#### hums at dusk."   told with the name (the item then reads as identified)
//   its GM-only notes              "Q7G#### marks the maker." never told
//   a secret condition's true name "Marsh lure Q7S####"      shown by "show", hidden again by "hide"
//   its secret effect              "Q7T#### follows the lights." never shown
//   its condition id               "lure-q7r####"            back on the status only once nothing is hidden: never here
// A value told at the end of its sequence (on any line of it, a removed one by what it held when it went) is the
// players' to read; every other hit fails, naming the sequence, the reader and the table and column or function.
//
// Purposes, each a test below:
//   S1 After every item sequence (tell, hide, give, split, hand back, use a charge, remove, and the Undo of the step
//      before, every valid order up to three long) and every condition sequence (show, hide, remove, Undo, after it is
//      put on), no player read holds a hidden value, past the leaks found on `main` (KNOWN_LEAKS, each with its
//      ticket); a known leak that no longer leaks fails until its line is taken off.
//   S2 Every players' read function is swept: each one's required arguments are filled (READ_ARGS), or the function is
//      named in NOT_SWEPT with its reason. A new read fails here until it has a row.
//   S3 The sweep sweeps: each action ran at least once, and a value told at the end is found by the sweep (else a sweep
//      that reads nothing would pass S1).
//
// How it runs: each sequence works on its own item or status, so the sequences run side by side and one sweep at the
// end reads each sequence's final state (the same as a sweep after each one: no sequence touches another's rows, and
// each shorter order is a sequence of its own). A step the database refuses (an Undo once a line changed since, say)
// ends its sequence there; its prefix is checked as its own sequence.
//
// Adding a secret or an action: add one row to ITEM_ACTIONS or STATUS_ACTIONS (its step and its check), or one
// canary to CANARIES (docs/testing.md, "The hidden-values canary"; REVIEW.md, "Secret reads").
//
// The whole set runs in the database check: about 40 s on CI's machines (20 Dec 2026: 30 s of steps, 8 s of sweep), under
// the ticket's 60 s, so no shorter set by day. Past 60 s, keep a short set here and the full one for the night run.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { toCharacterRef, type CharacterRef } from '../../src/modules/characters/commands.ts';
import { useCharge } from '../../src/modules/inventory/charges.ts';
import { addItem, moveItem, removeItem, tellItem, untellItem, type CarrierRef, type InventoryLine } from '../../src/modules/inventory/inventory.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { addStatus, hideStatusPart, removeStatus, showStatusPart, toCharacterStatus, type Condition } from '../../src/modules/expedition/statusPlay.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';


let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const users = new Map<string, CurrentUser>();
async function userOf(person: Person): Promise<CurrentUser> {
  if (!users.has(person.id)) users.set(person.id, (await loadCurrentUser(asDb(person))) as CurrentUser);
  return users.get(person.id)!;
}
/**
 * Runs a command as a device does, with its own request id. The sequences run side by side on one campaign, so the
 * database can pick one of two writes as a deadlock's loser; that write is tried again with the same request id, as a
 * device's retry is (the database applies a request once), up to four times.
 */
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I, requestId: string) {
  for (let attempt = 1; ; attempt += 1) {
    const done = await runCommand(registry, asDb(person), await userOf(person), command, input, { requestId });
    if (done.ok || !/deadlock detected/i.test(done.message) || attempt >= 4) return done;
    await new Promise((resolve) => setTimeout(resolve, 100 * attempt + Math.floor(Math.random() * 100)));
  }
}

// ---- The canaries ----------------------------------------------------------------------------------------------------

const num = (i: number) => String(i).padStart(4, '0');
/** Each canary: its kind, the words that hold it, and whether a tell or show at the end makes it the players'. */
const CANARIES = {
  N: { what: "an item's true name", told: 'item' },
  C: { what: "an item's true category", told: 'item' },
  // Its true name told, the item reads as identified, and its copy comes with it (B15: a truth is a name and its words).
  D: { what: "an item's copy (what it does)", told: 'item' },
  G: { what: "an item's GM-only notes", told: 'never' },
  S: { what: "a secret condition's true name", told: 'status' },
  T: { what: "a secret condition's secret effect", told: 'never' },
  R: { what: "a secret condition's id", told: 'never' },
} as const;
type Kind = keyof typeof CANARIES;
const FIND = /Q7([NDGST])(\d{4})|magic-q7c(\d{4})|lure-q7r(\d{4})/g;
/**
 * A rules set's own list of item categories names each category by its id ("id":"magic-q7c0001"): players read the
 * rules sets (07, rulesSets), and that list says no line is magic. Taken out before the sweep looks for categories.
 */
const CATEGORY_LIST_ID = /"id":"magic-q7c\d{4}"/g;

const itemWords = (i: number) => ({
  name: `Lantern rod Q7N${num(i)}`,
  category: `magic-q7c${num(i)}`,
  description: `Q7D${num(i)} hums at dusk.`,
  notes: `Q7G${num(i)} marks the maker.`,
});
const statusWords = (i: number) => ({ id: `lure-q7r${num(i)}`, name: `Marsh lure Q7S${num(i)}`, notes: `Q7T${num(i)} follows the lights.` });

// ---- The sequences ---------------------------------------------------------------------------------------------------

const ITEM_ACTIONS = ['tell', 'hide', 'give', 'split', 'back', 'charge', 'remove', 'undo'] as const;
type ItemAction = (typeof ITEM_ACTIONS)[number];
const STATUS_ACTIONS = ['show', 'hide', 'remove', 'undo'] as const;
type StatusAction = (typeof STATUS_ACTIONS)[number];

/** The item's shape as the steps leave it, to keep only orders that can run (a hand-back needs a part out, say). */
interface Shape {
  alive: boolean;
  at: 'W' | 'A';
  part: 'none' | 'W' | 'A' | 'back';
}
const other = (at: 'W' | 'A') => (at === 'W' ? 'A' : 'W');
function stepShape(shape: Shape, action: Exclude<ItemAction, 'undo'>): Shape | null {
  if (!shape.alive) return null;
  if (action === 'give') return { ...shape, at: other(shape.at) };
  if (action === 'split') return shape.part === 'none' ? { ...shape, part: other(shape.at) } : null;
  if (action === 'back') return shape.part === 'W' || shape.part === 'A' ? (shape.part !== shape.at ? { ...shape, part: 'back' } : null) : null;
  if (action === 'remove') return { ...shape, alive: false };
  return shape;
}
/** Every order of the item's actions up to `most` long that can run; an Undo takes back the step before it. */
function itemOrders(most: number): ItemAction[][] {
  const out: ItemAction[][] = [[]];
  const grow = (order: ItemAction[], shapes: Shape[]) => {
    if (order.length === most) return;
    for (const action of ITEM_ACTIONS) {
      let next: Shape | null;
      let nextShapes: Shape[];
      if (action === 'undo') {
        if (order.length === 0 || order[order.length - 1] === 'undo') continue;
        nextShapes = shapes.slice(0, -1);
        next = nextShapes[nextShapes.length - 1]!;
      } else {
        next = stepShape(shapes[shapes.length - 1]!, action);
        if (!next) continue;
        nextShapes = [...shapes, next];
      }
      const grown = [...order, action];
      out.push(grown);
      grow(grown, action === 'undo' ? [...nextShapes, next] : nextShapes);
    }
  };
  grow([], [{ alive: true, at: 'W', part: 'none' }]);
  return out;
}
function statusOrders(most: number): StatusAction[][] {
  const out: StatusAction[][] = [[]];
  const grow = (order: StatusAction[], alive: boolean[]) => {
    if (order.length === most) return;
    for (const action of STATUS_ACTIONS) {
      const now = alive[alive.length - 1]!;
      if (action === 'undo') {
        if (order.length === 0 || order[order.length - 1] === 'undo') continue;
        const back = alive.slice(0, -1);
        out.push([...order, action]);
        grow([...order, action], [...back, back[back.length - 1]!]);
        continue;
      }
      if (!now) continue;
      out.push([...order, action]);
      grow([...order, action], [...alive, action !== 'remove']);
    }
  };
  grow([], [true]);
  return out;
}
const ITEM_ORDERS = itemOrders(3);
const STATUS_ORDERS = statusOrders(3);

// ---- The world -------------------------------------------------------------------------------------------------------

let packId = '';
let statusPackId = '';
const itemEntries = new Map<number, string>();
let wrenRef: CharacterRef;

const carrier = (at: 'W' | 'A'): CarrierRef =>
  at === 'W'
    ? { campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false }
    : { campaignId: world.campaignId, actorId: world.ashId, locationId: null, ownerUserId: world.playerB.id, archived: false };
const holder = (at: 'W' | 'A') => (at === 'W' ? world.playerA : world.playerB);
const atOf = (actorId: string | null) => (actorId === world.ashId ? 'A' : 'W');

function itemPack(count: number) {
  const indexes = Array.from({ length: count }, (_, i) => i);
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Canary Fen Rules' },
      rulesSets: [
        {
          id: 'canary-rules',
          name: 'Canary rules',
          itemCategories: indexes.map((i) => ({ id: itemWords(i).category, name: 'Grey rods', singular: 'Grey rod', unidentified: true })),
        },
      ],
      items: indexes.map((i) => ({
        id: `rod-${num(i)}`,
        name: itemWords(i).name,
        category: itemWords(i).category,
        stack: 20,
        appearsAs: 'Grey rod',
        noticed: 'Cold and smooth.',
        description: itemWords(i).description,
        notes: itemWords(i).notes,
        gmOnly: ['notes'],
      })),
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}
function statusPack(count: number) {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Canary Fen Afflictions' },
      conditions: Array.from({ length: count }, (_, i) => ({ ...statusWords(i), appearsAs: 'Restless', gmOnly: ['name', 'notes'] })),
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

// ---- Running a sequence ----------------------------------------------------------------------------------------------

/** What a sequence left: its name, whether its value was told at the end, and each step's refusal (if any). */
interface Outcome {
  index: number;
  kind: 'item' | 'status';
  order: string;
  told: boolean;
  stoppedAt: string | null;
}
const ran = new Map<string, number>();
const count = (action: string) => ran.set(action, (ran.get(action) ?? 0) + 1);

type LineState = { id: string; actor_id: string | null; qty: number; identified: boolean | null; revealed_fields: string[] | null };
/** The sequence's lines as the GM's table holds them: those from its entry, and every line a step answered with. */
async function linesOf(entryId: string, known: ReadonlySet<string>): Promise<LineState[]> {
  const ids = [...known].join(',');
  return must(await world.admin.from('inventory_lines').select('id, actor_id, qty, identified, revealed_fields').or(`library_entry_id.eq.${entryId},id.in.(${ids})`)) as LineState[];
}
/** A line whose true name players read: identified, or its true name told. */
const isTold = (line: LineState) => line.identified === true || (line.revealed_fields ?? []).includes('name');
/** Lines identified with their true name not among the told facts: a later hide finds nothing to take back. */
const oddLines: string[] = [];
/** The newest log line of a request on one row, as the GM's table holds it: what the log's Undo is tapped on. */
async function eventOf(requestId: string, targetId: string, table?: string) {
  let query = world.admin.from('events').select('id, actor_user_id, target_table').eq('request_id', requestId).eq('target_id', targetId);
  if (table) query = query.eq('target_table', table);
  const rows = must(await query.order('seq', { ascending: false }).limit(1)) as { id: string; actor_user_id: string }[];
  return rows[0] ?? null;
}
const personOf = (userId: string) => [world.gm, world.playerA, world.playerB].find((p) => p.id === userId) ?? world.gm;

async function runItem(index: number, order: ItemAction[]): Promise<Outcome> {
  const entryId = itemEntries.get(index)!;
  const outcome: Outcome = { index, kind: 'item', order: order.join(' > ') || '(added only)', told: false, stoppedAt: null };
  const added = await as(world.gm, addItem, { carrier: carrier('W'), item: { libraryEntryId: entryId, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty: 6, howGot: 'found' }, crypto.randomUUID());
  if (!added.ok) throw new Error(`adding sequence ${index}'s item: ${added.message}`);
  let stackId = (added.value as InventoryLine).id;
  let partId: string | null = null;
  const known = new Set([stackId]);
  /** Each line's told state as last read: a removed line keeps what it held when it went. */
  const told = new Map<string, boolean>();
  const read = async () => {
    for (const line of await linesOf(entryId, known)) {
      told.set(line.id, isTold(line));
      if (line.identified === true && !(line.revealed_fields ?? []).includes('name')) oddLines.push(outcome.order);
    }
  };
  await read();
  let last: { requestId: string; target: string } | null = null;
  for (const action of order) {
    const lines = new Map((await linesOf(entryId, known)).map((l) => [l.id, l]));
    // A whole stack given onto its own part joins it (a same-name stack takes it): the part is the stack from then on.
    if (!lines.has(stackId) && partId && lines.has(partId)) {
      stackId = partId;
      partId = null;
    }
    const stack = lines.get(stackId);
    const requestId = crypto.randomUUID();
    let done: { ok: boolean; message?: string };
    let target = stackId;
    if (action === 'undo') {
      const event = last ? await eventOf(last.requestId, last.target) : null;
      if (!event) {
        outcome.stoppedAt = 'undo: no log line to undo';
        break;
      }
      const author = personOf(event.actor_user_id);
      done = await as(author, undoChange, { campaignId: world.campaignId, eventId: event.id, authorUserId: author.id }, requestId);
    } else if (!stack) {
      outcome.stoppedAt = `${action}: the stack is gone`;
      break;
    } else {
      const at = atOf(stack.actor_id);
      const line = { id: stackId, carrier: carrier(at) };
      if (action === 'tell') done = await as(world.gm, tellItem, { line, fact: 'name' }, requestId);
      else if (action === 'hide') done = await as(world.gm, untellItem, { line, fact: ['name', 'magic'] }, requestId);
      else if (action === 'give') done = await as(holder(at), moveItem, { line, to: carrier(other(at)), qty: stack.qty, of: stack.qty }, requestId);
      else if (action === 'split') {
        const made = await as(holder(at), moveItem, { line, to: carrier(other(at)), qty: 2, of: stack.qty }, requestId);
        if (made.ok) {
          partId = (made.value as InventoryLine).id;
          known.add(partId);
          if (partId === stackId) oddLines.push(`${outcome.order}: the split answered the stack, not its part`);
        }
        done = made;
      } else if (action === 'back') {
        const part = partId ? lines.get(partId) : undefined;
        if (!part) {
          outcome.stoppedAt = 'back: no part out';
          break;
        }
        target = part.id;
        const from = atOf(part.actor_id);
        done = await as(holder(from), moveItem, { line: { id: part.id, carrier: carrier(from) }, to: carrier(at), qty: part.qty, of: part.qty }, requestId);
      } else if (action === 'charge') done = await as(holder(at), useCharge, { line, hidden: true }, requestId);
      else done = await as(holder(at), removeItem, { line, qty: stack.qty, of: stack.qty }, requestId);
    }
    if (!done.ok) {
      outcome.stoppedAt = `${action}: ${done.message ?? 'refused'}`;
      break;
    }
    count(`item ${action}`);
    last = { requestId, target };
    await read();
  }
  outcome.told = [...told.values()].some(Boolean);
  return outcome;
}

async function runStatus(index: number, order: StatusAction[]): Promise<Outcome> {
  const words = statusWords(index);
  const outcome: Outcome = { index, kind: 'status', order: `put on > ${order.join(' > ')}`.replace(/ > $/, ''), told: false, stoppedAt: null };
  const condition: Condition = { id: words.id, name: words.name, icon: null, stacks: false, levels: null, defaultRounds: null, note: words.notes };
  const put = await as(world.gm, addStatus, { target: { campaignId: world.campaignId, characters: [wrenRef], secret: false }, status: { name: words.name, condition, timer: null, secret: false } }, crypto.randomUUID());
  if (!put.ok) throw new Error(`putting on sequence ${index}'s status: ${put.message}`);
  const statusId = (put.value as { id: string }[])[0]!.id;
  const shown = async () => {
    const rows = must(await world.admin.from('status_hidden_parts').select('shown').eq('id', statusId)) as { shown: string[] | null }[];
    return rows[0] ? (rows[0].shown ?? []).includes('name') : null;
  };
  let told = (await shown()) ?? false;
  let last: { requestId: string; table: string } | null = null;
  for (const action of order) {
    const requestId = crypto.randomUUID();
    const rows = must(await world.admin.from('character_statuses').select('*').eq('id', statusId)) as Parameters<typeof toCharacterStatus>[0][];
    let done: { ok: boolean; message?: string };
    let table = 'status_hidden_parts';
    if (action === 'undo') {
      const event = last ? await eventOf(last.requestId, statusId, last.table) : null;
      if (!event) {
        outcome.stoppedAt = 'undo: no log line to undo';
        break;
      }
      done = await as(world.gm, undoChange, { campaignId: world.campaignId, eventId: event.id, authorUserId: world.gm.id }, requestId);
    } else if (!rows[0]) {
      outcome.stoppedAt = `${action}: the status is gone`;
      break;
    } else {
      const status = toCharacterStatus(rows[0]);
      if (action === 'show') done = await as(world.gm, showStatusPart, { character: wrenRef, status, part: 'name' }, requestId);
      else if (action === 'hide') done = await as(world.gm, hideStatusPart, { character: wrenRef, status, part: 'name' }, requestId);
      else {
        table = 'character_statuses';
        done = await as(world.gm, removeStatus, { character: wrenRef, status }, requestId);
      }
    }
    if (!done.ok) {
      outcome.stoppedAt = `${action}: ${done.message ?? 'refused'}`;
      break;
    }
    count(`status ${action}`);
    last = { requestId, table };
    const now = await shown();
    if (now !== null) told = now;
  }
  outcome.told = told;
  return outcome;
}

/** Runs the jobs `width` at a time. */
async function inTurn<T>(jobs: (() => Promise<T>)[], width: number): Promise<T[]> {
  const out: T[] = new Array(jobs.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: width }, async () => {
      while (next < jobs.length) {
        const i = next++;
        out[i] = await jobs[i]!();
      }
    }),
  );
  return out;
}

// ---- The sweep -------------------------------------------------------------------------------------------------------

const query = <Row>(sql: string): Row[] => JSON.parse(runSql(sqlTarget(), sql)) as Row[];

/**
 * How each players' read function's required arguments are filled, by the argument's name: the campaign, or the
 * reader's own character. A read with a required argument named nowhere here fails S2 until it has a row.
 */
const READ_ARGS: Record<string, (reader: Person) => unknown> = {
  campaign: () => world.campaignId,
  campaign_id: () => world.campaignId,
  p_campaign: () => world.campaignId,
  for_campaign: () => world.campaignId,
  in_campaign: () => world.campaignId,
  character: (reader) => (reader === world.playerB ? world.ashId : world.wrenId),
  actor: (reader) => (reader === world.playerB ? world.ashId : world.wrenId),
  actor_id: (reader) => (reader === world.playerB ? world.ashId : world.wrenId),
  character_id: (reader) => (reader === world.playerB ? world.ashId : world.wrenId),
  // A players' read asked as the reader themself: what that player reads (c15f).
  as_player: (reader) => reader.id,
};
/** Reads not swept, each with its reason. Every name here is a stable function `authenticated` may run. */
/**
 * Leaks this test found on `main` when it was written, listed and not fixed here (#1496, point 6), each with its ticket.
 * Keyed "item: <order>" or "status: <order>" as the failure names the sequence. The list only shrinks: S1 fails once one
 * no longer leaks, so the fix takes its line off.
 */
const KNOWN_LEAKS: Record<string, string> = {
  // Told, removed, then the removal undone: the line comes back with its true name off its face (not identified, the
  // name not among its told facts), while the log's lines of the removal and of the Undo still hold the true name, the
  // true category and the copy for both players. Found 20 Dec 2026, CI run 3 of PR 1501.
  'item: tell > remove > undo': 'ticket to file: an Undo of a removal brings a told item back hidden, its log still told',
};

const NOT_SWEPT: Record<string, string> = {
  level_for_players: 'reads one dungeon level grid by its id; this world has none, and no item or status is on one',
  town_parts_shown: "reads one town visit's shown parts by the visit's id; this world has no town",
  shop_stock_in: "reads a shop's stock by its service or day; this world has no shop, and stock holds no line or status",
  weather_die: "reads a weather table's die by the table's id; holds no item or status",
  peek_invite: "reads an invitation by its code, before joining; holds no campaign's items or statuses",
};

interface ReadFunction {
  name: string;
  args: { name: string | null; type: string }[];
  required: number;
}
interface Readable {
  table: string;
  columns: string[];
}
interface Hit {
  reader: string;
  where: string;
  kind: Kind;
  index: number;
  snippet: string;
}

function hitsIn(value: unknown, reader: string, where: string, into: Hit[]) {
  if (value === null || value === undefined) return;
  const text = (typeof value === 'string' ? value : JSON.stringify(value)).replace(CATEGORY_LIST_ID, '"id":"(a category list)"');
  for (const match of text.matchAll(FIND)) {
    const kind = (match[1] ?? (match[3] !== undefined ? 'C' : 'R')) as Kind;
    const index = Number(match[2] ?? match[3] ?? match[4]);
    const at = match.index ?? 0;
    into.push({ reader, where, kind, index, snippet: text.slice(Math.max(0, at - 40), at + 40) });
  }
}

const PAGE = 1000;
async function sweepTable(person: Person, reader: string, readable: Readable, into: Hit[]): Promise<string | null> {
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await person.db.from(readable.table).select(readable.columns.map((c) => `"${c}"`).join(',')).range(from, from + PAGE - 1);
    if (error) return `${readable.table}: ${error.message}`;
    const rows = (data ?? []) as unknown as Record<string, unknown>[];
    for (const row of rows) for (const column of readable.columns) hitsIn(row[column], reader, `table ${readable.table}, column ${column}`, into);
    if (rows.length < PAGE) return null;
  }
}
async function sweepFunction(person: Person, reader: string, read: ReadFunction, into: Hit[]) {
  const args: Record<string, unknown> = {};
  for (const arg of read.args.slice(0, read.required)) args[arg.name!] = READ_ARGS[arg.name!]!(person);
  const { data } = await person.db.rpc(read.name, args);
  hitsIn(data, reader, `function ${read.name}`, into);
}

let outcomes: Outcome[] = [];
let readables: Readable[] = [];
let reads: ReadFunction[] = [];
const hits: Hit[] = [];
const unreadable: string[] = [];
const seconds = { actions: 0, sweep: 0 };

async function imported(pack: Parameters<typeof importPack.run>[2]['pack']): Promise<string> {
  const done = await as(world.gm, importPack, { pack }, crypto.randomUUID());
  if (!done.ok) throw new Error(done.message);
  return done.value as string;
}

beforeAll(async () => {
  world = await buildWorld();
  const items = ITEM_ORDERS.length;
  const statuses = STATUS_ORDERS.length;
  packId = await imported(itemPack(items));
  statusPackId = await imported(statusPack(statuses));
  for (const pack of [packId, statusPackId]) {
    const attached = await as(world.gm, attachPack, { campaignId: world.campaignId, packId: pack }, crypto.randomUUID());
    if (!attached.ok) throw new Error(attached.message);
  }
  const started = await as(world.gm, startExpedition, { campaignId: world.campaignId, mode: 'dungeon' }, crypto.randomUUID());
  if (!started.ok) throw new Error(started.message);
  for (const row of must(await world.admin.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId)) as { id: string; pack_entry_id: string }[]) {
    itemEntries.set(Number(row.pack_entry_id.replace('rod-', '')), row.id);
  }
  wrenRef = toCharacterRef(must(await world.admin.from('actors').select('id, campaign_id, owner_type, owner_user_id, approval, status').eq('id', world.wrenId).single()));

  const begun = Date.now();
  outcomes = await inTurn(
    [...ITEM_ORDERS.map((order, i) => () => runItem(i, order)), ...STATUS_ORDERS.map((order, i) => () => runStatus(i, order))],
    4,
  );
  seconds.actions = (Date.now() - begun) / 1000;

  // Every table and view `authenticated` may select in `public`, with the columns it may select (a column grant
  // narrows it), and every stable or immutable function in `public` it may run that no extension owns.
  const columns = query<{ table_name: string; column_name: string }>(
    `select table_name, column_name from information_schema.column_privileges
     where table_schema = 'public' and privilege_type = 'SELECT' and grantee in ('authenticated', 'PUBLIC')
     group by table_name, column_name order by table_name, column_name`,
  );
  const byTable = new Map<string, string[]>();
  for (const c of columns) byTable.set(c.table_name, [...(byTable.get(c.table_name) ?? []), c.column_name]);
  readables = [...byTable].map(([table, cols]) => ({ table, columns: cols }));
  reads = query<{ name: string; args: { name: string | null; type: string }[] | string; nargs: number; ndefaults: number }>(
    `select p.proname as name, p.pronargs as nargs, p.pronargdefaults as ndefaults,
       (select coalesce(json_agg(json_build_object('name', a.name, 'type', format_type(a.type, null)) order by a.i), '[]'::json)
          from unnest(coalesce(p.proallargtypes, p.proargtypes::oid[]), coalesce(p.proargnames, array[]::text[]),
                      coalesce(p.proargmodes, array_fill('i'::"char", array[p.pronargs]))) with ordinality a(type, name, mode, i)
          where a.mode in ('i', 'b', 'v')) as args
     from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.provolatile in ('s', 'i')
       and has_function_privilege('authenticated', p.oid, 'EXECUTE')
       and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
     order by p.proname`,
  ).map((r) => {
    const args = (typeof r.args === 'string' ? JSON.parse(r.args) : r.args) as { name: string | null; type: string }[];
    return { name: r.name, args, required: Number(r.nargs) - Number(r.ndefaults) };
  });

  const swept = Date.now();
  for (const [person, reader] of [
    [world.playerA, "player A (Wren's)"],
    [world.playerB, "player B (Ash's)"],
  ] as const) {
    await inTurn(
      readables.map((readable) => async () => {
        const failed = await sweepTable(person, reader, readable, hits);
        if (failed) unreadable.push(`${reader}: ${failed}`);
      }),
      8,
    );
    await inTurn(
      reads.filter((read) => !(read.name in NOT_SWEPT) && read.args.slice(0, read.required).every((a) => a.name !== null && a.name in READ_ARGS)).map((read) => () => sweepFunction(person, reader, read, hits)),
      8,
    );
  }
  seconds.sweep = (Date.now() - swept) / 1000;
  console.log(
    `hidden canary: ${ITEM_ORDERS.length} item and ${STATUS_ORDERS.length} status sequences in ${seconds.actions.toFixed(1)} s; ` +
      `swept ${readables.length} tables and views and ${reads.length} read functions for 2 players in ${seconds.sweep.toFixed(1)} s. ` +
      `Steps run: ${[...ran].map(([a, n]) => `${a} ${n}`).join(', ')}. ` +
      `Stopped early: ${outcomes.filter((o) => o.stoppedAt).map((o) => `[${o.kind} ${o.order}: ${o.stoppedAt}]`).join(' ') || 'none'}. ` +
      `Tables a player could not read: ${unreadable.length}. ` +
      `Lines identified with the true name not among their told facts: ${[...new Set(oddLines)].map((o) => `[${o}]`).join(' ') || 'none'}.`,
  );
}, 1_800_000);

afterAll(async () => {
  if (!world) return;
  await world.admin.from('campaign_packs').delete().eq('campaign_id', world.campaignId);
  for (const pack of [packId, statusPackId]) if (pack) await world.admin.from('packs').delete().eq('id', pack);
  await tearDownWorld(world);
}, 300_000);

describe('the hidden-values canary (#1496)', () => {
  it('S1: no player read holds a value hidden at the end of its sequence, past the known leaks on main', () => {
    const byKey = new Map(outcomes.map((o) => [`${o.kind}:${o.index}`, o]));
    const seen = new Set<string>();
    const leaks = hits.flatMap((hit) => {
      const owner = 'STR'.includes(hit.kind) ? 'status' : 'item';
      const outcome = byKey.get(`${owner}:${hit.index}`);
      if (outcome && CANARIES[hit.kind].told !== 'never' && outcome.told) return [];
      const known = outcome ? `${outcome.kind}: ${outcome.order}` : '';
      if (known in KNOWN_LEAKS) {
        seen.add(known);
        return [];
      }
      return [`${CANARIES[hit.kind].what}, sequence "${outcome?.order ?? `#${hit.index}`}"${outcome?.stoppedAt ? ` (stopped at ${outcome.stoppedAt})` : ''}: ${hit.reader} reads it in ${hit.where}: …${hit.snippet}…`];
    });
    expect([...new Set(leaks)]).toEqual([]);
    // The list only shrinks: a known leak that no longer leaks is taken off it.
    expect(Object.keys(KNOWN_LEAKS).filter((key) => !seen.has(key))).toEqual([]);
  });

  it('S2: every players\' read function is swept or named in NOT_SWEPT with its reason', () => {
    const missing = reads
      .filter((read) => !(read.name in NOT_SWEPT))
      .flatMap((read) => read.args.slice(0, read.required).filter((a) => a.name === null || !(a.name in READ_ARGS)).map((a) => `${read.name}(${a.name ?? '(no name)'} ${a.type})`));
    expect(missing).toEqual([]);
    const stale = Object.keys(NOT_SWEPT).filter((name) => !reads.some((read) => read.name === name));
    expect(stale).toEqual([]);
  });

  it('S3: the sweep sweeps: each step ran, and a value told at the end is found', () => {
    for (const action of ITEM_ACTIONS) expect(ran.get(`item ${action}`) ?? 0, `item ${action}`).toBeGreaterThan(0);
    for (const action of STATUS_ACTIONS) expect(ran.get(`status ${action}`) ?? 0, `status ${action}`).toBeGreaterThan(0);
    expect(readables.length).toBeGreaterThan(20);
    const toldItem = outcomes.find((o) => o.kind === 'item' && o.order === 'tell' && !o.stoppedAt);
    expect(toldItem?.told).toBe(true);
    expect(hits.some((h) => h.kind === 'N' && h.index === toldItem!.index)).toBe(true);
    const shownStatus = outcomes.find((o) => o.kind === 'status' && o.order === 'put on > show' && !o.stoppedAt);
    expect(shownStatus?.told).toBe(true);
    expect(hits.some((h) => h.kind === 'S' && h.index === shownStatus!.index)).toBe(true);
  });
});
