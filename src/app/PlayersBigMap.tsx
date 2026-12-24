// The players' map of their dungeon, open, wired (spec scene-build, SB23; page 97, 97-P31 to P34, 97-Q14 to Q16; #1794):
// the levels this person knows, the way they drag as a suggestion, and the one that stands. A line is a suggestion only:
// it goes to the caller, or to the GM from the caller and where the group has none, and never becomes the GM's plan.
//   * One line at a time: the one under the finger or just drawn; else the one whose tile the caller tapped; else what
//     this person sent. What the GM plans never comes here.
//   * What stands is read while the map is open (PlayersSuggestions.tsx), so a Scene opens with no request more.
import { useContext, useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { BIG_MAP_WORDS, squaresWithin } from '../modules/expedition/bigMapWords.ts';
import { dimRuns } from '../modules/expedition/bigMap.ts';
import type { Square } from '../modules/expedition/dungeonMaps.ts';
import type { DrawnLine } from '../modules/expedition/planLine.ts';
import { lineAsk, lineWords, PLAYERS_LINE_WORDS, playersDoors, playersLineLevel, sentFrom, startsAt } from '../modules/expedition/playersLine.ts';
import { playersReadKey, type PlayersDungeon } from '../modules/expedition/playersMap.ts';
import { BigMap } from '../ui/DungeonMapParts.tsx';
import { Icon, StepIcon } from '../ui/icons.tsx';
import { PlayersSuggestionsContext } from './playersSuggestions.ts';
import { useCopyLink } from './useCopyLink.ts';

/** How far the group goes in a turn, as this person's device may work it out; asked for as the map opens. */
export interface TurnReach {
  unit: string;
  distance: () => Promise<number | null>;
}

const same = (a: Square | undefined, b: Square | undefined) => !!a && !!b && a[0] === b[0] && a[1] === b[1];

export function PlayersBigMap({ db, campaignId, dungeon, group, turn, onOpened, onClose }: { db: Db; campaignId: string; dungeon: PlayersDungeon; group: number; turn: TurnReach | null; /** It stays open when what opened it, a tile's line, is over. */ onOpened: () => void; onClose: () => void }) {
  const view = useContext(PlayersSuggestionsContext)?.line ?? null;
  const looked = view?.looked ?? null;
  const [picked, setPicked] = useState(looked?.suggestion.path?.grid ?? null);
  const shown = dungeon.levels.find((l) => l.level.gridId === picked) ?? dungeon.levels[dungeon.at]!;
  const { level } = shown;
  const copy = useCopyLink(db, campaignId, level.viewAssetId, playersReadKey(level));
  const marker = level.markers.find((m) => m.group === group)?.at;

  const onOpen = view?.onOpen;
  useEffect(() => {
    onOpen?.(true);
    return () => onOpen?.(false);
  }, [onOpen]);

  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    onOpened();
    void turn?.distance().then((feet) => live && setLeft(feet));
    return () => {
      live = false;
    };
    // Once, as the map opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, []);

  const [drawing, setDrawing] = useState<readonly Square[] | null>(null);
  const [kept, setKept] = useState<{ grid: string; squares: readonly Square[] } | null>(null);
  const [sending, setSending] = useState(false);
  function onLine(line: DrawnLine | null, done: boolean) {
    setDrawing(line && !done ? line.squares : null);
    // A line that goes nowhere leaves the one there was.
    if (line && done && line.squares.length > 1) setKept({ grid: level.gridId, squares: line.squares });
  }

  // The one line that shows here: it starts at the marker, so a line of before a move doesn't.
  const mine = kept && kept.grid === level.gridId && same(kept.squares[0], marker) ? kept.squares : null;
  const sent = view ? sentFrom(view.standing, group, view.isCaller) : [];
  const theirs = looked?.suggestion ?? (sent[0]?.path ? sent[0] : null);
  const asked = theirs?.path && theirs.path.grid === level.gridId && marker && startsAt(theirs.path.path, marker) ? theirs : null;
  const own = drawing && drawing.length > 1 ? drawing : mine;
  const squares = own ?? (asked?.path && marker ? (same(asked.path.path[0], marker) ? asked.path.path : [marker, ...asked.path.path]) : null);

  /** One at a time: a second tap waits for the first one's answer. */
  async function once(run: () => Promise<unknown>) {
    if (sending) return;
    setSending(true);
    await run();
    setSending(false);
  }
  const suggest = (onTap: () => void) => (
    <button type="button" className="button-primary" onClick={onTap}>
      <StepIcon name="travel" size={24} />
      {PLAYERS_LINE_WORDS.suggestTo(view!.to)}
    </button>
  );
  const acts = !view ? null : mine ? (
    <>
      <button type="button" className="button-secondary" onClick={() => setKept(null)}>
        <Icon name="delete" size={24} />
        {BIG_MAP_WORDS.clear}
      </button>
      {suggest(() => void once(async () => (await view.send(lineAsk(level, mine))) && setKept(null)))}
    </>
  ) : asked && looked ? (
    <>
      <button type="button" className="button-secondary" onClick={() => view.notNow(looked)}>
        <span aria-hidden="true">✕</span>
        {PLAYERS_LINE_WORDS.notNow}
      </button>
      {suggest(() => void once(() => view.passOn(looked)))}
    </>
  ) : asked ? (
    <button type="button" className="button-secondary" onClick={() => void once(() => view.takeBack(sent.filter((s) => s.path !== null)))}>
      <Icon name="delete" size={24} />
      {PLAYERS_LINE_WORDS.takeBack}
    </button>
  ) : null;
  const words = !squares ? '' : !own && asked && !looked ? PLAYERS_LINE_WORDS.suggestedTo(asked.to === 'gm' ? 'GM' : 'Caller') : lineWords({ squares: squares.length - 1, squareFeet: level.feet, left, unit: turn?.unit ?? 'ft' });

  return (
    <BigMap
      levels={dungeon.levels.map((l) => ({ name: l.name, current: l === shown }))}
      onLevel={(i) => {
        setPicked(dungeon.levels[i]!.level.gridId);
        setDrawing(null);
      }}
      source={{ src: copy.src, alt: `${shown.name}, the map`, failed: copy.failed }}
      grid={{
        width: level.width,
        height: level.height,
        pixels: level.pixels,
        doors: playersDoors(level),
        unfound: new Set<number>(),
        // A found map (#1816): the copy itself holds what players see, and nothing says what it leaves out.
        dim: level.found ? [] : dimRuns(level.width, level.height, level.squares),
        fog: 'dark',
      }}
      level={view && marker ? playersLineLevel(level) : null}
      markers={level.markers}
      group={group}
      line={squares && { squares, now: squaresWithin(left, level.feet), letter: own || !asked ? null : view!.letterOf(asked.actorId) }}
      onLine={onLine}
      foot={acts && { words, acts }}
      onClose={onClose}
      onRetry={copy.retry}
    />
  );
}
