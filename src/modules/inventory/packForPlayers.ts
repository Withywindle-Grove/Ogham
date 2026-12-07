// The Pack tab on the campaign store (perf P5, #729; docs/specs/performance-store.md, The read functions and Moving the
// screens): public.pack_for_players read once for what only the Pack tab and the party stash's screen read (the
// Carrying treasure switches, each purse's coin), each part's rows turned into what the screen uses by the same pure
// readers its own reads use (one copy each), once per answer. The screens read it through `usePack`
// (src/app/useCampaignStore.ts).
//
// What the Scene's read already sends (the lines, the stashes, the characters by name, the play row, the finds marks,
// the people, the clock) is not read again: the tab takes it from the Scene's slice (public.scene_for_players), which
// every tab of a player's own screen keeps. Outside the store (pa-9, ⚑ 14): the setting rules, the campaign's settings
// column, the log (the stash's history, the finds' log half) and pictures. The hidden charge totals are the GM's alone
// (their read rule), so the answer has none.
//
// On the store: a player's own Pack tab. Not on it in this loop (⚑ 17): the GM's Pack and his view as a player (the
// answer has no part when someone is named).
import type { Db } from '../../core/supabase.ts';
import { coinsOf, type Coins } from './purse.ts';
import { treasureSwitchesOf, type TreasureSwitch } from './treasureSwitch.ts';

/** The Pack tab's own parts as the store holds them: each as its own read gives it (named for that read). */
export interface PackForPlayers {
  /** The reader's role in the campaign as the database read it. */
  role: string;
  /** loadTreasureSwitches. */
  treasure: Map<string, TreasureSwitch>;
  /** loadPurse: a character's coin; a character whose purse the reader can't see (or has none) is not here. */
  purses: Map<string, Coins>;
  /** loadStashCoin: a stash's coin, by its place. */
  stashCoins: Map<string, Coins>;
}

type Rows = Record<string, unknown>[];

/** The answer of public.pack_for_players turned into the tab's parts, or null when it has none (someone named). Pure. */
export function packForPlayersOf(answer: { role?: unknown; parts?: unknown }): PackForPlayers | null {
  const parts = (answer.parts && typeof answer.parts === 'object' ? answer.parts : {}) as Record<string, unknown>;
  if (!Array.isArray(parts.purses)) return null;
  const rows = (name: string): Rows => (Array.isArray(parts[name]) ? (parts[name] as Rows) : []);
  const purses = rows('purses');
  return {
    role: String(answer.role ?? ''),
    treasure: treasureSwitchesOf(rows('treasure_switches') as { id: string; carrying_treasure: boolean | null }[]),
    purses: new Map(purses.flatMap((p) => (typeof p.actor_id === 'string' ? [[p.actor_id, coinsOf(p.coins)] as const] : []))),
    stashCoins: new Map(purses.flatMap((p) => (typeof p.location_id === 'string' ? [[p.location_id, coinsOf(p.coins)] as const] : []))),
  };
}

/**
 * The store's read function for the Pack tab (a StoreReader of src/core/campaignStore.ts, which a module may not
 * import, hard rule 6): as the reader, nobody named. Its refusal (⚑ 6) is 'refused'; an error, or an answer with no
 * part, is no answer (null).
 */
export async function readPackForPlayers(db: Db, campaignId: string): Promise<{ value: PackForPlayers; tick: number } | 'refused' | null> {
  const { data, error } = await db.rpc('pack_for_players', { campaign: campaignId });
  if (error || !data || typeof data !== 'object' || Array.isArray(data)) return null;
  const answer = data as Record<string, unknown>;
  if (answer.refused === true) return 'refused';
  const value = packForPlayersOf(answer);
  return value ? { value, tick: Number(answer.tick ?? 0) } : null;
}
