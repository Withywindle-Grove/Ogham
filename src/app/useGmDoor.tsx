// A tap on a door of the GM's dungeon map, wired (SB21; pts-16 to pts-19, pts-32 to pts-34; #1793): the door's pop-up
// (src/ui/DoorPopUp.tsx), and what each button sends. A door the pack hides is Secret, and Reveal shows its way
// (way.reveal); any other has one of five states (door.setState), kept by its way of the pack, or by its own number where
// no way names it. It closes at once once the change is in; the log has the Undo. A refused tap leaves it open and says
// why: the database asks for the key (Lock) and for the state the GM saw. One that another device changed meanwhile
// closes, for its buttons are no longer the door's. A door that players still can't know of after a Reveal says so.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { exploredOn } from '../modules/expedition/bigMap.ts';
import { doorName, roomBeyond, roomsBeside, sightsAfter, staysHidden, waysToShow, type StaysHidden } from '../modules/expedition/doorChange.ts';
import { doorChanges, doorStandsOpen, type DoorIs } from '../modules/expedition/doors.ts';
import { doorHere } from '../modules/expedition/doorsStanding.ts';
import { DOOR_CHANGED_WORDS, revealWay, setDoorState } from '../modules/expedition/dungeonTurn.ts';
import type { MapKeyRow } from '../modules/expedition/mapKey.ts';
import { namedLinesOf } from '../modules/expedition/wayLines.ts';
import { loadKeysHeld, WAY_WORDS } from '../modules/expedition/wayStates.ts';
import { DoorPopUp, DOOR_STATE_WORDS, type DoorAct, type DoorShown } from '../ui/DoorPopUp.tsx';
import type { MapDoors } from '../ui/MapDoors.tsx';
import { loadCampaignPacksAndEntries } from './campaignSetting.ts';
import type { MapRead } from './dungeonMapRead.ts';
import type { PartyMemberShown } from './PartyFigures.tsx';
import { registry } from './services.ts';
import { SubjectRules } from './SubjectRules.tsx';

const GO_THROUGH = 'To go through, hold the party’s marker and put it down on the other side.';

/** Why players can't be told of a door, in the GM's words. `joins`: a hidden way's two places by name. `lines`: the lines
 *  of the book whose eyes show the ways that hold it back (#2437). */
function whyHidden(reason: StaysHidden, joins: (way: string) => readonly string[], lines: readonly { line: string; place: string }[]): string {
  if (reason.why === 'open way') return `The map’s file marks it as secret, but the adventure has it as an open way, so there is nothing to reveal. ${GO_THROUGH}`;
  if (reason.why === 'no way') return `The adventure doesn’t say which way it is, so the app can’t show it to the players. ${GO_THROUGH}`;
  const [from, to] = joins(reason.ways[0]!);
  const where = from && to ? ` between ${from} and ${to}` : from ? ` at ${from}` : '';
  const named = lines.map(({ line, place }) => `“${line}” at ${place}`).join(', or ');
  if (reason.ways.length === 1) {
    const what = `The adventure also hides a way${where}, and doesn’t say which door is its own. It may be this one, so`;
    return named ? `${what} players can’t see this door until they have that way. To show it, tap the eye of its line in the book: ${named}.` : `${what} the app can’t show this door to the players: only you tell them.`;
  }
  const what = `The adventure also hides ${reason.ways.length} ways${where && `, one of them${where}`}, and doesn’t say which doors are theirs. This may be one, so`;
  return named ? `${what} players can’t see this door until they have them all. Lines in the book whose eye shows one: ${named}.` : `${what} the app can’t show this door to the players: only you tell them.`;
}

/** The level's doors as the map draws and taps them. */
export interface GmDoors extends MapDoors {
  doors: readonly (MapDoors['doors'][number] & { shown: DoorShown })[];
  popUp: ReactNode;
}

export function useGmDoor({ db, user, campaignId, read, index, keyOf, party, explain, changed }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  read: MapRead | null;
  /** The level shown. */
  index: number;
  keyOf: (entryId: string) => readonly MapKeyRow[];
  /** Whose figures stand over the rule on doors. */
  party: readonly PartyMemberShown[];
  explain: (title: string, why: string, button?: Element | null) => void;
  /** Something changed: the map reads again. */
  changed: () => void;
}): GmDoors {
  const level = read?.levels.levels[index] ?? null;
  const grid = level?.grid ?? null;
  const [tapped, setTapped] = useState<{ gridId: string; door: number } | null>(null);
  const [popUpTop, setPopUpTop] = useState<number | null>(null);
  /** The tap whose change is being sent. */
  const sending = useRef<typeof tapped>(null);
  const here = read && level && grid ? grid.doors.map((_, i) => doorHere(level, read.levels.packDoors, read.doors, i)) : [];
  const nameOf = (number: string | null) => (level && keyOf(level.entryId).find((row) => row.number === number)?.name) || null;
  const named = (door: number) => (level ? doorName(roomsBeside(level, door).flatMap((number) => nameOf(number) ?? []), level.name) : '');
  const doors = here.map((d, door) => {
    const shown: DoorShown = d.secret ? 'secret' : d.state;
    const name = `${named(door)}, ${DOOR_STATE_WORDS[shown].toLowerCase()}`;
    return { shown, name: name.charAt(0).toUpperCase() + name.slice(1), pick: () => grid && setTapped({ gridId: grid.id, door }) };
  });
  const picked = tapped && tapped.gridId === grid?.id && tapped.door < here.length ? tapped.door : null;
  const door = picked === null ? null : here[picked]!;

  // A locked door's key, by its id: a help, so one that can't be read leaves the line out.
  const packId = read?.levels.packId ?? '';
  const keyId = door && !door.secret && door.state === 'locked' ? door.keyId : null;
  const [key, setKey] = useState<{ id: string; name: string; carriers: string } | null>(null);
  useEffect(() => {
    if (!keyId) return;
    let live = true;
    void loadKeysHeld(db, campaignId, packId, [keyId]).then((held) => {
      const found = held?.get(keyId);
      if (live) setKey(found?.name ? { id: keyId, name: found.name, carriers: WAY_WORDS.carriers(found.carriers) } : null);
    });
    return () => {
      live = false;
    };
  }, [db, campaignId, packId, keyId, read]);

  if (!read || !level || !grid || picked === null || !door) return { doors, picked: null, popUpTop: null, popUp: null };

  const changes = door.secret ? [] : doorChanges(door.state, { hasLock: door.hasLock, under: door.under });
  const { levels: dungeon, moves, radii, doors: kept } = read;
  const sights = (after: { stands: boolean } | { reveals: readonly string[] }) => sightsAfter({ dungeon, level, kept, moves, radii, door: picked, ...after });

  /** Sends the change; what went wrong, else null. */
  async function send(to: DoorIs | null): Promise<string | null> {
    if (!level || !grid || picked === null || !door) return null;
    if (to) {
      const which = door.way ? { route: door.way } : { route: '', at: { gridId: grid.id, door: picked } };
      const done = await runCommand(registry, db, user, setDoorState, { campaignId, packId, ...which, state: to, seen: door.state, sights: sights({ stands: doorStandsOpen(to) }), label: named(picked) });
      return done.ok ? null : done.message;
    }
    const reveals = waysToShow(level, picked, dungeon.shownWays);
    for (const route of reveals) {
      const done = await runCommand(registry, db, user, revealWay, { campaignId, packId, route, label: nameOf(roomBeyond(level, picked, exploredOn(moves, grid.id))) ?? '', shown: true, sights: sights({ reveals }) });
      if (!done.ok) return done.message;
    }
    return null;
  }

  async function act(what: DoorAct, button: Element) {
    if (!level || picked === null || !door) return;
    // A second tap on the same pop-up is an impatient one; on another door's, it gets an answer.
    if (sending.current) return sending.current === tapped ? undefined : explain('The last door is still being saved', 'Tap again in a moment.', button);
    const toShow = what === 'reveal' ? waysToShow(level, picked, dungeon.shownWays) : [];
    const stays = what === 'reveal' ? staysHidden(level, picked, new Set([...dungeon.shownWays, ...toShow])) : null;
    const whyStays = async (reason: StaysHidden) => {
      // The kept copy that the page has: no lines are named when it can't be read.
      const book = reason.why === 'held' ? await loadCampaignPacksAndEntries(db, user.id, campaignId) : null;
      const lines = reason.why === 'held' && book ? reason.ways.flatMap((way) => namedLinesOf(book.entries, packId, way)) : [];
      return whyHidden(reason, (way) => dungeon.packDoors.get(way)?.joins ?? [], lines);
    };
    if (what === 'reveal' && toShow.length === 0) {
      if (stays) explain('This door stays secret', await whyStays(stays), button);
      return;
    }
    sending.current = tapped;
    const wrong = await send(what === 'reveal' ? null : (changes.find((c) => c.id === what)?.to ?? null));
    sending.current = null;
    const stale = wrong === DOOR_CHANGED_WORDS;
    // The pop-up may be another door's by now.
    if (!wrong || stale) setTapped((now) => (now === tapped ? null : now));
    if (wrong) explain(wrong, '', stale ? null : button);
    else if (stays) explain('Players still can’t see this door', await whyStays(stays));
    changed();
  }

  return {
    doors,
    picked,
    popUpTop,
    popUp: (
      <DoorPopUp
        state={door.secret ? 'secret' : door.state}
        lockKey={key && key.id === keyId ? key : null}
        rules={<SubjectRules db={db} userId={user.id} campaignId={campaignId} subject="door" label="Doors rule" party={party} />}
        acts={door.secret ? ['reveal'] : changes.map((c) => c.id)}
        onAct={(what, button) => void act(what, button)}
        onClose={() => setTapped(null)}
        onTop={setPopUpTop}
      />
    ),
  };
}
