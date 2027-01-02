// Relocate party, on the GM's page of a place read ahead (#2387; mbm-2 to mbm-4; docs/specs/big-test-repairs.md, BT8): a
// tap reads the ways on and opens "Turns of travel" on the suggested number. With 1 turn or more the move is the time
// strip's own (`SceneMover.move`, as Move on), so lights, reminders and the encounter check follow it and one Undo takes
// it all back; with 0 it is Where now?'s, at once, no time. A split party's group goes at once, with no pop-up (97-G37).
// A lock on the way is not asked about, and stays as it is.
import { useRef, useState, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import type { ChangeTarget } from '../core/undo.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { thenWords } from '../modules/expedition/moveOn.ts';
import { hexEnteredOf, intoNoneOf, methodChangeOf, throughOf } from '../modules/expedition/moveOnRows.ts';
import type { MoveOnRead } from '../modules/expedition/moveOnWays.ts';
import { loadPlaceChain, type ChainEntry } from '../modules/expedition/placeRules.ts';
import { placeOf, type PackPlace } from '../modules/expedition/placeTree.ts';
import { MOST_TURNS, turnsBetween } from '../modules/expedition/turnsBetween.ts';
import type { WayMode } from '../modules/library/routes.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { TurnsOfTravel } from '../ui/TurnsOfTravel.tsx';
import { RULES_UNREAD } from './bookRequests.tsx';
import { MOVE_ON_NO_STRIP, MOVE_ON_UNREAD } from './MoveOn.tsx';
import { useSceneMoveCheck, useSceneMoveMethod, useSceneMover } from './sceneMove.tsx';

interface RelocateAsked {
  db: Db;
  /** The place read ahead; null: none. */
  reading: PackPlace | null;
  /** The button's words ("Relocate party", "Relocate Group 2"). */
  words: string;
  split: boolean;
  /** Says why the party can't be moved now, and answers true; false: it can. */
  refused: () => boolean;
  /** How the group explores here, and the campaign's lengths of time (null: not read). */
  mode: WayMode;
  units: TimeUnits | null;
  places: readonly PackPlace[] | null;
  /** The chain of the place read ahead; empty while it is read. */
  chain: readonly ChainEntry[];
  readWays: () => Promise<MoveOnRead | null>;
  explain: (title: string, why: string) => void;
  /** Sets the group down there at once, with no time; answers whether it moved. */
  setDown: (at: PackPlace) => Promise<boolean>;
  /** After a move with time: the group's marker in the room, on a dungeon level with a grid. */
  mark: (at: PackPlace) => Promise<{ name: string; target: ChangeTarget | null } | null>;
}

export function useRelocate({ db, reading, words, split, refused, mode, units, places, chain, readWays, explain, setDown, mark }: RelocateAsked): { tap: () => Promise<void>; sheet: ReactNode } {
  const show = useToast();
  const sceneMover = useSceneMover();
  const check = useSceneMoveCheck();
  const method = useSceneMoveMethod();
  // One at a time: held while the ways are read, and from a move until the page has the party's new place.
  const busy = useRef(false);
  const [asked, setAsked] = useState<{ at: PackPlace; ways: MoveOnRead | null; suggested: number } | null>(null);
  // The question goes with its page: Back to the Scene, another place, or the party moved on another device.
  if (asked && asked.at !== reading) setAsked(null);

  const once = async (work: () => Promise<unknown>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await work();
    } finally {
      busy.current = false;
    }
  };
  const suggest = (ways: MoveOnRead, at: PackPlace, lengths: TimeUnits) =>
    ways.here.packId === at.packId
      ? turnsBetween(ways, at.entryId, mode, lengths, (id) => {
          const place = placeOf(places ?? [], at.packId, id);
          return !!place?.off && !place.known;
        })
      : { turns: 0, through: null };

  const tap = async () => {
    if (!reading || busy.current || refused()) return;
    if (split) return once(() => setDown(reading));
    if (!units) return explain(RULES_UNREAD, '');
    await once(async () => {
      const ways = await readWays();
      if (!ways) show({ text: MOVE_ON_UNREAD, error: true });
      setAsked({ at: reading, ways, suggested: ways ? suggest(ways, reading, units).turns : 0 });
    });
  };

  const travel = async (at: PackPlace, turns: number, had: MoveOnRead | null) => {
    const strip = sceneMover();
    if (!strip) return explain(MOVE_ON_NO_STRIP, '');
    // What the move brings is read from the ways and the place: a read that failed is tried again, never left out.
    const [ways, far] = await Promise.all([had ?? readWays(), chain.length > 0 ? [...chain] : loadPlaceChain(db, at.packId, at.entryId)]);
    if (!ways || !far || !units) return show({ text: MOVE_ON_UNREAD, error: true });
    const into = { ...ways, farChains: new Map([[at.entryId, far]]) };
    const through = throughOf(ways, suggest(ways, at, units).through);
    await strip.move(
      {
        to: { placeId: ways.farEnds.get(at.entryId)?.placeId ?? null, packId: at.packId, entryId: at.entryId, name: at.name, number: at.key },
        time: { value: turns, unit: 'turn' },
        extraTurns: 0,
        way: null,
        throughCheck: through?.check ?? null,
        intoNone: intoNoneOf(into, at.entryId),
        hex: hexEnteredOf(into, at.entryId),
        method: methodChangeOf(into, at.entryId, method),
        opens: null,
        then: thenWords(intoNoneOf(into, at.entryId) && !through ? null : check, through?.words),
        after: () => mark(at),
      },
      () => setAsked(null),
    );
  };

  const go = (turns: number) => {
    if (!asked || refused()) return;
    const { at, ways } = asked;
    void once(async () => {
      if (turns > 0) return travel(at, turns, ways);
      if (await setDown(at)) setAsked(null);
    });
  };

  return {
    tap,
    sheet: asked && asked.at === reading && <TurnsOfTravel suggested={asked.suggested} most={MOST_TURNS} words={words} onGo={go} onClose={() => setAsked(null)} />,
  };
}
