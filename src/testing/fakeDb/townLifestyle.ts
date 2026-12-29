// The stand-in's copy of the ways of living in a town (#2275; …_town_2275_lifestyle.sql): the ways in play, each character's
// pick, the day that is due and its payment, and the reads. What a dawn and the way back do is in ./townNights.ts, with the
// rooms. Held to the database by townLifestyle.scenario.ts, townLifestyleHidden.scenario.ts and townLifestyleUndo.scenario.ts
// (src/testing/scenarios/). The copies, checked by the function-lineage check:
// mirrors: private.ways_of_living from 20270102000610_town_2275_lifestyle.sql
// mirrors: private.lifestyle_covers from 20270102000610_town_2275_lifestyle.sql
// mirrors: private.lifestyles_now from 20270102000610_town_2275_lifestyle.sql
// mirrors: private.lifestyle_day_due from 20270102000610_town_2275_lifestyle.sql
// mirrors: private.ways_to_read from 20270102000610_town_2275_lifestyle.sql
// mirrors: public.pick_lifestyle from 20270102000610_town_2275_lifestyle.sql
// mirrors: public.pay_lifestyle_day from 20270102000610_town_2275_lifestyle.sql
// mirrors: public.lifestyles_for_players from 20270102000610_town_2275_lifestyle.sql
// mirrors: public.lifestyles_for_gm from 20270102000610_town_2275_lifestyle.sql
// mirrors: public.lifestyle_days_due from 20270102000610_town_2275_lifestyle.sql
import { readLifestyles, roomIsFree, type WayOfLiving } from '../../modules/expedition/lifestyles.ts';
import { campaignChoices } from './entriesInPlay.ts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Result = { data: unknown; error: { message: string; code?: string; details?: string } | null };

const no = (message: string, code = 'P0001'): Result => ({ data: null, error: { message, code } });
const denied = no("You don't have permission to do that.", '42501');
const isLive = (pick: Row) => (pick.ended_seconds ?? null) === null && pick.undone !== true;

/** The ways in play, and how each character lives now. */
export function lifestylesIn(tables: Tables, rulesSets: (campaign: unknown) => Row[]) {
  const waysOf = (campaign: unknown): WayOfLiving[] => readLifestyles(rulesSets(campaign), campaignChoices(tables, campaign)).filter((way) => way.on);
  const livePicks = (campaign: unknown): Row[] => tables.lifestyle_picks!.filter((p) => p.campaign_id === campaign && isLive(p));
  /** private.lifestyles_now: the picks whose way is in play. */
  const lives = (campaign: unknown): { pick: Row; way: WayOfLiving }[] => {
    const picks = livePicks(campaign);
    const ways = picks.length > 0 ? waysOf(campaign) : [];
    return picks.flatMap((pick) => ways.filter((way) => way.ref === pick.way).map((way) => ({ pick, way })));
  };
  const wayOf = (campaign: unknown, actor: unknown): WayOfLiving | undefined => lives(campaign).find(({ pick }) => pick.actor_id === actor)?.way;
  /** private.lifestyle_covers, for the way a character lives in now. */
  const freeFor = (campaign: unknown, actor: unknown, quality: unknown): boolean => roomIsFree(wayOf(campaign, actor)?.quality ?? null, quality);
  return { waysOf, livePicks, lives, wayOf, freeFor };
}
export type LifestylesIn = ReturnType<typeof lifestylesIn>;

export interface LifestyleParts<Tag> {
  living: LifestylesIn;
  me(): string | null;
  isGm(campaign: unknown): boolean;
  isMember(campaign: unknown): boolean;
  readerOf(campaign: unknown, who: unknown, asPlayer: unknown): string | undefined;
  guestOf(campaign: unknown, actor: unknown): Row | undefined;
  whereOf(campaign: unknown, actor: unknown): { town: Row } | null;
  clock(campaign: unknown): number;
  /** private.next_dawn_or_dusk. */
  duskAfter(campaign: unknown, at: number): number;
  before(table: 'lifestyle_picks' | 'lifestyle_days', tag: Tag): unknown;
  untagged(tag: Tag, command: string): Result | null;
  /** private.pay_service. */
  payFor(guest: Row, command: string, row: Row, seen: unknown, times: number, said: Row, tag: Tag): { reason: string } | { refusal: Result };
  /** Writes a change of a row, or a new row (`patch` null), and its line of the log. */
  write(table: 'lifestyle_picks' | 'lifestyle_days', row: Row, patch: Row | null, tag: Tag, as: { type?: string; reason?: string }): void;
  allOrNothing(run: () => Result): Result;
}

export function townLifestyle<Tag>(tables: Tables, parts: LifestyleParts<Tag>) {
  const { living } = parts;
  const pick = ({ campaign, actor, way }: Row, tag: Tag): Result => {
    const guest = parts.guestOf(campaign, actor);
    if (!guest) return denied;
    const before = parts.before('lifestyle_picks', tag);
    if (before) return { data: before, error: null };
    const picked = living.waysOf(campaign).find((w) => w.ref === way);
    if (!picked) return no("That way of living isn't here now. Nothing changed.", 'GR427');
    const untagged = parts.untagged(tag, 'lifestyle.pick');
    if (untagged) return untagged;
    const had = living.livePicks(campaign).find((p) => p.actor_id === actor);
    if (had?.way === way) return { data: null, error: null };
    const now = new Date().toISOString();
    const as = { type: 'lifestyle.pick', reason: JSON.stringify({ lifestyle: { who: actor, name: picked.name.slice(0, 120) } }) };
    if (had) parts.write('lifestyle_picks', had, { ended_seconds: parts.clock(campaign), updated_at: now }, tag, as);
    const made: Row = {
      id: crypto.randomUUID(), campaign_id: campaign, actor_id: actor, way, name: picked.name.slice(0, 200), picked_seconds: parts.clock(campaign), ended_seconds: null, undone: false,
      created_by: parts.me(), created_at: now, updated_at: now,
    };
    parts.write('lifestyle_picks', made, null, tag, as);
    return { data: made.id, error: null };
  };

  const dueOf = (actor: unknown): Row | undefined =>
    tables.lifestyle_days!.filter((d) => d.actor_id === actor && d.what === 'due' && !d.undone && parts.duskAfter(d.campaign_id, Number(d.at_seconds)) > parts.clock(d.campaign_id))
      .sort((a, b) => Number(b.at_seconds) - Number(a.at_seconds))[0];
  const inTown = (day: Row) => parts.whereOf(day.campaign_id, day.actor_id)?.town.id === day.town_id;

  const pay = ({ campaign, actor, seen_price }: Row, tag: Tag): Result => {
    const guest = parts.guestOf(campaign, actor);
    if (!guest) return denied;
    const before = parts.before('lifestyle_days', tag);
    if (before) return { data: before, error: null };
    const due = dueOf(actor);
    if (!due) return no('No day is due now. You paid nothing.', 'GR427');
    if (!inTown(due)) return no(`${String(guest.name)} isn't in that town.`);
    const paid = parts.payFor(guest, 'lifestyle.payDay', { price: due.price }, seen_price, 1, { name: String(due.name).slice(0, 120) }, tag);
    if ('refusal' in paid) return paid.refusal;
    parts.write('lifestyle_days', due, { what: 'paidLate' }, tag, { type: 'lifestyle.payDay', reason: paid.reason });
    return { data: due.id, error: null };
  };

  const toRead = (campaign: unknown): Row[] | null => {
    const ways = living.waysOf(campaign);
    return ways.length > 0 ? ways.map(({ ref, name, note, price, printed }) => ({ ref, name, note, price, printed })) : null;
  };
  const inPlay = (a: Row) => (a.kind ?? 'pc') === 'pc' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active';
  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    pick_lifestyle: (args, tag) => parts.allOrNothing(() => pick(args, tag)),
    pay_lifestyle_day: (args, tag) => parts.allOrNothing(() => pay(args, tag)),
    lifestyles_for_players: ({ campaign, who, as_player }) => {
      const ways = parts.readerOf(campaign, who, as_player) === undefined ? null : toRead(campaign);
      return { data: ways ? structuredClone({ ways, mine: living.wayOf(campaign, who)?.ref ?? null }) : null, error: null };
    },
    lifestyles_for_gm: ({ campaign }) => {
      const ways = parts.isGm(campaign) ? toRead(campaign) : null;
      const who = ways ? tables.actors!.filter((a) => a.campaign_id === campaign && inPlay(a)) : [];
      return { data: ways ? structuredClone({ ways, living: who.flatMap((a) => living.wayOf(campaign, a.id)?.ref ? [{ actor_id: a.id, ref: living.wayOf(campaign, a.id)!.ref }] : []) }) : null, error: null };
    },
    lifestyle_days_due: ({ campaign, as_player = null }) => {
      const gm = parts.isGm(campaign);
      const reader = as_player === null ? parts.me() : gm ? as_player : undefined;
      if (!parts.isMember(campaign)) return { data: [], error: null };
      const told = tables.actors!.filter((a) => a.campaign_id === campaign && inPlay(a) && ((gm && as_player === null) || ((a.owner_type ?? 'user') === 'user' && a.owner_user_id === reader))).flatMap((a) => {
        const due = dueOf(a.id);
        if (!due || !inTown(due)) return [];
        const room = tables.town_rooms!.find((r) => r.id === due.room_id && (r.ended_by ?? null) === null && !r.undone);
        return [{ actor_id: a.id, day_id: due.id, name: due.name, price: due.price, dusk: parts.duskAfter(campaign, Number(due.at_seconds)), room: room?.name ?? null }];
      });
      return { data: structuredClone(told), error: null };
    },
  };
  return { rpcs };
}
