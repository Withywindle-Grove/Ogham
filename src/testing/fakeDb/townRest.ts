// The stand-in's copy of a character's rest in a town (#2273; …_town_2273_rest.sql): who rests, the GM's change of the end,
// what each night and each full day gave, the way back, and the reads. ./townNights.ts calls it as the clock moves. Held to the
// database by townRest.scenario.ts, townRestUndo.scenario.ts and townRestHidden.scenario.ts (src/testing/scenarios/). The
// copies, checked by the function-lineage check:
// mirrors: private.dawn_rest from 20270102001990_town_middle_repairs.sql
// mirrors: private.write_town_rest from 20270102001990_town_middle_repairs.sql
// mirrors: private.take_back_town_rests from 20270102001940_town_2274_heal.sql
// mirrors: private.town_rest_rules from 20270102001900_town_2273_rest.sql
// mirrors: private.town_rest_heals from 20270102001900_town_2273_rest.sql
// mirrors: private.full_day_rest from 20270102001900_town_2273_rest.sql
// mirrors: private.full_day_end from 20270102001900_town_2273_rest.sql
// mirrors: private.town_to_rest_in from 20270102001900_town_2273_rest.sql
// mirrors: private.rest_to_change from 20270102001900_town_2273_rest.sql
// mirrors: public.rest_in_town from 20270102001900_town_2273_rest.sql
// mirrors: public.set_town_rest_end from 20270102001900_town_2273_rest.sql
// mirrors: public.end_town_rest from 20270102001900_town_2273_rest.sql
// mirrors: public.town_rest_for_players from 20270102001900_town_2273_rest.sql
// mirrors: public.town_rests_for_gm from 20270102001900_town_2273_rest.sql
import { readBetweenAdventures } from '../../modules/expedition/betweenAdventures.ts';
import { townNightHeal } from '../../modules/expedition/townNight.ts';
import { campaignChoices } from './entriesInPlay.ts';
import type { LifestylesIn } from './townLifestyle.ts';
import type { LineAs } from './townNights.ts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Result = { data: unknown; error: { message: string; code?: string; details?: string } | null };

const no = (message: string, code = 'P0001'): Result => ({ data: null, error: { message, code } });
const denied = no("You don't have permission to do that.", '42501');
const CHANGED = "That's changed since. Undo the later change first.";
const isLive = (row: Row) => (row.ended_by ?? null) === null && row.undone !== true;
const byId = (a: Row, b: Row) => (String(a.id) < String(b.id) ? -1 : 1);

export interface RestParts<Tag> {
  living: LifestylesIn;
  me(): string | null;
  isGm(campaign: unknown): boolean;
  readerOf(campaign: unknown, who: unknown, asPlayer: unknown): string | undefined;
  guestOf(campaign: unknown, actor: unknown): Row | undefined;
  whereOf(campaign: unknown, actor: unknown): { town: Row } | null;
  sharersOf(room: Row): unknown[];
  rulesSets(campaign: unknown): Row[];
  clock(campaign: unknown): number;
  dayOf(campaign: unknown): number;
  /** private.next_dawn_or_dusk. */
  dawnAfter(campaign: unknown, at: number): number;
  before(tag: Tag): unknown;
  untagged(tag: Tag, command: string): Result | null;
  /** Writes a change of a row, or a new row (`patch` null), and its line of the log. */
  write(table: 'town_rests' | 'town_rest_gains', row: Row, patch: Row | null, tag: Tag, as: LineAs): void;
  allOrNothing(run: () => Result): Result;
}
/** A dawn, or the end of a full day between two dawns. */
export interface RestStop {
  at: number;
  what: 'dawn' | 'rest';
}

export function townRest<Tag>(tables: Tables, parts: RestParts<Tag>) {
  const rests = () => tables.town_rests!;
  const gains = () => tables.town_rest_gains!;
  const live = (campaign: unknown) => rests().filter((r) => r.campaign_id === campaign && isLive(r));
  const townOf = (campaign: unknown, actor: unknown): unknown => parts.whereOf(campaign, actor)?.town.id ?? null;
  const fullDay = (campaign: unknown) => readBetweenAdventures(parts.rulesSets(campaign), campaignChoices(tables, campaign)).fullDayRest;
  const fullDayEnd = (campaign: unknown, began: number) => parts.dawnAfter(campaign, began + parts.dayOf(campaign) - 1);
  const now = () => new Date().toISOString();
  const made = (row: Row): Row => ({ id: crypto.randomUUID(), undone: false, created_by: parts.me(), created_at: now(), updated_at: now(), ...row });

  /** private.town_to_rest_in. */
  const canRestIn = (campaign: unknown, actor: unknown): unknown => {
    const town = townOf(campaign, actor);
    const hasRoom = tables.town_rooms!.some((r) => r.town_id === town && isLive(r) && (r.actor_id === actor || parts.sharersOf(r).includes(actor)));
    return town !== null && hasRoom ? town : null;
  };

  /** The ends of full days that the clock passes. */
  const stops = (campaign: unknown, from: number, to: number): RestStop[] =>
    [...new Set(live(campaign).filter((r) => r.kind === 'day').map((r) => Number(r.ends_seconds)))].filter((at) => at > from && at <= to).map((at) => ({ at, what: 'rest' as const }));

  /** Whether the night that ends at this dawn had a bed. None, when the room was lost in this rest: not paid for by dusk, or its paid
   *  nights ran out. One who left a room by their own choice rests on. */
  const hadBed = (rest: Row, at: number): boolean => {
    const rooms = tables.town_rooms!.filter((r) => r.town_id === rest.town_id && r.undone !== true);
    const shares = (room: Row, test: (share: Row) => boolean) =>
      room.actor_id === rest.actor_id || tables.town_room_shares!.some((s) => s.room_id === room.id && s.actor_id === rest.actor_id && s.undone !== true && test(s));
    const stood = (row: Row) => (row.ended_by ?? null) === null || Number(row.ended_seconds) === at;
    const lost = (r: Row) => ['unpaid', 'over'].includes(String(r.ended_by)) && Number(r.ended_seconds) >= Number(rest.began_seconds) && Number(r.ended_seconds) < at;
    return rooms.some((r) => stood(r) && shares(r, stood)) || !rooms.some((r) => lost(r) && shares(r, (s) => (s.ended_by ?? null) === null || Number(s.ended_seconds) === Number(r.ended_seconds)));
  };

  /** private.dawn_rest and private.write_town_rest at one stop. */
  const pass = (campaign: unknown, { at, what }: RestStop, undo: boolean, tag: Tag) => {
    const day = parts.dayOf(campaign);
    for (const rest of live(campaign).sort(byId)) {
      if ((what === 'rest' && !(rest.kind === 'day' && Number(rest.ends_seconds) <= at)) || (undo && Number(rest.began_seconds) >= at)) continue;
      const here = townOf(campaign, rest.actor_id) === rest.town_id;
      const over = rest.kind === 'sleep' || Number(rest.ends_seconds) <= at;
      const slept = gains().some((g) => g.actor_id === rest.actor_id && g.what === 'night' && !g.undone && Math.floor(Number(g.at_seconds) / day) === Math.floor(at / day));
      const gave: [string, unknown][] = [];
      if (here && what === 'dawn' && !slept && hadBed(rest, at)) gave.push(['night', townNightHeal(parts.rulesSets(campaign), campaignChoices(tables, campaign), parts.living.wayOf(campaign, rest.actor_id) ?? null)]);
      if (here && over && rest.kind === 'day') gave.push(['day', fullDay(campaign)?.heal ?? null]);
      if (here && !over && gave.length === 0) continue;
      const as: LineAs = { type: 'town.restNight', request: crypto.randomUUID(), reason: JSON.stringify({ rest: { who: rest.actor_id, what: gave.at(-1)?.[0] ?? (here && over ? 'over' : 'left') } }) };
      for (const [kind, heal] of gave) parts.write('town_rest_gains', made({ campaign_id: campaign, rest_id: rest.id, actor_id: rest.actor_id, town_id: rest.town_id, at_seconds: at, what: kind, heal, used: false, prepared: false }), null, tag, as);
      if (!here || over) parts.write('town_rests', rest, { ended_by: here ? 'over' : 'left', ended_seconds: at }, tag, as);
    }
  };

  const laterGains = (campaign: unknown, backTo: number) =>
    gains().filter((g) => g.campaign_id === campaign && !g.undone && Number(g.at_seconds) > backTo).sort((a, b) => Number(b.at_seconds) - Number(a.at_seconds) || (String(a.what) < String(b.what) ? -1 : 1));
  /** The rests that a dawn ended since, each with the line that did it. */
  const endedSince = (campaign: unknown, backTo: number) =>
    rests().filter((r) => r.campaign_id === campaign && !r.undone && (r.ended_by ?? null) !== null && r.ended_by !== 'gm' && Number(r.ended_seconds) > backTo)
      .sort((a, b) => Number(b.ended_seconds) - Number(a.ended_seconds) || byId(a, b))
      .flatMap((rest) => {
        const line = tables.events!.filter((e) => e.target_table === 'town_rests' && e.target_id === rest.id && e.type === 'town.restNight' && 'ended_by' in ((e.after ?? {}) as Row) && !tables.events!.some((v) => v.reverts_event_id === e.id)).at(-1);
        return line ? [{ rest, line }] : [];
      });

  /** Why an Undo that takes the clock back to `backTo` is refused, if it is: private.take_back_town_rests with `strict`. */
  const undoRefusal = (campaign: unknown, backTo: number): string | null => {
    if (laterGains(campaign, backTo).some((g) => g.used === true || g.prepared === true)) return CHANGED;
    const resting = new Set(live(campaign).map((r) => r.actor_id));
    for (const { rest } of endedSince(campaign, backTo)) {
      if (resting.has(rest.actor_id)) return CHANGED;
      resting.add(rest.actor_id);
    }
    return null;
  };

  /** private.take_back_town_rests. */
  const takeBack = (campaign: unknown, backTo: number, strict: boolean, tag: Tag) => {
    const as = (reverting: Row | undefined): LineAs => ({ type: 'event.undo', request: crypto.randomUUID(), ...(reverting ? { reverting } : {}) });
    for (const gain of laterGains(campaign, backTo)) parts.write('town_rest_gains', gain, { undone: true }, tag, as(tables.events!.find((e) => e.target_table === 'town_rest_gains' && e.target_id === gain.id && !e.before)));
    for (const { rest, line } of endedSince(campaign, backTo)) {
      if ((!strict && Number(rest.began_seconds) > backTo) || live(campaign).some((r) => r.actor_id === rest.actor_id)) continue;
      parts.write('town_rests', rest, { ended_by: null, ended_seconds: null }, tag, as(line));
    }
  };

  /** Why a person's Undo of a rest is refused, if it is: private.town_rest_rules. `madeRows`: the changes that made a row. */
  const restUndoRefusal = (changes: readonly Row[], madeRows: readonly Row[]): string | null => {
    const gone = new Set(madeRows.filter((e) => e.target_table === 'town_rests').map((e) => e.target_id));
    if (gains().some((g) => gone.has(g.rest_id) && !g.undone)) return CHANGED;
    for (const change of changes) {
      const was = change.target_table === 'town_rests' && !madeRows.includes(change) ? rests().find((r) => r.id === change.target_id) : undefined;
      if (!was) continue;
      const next: Row = { ...was, ...(change.before as Row | null) };
      if (!isLive(next)) continue;
      const at = parts.clock(next.campaign_id);
      const other = rests().some((r) => r.actor_id === next.actor_id && r.id !== next.id && isLive(r) && !gone.has(r.id));
      const past = next.kind === 'day' && Number(next.ends_seconds) <= at;
      const slept = !isLive(was) && parts.dawnAfter(next.campaign_id, Number(was.ended_seconds ?? was.began_seconds)) <= at;
      if (other || past || slept) return CHANGED;
    }
    return null;
  };

  const start = ({ campaign, actor, how }: Row, tag: Tag): Result => {
    const guest = parts.guestOf(campaign, actor);
    if (!guest) return denied;
    const before = parts.before(tag);
    // The same request again: its rest, for the same character alone.
    if (before) return { data: rests().find((r) => r.id === before && r.actor_id === actor)?.id ?? null, error: null };
    if (how !== 'sleep' && how !== 'day') return no("That isn't a way to rest.");
    const town = canRestIn(campaign, actor);
    if (town === null) return no(`${String(guest.name)} has no room in this town. Nothing changed.`, 'GR427');
    if (how === 'day' && !fullDay(campaign)) return no('This setting has no full day of rest. Nothing changed.', 'GR427');
    const had = live(campaign).find((r) => r.actor_id === actor);
    if (had?.town_id === town) return no(`${String(guest.name)} is resting already. Nothing changed.`, 'GR427');
    const untagged = parts.untagged(tag, 'town.restHere');
    if (untagged) return untagged;
    const at = parts.clock(campaign);
    const as: LineAs = { type: 'town.restHere', reason: JSON.stringify({ rest: { who: actor, kind: how } }) };
    if (had) parts.write('town_rests', had, { ended_by: 'left', ended_seconds: at }, tag, as);
    const row = made({ campaign_id: campaign, actor_id: actor, town_id: town, kind: how, began_seconds: at, ends_seconds: how === 'day' ? fullDayEnd(campaign, at) : null, ended_by: null, ended_seconds: null });
    parts.write('town_rests', row, null, tag, as);
    return { data: row.id, error: null };
  };

  /** What the GM alone changes on a live rest. */
  const change = (type: string, patchOf: (rest: Row, at: number) => Row | Result | null) => ({ campaign, rest: id, ...args }: Row, tag: Tag): Result => {
    if (!parts.isGm(campaign)) return denied;
    if (parts.before(tag)) return { data: id, error: null };
    const rest = live(campaign).find((r) => r.id === id);
    if (!rest) return no('That rest is over. Nothing changed.', 'GR427');
    const patch = patchOf({ ...rest, asked: args.ends }, parts.clock(campaign));
    if (!patch) return { data: id, error: null };
    if ('error' in patch) return patch as Result;
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    parts.write('town_rests', rest, patch, tag, { type, reason: JSON.stringify({ rest: { who: rest.actor_id } }) });
    return { data: id, error: null };
  };
  const setEnd = change('town.restUntil', ({ kind, asked, ends_seconds }, at) => {
    if (kind !== 'day') return no('A sleep ends at dawn. Nothing changed.', 'GR427');
    if ((asked ?? null) === null || Number(asked) <= at) return no('That time is past. Nothing changed.', 'GR427');
    return Number(asked) === Number(ends_seconds) ? null : { ends_seconds: asked };
  });
  const end = change('town.endRest', (_rest, at) => ({ ended_by: 'gm', ended_seconds: at }));

  const told = (rest: Row, campaign: unknown): Row => ({ id: rest.id, kind: rest.kind, began: rest.began_seconds, ends: rest.ends_seconds ?? parts.dawnAfter(campaign, parts.clock(campaign)) });
  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    rest_in_town: (args, tag) => parts.allOrNothing(() => start(args, tag)),
    set_town_rest_end: (args, tag) => parts.allOrNothing(() => setEnd(args, tag)),
    end_town_rest: (args, tag) => parts.allOrNothing(() => end(args, tag)),
    town_rest_for_players: ({ campaign, who, as_player }) => {
      const town = parts.readerOf(campaign, who, as_player) === undefined ? null : townOf(campaign, who);
      if (town === null) return { data: null, error: null };
      const rest = live(campaign).find((r) => r.actor_id === who && r.town_id === town);
      const can = !rest && canRestIn(campaign, who) !== null;
      const day = can ? fullDay(campaign) : null;
      const at = parts.clock(campaign);
      return { data: { mine: rest ? told(rest, campaign) : null, sleep: can ? parts.dawnAfter(campaign, at) : null, day: day ? { ends: fullDayEnd(campaign, at), text: day.text } : null }, error: null };
    },
    town_rests_for_gm: ({ campaign }) => ({
      data: parts.isGm(campaign)
        ? tables.actors!.flatMap((a) => live(campaign).filter((r) => r.actor_id === a.id && townOf(campaign, a.id) === r.town_id).map((r) => ({ ...told(r, campaign), actor_id: a.id, town_id: r.town_id })))
        : [],
      error: null,
    }),
  };
  return { rpcs, live, stops, pass, takeBack, undoRefusal, restUndoRefusal };
}
export type TownRest<Tag> = ReturnType<typeof townRest<Tag>>;
