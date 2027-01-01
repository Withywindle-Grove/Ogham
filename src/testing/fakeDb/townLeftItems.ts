// The stand-in's copy of an item left at a service of a town (#2265; …_town_2265_left_items.sql): the four commands, their
// Undo and the three reads. Held to the database by townLeft.scenario.ts, townLeftHidden.scenario.ts and
// townLeftUndo.scenario.ts (src/testing/scenarios/). The database keeps a line at a service in its table, and
// private.guard_left_line lets nobody touch it; here such a line is out of the table (`away`), so every command finds it
// gone too. The copies, checked by the function-lineage check:
// mirrors: public.leave_at_town_service from 20270102002020_town_2680_service_asks.sql
// mirrors: private.leave_for_service from 20270102002020_town_2680_service_asks.sql
// mirrors: public.set_left_item from 20270102001850_town_2265_left_items.sql
// mirrors: public.refuse_left_item from 20270102001850_town_2265_left_items.sql
// mirrors: public.collect_left_item from 20270102001850_town_2265_left_items.sql
// mirrors: private.at_left_item from 20270102001850_town_2265_left_items.sql
// mirrors: private.left_ready_at from 20270102001850_town_2265_left_items.sql
// mirrors: public.left_items_for_players from 20270102002110_town_last_repairs.sql
// mirrors: public.left_items_for_gm from 20270102001850_town_2265_left_items.sql
// mirrors: public.left_item_answers from 20270102001850_town_2265_left_items.sql
// mirrors: private.undo_left_item from 20270102002020_town_2680_service_asks.sql
import { isObject } from './inventory.ts';
import type { townInn } from './townInn.ts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Coins = Record<string, number>;
type Result = { data: unknown; error: { message: string; code?: string; details?: string } | null };

const no = (message: string, code = 'P0001'): Result => ({ data: null, error: { message, code } });
const denied = no("You don't have permission to do that.", '42501');
const CHANGED = no("That's changed since. Undo the later change first.");
const OVER = no("That item isn't at a service any more.");
const COMMANDS = ['service.leaveItem', 'service.setReady', 'service.notAvailable', 'service.collect'];
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export interface LeftParts<Tag> {
  newId(kind: string): string;
  me(): string | null;
  isGm(campaign: unknown): boolean;
  isMember(campaign: unknown): boolean;
  readerOf(campaign: unknown, who: unknown, asPlayer: unknown): string | undefined;
  whereOf(campaign: unknown, actor: unknown): { town: Row; spot: string | null } | null;
  namesTo(town: Row, reader: unknown): Row[];
  keyNow(town: Row, key: string): string;
  inns: Pick<ReturnType<typeof townInn<Tag>>, 'guestOf' | 'payFor'>;
  /** private.service_row_for and private.town_service_rows (./townServices.ts). */
  serviceFor(campaign: unknown, guest: Row, key: string, ref: unknown, sells: boolean): { row: Row } | { refusal: Result };
  servicesAt(town: Row, key: string): { rows: Row[] } | null;
  clock(campaign: unknown): number;
  day(campaign: unknown): number;
  plainText(words: string): string;
  /** What the item of a line is, for the GM. */
  trueName(line: Row): string | null;
  untagged(tag: Tag, command: string): Result | null;
  purseOf(campaign: unknown, actor: unknown): Row | undefined;
  changedCoins(purse: Row, coins: Coins, sign: 1 | -1): { coins: Row } | { refusal: Result };
  /** The database's own marks on a part that is split off a stack: the units counted, and the magic item. */
  partOf(line: Row, part: Row): void;
  joinedBack(line: Row, part: Row): void;
  /** private.log_change, under this command (`type`) and its words; for an Undo, of the change it takes back. */
  log(table: 'town_left_items' | 'town_left_answers' | 'inventory_lines' | 'purses' | 'requests', before: Row | null, after: Row | null, tag: Tag, as: { type: string; reason?: string; request?: string; reverting?: Row }): void;
  /** What this request already did, in another call. */
  madeBefore(table: 'town_left_items' | 'town_left_answers', tag: Tag): unknown[];
  allOrNothing(run: () => Result): Result;
}

export function townLeftItems<Tag>(tables: Tables, parts: LeftParts<Tag>) {
  const items = () => tables.town_left_items!;
  const answers = () => tables.town_left_answers!;
  const away = new Map<unknown, Row>();
  /** The line of an item that is there. One written straight into the table goes out of it here. */
  const lineAt = (item: unknown): Row | undefined => {
    const written = tables.inventory_lines!.findIndex((l) => l.left_item_id === item);
    if (written >= 0) away.set(item, tables.inventory_lines!.splice(written, 1)[0]!);
    return away.get(item);
  };
  const now = () => new Date().toISOString();
  const ownerOf = (item: Row) => tables.actors!.find((a) => a.id === item.actor_id);
  const isThere = (item: Row) => !item.ended_by && !item.undone;
  const saidOf = (item: Row, name: unknown): Row => ({ left: { who: item.actor_id, item: parts.plainText(String(name ?? '')).slice(0, 120), service: String(item.service).slice(0, 120) } });

  const readyAt = (item: Row): number | null => {
    const day = parts.day(item.campaign_id);
    return typeof item.ready_days === 'number' ? (Math.floor(Number(item.left_seconds) / day) + item.ready_days) * day : null;
  };
  const isReady = (item: Row): boolean => {
    const at = readyAt(item);
    return at !== null && at <= parts.clock(item.campaign_id);
  };
  const isHere = (item: Row): boolean => {
    const where = parts.whereOf(item.campaign_id, item.actor_id);
    if (where?.town.id !== item.town_id) return false;
    const key = parts.keyNow(where!.town, String(item.place_key));
    return key.startsWith('service:') || where!.spot === key || !parts.namesTo(where!.town, ownerOf(item)?.owner_user_id ?? null).some((n) => n.entry_key === key && n.listed);
  };

  const change = (table: 'town_left_items' | 'town_left_answers' | 'purses' | 'requests', row: Row, patch: Row, tag: Tag, as: Parameters<LeftParts<Tag>['log']>[4]) => {
    const was = structuredClone(row);
    Object.assign(row, patch);
    if (table === 'purses' || table === 'requests') row.version = Number(was.version ?? 1) + 1;
    parts.log(table, was, structuredClone(row), tag, as);
  };
  /** A line moves between a pack, the stash and a service. */
  const moveLine = (line: Row, patch: Row, tag: Tag, as: Parameters<LeftParts<Tag>['log']>[4]) => {
    const was = structuredClone(line);
    if (line.left_item_id) away.delete(line.left_item_id);
    Object.assign(line, { pinned: false, at_hand_hidden: false }, patch, { version: Number(line.version ?? 1) + 1 });
    if (!line.actor_id) line.mode_id = null;
    const lines = tables.inventory_lines!;
    if (line.left_item_id) {
      away.set(line.left_item_id, line);
      if (lines.includes(line)) lines.splice(lines.indexOf(line), 1);
    } else if (!lines.includes(line)) lines.push(line);
    parts.log('inventory_lines', was, structuredClone(line), tag, as);
  };

  const leave = ({ campaign, actor, entry_key, ref, line: lineId, seen_price, seen_version = null }: Row, tag: Tag): Result => {
    const guest = parts.inns.guestOf(campaign, actor);
    if (!guest) return denied;
    const before = parts.madeBefore('town_left_items', tag)[0];
    if (before) return { data: before, error: null };
    const picked = parts.serviceFor(campaign, guest, String(entry_key), ref, false);
    if ('refusal' in picked) return picked.refusal;
    if (picked.row.on_item !== true) return no('This service takes no item. You paid nothing.');
    const { data, error } = leaveFor(guest, { town: parts.whereOf(campaign, actor)!.town.id, key: String(entry_key), ref }, picked.row, { line: lineId, seen_price, seen_version }, tag);
    return { data, error } as Result;
  };
  /** private.leave_for_service; with the words and the command of the log, for the ask that closes with it (./townServiceAsks.ts). */
  const leaveFor = (guest: Row, { town, key, ref }: { town: unknown; key: string; ref: unknown }, row: Row, { line: lineId, seen_price, seen_version }: Row, tag: Tag): Result & { reason?: string; type?: string } => {
    const { campaign_id: campaign, id: actor } = guest;
    const line = tables.inventory_lines!.find((l) => l.id === lineId && l.campaign_id === campaign && l.actor_id === actor && (l.approval ?? 'approved') === 'approved' && Number(l.qty) >= 1);
    if (!line) return no("That item isn't there any more. You paid nothing.");
    if (seen_version !== null && seen_version !== line.version) return no("That's changed since. Here's the latest.", 'GR409');
    if (tables.inventory_lines!.some((l) => l.container_line_id === line.id)) return no('There are things in it. Take them out first. You paid nothing.');
    if (tables.character_lights!.some((c) => c.line_id === line.id && (c.lit_at ?? null) !== null)) return no("It's lit. Put it out first. You paid nothing.");
    const type = 'service.leaveItem';
    const service = String(row.name).slice(0, 200);
    const paid = parts.inns.payFor(guest, type, row, seen_price, 1, { name: service.slice(0, 120), ...saidOf({ actor_id: actor, service }, line.name) }, tag);
    if ('refusal' in paid) return paid.refusal;
    const as = { type, reason: paid.reason };
    const item: Row = {
      id: parts.newId('left-item'), campaign_id: campaign, actor_id: actor, town_id: town, place_key: key, service_ref: ref, service,
      price: Object.fromEntries(Object.entries(row.price as Coins).filter(([, n]) => n > 0)), left_seconds: parts.clock(campaign), ready_days: null, ended_by: null, ended_seconds: null,
      line_id: null, undone: false, created_by: parts.me(), created_at: now(), updated_at: now(),
    };
    items().push(item);
    answers().push({ id: item.id, campaign_id: campaign, answer: '', updated_at: now() });
    parts.log('town_left_items', null, structuredClone(item), tag, as);
    const there = { actor_id: null, location_id: null, container_line_id: null, equipped: false, left_item_id: item.id };
    if (Number(line.qty) > 1) {
      const was = structuredClone(line);
      Object.assign(line, { qty: Number(line.qty) - 1, version: Number(line.version ?? 1) + 1 });
      parts.log('inventory_lines', was, structuredClone(line), tag, as);
      const part: Row = {
        ...structuredClone(line), ...there, id: parts.newId('left-line'), qty: 1, version: 1, pinned: false, at_hand_hidden: false, mode_id: null, charges_left: null, charges_used: 0, last_roll: null, spent_shown: false,
        how_got: line.how_got === 'given' && !parts.isGm(campaign) ? 'found' : line.how_got, created_at: now(),
      };
      away.set(item.id, part);
      parts.partOf(line, part);
      parts.log('inventory_lines', null, structuredClone(part), tag, as);
    } else moveLine(line, there, tag, as);
    return { data: item.id, error: null, ...as };
  };

  /** private.left_item_for: an item of a campaign of the person asking, for the GM, or also for its owner's player. */
  const itemFor = (id: unknown, gmOnly: boolean): Row | undefined =>
    items().find((t) => {
      const owner = ownerOf(t);
      return t.id === id && (parts.isGm(t.campaign_id) || (!gmOnly && parts.isMember(t.campaign_id) && owner?.owner_user_id === parts.me() && (owner.approval ?? 'approved') === 'approved' && (owner.status ?? 'active') === 'active'));
    });

  const set = ({ item: id, days, answer }: Row, tag: Tag): Result => {
    const item = itemFor(id, true);
    if (!item) return denied;
    if ([...parts.madeBefore('town_left_items', tag), ...parts.madeBefore('town_left_answers', tag)].includes(id)) return { data: id, error: null };
    const words = String(answer ?? '').trim();
    if (!isThere(item)) return OVER;
    if (days !== null && !(Number.isInteger(days) && Number(days) >= 0 && Number(days) <= 999)) return no('The days are a whole number from 0 to 999.');
    if (words.length > 2000) return no('The answer is too long. It can have 2,000 characters.');
    const type = 'service.setReady';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const as = { type, reason: JSON.stringify(saidOf(item, lineAt(id)?.name)) };
    if (item.ready_days !== days) change('town_left_items', item, { ready_days: days, updated_at: now() }, tag, as);
    const row = answers().find((a) => a.id === id)!;
    if (row.answer !== words) change('town_left_answers', row, { answer: words, updated_at: now() }, tag, as);
    return { data: id, error: null };
  };

  /** private.give_left_item_back. */
  const giveBack = (item: Row, ended: string, stash: unknown, tag: Tag, as: Parameters<LeftParts<Tag>['log']>[4]) => {
    const line = lineAt(item.id)!;
    moveLine(line, { left_item_id: null, actor_id: stash ? null : item.actor_id, location_id: stash ?? null }, tag, as);
    change('town_left_items', item, { ended_by: ended, ended_seconds: parts.clock(item.campaign_id), line_id: line.id, updated_at: now() }, tag, as);
  };

  const refuse = ({ item: id }: Row, tag: Tag): Result => {
    const item = itemFor(id, true);
    if (!item) return denied;
    if (parts.madeBefore('town_left_items', tag).includes(id)) return { data: id, error: null };
    if (!isThere(item)) return OVER;
    const type = 'service.notAvailable';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const price = item.price as Coins;
    const as = { type, reason: JSON.stringify({ ...saidOf(item, lineAt(id)?.name), paid: { who: item.actor_id, name: String(item.service).slice(0, 120), count: 1, sum: price } }) };
    if (Object.keys(price).length > 0) {
      const purse = parts.purseOf(item.campaign_id, item.actor_id)!;
      const more = parts.changedCoins(purse, price, 1);
      if ('refusal' in more) return more.refusal;
      change('purses', purse, { coins: more.coins }, tag, as);
    }
    giveBack(item, 'notAvailable', null, tag, as);
    return { data: id, error: null };
  };

  const collect = ({ item: id }: Row, tag: Tag): Result => {
    const item = itemFor(id, false);
    if (!item) return denied;
    if (parts.madeBefore('town_left_items', tag).includes(id)) return { data: item.line_id, error: null };
    if (!isThere(item)) return OVER;
    const owner = ownerOf(item)!;
    if (!parts.isGm(item.campaign_id)) {
      if (!isReady(item)) return no("It isn't ready yet.");
      if (!isHere(item)) return no(`${String(owner.name)} isn't at that place.`);
    }
    const type = 'service.collect';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const stash = ['dead', 'retired', 'archived'].includes(String(owner.status)) ? tables.locations!.find((l) => l.campaign_id === item.campaign_id && (l.kind ?? 'stash') === 'stash')?.id : null;
    giveBack(item, 'collected', stash, tag, { type, reason: JSON.stringify(saidOf(item, lineAt(id)?.name)) });
    return { data: item.line_id, error: null };
  };

  /** The Undo of one of the four commands: null when the line of the log is of none. */
  const undo = (picked: Row, tag: Tag): Result | null => {
    const first = tables.events!.find((e) => e.id === picked.reverts_event_id) ?? picked;
    if (!COMMANDS.includes(String(first.type))) return null;
    const action = tables.events!.filter((e) => e.id === picked.id || (!!picked.request_id && e.request_id === picked.request_id && e.actor_user_id === picked.actor_user_id));
    const id = action.find((e) => ['town_left_items', 'town_left_answers'].includes(String(e.target_table)))?.target_id;
    const item = items().find((t) => t.id === id);
    const owner = item && ownerOf(item);
    if (!item || !(parts.isGm(picked.campaign_id) || (parts.isMember(picked.campaign_id) && picked.actor_user_id === parts.me() && owner?.owner_user_id === parts.me()))) return denied;
    if (picked.reverts_event_id) return no("That Undo can't be undone. Do it again instead.");
    const changes = action.filter((e) => !e.reverts_event_id).sort((a, b) => Number(b.seq) - Number(a.seq));
    const undone = (e: Row) => tables.events!.some((r) => r.reverts_event_id === e.id);
    if (changes.some(undone)) return no('That was already undone.');
    const lines = tables.inventory_lines!;
    const rowOf = (e: Row) => (e.target_table === 'inventory_lines' ? (lines.find((l) => l.id === e.target_id) ?? [...away.values()].find((l) => l.id === e.target_id)) : tables[String(e.target_table)]!.find((r) => r.id === e.target_id));
    for (const e of changes) {
      const row = rowOf(e);
      if (!row || item.undone || (picked.type === 'service.setReady' && item.ended_by) || Object.entries(e.after as Row).some(([key, was]) => !['updated_at', 'created_at', 'created_by'].includes(key) && !same(row[key], was))) return CHANGED;
      if (e.target_table !== 'inventory_lines') continue;
      const later = tables.events!.some((o) => ['inventory_lines', 'inventory_line_secrets'].includes(String(o.target_table)) && o.target_id === e.target_id && Number(o.seq) > Number(e.seq) && !changes.includes(o) && !o.reverts_event_id && !undone(o));
      const lit = tables.character_lights!.some((c) => c.line_id === e.target_id && (c.lit_at ?? null) !== null);
      const bag = isObject(e.before) ? (e.before as Row).container_line_id : null;
      if (later || lit || lines.some((l) => l.container_line_id === e.target_id) || (bag && !lines.some((l) => l.id === bag && l.actor_id === (e.before as Row).actor_id))) return CHANGED;
    }
    const request = parts.newId('request');
    for (const e of changes) {
      const as = { type: 'event.undo', request, reverting: e };
      const row = rowOf(e)!;
      const was = e.before as Row | null;
      if (e.target_table === 'inventory_lines' && !was) {
        away.delete(item.id);
        const stack = changes.find((o) => o.target_table === 'inventory_lines' && o.before);
        parts.log('inventory_lines', structuredClone(row), null, tag, as);
        if (stack) parts.joinedBack(rowOf(stack)!, row);
      } else if (e.target_table === 'inventory_lines') moveLine(row, was!, tag, as);
      else if (!was) change('town_left_items', row, { undone: true, updated_at: now() }, tag, as);
      else change(e.target_table as 'town_left_items' | 'town_left_answers' | 'purses' | 'requests', row, { ...was, updated_at: now() }, tag, as);
    }
    return { data: null, error: null };
  };

  const inOrder = (rows: Row[]) => [...rows].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const answerOf = (item: Row) => answers().find((a) => a.id === item.id)?.answer;
  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    leave_at_town_service: (args, tag) => parts.allOrNothing(() => leave(args, tag)),
    set_left_item: (args, tag) => parts.allOrNothing(() => set(args, tag)),
    refuse_left_item: (args, tag) => parts.allOrNothing(() => refuse(args, tag)),
    collect_left_item: (args, tag) => parts.allOrNothing(() => collect(args, tag)),
    left_items_for_players: ({ campaign, who, as_player }) => {
      if (parts.readerOf(campaign, who, as_player) === undefined) return { data: null, error: null };
      const town = parts.whereOf(campaign, who)?.town;
      const reader = parts.readerOf(campaign, who, as_player);
      // The pack's id of a place only while the place is named to the reader.
      const named = (key: string) => (parts.namesTo(town!, reader).some((n) => n.entry_key === key && n.listed) ? key : null);
      const mine = inOrder(items().filter((t) => t.actor_id === who && t.town_id === town?.id && isThere(t)));
      return {
        data: mine.map((t) => ({
          id: t.id, key: named(parts.keyNow(town!, String(t.place_key))), ref: named(parts.keyNow(town!, String(t.place_key))) && t.service_ref, service: t.service, item: parts.plainText(String(lineAt(t.id)!.name)), ready_at: readyAt(t), ready: isReady(t), here: isHere(t),
          answer: isReady(t) ? answerOf(t) : null,
        })),
        error: null,
      };
    },
    left_items_for_gm: ({ campaign }) => {
      if (!parts.isGm(campaign)) return { data: null, error: null };
      return {
        data: inOrder(items().filter((t) => t.campaign_id === campaign && isThere(t))).map((t) => {
          const town = tables.places!.find((p) => p.id === t.town_id)!;
          const key = parts.keyNow(town, String(t.place_key));
          const line = lineAt(t.id)!;
          return {
            id: t.id, actor_id: t.actor_id, town_id: t.town_id, key, ref: t.service_ref, service: t.service, note: parts.servicesAt(town, key)?.rows.find((r) => r.ref === t.service_ref)?.note ?? '', price: t.price,
            item: parts.plainText(String(line.name)), true_name: line.identified === false ? parts.trueName(line) : null, pack: line.source_pack_id ?? null, entry: line.source_entry_id ?? null, line_id: line.id,
            left_seconds: t.left_seconds, ready_days: t.ready_days, ready_at: readyAt(t), ready: isReady(t), answer: answerOf(t),
          };
        }),
        error: null,
      };
    },
    left_item_answers: ({ campaign, as_player = null }) => {
      const gm = parts.isGm(campaign);
      const reader = as_player === null ? parts.me() : gm ? as_player : null;
      const kept = inOrder(items().filter((t) => t.campaign_id === campaign && t.ended_by === 'collected' && !t.undone && answerOf(t) !== '' && parts.isMember(campaign))).flatMap((t) => {
        const line = tables.inventory_lines!.find((l) => l.id === t.line_id);
        const carrier = tables.actors!.find((a) => a.id === line?.actor_id);
        const reads = gm && as_player === null ? true : reader !== null && !!carrier && carrier.owner_user_id === reader && (carrier.approval ?? 'approved') === 'approved' && isReady(t);
        return line && reads ? [{ line_id: line.id, service: t.service, answer: answerOf(t) }] : [];
      });
      return { data: kept, error: null };
    },
  };
  /** Of private.stack_joinable: a thing that came back from a service stands by itself. */
  const cameBack = (line: Row) => items().some((t) => t.line_id === line.id && !t.undone);
  /** Whose a line at a service is (private.log_audience_inventory_lines). */
  const ownerIdOf = (line: Row) => items().find((t) => t.id === line.left_item_id)?.actor_id;
  return { rpcs, undo, cameBack, ownerIdOf, standsAt: isHere, leaveFor };
}
