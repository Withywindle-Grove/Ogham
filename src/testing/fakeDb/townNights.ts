// The stand-in's copy of what dawn and dusk do to a room in a town (#2271; …_town_2271_dawn.sql): the hours, the nights
// counted, paid, due and lost, the way back, the night paid before dusk, and the read for the notice. Held to the database
// by townDawn.scenario.ts, townDawnHidden.scenario.ts and townDawnUndo.scenario.ts (src/testing/scenarios/). The copies,
// checked by the function-lineage check:
// mirrors: private.dawn_and_dusk from 20270102001840_town_2271_dawn.sql
// mirrors: private.next_dawn_or_dusk from 20270102001840_town_2271_dawn.sql
// mirrors: public.set_dawn_and_dusk from 20270102001840_town_2271_dawn.sql
// mirrors: private.dawn_and_dusk_set from 20270102001840_town_2271_dawn.sql
// mirrors: private.town_night_rules from 20270102001840_town_2271_dawn.sql
// mirrors: private.log_audience_town_nights from 20270102001840_town_2271_dawn.sql
// mirrors: private.write_town_night from 20270102001990_town_middle_repairs.sql
// mirrors: private.take_back_town_nights from 20270102002110_town_last_repairs.sql
// mirrors: private.dawn_lodging from 20270102002110_town_last_repairs.sql
// mirrors: private.dawn_lifestyle from 20270102001860_town_2275_lifestyle.sql
// mirrors: private.write_lifestyle_day from 20270102001990_town_middle_repairs.sql
// mirrors: private.take_back_lifestyle_days from 20270102001860_town_2275_lifestyle.sql
// mirrors: private.lifestyle_day_rules from 20270102001860_town_2275_lifestyle.sql
// mirrors: private.sum_to_pay from 20270102001860_town_2275_lifestyle.sql
// mirrors: private.town_dawn from 20270102002050_town_2683_dawn_and_stayed.sql
// mirrors: public.pay_town_night from 20270102001840_town_2271_dawn.sql
// mirrors: public.give_up_town_room from 20270102002040_town_2271_give_up_room.sql
// mirrors: private.town_room_given_up_undone from 20270102002040_town_2271_give_up_room.sql
// mirrors: private.town_night_sum from 20270102001840_town_2271_dawn.sql
// mirrors: public.town_nights_due from 20270102001840_town_2271_dawn.sql
import { readBetweenAdventures } from '../../modules/expedition/betweenAdventures.ts';
import type { TimeUnits } from '../../modules/expedition/clock.ts';
import { roomIsFree, type WayOfLiving } from '../../modules/expedition/lifestyles.ts';
import { dawnAndDusk, dawnsAndDusks, hoursToKeep, nextDawnOrDusk, type DawnAndDusk, type Hours } from '../../modules/expedition/dawnAndDusk.ts';

import type { TownLeaving } from './townLeaving.ts';
import type { LifestylesIn } from './townLifestyle.ts';
import type { TownRest } from './townRest.ts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Coins = Record<string, number>;
type Result = { data: unknown; error: { message: string; code?: string; details?: string } | null };
/** How a line is filed when that is not as the request says. */
export type LineAs = { type?: string; request?: string; reason?: string; reverting?: Row };

const no = (message: string, code = 'P0001'): Result => ({ data: null, error: { message, code } });
const denied = no("You don't have permission to do that.", '42501');
const CHANGED = "That's changed since. Undo the later change first.";
const isLive = (room: Row) => (room.ended_by ?? null) === null && room.undone !== true;
const sameCoins = (a: Coins, b: Coins) => Object.keys({ ...a, ...b }).every((coin) => a[coin] === b[coin]);

export interface NightParts<Tag> {
  me(): string | null;
  isGm(campaign: unknown): boolean;
  isMember(campaign: unknown): boolean;
  guestOf(campaign: unknown, actor: unknown): Row | undefined;
  whereOf(campaign: unknown, actor: unknown): { town: Row } | null;
  rulesSets(campaign: unknown): Row[];
  units(campaign: unknown): TimeUnits;
  clock(campaign: unknown): number;
  sharersOf(room: Row): unknown[];
  living: LifestylesIn;
  /** The rests of its characters (#2273): asked as the clock moves, when both are made. */
  resting(): Pick<TownRest<Tag>, 'live' | 'stops' | 'pass' | 'takeBack' | 'undoRefusal'>;
  /** private.room_left: a room that was left with a question (#2272), asked as the clock moves too. */
  leftAs: TownLeaving<Tag>['leftAs'];
  /** private.dawn_results: the check results that a dawn opens (#2683); whether one may wait. */
  results(campaign: unknown, at: number, undo: boolean): void;
  resultsWait(campaign: unknown): boolean;
  /** private.pay_price, with its line of the log. */
  pay(campaign: unknown, actor: unknown, sum: Coins, name: string, tag: Tag, reason: string, as: LineAs): { purse: unknown } | { refusal: Result };
  /** private.pay_service. */
  payFor(guest: Row, command: string, row: Row, seen: unknown, times: number, said: Row, tag: Tag): { reason: string } | { refusal: Result };
  paidBefore(tag: Tag): unknown;
  givenUpBefore(tag: Tag): unknown;
  /** private.begin_coin_action's own refusal: a request with no id. */
  untagged(tag: Tag, command: string): Result | null;
  /** Writes a change of a row, or a new row (`patch` null), and its line of the log. */
  write(table: 'town_nights' | 'lifestyle_days' | 'town_rooms' | 'purses' | 'campaigns', row: Row, patch: Row | null, tag: Tag, as: LineAs): void;
  allOrNothing(run: () => Result): Result;
}

export function townNights<Tag>(tables: Tables, parts: NightParts<Tag>) {
  const nights = () => tables.town_nights!;
  const days = () => tables.lifestyle_days!;
  const liveRooms = (campaign: unknown) => tables.town_rooms!.filter((r) => r.campaign_id === campaign && isLive(r));
  const dueOf = (room: unknown) => nights().filter((n) => n.room_id === room && n.what === 'due' && n.undone !== true);
  const settingsOf = (campaign: unknown) => (tables.campaigns!.find((c) => c.id === campaign)?.settings ?? {}) as Row;
  const time = (campaign: unknown) => readBetweenAdventures(parts.rulesSets(campaign)).time;
  const hoursOf = (campaign: unknown): DawnAndDusk => dawnAndDusk(settingsOf(campaign), time(campaign), parts.units(campaign));
  const next = (campaign: unknown, after: number, what: 'dawn' | 'dusk') => nextDawnOrDusk(after, what, hoursOf(campaign), parts.units(campaign));
  const inTown = (room: Row) => parts.whereOf(room.campaign_id, room.actor_id)?.town.id === room.town_id;

  /** private.town_night_sum. */
  const sumOf = (room: unknown): Coins | null => {
    const due = dueOf(room);
    const sum: Coins = {};
    for (const night of due) for (const [coin, n] of Object.entries(night.price as Coins)) sum[coin] = (sum[coin] ?? 0) + n;
    return due.length > 0 ? sum : null;
  };

  /** private.write_town_night. */
  const writeNight = (room: Row, at: number, wanted: 'counted' | 'paid' | 'over' | 'lost', tag: Tag) => {
    const sharers = wanted === 'over' || wanted === 'lost' ? parts.sharersOf(room) : [];
    const line = (id: string, told: Row): LineAs => ({ type: 'lodging.night', request: id, reason: JSON.stringify({ night: told }) });
    const row = (id: string, actor: unknown, what: string, price: unknown): Row => {
      const now = new Date().toISOString();
      return { id, campaign_id: room.campaign_id, room_id: room.id, actor_id: actor, at_seconds: at, what, price, undone: false, created_by: parts.me(), created_at: now, updated_at: now };
    };
    const id = crypto.randomUUID();
    const as = (what: string) => line(id, { who: room.actor_id, name: String(room.name).slice(0, 120), what, sum: wanted === 'paid' ? room.price : null });
    let what: string = wanted;
    if (wanted === 'paid' && 'refusal' in parts.pay(room.campaign_id, room.actor_id, room.price as Coins, '', tag, as(wanted).reason!, as(wanted))) what = 'due';
    parts.write('town_nights', row(id, room.actor_id, what, wanted === 'paid' ? room.price : null), null, tag, as(what));
    parts.write('town_rooms', room, {
      nights_slept: Number(room.nights_slept) + (what === 'lost' ? 0 : 1),
      ended_by: what === 'over' ? 'over' : what === 'lost' ? 'unpaid' : null,
      ended_seconds: what === 'over' || what === 'lost' ? at : null,
    }, tag, as(what));
    for (const sharer of sharers) {
      const own = crypto.randomUUID();
      parts.write('town_nights', row(own, sharer, 'ended', null), null, tag, line(own, { who: sharer, what: 'ended' }));
    }
  };

  /** private.write_lifestyle_day; `covered`: the room that is free this night because of it. */
  const writeDay = (campaign: unknown, actor: unknown, town: unknown, way: WayOfLiving, covered: Row | undefined, at: number, tag: Tag) => {
    const price = way.price && Object.values(way.price).some((n) => n > 0) ? way.price : null;
    const id = crypto.randomUUID();
    const as = (what: string): LineAs => ({ type: 'lifestyle.day', request: id, reason: JSON.stringify({ day: { who: actor, name: way.name.slice(0, 120), what, sum: price } }) });
    let what = price ? 'paid' : 'free';
    if (price && 'refusal' in parts.pay(campaign, actor, price, '', tag, as(what).reason!, as(what))) what = 'due';
    const now = new Date().toISOString();
    parts.write('lifestyle_days', {
      id, campaign_id: campaign, actor_id: actor, town_id: town, way: way.ref, name: way.name.slice(0, 200), at_seconds: at, what, price, room_id: covered?.id ?? null, undone: false, created_by: parts.me(), created_at: now, updated_at: now,
    }, null, tag, as(what));
  };

  /** private.dawn_lodging at one dawn or dusk. */
  const pass = (campaign: unknown, { at, what }: { at: number; what: 'dawn' | 'dusk' }, undo: boolean, day: number, tag: Tag) => {
    const rooms = liveRooms(campaign).filter((r) => inTown(r) || (what === 'dawn' && parts.leftAs(r.id, at, day) === 'over')).sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1));
    const lives = what === 'dawn' ? parts.living.lives(campaign) : [];
    const isFree = (room: Row) => room.pay !== 'inAdvance' && lives.some(({ pick, way }) => pick.actor_id === room.actor_id && roomIsFree(way.quality, room.quality));
    // The ways first: with too little coin for both, the way is paid.
    for (const { pick, way } of lives) {
      const town = parts.whereOf(campaign, pick.actor_id)?.town.id;
      const today = days().some((d) => d.actor_id === pick.actor_id && !d.undone && Math.floor(Number(d.at_seconds) / day) === Math.floor(at / day));
      if (!town || today || (undo && Number(pick.picked_seconds) >= at)) continue;
      const covered = rooms.find((r) => r.actor_id === pick.actor_id && isFree(r) && !(undo && Number(r.taken_seconds) >= at));
      if (covered || Object.values(way.price ?? {}).some((n) => n > 0)) writeDay(campaign, pick.actor_id, town, way, covered, at, tag);
    }
    for (const room of rooms) {
      const left = parts.leftAs(room.id, at, day);
      if (what === 'dusk') {
        if (left === 'kept') continue;
        const wayDue = days().some((d) => d.room_id === room.id && d.what === 'due' && !d.undone && Number(d.at_seconds) < at && Number(d.at_seconds) > at - day);
        if (wayDue || dueOf(room.id).some((n) => Number(n.at_seconds) < at)) writeNight(room, at, 'lost', tag);
      } else {
        const today = nights().some((n) => n.room_id === room.id && n.actor_id === room.actor_id && !n.undone && n.what !== 'lost' && Math.floor(Number(n.at_seconds) / day) === Math.floor(at / day));
        if (today || (undo && Number(room.taken_seconds) >= at)) continue;
        // A question that is open keeps nothing for one who is back in the town: the day has its price (twn-76).
        if (left === 'kept' || left === 'over') {
          writeNight(room, at, left === 'over' ? 'over' : 'counted', tag);
          continue;
        }
        writeNight(room, at, room.pay === 'byDay' && !isFree(room) ? 'paid' : room.pay === 'inAdvance' && Number(room.nights_slept) + 1 >= Number(room.nights_ahead) ? 'over' : 'counted', tag);
      }
    }
  };

  const later = (campaign: unknown, backTo: number) =>
    // A day of living goes back after the rooms of its dawn, as it was taken before them.
    [...days(), ...nights()].map((night, i) => ({ night, i })).filter(({ night: n }) => n.campaign_id === campaign && !n.undone && Number(n.at_seconds) > backTo)
      .sort((a, b) => Number(b.night.at_seconds) - Number(a.night.at_seconds) || b.i - a.i).map(({ night }) => night);
  const isDay = (row: Row) => 'way' in row;
  const tableOf = (row: Row) => (isDay(row) ? 'lifestyle_days' : 'town_nights');
  const linesOf = (request: unknown, table: string) => tables.events!.filter((e) => e.request_id === request && e.target_table === table && !e.reverts_event_id);
  /** The line of the purse that paid a night, at its dawn or later. */
  const paidLine = (night: Row): Row | undefined => {
    if (night.what === 'paid') return linesOf(night.id, 'purses')[0];
    const late = night.what === 'paidLate' ? tables.events!.filter((e) => e.target_table === tableOf(night) && e.target_id === night.id && e.type === (isDay(night) ? 'lifestyle.payDay' : 'lodging.payNight')).at(-1) : undefined;
    return late && linesOf(late.request_id, 'purses')[0];
  };
  const endedRoom = (night: Row) => night.what === 'over' || night.what === 'lost';

  /** Why an Undo that takes the clock back to `backTo` is refused, if it is: private.take_back_town_nights with `strict`. */
  const undoRefusal = (campaign: unknown, backTo: number): string | null => {
    const coins = new Map<unknown, Coins>();
    const live = new Set(liveRooms(campaign));
    for (const night of later(campaign, backTo)) {
      if (night.what === 'paidLate') return CHANGED;
      const paid = paidLine(night);
      if (paid) {
        const now = coins.get(paid.target_id) ?? (tables.purses!.find((p) => p.id === paid.target_id)!.coins as Coins);
        if (!sameCoins(now, (paid.after as { coins: Coins }).coins)) return CHANGED;
        coins.set(paid.target_id, (paid.before as { coins: Coins }).coins);
      }
      if (!endedRoom(night)) continue;
      if ([...live].some((r) => r.actor_id === night.actor_id && r.id !== night.room_id)) return CHANGED;
      live.add(tables.town_rooms!.find((r) => r.id === night.room_id)!);
    }
    return parts.resting().undoRefusal(campaign, backTo);
  };

  /** private.take_back_town_nights. An Undo was let through by `undoRefusal`, so here both ways are one. */
  const takeBack = (campaign: unknown, backTo: number, tag: Tag) => {
    const givenBack = new Set<unknown>();
    for (const night of later(campaign, backTo)) {
      const request = crypto.randomUUID();
      const as = (reverting: Row | undefined): LineAs => ({ type: 'event.undo', request, ...(reverting ? { reverting } : {}) });
      const paid = paidLine(night);
      // Nights paid late in one payment: the purse as it was, once, when all of them go back now; else each its own price,
      // also when one went back before. (The days of a way of living have no such rule: private.take_back_lifestyle_days.)
      const whole = night.what !== 'paidLate' || !linesOf(paid?.request_id, tableOf(night)).some((e) => [...nights(), ...days()].some((n) => n.id === e.target_id && ((!isDay(night) && n.undone) || (!n.undone && Number(n.at_seconds) <= backTo))));
      if (paid && !givenBack.has(paid.id)) {
        const purse = tables.purses!.find((p) => p.id === paid.target_id)!;
        const held = purse.coins as Coins;
        const more = Object.entries(night.price as Coins).filter(([, n]) => n > 0).map(([coin, n]) => [coin, n + (held[coin] ?? 0)]);
        if (whole && sameCoins(held, (paid.after as { coins: Coins }).coins)) {
          parts.write('purses', purse, { coins: (paid.before as Row).coins }, tag, as(paid));
          givenBack.add(paid.id);
        } else if (tables.actors!.find((a) => a.id === night.actor_id)?.status !== 'dead') parts.write('purses', purse, { coins: { ...held, ...Object.fromEntries(more) } }, tag, as(paid));
      }
      if (!isDay(night) && night.what !== 'ended') {
        const room = tables.town_rooms!.find((r) => r.id === night.room_id)!;
        const opens = endedRoom(night) && !liveRooms(campaign).some((r) => r.actor_id === night.actor_id && r.id !== room.id);
        parts.write('town_rooms', room, { nights_slept: Math.max(Number(room.nights_slept) - (night.what === 'lost' ? 0 : 1), 0), ...(opens ? { ended_by: null, ended_seconds: null } : {}) }, tag, as(linesOf(night.id, 'town_rooms')[0]));
      }
      parts.write(tableOf(night), night, { undone: true }, tag, as(linesOf(night.id, tableOf(night))[0]));
    }
  };

  /** private.town_dawn: the clock moved; `undo`: by an Undo, which `undoRefusal` let through. */
  const moved = (campaign: unknown, from: number, to: number, undo: boolean, tag: Tag) => {
    const rests = parts.resting();
    if (to < from) {
      takeBack(campaign, to, tag);
      return rests.takeBack(campaign, to, undo, tag);
    }
    const units = parts.units(campaign);
    if (to === from || (liveRooms(campaign).length === 0 && parts.living.livePicks(campaign).length === 0 && rests.live(campaign).length === 0 && !parts.resultsWait(campaign))) return;
    const stops = [...dawnsAndDusks(from, to, hoursOf(campaign), units), ...rests.stops(campaign, from, to)].sort((a, b) => a.at - b.at || (a.what < b.what ? -1 : 1));
    for (const { at, what } of stops) {
      if (what !== 'rest') pass(campaign, { at, what }, undo, units.day!, tag);
      if (what !== 'dusk') rests.pass(campaign, { at, what }, undo, tag);
      if (what === 'dawn') parts.results(campaign, at, undo);
    }
  };

  /** Why the Undo of a payment does not open a night or a day again, if it does not (private.town_night_rules, private.lifestyle_day_rules). */
  const payUndoRefusal = (changes: readonly Row[]): string | null => {
    const shut = changes.some((e) => {
      // private.town_room_given_up_undone, and private.town_room_rules: another room was taken since.
      const given = e.type === 'lodging.giveUpRoom' ? tables.town_rooms!.find((r) => r.id === e.target_id) : undefined;
      if (given) return !inTown(given) || liveRooms(given.campaign_id).some((r) => r.actor_id === given.actor_id && r !== given) || next(given.campaign_id, Number(given.ended_seconds), 'dusk') <= parts.clock(given.campaign_id);
      const day = e.target_table === 'lifestyle_days' && (e.before as Row | null)?.what === 'due' ? days().find((d) => d.id === e.target_id) : undefined;
      if (day) return day.undone === true || next(day.campaign_id, Number(day.at_seconds), 'dusk') <= parts.clock(day.campaign_id);
      const night = e.target_table === 'town_nights' && (e.before as Row | null)?.what === 'due' ? nights().find((n) => n.id === e.target_id) : undefined;
      if (!night) return false;
      const room = tables.town_rooms!.find((r) => r.id === night.room_id);
      return night.undone === true || !room || !isLive(room) || next(night.campaign_id, Number(night.at_seconds), 'dusk') <= parts.clock(night.campaign_id);
    });
    return shut ? CHANGED : null;
  };

  const payDue = ({ campaign, actor, seen_price }: Row, tag: Tag): Result => {
    const guest = parts.guestOf(campaign, actor);
    if (!guest) return denied;
    const before = parts.paidBefore(tag);
    if (before) return { data: before, error: null };
    const room = liveRooms(campaign).find((r) => r.actor_id === actor);
    const due = room ? sumOf(room.id) : null;
    if (!room || !due) return no('No night is due now. You paid nothing.', 'GR427');
    if (!inTown(room)) return no(`${String(guest.name)} isn't in that town.`);
    const paid = parts.payFor(guest, 'lodging.payNight', { price: due }, seen_price, 1, { name: String(room.name).slice(0, 120) }, tag);
    if ('refusal' in paid) return paid.refusal;
    const done = dueOf(room.id);
    for (const night of done) parts.write('town_nights', night, { what: 'paidLate' }, tag, { type: 'lodging.payNight', reason: paid.reason });
    return { data: done.map((n) => String(n.id)).sort()[0], error: null };
  };

  const giveUp = ({ campaign, actor, room: id }: Row, tag: Tag): Result => {
    const guest = parts.guestOf(campaign, actor);
    if (!guest) return denied;
    const before = parts.givenUpBefore(tag);
    if (before) return { data: before, error: null };
    const untagged = parts.untagged(tag, 'lodging.giveUpRoom');
    if (untagged) return untagged;
    const room = liveRooms(campaign).find((r) => r.id === id && r.actor_id === actor);
    if (!room || !sumOf(room.id)) return no('No night is due for that room now. Nothing changed.', 'GR427');
    if (!inTown(room)) return no(`${String(guest.name)} isn't in that town.`);
    parts.write('town_rooms', room, { ended_by: 'unpaid', ended_seconds: parts.clock(campaign), updated_at: new Date().toISOString() }, tag, {
      type: 'lodging.giveUpRoom', reason: JSON.stringify({ gaveUp: { who: actor, name: String(room.name).slice(0, 120) } }),
    });
    return { data: room.id, error: null };
  };

  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    give_up_town_room: (args, tag) => parts.allOrNothing(() => giveUp(args, tag)),
    set_dawn_and_dusk: ({ campaign, dawn, dusk }, tag) => {
      if (!parts.isGm(campaign)) return denied;
      const row = tables.campaigns!.find((c) => c.id === campaign)!;
      const units = parts.units(campaign);
      const hour = (v: unknown) => Number.isInteger(v) && Number(v) >= 0;
      const none = (dawn ?? null) === null && (dusk ?? null) === null;
      if (!none && !(hour(dawn) && hour(dusk) && Number(dawn) < Number(dusk) && Number(dusk) < units.day!)) return no('Dawn must come before dusk, both within one day.');
      const { dawnAndDusk: _was, ...others } = settingsOf(campaign);
      const kept = hoursToKeep(none ? null : ({ dawn, dusk } as Hours), parts.clock(campaign), settingsOf(campaign), time(campaign), units);
      const settings = kept ? { ...others, dawnAndDusk: kept } : others;
      if (JSON.stringify(settings.dawnAndDusk) !== JSON.stringify(_was)) parts.write('campaigns', row, { settings }, tag, {});
      return { data: campaign, error: null };
    },
    pay_town_night: (args, tag) => parts.allOrNothing(() => payDue(args, tag)),
    town_nights_due: ({ campaign, as_player = null }) => {
      const gm = parts.isGm(campaign);
      const reader = as_player === null ? parts.me() : gm ? as_player : undefined;
      const mayRead = (a: Row | undefined): a is Row =>
        !!a && (a.kind ?? 'pc') === 'pc' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active' && ((gm && as_player === null) || ((a.owner_type ?? 'user') === 'user' && a.owner_user_id === reader));
      if (!parts.isMember(campaign)) return { data: [], error: null };
      const told = tables.actors!.flatMap((a) => {
        const room = mayRead(a) ? liveRooms(campaign).find((r) => r.actor_id === a.id) : undefined;
        const price = room ? sumOf(room.id) : null;
        return room && price && inTown(room) ? [{ actor_id: a.id, room_id: room.id, name: room.name, price, dusk: next(campaign, parts.clock(campaign), 'dusk') }] : [];
      });
      return { data: structuredClone(told), error: null };
    },
  };
  return { rpcs, moved, undoRefusal, payUndoRefusal, duskAfter: (campaign: unknown, at: number) => next(campaign, at, 'dusk'), dawnAfter: (campaign: unknown, at: number) => next(campaign, at, 'dawn') };
}
