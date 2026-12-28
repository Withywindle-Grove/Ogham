// Hidden here (DT3 of docs/specs/dungeon-turn.md; #949; frame 82-3 of
// design/mockups/december/82-dungeon-exploration-sitting-a.html, approved 2026-12-10 with dxa-22 and dxa-23; stories 30
// to 37). The GM's pop-up for the party's place: the pack's hidden routes from here and the place's hazards, each with
// its chance and die where the pack gives one and the app's bare eye (ds-2: closed, hidden from the players; open,
// shown), then who searched here on which turn. No Found or Nothing buttons: the GM tells the find in the story.
//   * A route's eye runs DT-A's `way.reveal` (the GM's, logged); its toast's Undo hides it again. Shown, the players'
//     Move on gains the way (campaign_ways_on) and the GM's own Move on stops marking it hidden (moveOnWays.ts). The
//     eye turns at the tap, before the database answers (`useEyeTaps`; #2315).
//   * A hazard's eye is the eye of the row of the place's book text that describes it (its `row`; bookRowEyes.tsx), so it
//     and the row's own eye on the card are one (#2346). A hazard with no such row has nothing to show, and its eye says
//     so. One whose row is a table stands open while a row of it is shown; its rows are shown and hidden on the card. A look shown before #2346 (an old piece) keeps the eye open, and a tap takes it back.
// Opened by a small button (`HiddenHereButton`) on the GM's place page: always in a dungeon (#952), elsewhere only where
// the pack hides a way or gives a hazard (`onlyWhereHidden`, #1669), so a way can be shown in every way of exploring.
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { revealWay } from '../modules/expedition/dungeonTurn.ts';
import { HIDDEN_HERE_WORDS, hidesSomething, loadHiddenHere, searchChance, searchedLines, withShown, type HiddenHazard, type HiddenRoute } from '../modules/expedition/hiddenHere.ts';
import type { PlayerAction } from '../modules/expedition/playerActions.ts';
import { hidePiece, type GroupPlace } from '../modules/expedition/placePlay.ts';
import { DiceWords } from '../ui/dice.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { EyeToggle, StackedButton, WarningLine } from '../ui/parts.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useBookRowEyes } from './bookRowEyes.tsx';
import { useLogChanged } from './campaignLog.tsx';
import { useEyeTaps } from './eyeTaps.tsx';
import { registry } from './services.ts';
import { useTapGlow } from './tapGlow.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import './HiddenHere.css';

/** What the pop-up shows while it reads, when it can't, and when it has read. */
export type HiddenHereState =
  | { kind: 'reading' }
  | { kind: 'failed' }
  | {
      kind: 'read';
      routes: readonly HiddenRoute[];
      routeChance: string | null;
      hazards: readonly HiddenHazard[];
      searched: readonly string[];
    };

/** What is read of the place: its hazards as its book has them, without what the players are shown of them (`withShown`). */
type ReadHere = Omit<Extract<HiddenHereState, { kind: 'read' }>, 'hazards'> & { hazards: Parameters<typeof withShown>[0]; appearances: Parameters<typeof withShown>[1] };

/**
 * The pop-up as drawn (82-3), but with no title and no place over it (#1745): words in, taps out. `counter` the party's place ("1. Gate hall"); `onRoute` and
 * `onHazard` a tap on an eye (shown or hidden as it is now); `blockedHazard` the hazard whose eye was just tapped with
 * nothing to show, whose why stands under it (the line in a pop-up, 06 rule 4).
 */
export function HiddenHereSheet({
  counter,
  state,
  blockedHazard = null,
  onRoute,
  onHazard,
  onClose,
  preview = false,
  glowClass = (className) => className,
}: {
  counter: string;
  state: HiddenHereState;
  blockedHazard?: string | null;
  /** An eye's wrapper class by its row's key: the reveal glow after its tap (page 92 part 2, 92-6). */
  glowClass?: (className: string, key: string) => string;
  onRoute: (route: HiddenRoute) => void;
  onHazard: (hazard: HiddenHazard) => void;
  onClose: () => void;
  preview?: boolean;
}) {
  // A sheet from the foot on a phone, a card from 700 px (the 375 px rules: a pop-up becomes a sheet).
  return (
    <SheetScope.Provider value>
      <Dialog label={HIDDEN_HERE_WORDS.title} over={counter} firstRow={null} onClose={onClose} preview={preview}>
        {state.kind === 'reading' && <p role="status">{HIDDEN_HERE_WORDS.reading}</p>}
        {state.kind === 'failed' && <p role="alert">{HIDDEN_HERE_WORDS.notRead}</p>}
        {state.kind === 'read' && (
          <>
            {state.routes.length + state.hazards.length === 0 ? (
              <p className="hidden-here__none">{HIDDEN_HERE_WORDS.nothing}</p>
            ) : (
              <ul className="hidden-here__rows">
                {state.routes.map((route) => (
                  <li key={route.routeId} className="hidden-here__row">
                    <span className="hidden-here__text">
                      <b>{route.title}</b>, {plainLinks(route.detail)}
                      {state.routeChance && (
                        <>
                          {', '}
                          <DiceWords>{state.routeChance}</DiceWords>
                        </>
                      )}
                    </span>
                    <span className={glowClass('hidden-here__eye', route.routeId)}>
                      <EyeToggle label={HIDDEN_HERE_WORDS.show(route.title)} shown={route.shown} onChange={() => onRoute(route)} />
                    </span>
                  </li>
                ))}
                {state.hazards.map((hazard) => (
                  <li key={hazard.key} className="hidden-here__row">
                    <span className="hidden-here__text">
                      <b>{hazard.name}</b>
                      {hazard.trigger && `, ${plainLinks(hazard.trigger)}`}
                      {hazard.chance && (
                        <>
                          {`, ${HIDDEN_HERE_WORDS.springs} `}
                          <DiceWords>{hazard.chance}</DiceWords>
                        </>
                      )}
                    </span>
                    <span className={glowClass('hidden-here__eye', hazard.key)}>
                      <EyeToggle label={HIDDEN_HERE_WORDS.show(hazard.name)} shown={hazard.shown} onChange={() => onHazard(hazard)} />
                    </span>
                    {blockedHazard === hazard.key && (
                      <div className="hidden-here__why">
                        <WarningLine>{hazard.table ? HIDDEN_HERE_WORDS.tableRow : HIDDEN_HERE_WORDS.noRow}</WarningLine>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <ul className="hidden-here__searched">{state.searched.length === 0 ? <li>{HIDDEN_HERE_WORDS.noOneSearched}</li> : state.searched.map((line) => <li key={line}>{line}</li>)}</ul>
          </>
        )}
      </Dialog>
    </SheetScope.Provider>
  );
}

/**
 * The button that opens it, the closed eye at the left of its word (#1133 B, I2; Francis, 2026-12-17: "eye shut"; ds-2's
 * "hidden from the players", the eye its pop-up's rows use), as Knowledge and Rules beside it.
 */
export function HiddenHereButton({ onOpen }: { onOpen: () => void }) {
  return <StackedButton icon="eye-shut" label={HIDDEN_HERE_WORDS.open} className="hidden-here__open" onClick={onOpen} />;
}

/**
 * The GM's Hidden here for a group's visit (`row`, the place page's GroupPlace: its place from a pack, its old pieces with
 * whether this group sees each). `setting` the setting's common player actions (Search's chance for a route);
 * `nameOf` a character's name by id; `stepAt` the mode's count at a clock ("turn 12"), null where it counts none.
 * The button and, once tapped, the pop-up; `onChanged` after a change, so the page reads its pieces again.
 */
export function GmHiddenHere({
  db,
  user,
  campaignId,
  row,
  setting,
  nameOf,
  stepAt,
  onlyWhereHidden = false,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  row: GroupPlace;
  setting: readonly PlayerAction[];
  nameOf: (actorId: string) => string | null;
  stepAt: (clockSeconds: number) => string | null;
  /** No button where the pack hides nothing here; a failed read keeps it, and its pop-up says so. */
  onlyWhereHidden?: boolean;
  onChanged: () => void;
}) {
  const show = useToast();
  const tip = useBlockedSheet();
  const { glow, glowClass } = useTapGlow();
  const routeEyes = useEyeTaps(tip.explain);
  const logChanged = useLogChanged();
  const [open, setOpen] = useState(false);
  const [opening, setOpening] = useState(0);
  const [state, setState] = useState<Exclude<HiddenHereState, { kind: 'read' }> | ReadHere>({ kind: 'reading' });
  const [blocked, setBlocked] = useState<string | null>(null);
  const place = row.place;
  const pack = place?.pack ?? null;

  // The card's own row eyes, read while the pop-up is open.
  const rowEyes = useBookRowEyes({ db, user, campaignId, at: open && place ? { placeId: place.id, group: row.group, opening } : null, explain: tip.explain });

  // Asked once a place, never again on a step of the clock.
  const packKey = pack ? `${pack.packId}:${pack.entryId}` : '';
  const [hides, setHides] = useState<{ key: string; any: boolean } | null>(null);
  useEffect(() => {
    if (!onlyWhereHidden || !pack) return;
    let current = true;
    void hidesSomething(db, pack).then((any) => current && setHides({ key: packKey, any: any !== false }));
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack's place
  }, [db, onlyWhereHidden, packKey]);

  // Read on opening, and again after each change here (`tick`).
  const [tick, setTick] = useState(0);
  // A read asked before a tap's own answer would show the eye as it was: only the newest read counts.
  const reads = useRef(0);
  useEffect(() => {
    if (!open || !place || !pack) return;
    const newest = reads;
    const mine = ++newest.current;
    void loadHiddenHere(db, campaignId, { id: place.id, packId: pack.packId, entryId: pack.entryId }).then((found) => {
      if (newest.current !== mine) return;
      setState(
        found
          ? { kind: 'read', routes: found.routes, routeChance: searchChance(setting), hazards: found.hazards, appearances: found.appearances, searched: searchedLines(found.searches, nameOf, stepAt) }
          : { kind: 'failed' },
      );
    });
    return () => {
      newest.current++;
    };
  }, [open, tick, db, campaignId, place, pack, setting, nameOf, stepAt]);

  const changed = () => {
    onChanged();
    logChanged();
    setTick((n) => n + 1);
  };

  // On/off (page 92 part 2, nfg-7g, 92-6): no toast; the eye glows once, a second tap hides it; the log keeps the Undo.
  function toggleRoute(route: HiddenRoute) {
    if (!pack) return;
    const send = (shown: boolean) => runCommand(registry, db, user, revealWay, { campaignId, packId: pack.packId, route: route.routeId, label: route.label, shown });
    void routeEyes.tap(route.routeId, route.shown, send, (shown) => {
      reads.current++;
      setState((was) => (was.kind === 'read' ? { ...was, routes: was.routes.map((r) => (r.routeId === route.routeId ? { ...r, shown } : r)) } : was));
      changed();
    });
  }

  // It turns at the tap: the row's eye by `useEyeTaps`, an old look by `place.hidePiece`'s own change (#2315). Open, it
  // closes all that the players read of the hazard, but for the rows of a table.
  async function toggleHazard(hazard: HiddenHazard) {
    if (hazard.lookShown === null && (hazard.row === null || hazard.table)) return setBlocked(hazard.key);
    setBlocked(null);
    if (hazard.row !== null && !hazard.table && (hazard.lookShown === null || rowEyes.eyes?.shown(hazard.row, null))) rowEyes.eyes?.onToggle(hazard.row, null);
    if (hazard.lookShown === null) return;
    const result = await runCommand(registry, db, user, hidePiece, { campaignId, row, piece: { id: hazard.lookShown } });
    onChanged();
    if (!result.ok) return show({ text: result.message, error: true });
    glow(hazard.key);
  }

  // Which rows are open is not known until a read of them succeeds: no eye is drawn shut on a guess (#1962).
  const eyes = rowEyes.eyes;
  const drawn: HiddenHereState =
    state.kind !== 'read' ? state : !eyes && state.hazards.some((h) => h.row !== null) ? { kind: rowEyes.failed ? 'failed' : 'reading' } : { ...state, routes: state.routes.map((r) => ({ ...r, shown: routeEyes.asked.get(r.routeId) ?? r.shown })), hazards: withShown(state.hazards, state.appearances, row.pieces, (rowId) => (eyes?.shownOf(rowId) ?? 0) > 0) };
  // A hazard's eye glows as its row's own does.
  const eyeClass = (className: string, key: string) => {
    const rowId = state.kind === 'read' ? state.hazards.find((h) => h.key === key)?.row : null;
    return glowClass(rowId && eyes ? eyes.glowClass(className, rowId, null) : routeEyes.glowClass(className, key), key);
  };
  if (onlyWhereHidden && !(hides?.key === packKey && hides.any)) return null;
  return (
    <>
      <HiddenHereButton
        onOpen={() => {
          // A refusal known at once (92-8): the stacked button gives no element, so the centred pop-up.
          if (!pack) return tip.explain(HIDDEN_HERE_WORDS.handMade, '');
          setState({ kind: 'reading' });
          setBlocked(null);
          setOpening((n) => n + 1);
          setOpen(true);
        }}
      />
      {open && place && (
        <HiddenHereSheet counter={place.name} state={drawn} blockedHazard={blocked} onRoute={toggleRoute} onHazard={(hazard) => void toggleHazard(hazard)} onClose={() => setOpen(false)} glowClass={eyeClass} />
      )}
      {tip.sheet}
    </>
  );
}
