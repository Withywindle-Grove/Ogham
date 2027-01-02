// A player's suggestions, wired (scene-build SB16; #1690; page 97, 97-P13 to 97-P17, 97-Q5, 97-Q8). Round a group's page
// on an expedition: it opens the sheets (SuggestSheets.tsx) and sends what they say. A suggestion goes to the caller, or
// to the GM from the caller's own player and where the group has none; the database decides (sceneSuggestions.ts). For
// the caller's player it reads what stands with them (useSuggestionsRead.tsx), for the tiles at the top of the notices,
// and passes one on with one tap. A line on the dungeon map goes the same way (SB23; #1794; PlayersBigMap.tsx). It never
// moves the party. Nobody else reads anything here until they open the map, so a Scene opens with no request more.
// The caller's own map (#2390) goes this way too: `map` is what its rings need.
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { runCommand, type Command, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import type { DawnAndDusk } from '../modules/expedition/dawns.ts';
import { loadMapWays } from '../modules/expedition/placeMap.ts';
import { passOnSceneSuggestion, putAwaySceneSuggestion, sendSceneSuggestion, type Suggested } from '../modules/expedition/sceneSuggestions.ts';
import { kindOf, suggestionQuote, suggestWayRows, waitRows, type SuggestKind } from '../modules/expedition/suggestionRows.ts';
import type { WayMode } from '../modules/library/routes.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { RefreshFailedRow } from '../ui/WhereToParts.tsx';
import { usePlayerOnly } from './playerOnly.tsx';
import { PlayersSuggestionsContext, SUGGEST_WORDS, type AskedOfCaller, type MapSuggestView, type PlayersLineView, type PlayersSuggestionsView } from './playersSuggestions.ts';
import type { RestSheetChoice } from './nightView.ts';
import { Portrait } from './Portrait.tsx';
import { registry } from './services.ts';
import { SuggestSheet } from './SuggestSheets.tsx';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import type { WaysRead } from './usePlayersWaysOn.tsx';
import { useSuggestionsRead } from './useSuggestionsRead.tsx';

/** A character of the group: its circle, and whose it is. */
export interface SuggestPerson {
  id: string;
  name: string;
  initials: string;
  portraitAssetId: string | null;
  ownerUserId: string | null;
}

export interface PlayersSuggestionsProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  group: number;
  /** The group's characters in play. */
  people: readonly SuggestPerson[];
  /** The caller, while they are in this group and have a player. */
  caller: SuggestPerson | null;
  /** This Scene's player's character in this group; null where they have none. */
  suggestsAs: SuggestPerson | null;
  /** The player whose Scene the GM looks at; undefined on a person's own. */
  viewed?: string | undefined;
  read: WaysRead;
  /** The place the group is at. */
  placeKey?: string | undefined;
  /** The page's last read of that place: a new one may show something more of it. */
  placeRead?: unknown;
  /** How the group explores here: which of a way's times shows. */
  mode: WayMode;
  units: TimeUnits;
  now: number;
  /** The campaign's dawn and dusk; null while the setting is not read. */
  hours: DawnAndDusk | null;
  /** How long the group may rest, worked out as the sheet opens. */
  rests: () => readonly RestSheetChoice[];
  /** The dungeon levels whose map this person can open, by their grids: a line on one opens it (SB23; #1794). */
  mapGrids?: readonly string[];
  /** The screen's Error line shows over the Scene: the failed read's row is left out (P8 #731 ⚑2). */
  lineAbove?: boolean;
  children: ReactNode;
}

export function PlayersSuggestions({ db, user, campaignId, group, people, caller, suggestsAs, viewed, read, placeKey = '', placeRead, mode, units, now, hours, rests, mapGrids = [], lineAbove = false, children }: PlayersSuggestionsProps) {
  const show = useToast();
  const playerOnly = usePlayerOnly();
  const blocked = useBlockedSheet();
  const [choosing, setChoosing] = useState(false);
  const [open, setOpen] = useState<{ kind: SuggestKind; asked: AskedOfCaller | null } | null>(null);
  const sending = useRef(false);
  // The dungeon map: whether it is open, and the line it was opened for.
  const [mapOpen, setMapOpen] = useState(false);
  const [lookedId, setLookedId] = useState<string | null>(null);
  const onOpen = useCallback((on: boolean) => setMapOpen(on), []);

  const isCaller = caller !== null && caller.ownerUserId === (viewed ?? user.id);
  const { standing, drop, reload } = useSuggestionsRead(db, campaignId, isCaller || mapOpen, people.map((p) => p.id).join(' '));
  // The caller's own goes to the GM at once, so what is with the caller is another player's.
  const asked = useMemo(
    () =>
      (isCaller ? standing : [])
        .filter((s) => s.to === 'caller' && s.group === group)
        .map((suggestion): AskedOfCaller => {
          const who = people.find((p) => p.id === suggestion.actorId);
          const by = who?.name ?? 'A player';
          return {
            suggestion,
            by,
            circle: <Portrait db={db} campaignId={campaignId} assetId={who?.portraitAssetId ?? null} name={by} initials={who?.initials} size="small" />,
            words: suggestionQuote(suggestion, read.ways ?? []),
          };
        }),
    [isCaller, standing, group, people, read.ways, db, campaignId],
  );
  // A sheet opened from a suggestion that is over closes with its tile.
  if (open?.asked && !asked.some((a) => a.suggestion.id === open.asked!.suggestion.id)) setOpen(null);
  const to = caller && !isCaller ? caller.name : SUGGEST_WORDS.theGm;
  const refOf = (person: SuggestPerson): CharacterRef => ({ id: person.id, campaignId, ownerType: 'user', ownerUserId: person.ownerUserId, approval: 'approved', archived: false });

  /** Runs one; refused, a toast says why. */
  async function run<Input, Target, Output>(command: Command<Input, Target, Output>, input: Input): Promise<CommandResult<Output>> {
    sending.current = true;
    const result = await runCommand(registry, db, user, command, input);
    sending.current = false;
    if (!result.ok) show({ text: result.message, error: true });
    return result;
  }
  /** The same, and its toast has the Undo. True when it was done. */
  async function send<Input, Target>(command: Command<Input, Target, string>, input: Input, sentTo: string): Promise<boolean> {
    const result = await run(command, input);
    if (!result.ok) return false;
    const row = answeredRow(result);
    show({
      text: SUGGEST_WORDS.sentTo(sentTo),
      onUndo: () =>
        void undoAnswered((on) => undoLatest(registry, db, user, campaignId, command.name, on), row).then((undone) => {
          const why = whyNotUndone(undone);
          if (why) show({ text: why, error: true });
        }),
    });
    return true;
  }

  // The caller's player suggests as the caller, so that it goes to the GM whichever of their characters is open.
  const as = isCaller ? caller : suggestsAs;

  async function onSend(what: Suggested | null) {
    const from = open?.asked ?? null;
    if (playerOnly.blocked('suggest')) return;
    // The last one has no answer yet: the sheet stays, for the next tap.
    if (sending.current) return;
    setOpen(null);
    setChoosing(false);
    if (what === null) {
      if (from && caller && (await send(passOnSceneSuggestion, { suggestion: from.suggestion, caller: refOf(caller) }, SUGGEST_WORDS.theGm))) drop(from.suggestion.id);
      return;
    }
    if (!as) return blocked.explain(SUGGEST_WORDS.notYou, SUGGEST_WORDS.notYouWhy);
    await send(sendSceneSuggestion, { character: refOf(as), what }, to);
  }

  const wayRows = read.ways && suggestWayRows(read.ways, group, mode, units);
  // The caller's own map (#2390): a tap on a place there sends what its row of Travel sends.
  const loadSpots = useCallback(async () => (await loadMapWays(db, campaignId))?.filter((way) => way.groupNumber === group) ?? null, [db, campaignId, group]);
  const map: MapSuggestView | null = isCaller
    ? {
        at: placeKey,
        asOf: placeRead,
        ways: wayRows,
        loadSpots,
        send: (way) => {
          if (playerOnly.blocked('suggest') || sending.current) return false;
          void send(sendSceneSuggestion, { character: refOf(caller), what: { kind: 'travel', way } }, to);
          return true;
        },
      }
    : null;

  const putAway = (one: AskedOfCaller) => {
    if (playerOnly.blocked('putNoticeAway')) return false;
    const putBack = drop(one.suggestion.id);
    void runCommand(registry, db, user, putAwaySceneSuggestion, { suggestion: one.suggestion, caller: caller && refOf(caller) }).then((result) => {
      if (result.ok) return;
      putBack();
      show({ text: result.message, error: true });
    });
    return true;
  };
  // A line on the map (SB23; #1794). The map says who has it, and its Take back is the Undo, so no toast does.
  const line: PlayersLineView = {
    to: caller && !isCaller ? 'Caller' : 'GM',
    isCaller,
    standing,
    onOpen,
    looked: asked.find((a) => a.suggestion.id === lookedId) ?? null,
    endLook: () => setLookedId(null),
    letterOf: (id) => (people.find((p) => p.id === id)?.name ?? '').charAt(0).toLocaleUpperCase(),
    send: async (path) => {
      if (playerOnly.blocked('suggest') || sending.current) return false;
      if (!as) {
        blocked.explain(SUGGEST_WORDS.notYou, SUGGEST_WORDS.notYouWhy);
        return false;
      }
      if (!(await run(sendSceneSuggestion, { character: refOf(as), what: { kind: 'travel', path } })).ok) return false;
      await reload();
      setLookedId(null);
      return true;
    },
    passOn: async (one) => {
      if (playerOnly.blocked('suggest') || sending.current || !caller) return;
      await run(passOnSceneSuggestion, { suggestion: one.suggestion, caller: refOf(caller) });
      // Refused too: it may be over, and then its buttons go.
      await reload();
    },
    notNow: putAway,
    takeBack: async (sent) => {
      if (playerOnly.blocked('suggest') || sending.current) return;
      for (const suggestion of sent) if (!(await run(putAwaySceneSuggestion, { suggestion, caller: caller && isCaller ? refOf(caller) : null })).ok) break;
      await reload();
    },
  };

  const view: PlayersSuggestionsView = {
    choosing,
    setChoosing,
    open: (kind) => setOpen({ kind, asked: null }),
    asked,
    look: (one) => {
      const { path, way } = one.suggestion;
      if (path && !way && mapGrids.includes(path.grid)) setLookedId(one.suggestion.id);
      else setOpen({ kind: kindOf(one.suggestion), asked: one });
    },
    putAway,
    line,
    map,
  };
  const from = open?.asked;
  const failed = read.failed && !lineAbove;
  return (
    <PlayersSuggestionsContext.Provider value={view}>
      {children}
      {open && (
        <SuggestSheet
          kind={open.kind}
          to={to}
          rests={open.kind === 'rest' ? rests() : []}
          waits={waitRows(units, now, hours)}
          ways={wayRows}
          waysFailed={failed ? <RefreshFailedRow words={read.ways ? SUGGEST_WORDS.stale : SUGGEST_WORDS.unread} onRetry={read.retry} /> : null}
          asked={from ? { by: from.by, circle: from.circle, rest: from.suggestion.rest, wait: from.suggestion.wait, way: from.suggestion.way } : null}
          onSend={(what) => void onSend(what)}
          onClose={() => setOpen(null)}
        />
      )}
      {playerOnly.sheet}
      {blocked.sheet}
    </PlayersSuggestionsContext.Provider>
  );
}
