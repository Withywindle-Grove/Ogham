// The stand-in's copy of leaving a town with a room (#2272; …_town_2272_leave.sql): the questions that Start expedition
// writes, the answer, the read, and what the Undo of Start takes back. ./townNights.ts asks `leftAs` as the clock moves. Held
// to the database by townLeaving.scenario.ts, townLeavingUndo.scenario.ts and townLeavingHidden.scenario.ts
// (src/testing/scenarios/). The copies, checked by the function-lineage check:
// mirrors: private.town_leaving_rules from 20270102001950_town_2272_leave.sql
// mirrors: private.nights_owed from 20270102001950_town_2272_leave.sql
// mirrors: private.leave_towns from 20270102001950_town_2272_leave.sql
// mirrors: private.leaving_terms from 20270102002110_town_last_repairs.sql
// mirrors: private.nights_since from 20270102002110_town_last_repairs.sql
// mirrors: private.town_leaving_slept from 20270102002110_town_last_repairs.sql
// mirrors: public.town_rooms_left from 20270102001950_town_2272_leave.sql
// mirrors: public.answer_town_leaving from 20270102002110_town_last_repairs.sql
// mirrors: private.room_left from 20270102002110_town_last_repairs.sql
// mirrors: private.start_undone from 20270102002110_town_last_repairs.sql
import type { LifestylesIn } from './townLifestyle.ts';
import type { LineAs } from './townNights.ts';
import type { TownRest } from './townRest.ts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Coins = Record<string, number>;
type Result = { data: unknown; error: { message: string; code?: string; details?: string } | null };

const no = (message: string, code = 'P0001'): Result => ({ data: null, error: { message, code } });
const denied = no("You don't have permission to do that.", '42501');
const CHANGED = "That's changed since. Undo the later change first.";
const isLive = (row: Row | undefined) => !!row && (row.ended_by ?? null) === null && row.undone !== true;
const times = (price: Coins, n: number): Coins => Object.fromEntries(Object.entries(price).map(([coin, each]) => [coin, each * n]));

export interface LeavingParts<Tag> {
  living: LifestylesIn;
  me(): string | null;
  isGm(campaign: unknown): boolean;
  isMember(campaign: unknown): boolean;
  guestOf(campaign: unknown, actor: unknown): Row | undefined;
  whereOf(campaign: unknown, actor: unknown): { town: Row } | null;
  clock(campaign: unknown): number;
  dayOf(campaign: unknown): number;
  /** private.next_dawn_or_dusk. */
  dawnAfter(campaign: unknown, at: number): number;
  rest: Pick<TownRest<Tag>, 'live' | 'restUndoRefusal'>;
  /** private.end_share_of and private.end_undone_reopens. */
  shares: { sharersOf(room: Row): unknown[]; endShareOf(actor: unknown, link: unknown, tag: Tag): void; reopen(link: unknown, tag: Tag): void };
  /** private.pay_service. */
  payFor(guest: Row, command: string, row: Row, seen: unknown, times: number, said: Row, tag: Tag): { reason: string } | { refusal: Result };
  before(tag: Tag): unknown;
  /** Writes a change of a row, or a new row (`patch` null), and its line of the log. */
  write(table: 'town_leavings' | 'town_rooms' | 'town_rests' | 'purses', row: Row, patch: Row | null, tag: Tag, as: LineAs): void;
  allOrNothing(run: () => Result): Result;
}

export function townLeaving<Tag>(tables: Tables, parts: LeavingParts<Tag>) {
  const rows = () => tables.town_leavings!;
  const rooms = () => tables.town_rooms!;
  const answerTo = (question: unknown) => rows().find((a) => a.answers === question && a.undone !== true);
  const questionOf = (room: unknown) => rows().find((q) => q.room_id === room && (q.answers ?? null) === null && q.undone !== true);
  const made = (row: Row): Row => {
    const now = new Date().toISOString();
    return { id: crypto.randomUUID(), room_id: null, answers: null, nights: null, until_seconds: null, paid: null, undone: false, created_by: parts.me(), created_at: now, updated_at: now, ...row };
  };

  const nightsOwed = (room: unknown): number =>
    tables.town_nights!.filter((n) => n.room_id === room && n.what === 'counted' && !n.undone && !tables.lifestyle_days!.some((d) => d.room_id === room && Number(d.at_seconds) === Number(n.at_seconds) && !d.undone)).length;

  /** private.leave_towns; `going` null: everybody. */
  const leave = (campaign: unknown, going: readonly unknown[] | null, trip: unknown, tag: Tag) => {
    const at = parts.clock(campaign);
    const party = tables.actors!.filter((a) => a.campaign_id === campaign && (a.kind ?? 'pc') === 'pc' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active' && (!going || going.includes(a.id)));
    const leaving = party.flatMap((a) => {
      const town = parts.whereOf(campaign, a.id)?.town.id;
      return town ? [{ who: a.id, town }] : [];
    });
    for (const { who, town } of leaving) {
      const resting = parts.rest.live(campaign).find((r) => r.actor_id === who);
      const sharing = rooms().some((r) => isLive(r) && parts.shares.sharersOf(r).includes(who));
      const asked = rooms()
        .filter((r) => r.actor_id === who && r.town_id === town && !r.undone && r.pay !== 'inAdvance' && (isLive(r) || (r.pay === 'afterwards' && nightsOwed(r.id) > 0)) && !questionOf(r.id))
        .sort((a, b) => Number(isLive(b)) - Number(isLive(a)));
      if (asked.length === 0 && !resting && !sharing) continue;
      let first: Row | undefined;
      for (const room of asked.length > 0 ? asked : [undefined]) {
        const row = made({ campaign_id: campaign, expedition_id: trip, actor_id: who, town_id: town, room_id: room?.id ?? null, left_seconds: at });
        const as: LineAs = { type: 'town.leave', request: crypto.randomUUID(), reason: JSON.stringify({ left: { who, ...(room ? { room: String(room.name).slice(0, 120) } : {}), rests: !!resting && !first } }) };
        parts.write('town_leavings', row, null, tag, as);
        if (!first && resting) parts.write('town_rests', resting, { ended_by: 'left', ended_seconds: at }, tag, as);
        first ??= row;
      }
      if (sharing) parts.shares.endShareOf(who, first!.id, tag);
    }
  };

  /** private.nights_since: those slept in the town after the return, each with its own price or none to pay. */
  const nightsSince = (room: Row, since: number): Row[] =>
    tables.town_nights!.filter((n) => n.room_id === room.id && n.actor_id === room.actor_id && !n.undone && Number(n.at_seconds) > since && ['paid', 'due', 'paidLate', 'counted'].includes(String(n.what)));

  const terms = (question: Row): { price: Coins; nights: number; room: Row } | null => {
    const room = rooms().find((r) => r.id === question.room_id);
    if (!room || room.undone || question.undone || (question.answers ?? null) !== null || answerTo(question.id) || (room.pay === 'byDay' && !isLive(room))) return null;
    const price = room.price as Coins;
    if (room.pay === 'afterwards') {
      const nights = nightsOwed(room.id);
      return { price: times(price, nights), nights, room };
    }
    const campaign = question.campaign_id;
    const dayOfDawnAfter = (at: number) => Math.floor(parts.dawnAfter(campaign, at) / parts.dayOf(campaign));
    const nights = Math.max(dayOfDawnAfter(parts.clock(campaign)) - dayOfDawnAfter(Number(question.left_seconds)) - nightsSince(room, Number(question.left_seconds)).length, 0);
    return { price: times(price, parts.living.freeFor(campaign, room.actor_id, room.quality) ? 0 : 1), nights, room };
  };

  const answer = ({ campaign, question: id, keep, seen_price }: Row, tag: Tag): Result => {
    const question = rows().find((q) => q.id === id && q.campaign_id === campaign && (q.answers ?? null) === null);
    const guest = question && parts.guestOf(campaign, question.actor_id);
    if (!question || !guest) return denied;
    const before = parts.before(tag);
    if (before) return rows().some((a) => a.id === before && a.answers === id) ? { data: before, error: null } : denied;
    if (answerTo(id)) return no('That room was settled already. You paid nothing.', 'GR427');
    const now = terms(question);
    if (!now) return no('That room is over. You paid nothing.', 'GR427');
    const { room, nights: since } = now;
    const afterwards = room.pay === 'afterwards';
    const nights = Number(keep);
    if (afterwards && keep !== 0) return no("This room is paid for the nights slept. You can't keep it.");
    if (!Number.isInteger(keep) || nights < 0 || nights > since + 99) return no(`You can keep the room for ${since + 1} to ${since + 99} nights.`);
    if (nights > 0 && nights <= since) return no(`Nights since you left: ${since}. Keep the room for more than that, or give it up.`);
    const count = afterwards ? 1 : nights;
    const paid = parts.payFor(guest, 'lodging.answerLeaving', { price: now.price }, nights === 0 && !afterwards ? now.price : seen_price, count, { name: String(room.name).slice(0, 120), pay: room.pay, nights: afterwards ? since : nights }, tag);
    if ('refusal' in paid) return paid.refusal;
    const as: LineAs = { type: 'lodging.answerLeaving', reason: paid.reason };
    const sum = times(now.price, count);
    const { campaign_id, expedition_id, actor_id, town_id, room_id, left_seconds } = question;
    const row = made({
      campaign_id, expedition_id, actor_id, town_id, room_id, left_seconds, answers: id, nights,
      until_seconds: nights > 0 ? parts.dawnAfter(campaign, Number(left_seconds)) + (nightsSince(room, Number(left_seconds)).length + nights - 1) * parts.dayOf(campaign) : null,
      paid: Object.values(sum).some((n) => n > 0) ? sum : null,
    });
    parts.write('town_leavings', row, null, tag, as);
    if (nights === 0 && isLive(room)) parts.write('town_rooms', room, { ended_by: 'left', ended_seconds: parts.clock(campaign) }, tag, as);
    return { data: row.id, error: null };
  };

  /** Where a row's first line stands in the log. */
  const wroteAt = (table: string, id: unknown) => Number(tables.events!.find((e) => e.target_table === table && e.target_id === id && !e.before)?.seq ?? -1);

  /** private.room_left: how a room stands at a dawn or a dusk; null: no question about it. */
  const leftAs = (room: unknown, at: number, day: number): 'open' | 'kept' | 'over' | null => {
    const question = questionOf(room);
    if (!question || Number(question.left_seconds) >= at) return null;
    const answered = answerTo(question.id);
    const until = answered?.until_seconds ?? null;
    if (!answered || until === null) return 'open';
    const said = wroteAt('town_leavings', answered.id);
    // The nights with their own price that went back with the clock since the answer.
    const wentBack = tables.town_nights!.filter(
      (n) =>
        n.room_id === room && n.actor_id === answered.actor_id && n.undone && Number(n.at_seconds) > Number(answered.left_seconds) && ['paid', 'due', 'paidLate', 'counted'].includes(String(n.what)) &&
        wroteAt('town_nights', n.id) < said && tables.events!.some((e) => e.target_table === 'town_nights' && e.target_id === n.id && Number(e.seq) > said && (e.after as Row | null)?.undone === true),
    ).length;
    return Math.floor(at / day) >= Math.floor(Number(until) / day) - wentBack ? 'over' : 'kept';
  };

  /** Why a person's Undo of an answer is refused, if it is: private.town_leaving_rules, and private.town_leaving_slept. */
  const answerUndoRefusal = (madeRows: readonly Row[]): string | null => {
    const shut = madeRows.some((e) => {
      const row = e.target_table === 'town_leavings' ? rows().find((a) => a.id === e.target_id) : undefined;
      if (!(Number(row?.nights) > 0)) return false;
      const slept = tables.town_nights!.some((n) => n.room_id === row!.room_id && !n.undone && n.what !== 'ended' && Number(n.at_seconds) > Number(row!.left_seconds) && wroteAt('town_nights', n.id) > wroteAt('town_leavings', row!.id));
      return slept || !isLive(rooms().find((r) => r.id === row!.room_id));
    });
    return shut ? CHANGED : null;
  };

  /** private.start_undone. */
  const startUndone = (trip: unknown, tag: Tag) => {
    const events = () => tables.events!;
    const reversed = (line: Row) => events().some((e) => e.reverts_event_id === line.id);
    for (const question of rows().filter((q) => q.expedition_id === trip && (q.answers ?? null) === null && !q.undone)) {
      const request = crypto.randomUUID();
      const as = (reverting: Row): LineAs => ({ type: 'event.undo', request, reverting });
      const saidBy = (row: Row) => events().find((e) => e.target_table === 'town_leavings' && e.target_id === row.id && !e.before)!;
      const besideIt = (said: Row, table: string) => events().find((e) => e.request_id === said.request_id && e.target_table === table && !e.reverts_event_id);
      const given = answerTo(question.id);
      if (given) {
        const said = saidBy(given);
        const paid = besideIt(said, 'purses');
        if (paid && tables.actors!.find((a) => a.id === given.actor_id)?.status !== 'dead') {
          const purse = tables.purses!.find((p) => p.id === paid.target_id)!;
          const held = purse.coins as Coins;
          const left = (paid.after as { coins: Coins }).coins;
          const same = Object.keys({ ...held, ...left }).every((coin) => held[coin] === left[coin]);
          const back = Object.fromEntries(Object.entries(given.paid as Coins).filter(([, n]) => n > 0).map(([coin, n]) => [coin, n + (held[coin] ?? 0)]));
          parts.write('purses', purse, { coins: same ? (paid.before as Row).coins : { ...held, ...back } }, tag, as(paid));
        }
        const room = rooms().find((r) => r.id === given.room_id)!;
        const ended = events().filter((e) => e.target_table === 'town_rooms' && e.target_id === room.id && ['left', 'over'].includes(String((e.after as Row | null)?.ended_by)) && !reversed(e)).at(-1);
        if (ended && ['left', 'over'].includes(String(room.ended_by)) && !rooms().some((r) => r.actor_id === room.actor_id && isLive(r))) parts.write('town_rooms', room, { ended_by: null, ended_seconds: null }, tag, as(ended));
        parts.write('town_leavings', given, { undone: true }, tag, as(said));
      }
      const said = saidBy(question);
      const slept = besideIt(said, 'town_rests');
      if (slept && !parts.rest.restUndoRefusal([slept], [])) parts.write('town_rests', tables.town_rests!.find((r) => r.id === slept.target_id)!, { ended_by: null, ended_seconds: null }, tag, as(slept));
      parts.write('town_leavings', question, { undone: true }, tag, as(said));
      parts.shares.reopen(question.id, tag);
    }
  };

  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    answer_town_leaving: (args, tag) => parts.allOrNothing(() => answer(args, tag)),
    town_rooms_left: ({ campaign, as_player = null }) => {
      const gm = parts.isGm(campaign);
      const reader = as_player === null ? parts.me() : gm ? as_player : undefined;
      const mayRead = (a: Row) =>
        (a.kind ?? 'pc') === 'pc' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active' && ((gm && as_player === null) || ((a.owner_type ?? 'user') === 'user' && a.owner_user_id === reader));
      if (!parts.isMember(campaign)) return { data: [], error: null };
      const told = tables.actors!.filter(mayRead).flatMap((a) =>
        rows().filter((q) => q.campaign_id === campaign && q.actor_id === a.id && (q.answers ?? null) === null && q.room_id && !q.undone).flatMap((q) => {
          const now = terms(q);
          return now ? [{ id: q.id, actor_id: a.id, room_id: q.room_id, name: now.room.name, pay: now.room.pay, price: now.price, nights: now.nights }] : [];
        }),
      );
      return { data: structuredClone(told), error: null };
    },
  };
  return { rpcs, leave, leftAs, answerUndoRefusal, startUndone };
}
export type TownLeaving<Tag> = ReturnType<typeof townLeaving<Tag>>;
