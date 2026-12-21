// The town switches as the campaign keeps them (M5b step 6.0; ruled 2026-11-03, sw-1 … sw-4; townSwitches.ts is the
// pure part). campaigns.out_day and campaigns.active_night (supabase/migrations/20261104110000_m5b_6_0_town_switches.sql):
// every member reads them, only the GM changes them (row-level security, "campaigns: GM edits"). One or the other
// (sm-1, 2026-11-14): turning one on turns the other off in the same line. Each flip is one
// Simple log line with Undo; the morning's reset is its own Simple line (town.reset); Start downtime's reset (today:
// End expedition, which puts the campaign into Downtime) is done by the database in the same change, so its line and
// its Undo carry it.
import { defineCommand, failed, fromWrite, isGm, ok, requestIdOf, type ChangeTarget, type CommandResult, type CurrentUser, type RunMeta } from '../../core/commands.ts';
import { taggedDb } from '../../core/eventTags.ts';
import type { Db } from '../../core/supabase.ts';
import { SWITCHES_OFF, type TownSwitches } from './townSwitches.ts';
import { activeNightSentence, outDaySentence, townResetSentence } from './clockLog.ts';

type Flip = { campaignId: string; on: boolean };

/**
 * The campaign's own row (FX3-15, #938): the two switches are fields of it, so each flip's Undo is on it; play.ts's
 * campaign changes (the calendar's start, the season, travelling in darkness) are on it too.
 */
export const campaignRow = (input: { campaignId: string }): ChangeTarget => ({ table: 'campaigns', id: input.campaignId });
const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);

/** The campaign's switches; null when they can't be read. */
export async function loadTownSwitches(db: Db, campaignId: string): Promise<TownSwitches | null> {
  const found = await db.from('campaigns').select('out_day, active_night').eq('id', campaignId).maybeSingle();
  if (found.error) return null;
  if (!found.data) return { ...SWITCHES_OFF };
  return { outDay: found.data.out_day === true, activeNight: found.data.active_night === true };
}

/**
 * The columns a flip writes (sm-1, the sun and moon tile: one or the other, never both). On writes both, its own on
 * and the other off, in one update: one log line, and its Undo gives both back. Off writes only its own. A campaign
 * left with both on from before the rule reads as both until the GM next turns either on.
 */
export function flipWrite(which: 'outDay' | 'activeNight', on: boolean): { out_day?: boolean; active_night?: boolean } {
  if (!on) return which === 'outDay' ? { out_day: false } : { active_night: false };
  return which === 'outDay' ? { out_day: true, active_night: false } : { out_day: false, active_night: true };
}

/** Out and about today (sw-1, sm-1): the GM's, on (Active tonight off) or off. */
export const setOutDay = defineCommand({
  name: 'town.outDay',
  describe: outDaySentence,
  target: (input: Flip) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (input) => campaignRow(input),
  run: async (db, _user, input) => fromWrite(await db.from('campaigns').update(flipWrite('outDay', input.on)).eq('id', input.campaignId).select('id')),
});

/** Active tonight (sw-1, sm-1): the GM's, on (Out and about today off) or off. */
export const setActiveNight = defineCommand({
  name: 'town.activeNight',
  describe: activeNightSentence,
  target: (input: Flip) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (input) => campaignRow(input),
  run: async (db, _user, input) => fromWrite(await db.from('campaigns').update(flipWrite('activeNight', input.on)).eq('id', input.campaignId).select('id')),
});

/**
 * The morning's reset (sw-3): both switches off when a move of the clock reaches the next morning. Its own Simple line
 * ("Out and about ended · morning"), with Undo. Gives back whether anything was on (false: nothing to reset, no line).
 */
export const resetTownSwitches = defineCommand({
  name: 'town.reset',
  describe: townResetSentence,
  target: (input: { campaignId: string }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  // Nothing on: nothing changed, and no line (nor a row).
  wrote: (input, reset: boolean) => (reset ? campaignRow(input) : null),
  run: async (db, _user, input): Promise<CommandResult<boolean>> => {
    const was = await loadTownSwitches(db, input.campaignId);
    if (!was) return failed("Couldn't read the town switches. Try again.");
    // Always ask the database, so a refusal shows as one; a change that changes nothing isn't logged.
    const done = fromWrite(await db.from('campaigns').update({ out_day: false, active_night: false }).eq('id', input.campaignId).select('id'));
    return done.ok ? ok(was.outDay || was.activeNight) : done;
  },
});

/**
 * The first part number of the reset written inside a step's request: past any part the step's own requests use (the
 * clock, the camps, a crossing's method), so a repeat of the step matches each request with its own.
 */
const RESET_PART = 100;

/**
 * The morning's reset inside a step of time's own request (CS2, ap5-2; #1070): both switches off, after the clock has
 * moved, through a tag of its own (town.reset, Simple) that carries the step's request id. The log keeps the reset's own
 * line (sw-3), and the step's one Undo puts the switches back with the clock. Nothing on: nothing changes, and no line.
 * `db` is the step's tagged connection; gives back the database's error, or null.
 */
export async function resetInStep(db: Db, campaignId: string, meta: RunMeta | undefined): Promise<{ code?: string; message: string } | null> {
  const tagged = taggedDb(db, { type: resetTownSwitches.name, level: 'simple', requestId: requestIdOf(meta), part: RESET_PART });
  // As the reset on its own (`fromWrite`): a write that matched no row is a refusal, not done (review of #1101, nit 2).
  const { data, error } = await tagged.from('campaigns').update({ out_day: false, active_night: false }).eq('id', campaignId).select('id');
  if (error) return error;
  return data?.length ? null : { code: '42501', message: '' };
}

export const TOWN_COMMANDS = [setOutDay, setActiveNight, resetTownSwitches] as const;
