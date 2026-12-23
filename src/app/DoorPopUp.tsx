// A door's pop-up (DT4, #950; docs/specs/dungeon-turn.md, "A door", user stories 38-42; frame 82-8 of
// design/mockups/december/82-dungeon-exploration-sitting-a.html, approved 2026-12-10). The GM's: the door between two
// places, titled by its state, the setting's four Doors actions (doors.ts); a tap on one asks who (the characters at the
// door, the first chosen), shows its chance with its die (la-12) or "No roll", and for Force it and Pick the lock asks
// Opens / Stays shut. Opens keeps the door open and Spike it open spikes it, each at once through `door.setState`,
// logged, with Undo (hard rule 10); Stays shut and Listen record nothing (the GM tells the story). No accent: the
// answers are the GM's, as on Move on's "Do they get through?". The four actions sit in two equal columns and the chance
// line starts with its die (82-8; review fix round of PR 973). A locked door names its key and who in the party carries
// it, as Move on's locked step does (Francis, 11 Dec 2026, ⚑ of #950; `KeyLine`, 69-10).
// Mounted by nothing yet: "Door…" in the GM's Player Actions and the door on the map (spec dungeon-maps) open it; the
// list "Door…" asks first (82 critique finding 6) has no frame (see #950's pr-text).
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { readEntry } from '../modules/library/entryRead.ts';
import { readRoute } from '../modules/library/routes.ts';
import { doorActionsOf, doorStateOf, DOOR_WORDS, loadDoorStates, type DoorAction, type DoorActionId } from '../modules/expedition/doors.ts';
import { setDoorState, type DoorState } from '../modules/expedition/dungeonTurn.ts';
import type { PlayerAction } from '../modules/expedition/playerActions.ts';
import { loadRouteIds } from '../modules/expedition/renamedWays.ts';
import { loadKeysHeld, loadWayStates, WAY_WORDS } from '../modules/expedition/wayStates.ts';
import { dieOf, RollRow } from '../ui/dice.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { KeyLine } from '../ui/MoveOnParts.tsx';
import { ButtonRow } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged, useLogVersion } from './campaignLog.tsx';
import { registry } from './services.ts';
import { whyNotUndone } from './undoWords.ts';
import './DoorPopUp.css';

/** Why the pop-up can't read the door (a toast; the pop-up then closes). */
export const DOOR_UNREAD = "Couldn't read this door. Check your connection and try again.";

/** The pop-up as drawn (82-8): words in, taps out. `onSet` gets the state and who tried (null: no one chosen). */
export function DoorPopUp({
  counter,
  state,
  actions,
  characters,
  onSet,
  onClose,
  preview = false,
  first = null,
  lock = null,
}: {
  counter: string;
  state: DoorState;
  actions: readonly DoorAction[];
  /** The characters at the door, in the party's order. */
  characters: readonly string[];
  onSet: (state: DoorState, who: string | null) => void;
  onClose: () => void;
  /** In place, for the gallery (Dialog's preview). */
  preview?: boolean;
  /** The action chosen as it opens (the layout page's frames). */
  first?: DoorActionId | null;
  /** A locked door's key and who carries it ("Wren carries it."); shown only while the door is locked. Null: no key named. */
  lock?: { key: string; carriers: string | null } | null;
}) {
  const [chosen, setChosen] = useState<DoorActionId | null>(first);
  const [who, setWho] = useState<string | null>(characters[0] ?? null);
  const action = actions.find((a) => a.id === chosen) ?? null;
  const choose = (id: DoorActionId) => {
    const picked = actions.find((a) => a.id === id);
    // Spike it open spikes the door at once, with Undo (hard rule 10); the others ask who first.
    if (picked?.answers === 'spikes') onSet('spiked', null);
    else setChosen(id);
  };
  return (
    <Dialog label={DOOR_WORDS.title(state)} over={counter} onClose={onClose} preview={preview} wide>
      <div className="door-pop">
        {state === 'locked' && lock && <KeyLine keyName={lock.key} carriers={lock.carriers} />}
        <ButtonRow label="What they do" options={actions.map((a) => ({ value: a.id, label: a.name }))} value={chosen} onChange={choose} grid />
        {action && (
          <>
            {characters.length > 0 && (
              <>
                <p className="door-pop__question">{DOOR_WORDS.who(action.name)}</p>
                <ButtonRow label={DOOR_WORDS.who(action.name)} options={characters.map((c) => ({ value: c, label: c }))} value={who} onChange={setWho} small />
              </>
            )}
            <div className="door-pop__chance">
              <RollRow die={action.chance?.die ? dieOf(action.chance.die) : null}>{DOOR_WORDS.chance(action.id, action.chance)}</RollRow>
            </div>
            {action.answers === 'opens' && (
              <ButtonRow
                label="Does it open?"
                options={[
                  { value: 'opens', label: DOOR_WORDS.opens },
                  { value: 'shut', label: DOOR_WORDS.staysShut },
                ]}
                value={null}
                onChange={(v) => (v === 'opens' ? onSet('open', who) : onClose())}
                answers
              />
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}

/**
 * The door's pop-up, wired: the door `route` of `packId` between `here` and `there`, its state read afresh each time
 * (what the GM recorded, else Move on's Yes on its lock, else as the pack has it), set through `door.setState` with a
 * toast and Undo. A change to a state it has already closes the pop-up and records nothing.
 */
export function DoorWiring({
  db,
  user,
  campaignId,
  packId,
  route,
  here,
  there,
  characters,
  actions,
  groupsHere,
  onClose,
}: {
  db: Db;
  /** The GM: the command and its Undo are the GM's alone. */
  user: CurrentUser;
  campaignId: string;
  packId: string;
  /** The route's pack id: a route of `type` "door" (or "secret", once shown). */
  route: string;
  /** The place the party is at, in a sentence ("the landing"); null: the counter names the far place alone. */
  here: string | null;
  /** The place beyond ("3. Chapel"). */
  there: string;
  characters: readonly string[];
  /** The setting's common player actions (`readPlayerActions`). */
  actions: readonly PlayerAction[];
  /** The party's groups at the door: only those in them count as carrying the key (as on Move on). Absent: the whole party. */
  groupsHere?: ReadonlySet<number>;
  onClose: () => void;
}) {
  const show = useToast();
  const logChanged = useLogChanged();
  // A change in the log (an Undo there, or another device) reads the door again.
  const version = useLogVersion();
  const [state, setState] = useState<DoorState | null>(null);
  const [lock, setLock] = useState<{ key: string; carriers: string | null } | null>(null);
  const [read, setRead] = useState(0);
  const busy = useRef(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      const routes = loadRouteIds(db, packId);
      const [entry, doors, ways] = await Promise.all([readEntry(db, { packId, kind: 'route', entryId: route }), loadDoorStates(db, campaignId, packId, routes), loadWayStates(db, campaignId, packId, routes)]);
      if (!live) return;
      const found = entry.kind === 'found' ? readRoute(route, entry.row.data) : null;
      if (!found || !doors || !ways) {
        show({ text: DOOR_UNREAD, error: true });
        onClose();
        return;
      }
      const keyId = found.locked?.keyItemId ?? null;
      // The key's line is a help, not the door: a key that can't be read, or that no pack names, leaves the line out.
      const key = keyId ? ((await loadKeysHeld(db, campaignId, packId, [keyId], groupsHere))?.get(keyId) ?? null) : null;
      if (!live) return;
      setLock(key?.name ? { key: key.name, carriers: WAY_WORDS.carriers(key.carriers) } : null);
      setState(doorStateOf(found, doors.get(route) ?? null, ways.open.has(route)));
    })();
    return () => {
      live = false;
    };
    // onClose and show are the caller's and the host's; the door is read again only when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, campaignId, packId, route, read, version]);

  if (state === null) return null;
  const door = `the door to ${there}`;

  async function set(to: DoorState, who: string | null) {
    if (busy.current) return;
    if (to === state) return onClose();
    busy.current = true;
    const result = await runCommand(registry, db, user, setDoorState, { campaignId, packId, route, state: to, label: door });
    busy.current = false;
    logChanged();
    if (!result.ok) return show({ text: result.message, error: true });
    onClose();
    show({
      text: to === 'spiked' ? DOOR_WORDS.spiked(who, door) : DOOR_WORDS.opened(who, door),
      onUndo: () =>
        void (result.target ? undoLatest(registry, db, user, campaignId, setDoorState.name, result.target) : Promise.resolve({ kind: 'nothing' as const })).then((undone) => {
          setRead((n) => n + 1);
          logChanged();
          const notUndone = whyNotUndone(undone);
          if (notUndone) show({ text: notUndone, error: true });
        }),
    });
  }

  return <DoorPopUp counter={DOOR_WORDS.between(here, there)} state={state} actions={doorActionsOf(actions)} characters={characters} lock={lock} onSet={(to, who) => void set(to, who)} onClose={onClose} />;
}
