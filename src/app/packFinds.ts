// What is new on a character's Pack (K20b of docs/plans/dec-6-the-whole-pack-tab.md; page 45, approved 2026-11-26), read
// for the Pack tab and shared with K18c, K18d and K19b, which need the same entries; and the scroll hold's anchor row.
// Moved out of PackScreen.tsx (local review of #158, finding 4), unchanged but for the read's two halves (finding 3).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import { findsSince, loadFindsRead, markFindsSeen, type FindEntry, type FindsRead } from '../modules/characters/findsSeen.ts';
import { readClock } from '../modules/expedition/clock.ts';
import { loadClockNow } from '../modules/expedition/lightPlay.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { coinLine, denominationsOf } from '../modules/inventory/coinWords.ts';
import { loadCarriers, loadInventory, type InventoryLine } from '../modules/inventory/inventory.ts';
import { secondsAt, whenWords } from '../modules/inventory/stashHistory.ts';
import type { PlayersShared } from '../modules/expedition/sceneForPlayers.ts';
import { useLogVersion } from './campaignLog.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';

/** "Got it" did not reach the server (p45-17, p45-24): what failed, and no more. */
export const FINDS_NOT_MARKED = 'Couldn’t mark these as seen.';

/** What is new on a character's Pack (K20b; K20a's `findsSince`), for its own player. */
export interface PackFinds {
  character: CharacterRef;
  /** K20a's entries, newest first; empty once "Got it" is written. */
  entries: FindEntry[];
  /** An arrival's time in the stash's words ("today", "day 3"; with no campaign clock, the date). */
  when: (at: string) => string;
}

/** What `packFindsOf` needs from the server: K20a's read, the campaign's clock and its settings. */
export interface PackFindsRead {
  read: FindsRead;
  clock: number | null;
  settings: Awaited<ReturnType<typeof loadCampaignSettings>>;
}

/**
 * The server half (finding 3: a host starts it beside its own reads): K20a's read of the log (`loadFindsRead`), for the
 * character's own player only (the GM, his own character and his view as the player too: ⚑ F5's lean); null for anyone
 * else, before the log is read, or when it can't be read.
 */
export async function readPackFinds(db: Db, user: CurrentUser, campaignId: string, characterId: string, stored?: StoredLog): Promise<PackFindsRead | null> {
  const [read, clock, settings] = await Promise.all([
    loadFindsRead(db, campaignId, characterId, (character) => markFindsSeen.allowed(user, character), stored?.shared.finds(characterId)),
    stored ? stored.now : loadClockNow(db, campaignId),
    loadCampaignSettings(db, campaignId),
  ]);
  return read ? { read, clock, settings } : null;
}

/** The device's half: K20a's entries against the lines the host has just read, and the day each arrival came. */
export function packFindsOf({ read, clock, settings }: PackFindsRead, lines: readonly InventoryLine[], rulesSets: readonly Record<string, unknown>[]): PackFinds {
  const entries = findsSince({
    character: { id: read.character.id, ownerUserId: read.character.ownerUserId, purseId: read.purseId },
    gmUserIds: read.gmUserIds,
    events: read.events,
    lines,
    seenAt: read.seenAt,
  });
  // The day an arrival came, as the stash's history says it (K14): by the campaign's clock where it has one.
  const seqAt = new Map(read.events.map((e) => [e.createdAt, e.seq] as const));
  const units = campaignUnits(settings, rulesSets);
  const when = (at: string) => {
    const today = new Date(at).toDateString() === new Date().toDateString();
    const seq = seqAt.get(at);
    const seconds = clock === null || seq === undefined ? null : secondsAt({ seq }, read.clocks, clock);
    if (clock === null || seconds === null) return whenWords({ day: null, date: at, today });
    const day = readClock(seconds, units).day;
    return whenWords({ day, date: at, today: day === readClock(clock, units).day });
  };
  return { character: read.character, entries, when };
}

/** Both halves at once, for a host that has its lines already (K18c, K18d, K19b). */
export async function loadPackFinds(
  db: Db,
  user: CurrentUser,
  campaignId: string,
  characterId: string,
  lines: readonly InventoryLine[],
  rulesSets: readonly Record<string, unknown>[],
): Promise<PackFinds | null> {
  const read = await readPackFinds(db, user, campaignId, characterId);
  return read && packFindsOf(read, lines, rulesSets);
}

/**
 * The store half of what is new (perf P3b, #727; a player's own screen): the campaign store's shared readers and its
 * clock. With it only the log's lines (outside the store, pa-9), the campaign's settings and the setting rules (outside)
 * are read; the character, its mark, the people, its purse, the lines and the carriers come from the store.
 */
export interface StoredFinds extends StoredLog {
  shared: PlayersShared;
}

/** What the log's half takes from the store (#809): the answer's `finds` reader and its clock, kept through a prediction. */
export interface StoredLog {
  shared: Pick<PlayersShared, 'finds'>;
  now: number;
}

/** What the Player screen's card needs beside K20a's entries (K18c): the givers' names and the coin's words. */
export interface PlayerFinds extends PackFinds {
  /** A carrier's actor id to its name, for "From Moss" (the card's `words.names`). */
  names: ReadonlyMap<string, string>;
  /** Coin as the coin line says it (`coinLine`), never the book's printed words. */
  coinWords: (coins: Record<string, number>) => string;
  /** When this was read: the card's "when" words are said against it, taken here, never while drawing (cs-24). */
  readAt: string;
}

/**
 * The server half of a find card off the Pack (#809): K20a's read, the setting's rules and when they were read. Read
 * again only when the log may have changed; the lines and the carriers it is said against may change in between.
 */
interface PlayerFindsRead {
  found: PackFindsRead;
  rulesSets: readonly Record<string, unknown>[];
  readAt: string;
}

/** The server half (`PlayerFindsRead`): null for anyone but the character's own player, or when a read fails. */
async function readPlayerFinds(db: Db, user: CurrentUser, campaignId: string, characterId: string, stored?: StoredLog): Promise<PlayerFindsRead | null> {
  const [found, setting] = await Promise.all([readPackFinds(db, user, campaignId, characterId, stored), loadCampaignSetting(db, user.id, campaignId)]);
  return found && setting ? { found, rulesSets: setting.rulesSets, readAt: new Date().toISOString() } : null;
}

/** The device's half of a find card: the server half against the lines and the carriers as they stand. Pure. */
function playerFindsOf(read: PlayerFindsRead, lines: readonly InventoryLine[], carriers: readonly { actorId: string | null; name: string }[]): PlayerFinds {
  const denominations = denominationsOf(read.rulesSets);
  return {
    ...packFindsOf(read.found, lines, read.rulesSets),
    names: new Map(carriers.flatMap((c) => (c.actorId ? [[c.actorId, c.name] as const] : []))),
    coinWords: (coins) => coinLine(denominations, coins),
    readAt: read.readAt,
  };
}

/**
 * Everything a find card off the Pack needs, read together (the Player screen's, K18c; the Scene's, K18d): null for
 * anyone but the character's own player, or when a read fails.
 */
export async function loadPlayerFinds(db: Db, user: CurrentUser, campaignId: string, characterId: string, stored?: StoredFinds): Promise<PlayerFinds | null> {
  const [read, inventory, carriers] = await Promise.all([
    readPlayerFinds(db, user, campaignId, characterId, stored),
    stored ? stored.shared.inventory : loadInventory(db, campaignId),
    stored ? stored.shared.carriers : loadCarriers(db, campaignId),
  ]);
  return read && inventory && carriers ? playerFindsOf(read, inventory.lines, carriers) : null;
}

/**
 * One read of what is new for `characterId` (null reads nothing), for a host: the Player screen (`usePackFinds`) and
 * the Scene's card (`useSceneFinds`). Null until read, and on a failed read. The second value empties the entries at
 * once, after "Got it" is written and before the next read brings the same.
 *
 * Off the store (`stored` undefined) everything is read again at each log version. On it (a player's own screen, perf
 * P3b; `stored` null until the store's first answer), the log's half is read again only when the Scene's slice brings
 * an answer: each answer is a new `finds` reader, while a tap's prediction (P7a) keeps it and changes only the lines
 * (#809). On a prediction the entries are worked out again from what is already read, against the lines as shown.
 */
export function usePlayerFinds(db: Db, user: CurrentUser, campaignId: string, characterId: string | null, stored: StoredFinds | null | undefined): [PlayerFinds | null, () => void] {
  const logVersion = useLogVersion();
  const offStore = stored === undefined;
  const readKey = offStore ? logVersion : 0;
  // What the log's read takes from the store: the answer's `finds` reader and its clock, the same through a prediction.
  const answerFinds = stored?.shared.finds;
  const answerNow = stored?.now;
  const fromAnswer = useMemo((): StoredLog | null | undefined => {
    if (offStore) return undefined;
    return answerFinds && answerNow !== undefined ? { shared: { finds: answerFinds }, now: answerNow } : null;
  }, [offStore, answerFinds, answerNow]);
  const [read, setRead] = useState<{ read: PlayerFindsRead; own: { lines: readonly InventoryLine[]; carriers: readonly { actorId: string | null; name: string }[] } | null } | null>(null);
  const [emptied, setEmptied] = useState<PlayerFindsRead | null>(null);
  useEffect(() => {
    if (fromAnswer === null) return;
    let current = true;
    const load = async () => {
      if (!characterId) return null;
      if (fromAnswer) {
        const half = await readPlayerFinds(db, user, campaignId, characterId, fromAnswer);
        return half && { read: half, own: null };
      }
      const [half, inventory, carriers] = await Promise.all([readPlayerFinds(db, user, campaignId, characterId), loadInventory(db, campaignId), loadCarriers(db, campaignId)]);
      return half && inventory && carriers ? { read: half, own: { lines: inventory.lines, carriers } } : null;
    };
    load().then(
      (next) => current && setRead(next),
      () => current && setRead(null),
    );
    return () => {
      current = false;
    };
  }, [db, user, campaignId, characterId, readKey, fromAnswer]);
  const lines = read?.own ? read.own.lines : stored?.shared.inventory?.lines;
  const carriers = read?.own ? read.own.carriers : stored?.shared.carriers;
  const finds = useMemo(() => {
    if (!read || !lines || !carriers) return null;
    const made = playerFindsOf(read.read, lines, carriers);
    return emptied === read.read ? { ...made, entries: [] } : made;
  }, [read, lines, carriers, emptied]);
  const seen = useCallback(() => setEmptied(read?.read ?? null), [read]);
  return [characterId ? finds : null, seen];
}

/**
 * The Player screen's one read of what is new for its character (K19b's count and K18c's card), read beside the
 * inventory, the carriers and the rules (`usePlayerFinds`), so a find sent while the screen is open and "Got it" on any
 * tab both reach it. `character` null reads nothing (the GM's view as the player, #158 ⚑ 4), nor does anyone's but the
 * character's own player's (piece D: no read, no count). Null until read, for anyone else, and on a failed read (no
 * count, never a failed screen). `stored` (a player's own screen, perf P3b): the store half from the campaign store
 * (null until its first read).
 */
export function usePackFinds(
  db: Db,
  user: CurrentUser,
  campaignId: string,
  character: { id: string; ownerUserId: string | null } | null,
  stored?: StoredFinds | null,
): [PlayerFinds | null, () => void] {
  // Only the character's own player reads (piece D): for anyone else there is no read and no count.
  const characterId = character && character.ownerUserId === user.id ? character.id : null;
  return usePlayerFinds(db, user, campaignId, characterId, stored);
}

/**
 * The row the reader's eye is on: the list row or group heading nearest the middle of the screen, and where it is now.
 * A new row is never chosen, since the GM's Undo may take it away.
 */
export function anchorIn(list: HTMLElement | null): { el: Element; top: number; atTop: boolean } | null {
  if (!list || typeof window === 'undefined') return null;
  const eye = window.innerHeight / 2;
  let best: { el: Element; top: number; off: number } | null = null;
  for (const el of list.querySelectorAll('.pack__group-head, .pack__rows > li')) {
    if (el.querySelector('.pack__new')) continue;
    const box = el.getBoundingClientRect();
    if (box.bottom <= 0 || box.top >= window.innerHeight) continue;
    const off = box.top <= eye && box.bottom >= eye ? 0 : Math.min(Math.abs(box.top - eye), Math.abs(box.bottom - eye));
    if (!best || off < best.off) best = { el, top: box.top, off };
  }
  return best && { el: best.el, top: best.top, atTop: window.scrollY <= 0 };
}
