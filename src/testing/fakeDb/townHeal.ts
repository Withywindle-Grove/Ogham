// The stand-in's copy of healing at dawn in a town and of Prepare spells after a night there (#2274; …_town_2274_heal.sql).
// What each night gave is ./townRest.ts's. Held to the database by townHeal.scenario.ts, townHealUndo.scenario.ts and
// townHealHidden.scenario.ts (src/testing/scenarios/). The copies, checked by the function-lineage check:
// mirrors: private.town_heals from 20270102001180_town_2274_heal.sql
// mirrors: public.town_waking from 20270102001180_town_2274_heal.sql
// mirrors: public.heal_in_town from 20270102001180_town_2274_heal.sql
// mirrors: public.prepare_in_town from 20270102001180_town_2274_heal.sql
// mirrors: private.town_rest_gain_rules from 20270102001180_town_2274_heal.sql
import { diceRange } from '../../modules/characters/creationRules.ts';
import { nightSpellsOk } from './groupNights.ts';
import type { LineAs } from './townNights.ts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Result = { data: unknown; error: { message: string; code?: string } | null };
type Heal = Row & { heal: number | string };

const no = (message: string, code = 'P0001'): Result => ({ data: null, error: { message, code } });
const denied = no("You don't have permission to do that.", '42501');
const inOrder = (a: Row, b: Row) => Number(a.at_seconds) - Number(b.at_seconds) || (String(a.what) < String(b.what) ? 1 : String(a.what) > String(b.what) ? -1 : String(a.id) < String(b.id) ? -1 : 1);
/** private.dice_range. */
const rangeOf = (heal: unknown) => {
  const range = typeof heal === 'string' ? diceRange(heal) : null;
  return range && { least: Math.min(range.min, 9999), most: Math.min(range.max, 9999) };
};
const isNone = (value: unknown) => JSON.stringify(value ?? {}) === '{}';

export interface HealParts<Tag> {
  guestOf(campaign: unknown, actor: unknown): Row | undefined;
  before(tag: Tag): unknown[];
  untagged(tag: Tag, command: string): Result | null;
  write(table: 'actors' | 'character_play' | 'town_rest_gains', row: Row, patch: Row | null, tag: Tag, as: LineAs): void;
  allOrNothing(run: () => Result): Result;
}

export function townHeal<Tag>(tables: Tables, parts: HealParts<Tag>) {
  const gains = () => tables.town_rest_gains!;
  const nights = (actor: unknown) => gains().filter((g) => g.actor_id === actor && g.what === 'night' && g.prepared !== true && !g.undone).sort(inOrder);
  /** private.town_heals. */
  const heals = (campaign: unknown, body: Row): Heal[] => {
    if ((body.hp_current ?? null) === null) return [];
    const max = (body.hp_max ?? null) === null ? null : Number(body.hp_max);
    if (max !== null && Number(body.hp_current) >= max) return [];
    const isFull = (row: unknown) => Number((row as Row).hp_current ?? max) >= max!;
    const fullSince = (gain: Row) => {
      const made = tables.events!.find((e) => e.target_table === 'town_rest_gains' && e.target_id === gain.id && !e.before);
      return tables.events!.some((e) => e.target_table === 'actors' && e.target_id === body.id && e.before && e.after && 'hp_current' in (e.after as Row) && !e.reverts_event_id && Number(e.seq) > Number(made?.seq ?? Infinity) && (isFull(e.before) || isFull(e.after)) && !tables.events!.some((v) => v.reverts_event_id === e.id));
    };
    return gains().filter((g): g is Heal => g.campaign_id === campaign && g.actor_id === body.id && !g.used && !g.undone && (g.heal ?? null) !== null && (max === null || !fullSince(g))).sort(inOrder);
  };

  const waking = ({ campaign, who }: Row): Result => {
    const body = parts.guestOf(campaign, who);
    const open = body ? heals(campaign, body) : [];
    const prepare = !!body && nights(who).length > 0;
    if (!body || (open.length === 0 && !prepare)) return { data: null, error: null };
    return { data: { hp: body.hp_current ?? null, max: body.hp_max ?? null, heals: open.map((g) => ({ id: g.id, what: g.what, at: g.at_seconds, heal: g.heal, least: rangeOf(g.heal)?.least ?? null, most: rangeOf(g.heal)?.most ?? null })), prepare }, error: null };
  };

  const heal = ({ campaign, actor, rolls: sent }: Row, tag: Tag): Result => {
    const body = parts.guestOf(campaign, actor);
    if (!body) return denied;
    const before = parts.before(tag);
    // The same request again: its row, for the same character alone.
    if (before.length > 0) return { data: gains().filter((g) => before.includes(g.id) && g.actor_id === actor).sort(inOrder)[0]?.id ?? null, error: null };
    if (typeof sent !== 'object' || !sent || Array.isArray(sent) || isNone(sent)) return no("That healing can't be read.");
    const rolls = sent as Row;
    if ((body.hp_max ?? null) !== null && (body.hp_current ?? null) !== null && Number(body.hp_current) >= Number(body.hp_max)) return no(`${String(body.name)} has all their hit points. Nothing changed.`, 'GR427');
    const mine = heals(campaign, body).filter((g) => String(g.id) in rolls);
    let total = 0;
    for (const gain of mine) {
      const roll = rolls[String(gain.id)];
      const can = rangeOf(gain.heal) ?? { least: 0, most: 9999 };
      if (typeof gain.heal === 'number') total += gain.heal;
      else if (roll === null) return no(`Enter the roll of ${gain.heal} first. Nothing changed.`, 'GR427');
      else if (typeof roll !== 'number' || !Number.isInteger(roll) || roll < can.least || roll > can.most) return no(`${gain.heal} gives ${can.least} to ${can.most}. Nothing changed.`, 'GR427');
      else total += roll;
    }
    if (mine.length !== Object.keys(rolls).length) return no("That rest can't heal any more. Nothing changed.", 'GR427');
    const untagged = parts.untagged(tag, 'town.heal');
    if (untagged) return untagged;
    if ((body.hp_max ?? null) !== null) total = Math.min(total, Number(body.hp_max) - Number(body.hp_current));
    const as: LineAs = { type: 'town.heal', reason: JSON.stringify({ rest: { who: actor, healed: total } }) };
    if (total > 0) parts.write('actors', body, { hp_current: Number(body.hp_current) + total }, tag, as);
    for (const gain of mine) parts.write('town_rest_gains', gain, { used: true }, tag, as);
    return { data: mine[0]!.id, error: null };
  };

  const prepare = ({ campaign, actor, ready, kept: sent }: Row, tag: Tag): Result => {
    const body = parts.guestOf(campaign, actor);
    if (!body) return denied;
    const before = parts.before(tag);
    if (before.length > 0) return { data: gains().filter((g) => before.includes(g.id) && g.actor_id === actor).sort(inOrder).at(-1)?.id ?? null, error: null };
    const kept = sent ?? null;
    if (!nightSpellsOk(ready) || (kept !== null && !nightSpellsOk(kept))) return no("Those spells can't be read.");
    const open = nights(actor);
    if (open.length === 0) return no(`${String(body.name)} can prepare spells after the next night. Nothing changed.`, 'GR427');
    let play = tables.character_play!.find((p) => p.actor_id === actor);
    if ((ready as unknown[]).length === 0 && kept === null && ((play?.prepared as unknown[] | undefined) ?? []).length === 0 && (play?.chosen ?? null) === null && isNone(play?.spells_cast)) return no(`${String(body.name)} has no spells to prepare. Nothing changed.`, 'GR427');
    const untagged = parts.untagged(tag, 'town.prepareSpells');
    if (untagged) return untagged;
    const as: LineAs = { type: 'town.prepareSpells', reason: JSON.stringify({ rest: { who: actor } }) };
    if (!play) {
      play = { actor_id: actor, campaign_id: campaign, pins: [], prepared: [], chosen: null, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, rested_once: false };
      parts.write('character_play', play, null, tag, { ...as, type: 'character_play.insert', request: crypto.randomUUID() });
    }
    parts.write('character_play', play, { prepared: ready, chosen: kept, spells_cast: {}, rested_once: true }, tag, as);
    for (const night of open) parts.write('town_rest_gains', night, { prepared: true }, tag, as);
    return { data: open.at(-1)!.id, error: null };
  };

  /** Why a person's Undo is refused, if it is: private.town_rest_gain_rules. */
  const undoRefusal = (changes: readonly Row[]): string | null => {
    for (const change of changes) {
      const gain = change.target_table === 'town_rest_gains' && change.before && change.after ? gains().find((g) => g.id === change.target_id) : undefined;
      if (!gain) continue;
      if (gain.undone) return "That's changed since. Undo the later change first.";
      if ((change.before as Row).prepared === false && !isNone(tables.character_play!.find((p) => p.actor_id === gain.actor_id)?.spells_cast)) return "A spell was cast since, so the preparation can't be undone.";
    }
    return null;
  };

  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    town_waking: waking,
    heal_in_town: (args, tag) => parts.allOrNothing(() => heal(args, tag)),
    prepare_in_town: (args, tag) => parts.allOrNothing(() => prepare(args, tag)),
  };
  return { rpcs, undoRefusal };
}
